/* ═══════════════════════════════════════════════
   manual-estudio/incidencias-vivo.js: qué está pasando ahora en AV/LD/MD (página «Incidencias» del Manual de ferrocarriles)
   ─────────────────────────────────────────────────
   Cruza la captura del tiempo real de Renfe (public.rt_obs y rt_capturas, cada 5 minutos, lectura pública) con el horario por
   número de tren (visor-ferroviario/capas/retrasos/mapa.json, tools/rutas/incidencias-mapa.mjs). Lógica pura, sin DOM.
   Navegador: window.MEIncidenciasVivo; Node (pruebas): module.exports.

   Reglas (las de tools/rutas/retrasos.mjs, aplicadas al día en curso):
   · día operativo: de 04:00 a 04:00 en hora peninsular;
   · un tren ha salido si se ha visto en circulación (≥ 2 capturas) después de su hora de salida;
   · circula si además sigue en el feed (última captura en circulación hace ≤ 12 min respecto a la última captura buena);
   · cancelado: ≥ 2 capturas CANCELED y no ha salido. Si el feed lo da a la vez como cancelado y en circulación, no se cuenta
     hasta que pasa su hora de salida: Renfe repite cancelaciones de otros días;
   · la posición es una ESTIMACIÓN: horario + último retraso informado, entre las dos paradas que le tocan.
   ═══════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MEIncidenciasVivo = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MIN = 60e3, FRESCO = 12 * MIN, LEVE = 15, MEDIO = 30, GRAVE = 60;
  var fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function partes(ms) { var o = {}; fmt.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function diaDe(ms) { var p = partes(ms); return p.year + '-' + p.month + '-' + p.day; }
  function diaOperativo(ms) { return diaDe(ms - 4 * 60 * MIN); }
  // Instante de las 00:00 peninsulares de un día (los minutos del horario se suman a este).
  function medianoche(dia) {
    var y = +dia.slice(0, 4), m = +dia.slice(5, 7), d = +dia.slice(8, 10), want = Date.UTC(y, m - 1, d), t = want;
    for (var i = 0; i < 2; i++) { var p = partes(t); t += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); }
    return t;
  }
  function descifrar(c, k) { var out = [], x = 0, y = 0; for (var i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; out.push([x / k, y / k]); } return out; }

  /* Trenes con horario el día pedido: {número: [{ruta, dep, arr, paradas, horas}]}; null si el día queda fuera del horario guardado. */
  function programa(M, dia) {
    var i = Math.round((Date.parse(dia + 'T12:00Z') - Date.parse(M.desde + 'T12:00Z')) / 864e5);
    if (i < 0 || i >= M.dias) return null;
    var out = {}, bit = Math.pow(2, i);
    Object.keys(M.trenes).forEach(function (num) {
      var v = M.trenes[num].filter(function (t) { return Math.floor(t[1] / bit) % 2; });
      if (v.length) out[num] = v.map(function (t) { var h = M.horas[t[4]]; return { ruta: t[0], dep: t[2], arr: t[2] + h[h.length - 1], paradas: M.paradas[t[3]], horas: h }; });
    });
    return out;
  }
  // Llegada y salida (minutos desde la salida del tren) en la parada i.
  function llega(t, i) { return i === 0 ? 0 : t.horas[2 * (i - 1)]; }
  function sale(t, i) { return i === 0 ? 0 : i === t.paradas.length - 1 ? llega(t, i) : t.horas[2 * i - 1]; }
  /* Dónde debería estar: parada anterior (a), siguiente (b) y fracción recorrida entre las dos. min = minutos de viaje sin el retraso. */
  function situar(t, min) {
    var n = t.paradas.length;
    if (min <= 0) return { a: t.paradas[0], b: t.paradas[0], f: 0 };
    for (var i = 1; i < n; i++) {
      if (min < llega(t, i)) { var s = sale(t, i - 1), l = llega(t, i); return min <= s ? { a: t.paradas[i - 1], b: t.paradas[i - 1], f: 0 } : { a: t.paradas[i - 1], b: t.paradas[i], f: (min - s) / (l - s) }; }
    }
    return { a: t.paradas[n - 1], b: t.paradas[n - 1], f: 0 };
  }

  /* Estado de cada tren del día. obs = filas de rt_obs; ultima = ms de la última captura buena. */
  function estado(M, dia, obs, ultima) {
    var P = programa(M, dia), cero = medianoche(dia), por = {}, out = [], sin = 0;
    if (!P) return null;
    obs.forEach(function (o) {
      var num = o.viaje.slice(0, 5), x = por[num] || (por[num] = { s: 0, c: 0, u: 0, r: null }), u = o.ult_sched ? Date.parse(o.ult_sched) : 0;
      x.s = Math.max(x.s, o.sched); x.c = Math.max(x.c, o.canc);
      if (u > x.u) { x.u = u; x.r = o.ult_retraso; }
    });
    Object.keys(por).forEach(function (num) {
      var x = por[num], vs = P[num];
      if (!vs) { sin++; return; }
      // Un número con dos variantes el mismo día (tren que se divide): manda la de recorrido más largo.
      var t = vs.slice().sort(function (a, b) { return (b.arr - b.dep) - (a.arr - a.dep); })[0], salida = cero + t.dep * MIN;
      var salio = x.s >= 2 && x.u >= salida, e = null, ret = x.r == null ? null : Math.round(x.r / 60);
      if (salio) e = ultima - x.u <= FRESCO ? 'circula' : 'llego';
      else if (x.c >= 2 && (!x.s || ultima > salida + 10 * MIN)) e = 'cancelado';
      if (!e) return;
      var o = { num: num, ruta: t.ruta, estado: e, ret: e === 'cancelado' ? null : ret, salida: salida, llegada: cero + t.arr * MIN, t: t };
      if (e === 'circula') o.pos = situar(t, (x.u - salida) / MIN - Math.max(0, ret || 0));
      out.push(o);
    });
    return { dia: dia, ultima: ultima, trenes: out, sinHorario: sin, programados: Object.keys(P).length };
  }
  // Tipo de incidencia para el mapa y la tabla; null si el tren va bien o ya ha llegado.
  function tipo(o) { return o.estado === 'cancelado' ? 'canc' : o.estado !== 'circula' || !(o.ret >= LEVE) ? null : o.ret >= GRAVE ? 'grave' : o.ret >= MEDIO ? 'medio' : 'leve'; }

  function kpis(V) {
    var c = V.trenes.filter(function (t) { return t.estado === 'circula'; }), r = c.filter(function (t) { return t.ret >= LEVE; });
    return {
      circulan: c.length, tarde: r.length, grave: r.filter(function (t) { return t.ret >= GRAVE; }).length,
      peor: r.slice().sort(function (a, b) { return b.ret - a.ret; })[0] || null,
      cancelados: V.trenes.filter(function (t) { return t.estado === 'cancelado'; }).length
    };
  }
  // Punto de la línea (tramos de la ruta) más próximo al estimado en recta entre las dos paradas.
  function punto(M, lineas, pos) {
    var A = M.estaciones[pos.a], B = M.estaciones[pos.b], q = [A[1] + (B[1] - A[1]) * pos.f, A[2] + (B[2] - A[2]) * pos.f];
    if (!pos.f) return q;
    var k = Math.cos(q[1] * Math.PI / 180), m = null, d = Infinity;
    lineas.forEach(function (l) {
      for (var i = 1; i < l.length; i++) {
        var dx = (l[i][0] - l[i - 1][0]) * k, dy = l[i][1] - l[i - 1][1], L = dx * dx + dy * dy, px = (q[0] - l[i - 1][0]) * k, py = q[1] - l[i - 1][1];
        var t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0, e = Math.pow(px - t * dx, 2) + Math.pow(py - t * dy, 2);
        if (e < d) { d = e; m = [l[i - 1][0] + t * (l[i][0] - l[i - 1][0]), l[i - 1][1] + t * dy]; }
      }
    });
    return m || q;
  }
  return { LEVE: LEVE, MEDIO: MEDIO, GRAVE: GRAVE, diaOperativo: diaOperativo, medianoche: medianoche, descifrar: descifrar, programa: programa, situar: situar, estado: estado, tipo: tipo, kpis: kpis, punto: punto };
});
