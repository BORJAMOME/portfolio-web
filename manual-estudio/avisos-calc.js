/* ═══════════════════════════════════════════════
   manual-estudio/avisos-calc.js: periodos (día, semana, mes, año) de la página «Incidencias» y cuentas de los avisos de Cercanías, que hoy ninguna página muestra (lógica pura, sin DOM)
   ─────────────────────────────────────────────────
   Datos: visor-ferroviario/capas/avisos/indice.json (tools/avisos/indice.mjs). Navegador: window.MEAvisosCalc;
   Node (pruebas): module.exports.

   Definiciones (las mismas que se explican en la página):
   · inicio de un aviso: la fecha de publicación de Renfe (activePeriod.start) si es anterior a la primera captura;
     si no, la primera captura;
   · final: la última captura en la que se vio (fin comprobado). Si sigue abierto, el corte de los datos;
   · «Avisos nuevos» de un periodo: los que empiezan en él. Es lo que se puede sumar entre periodos;
   · «Avisos activos»: los que estuvieron vivos en algún momento del periodo (un aviso largo cuenta en varios periodos);
   · «Horas de aviso»: horas de cada aviso dentro del periodo, sumadas;
   · «Duración mediana»: de los avisos ya terminados que empezaron en el periodo;
   · cobertura: días del periodo con captura válida (≥ 90 % de las capturas cada 5 min y huecos ≤ 30 min) sobre los días
     transcurridos. Con cobertura parcial las cuentas son un mínimo, no un total.
   Todas las fechas en hora peninsular (Europe/Madrid); semanas ISO (lunes a domingo).
   ═══════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MEAvisosCalc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TZ = 'Europe/Madrid', H = 3600e3;
  var fmtParts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function parts(ms) { var o = {}; fmtParts.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function dayOf(ms) { var p = parts(ms); return p.year + '-' + p.month + '-' + p.day; }
  // Instante de las 00:00 de un día en hora peninsular.
  function midnight(day) {
    var y = +day.slice(0, 4), m = +day.slice(5, 7), d = +day.slice(8, 10), want = Date.UTC(y, m - 1, d), t = want;
    for (var i = 0; i < 2; i++) { var p = parts(t), shown = Date.UTC(+p.year, +p.month - 1, +p.day) + (+p.hour * 60 + +p.minute) * 60e3; t += want - shown; }
    return t;
  }
  function addDays(day, n) { var x = new Date(day + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function isoWeek(day) {
    var x = new Date(day + 'T12:00:00Z'), wd = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - wd + 3);
    var y = x.getUTCFullYear(), first = new Date(Date.UTC(y, 0, 4)), fwd = (first.getUTCDay() + 6) % 7;
    first.setUTCDate(first.getUTCDate() - fwd + 3);
    return y + '-W' + String(1 + Math.round((x - first) / 6048e5)).padStart(2, '0');
  }
  function mondayOf(day) { var x = new Date(day + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); }

  /* ── periodos ── */
  var GRAN = { dia: 'Día', semana: 'Semana', mes: 'Mes', anio: 'Año' };
  function keyOf(gran, day) { return gran === 'dia' ? day : gran === 'semana' ? isoWeek(day) : gran === 'mes' ? day.slice(0, 7) : day.slice(0, 4); }
  function firstDay(gran, day) { return gran === 'dia' ? day : gran === 'semana' ? mondayOf(day) : gran === 'mes' ? day.slice(0, 8) + '01' : day.slice(0, 5) + '01-01'; }
  function nextFirst(gran, f) {
    if (gran === 'dia') return addDays(f, 1);
    if (gran === 'semana') return addDays(f, 7);
    if (gran === 'mes') { var y = +f.slice(0, 4), m = +f.slice(5, 7); return m === 12 ? (y + 1) + '-01-01' : y + '-' + String(m + 1).padStart(2, '0') + '-01'; }
    return (+f.slice(0, 4) + 1) + '-01-01';
  }
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function fecha(day) { return +day.slice(8, 10) + ' ' + MESES[+day.slice(5, 7) - 1]; }
  function label(gran, f) {
    if (gran === 'dia') return fecha(f) + ' ' + f.slice(0, 4);
    if (gran === 'semana') { var w = isoWeek(f); return 'Semana ' + (+w.slice(6)) + ' · ' + fecha(f) + '–' + fecha(addDays(f, 6)); }
    if (gran === 'mes') return MESES[+f.slice(5, 7) - 1] + ' ' + f.slice(0, 4);
    return f.slice(0, 4);
  }
  function short(gran, f) { return gran === 'dia' ? fecha(f) : gran === 'semana' ? 'S' + (+isoWeek(f).slice(6)) : gran === 'mes' ? MESES[+f.slice(5, 7) - 1] + (f.slice(5, 7) === '01' ? ' ' + f.slice(2, 4) : '') : f.slice(0, 4); }
  // Periodos desde el que contiene `desde` hasta el que contiene `hasta` (días AAAA-MM-DD).
  function periodos(gran, desde, hasta) {
    var out = [], f = firstDay(gran, desde), guard = 0;
    while (f <= hasta && guard++ < 5000) { var n = nextFirst(gran, f); out.push({ k: keyOf(gran, f), f: f, next: n, a: midnight(f), b: midnight(n), label: label(gran, f), short: short(gran, f) }); f = n; }
    return out;
  }

  /* ── filas del índice → objetos ── */
  function decode(I) {
    var c = {}; I.cols.forEach(function (k, i) { c[k] = i; });
    var multi = Object.keys(I.dic);
    // Corte: final del último día con datos cerrados.
    var corte = I.seguimiento && I.seguimiento.hasta ? midnight(addDays(I.seguimiento.hasta, 1)) : Date.now();
    return {
      corte: corte,
      rows: I.filas.map(function (f) {
        var o = {}; I.cols.forEach(function (k, i) { o[k] = f[i]; });
        multi.forEach(function (k) { o[k] = (f[c[k]] || []).map(function (i) { return I.dic[k][i]; }); });
        var desde = Date.parse(o.desde), pub = o.publicado ? Date.parse(o.publicado) : NaN;
        o.activo = !o.fin;
        o.ini = isFinite(pub) && pub < desde ? pub : desde;
        o.finMs = o.activo ? null : Date.parse(o.hasta);
        o.end = o.activo ? Math.max(corte, Date.parse(o.hasta)) : o.finMs;
        o.horas = Math.max(0, (o.end - o.ini) / H);
        o.diaInicio = dayOf(o.ini);
        return o;
      })
    };
  }

  /* ── resumen por periodo ── */
  function cobertura(p, dias, corte) {
    var total = 0, validos = 0, semanal = 0;
    for (var d = p.f; d < p.next; d = addDays(d, 1)) {
      if (midnight(d) >= corte) break;
      total++; var x = dias[d]; if (x && x.valido) validos++; else if (x && x.semanal) semanal++;
    }
    return { total: total, validos: validos, semanal: semanal };
  }
  function mediana(v) { if (!v.length) return null; v = v.slice().sort(function (a, b) { return a - b; }); var m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }
  function resumen(rows, gran, opts) {
    var ps = periodos(gran, opts.desde, opts.hasta);
    return ps.map(function (p) {
      var nuevos = 0, activos = 0, horas = 0, dur = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.ini >= p.a && r.ini < p.b) { nuevos++; if (!r.activo) dur.push(r.horas); }
        var a = Math.max(r.ini, p.a), b = Math.min(r.end, p.b, opts.corte);
        if (r.ini < p.b && r.end > p.a) { activos++; if (b > a) horas += (b - a) / H; }
      }
      return { k: p.k, f: p.f, a: p.a, b: p.b, label: p.label, short: p.short, nuevos: nuevos, activos: activos, horas: horas, medianaH: mediana(dur), cob: cobertura(p, opts.dias || {}, opts.corte) };
    });
  }
  // ¿Pasa la fila el filtro de periodo? modo 'nuevos' (empieza en él) o 'activos' (vivo en algún momento).
  function enPeriodo(r, p, modo) { return modo === 'nuevos' ? r.ini >= p.a && r.ini < p.b : r.ini < p.b && r.end > p.a; }

  /* ── tabla dinámica: valores de una dimensión × periodos (avisos nuevos) ── */
  function pivot(rows, campo, ps, modo, max) {
    var mapa = {};
    rows.forEach(function (r) {
      var vals = Array.isArray(r[campo]) ? r[campo] : [r[campo]];
      if (!vals.length) vals = [null];
      vals.forEach(function (v) {
        var k = v == null || v === '' ? '(Sin dato)' : String(v), x = mapa[k] || (mapa[k] = { k: k, total: 0, por: ps.map(function () { return 0; }) });
        var any = false;
        ps.forEach(function (p, i) { if (enPeriodo(r, p, modo)) { x.por[i]++; any = true; } });
        if (any) x.total++;
      });
    });
    var lista = Object.keys(mapa).map(function (k) { return mapa[k]; }).filter(function (x) { return x.total; }).sort(function (a, b) { return b.total - a.total || a.k.localeCompare(b.k, 'es'); });
    return { filas: lista.slice(0, max || 12), resto: Math.max(0, lista.length - (max || 12)) };
  }

  return { GRAN: GRAN, decode: decode, periodos: periodos, resumen: resumen, pivot: pivot, enPeriodo: enPeriodo, dayOf: dayOf, midnight: midnight, isoWeek: isoWeek, addDays: addDays, mediana: mediana };
});
