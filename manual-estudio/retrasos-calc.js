/* ═══════════════════════════════════════════════
   manual-estudio/retrasos-calc.js: cuentas de los trenes de la página «Incidencias» (AV/LD/MD de Renfe) por día, semana, mes y año
   ─────────────────────────────────────────────────
   Datos: visor-ferroviario/capas/retrasos/indice.json (tools/rutas/retrasos-indice.mjs). Periodos: manual-estudio/avisos-calc.js.
   Navegador: window.MERetrasosCalc (necesita window.MEAvisosCalc); Node (pruebas): module.exports.

   Definiciones (las de tools/rutas/retrasos.mjs):
   · solo suman los días válidos del feed LD; los demás cuentan para la cobertura, no para las cifras;
   · % visto = vistos / programados (cuánto informa el feed; lo que no se ve NO es una cancelación);
   · % cancelados = cancelados / (vistos + cancelados): sobre los trenes con dato, nunca sobre los programados;
   · % retraso ≥ 5 y ≥ 15 min = sobre los vistos, con el último retraso informado (no siempre el de llegada).
   ═══════════════════════════════════════════════ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./avisos-calc.js'));
  else root.MERetrasosCalc = factory(root.MEAvisosCalc);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  var F = { prog: 0, vistos: 1, canc: 2, contra: 3, ret5: 4, ret15: 5, sup: 6, doc: 7 };
  function zero() { return [0, 0, 0, 0, 0, 0, 0, 0]; }
  function add(a, f) { for (var i = 0; i < 8; i++) a[i] += f[i + 1] || 0; }
  function ratio(n, d) { return d ? n / d : null; }
  function tasas(v) {
    return { visto: ratio(v[F.vistos], v[F.prog]), canc: ratio(v[F.canc], v[F.vistos] + v[F.canc]), ret5: ratio(v[F.ret5], v[F.vistos]), ret15: ratio(v[F.ret15], v[F.vistos]) };
  }
  // Días del periodo hasta el último día cerrado.
  function diasDe(p, hasta) { var out = []; for (var d = p.f; d < p.next && d <= hasta; d = P.addDays(d, 1)) out.push(d); return out; }

  /* Totales por periodo. keep(i) decide si la ruta i entra (filtros de la tabla). */
  function resumen(I, gran, keep, max) {
    var s = I.seguimiento || {};
    if (!s.desde) return [];
    var ps = P.periodos(gran, s.desde, s.hasta);
    if (max) ps = ps.slice(-max);
    return ps.map(function (p) {
      var v = zero(), dias = diasDe(p, s.hasta), validos = 0;
      dias.forEach(function (d) {
        var filas = I.series[d];
        if (!filas) return;
        validos++;
        for (var j = 0; j < filas.length; j++) if (!keep || keep(filas[j][0])) add(v, filas[j]);
      });
      return { k: p.k, f: p.f, next: p.next, label: p.label, short: p.short, dias: dias.length, validos: validos, v: v, t: tasas(v) };
    });
  }
  /* Totales por ruta en un periodo (o en todo el seguimiento si p es null). */
  function porRuta(I, p) {
    var s = I.seguimiento || {}, out = I.rutas.map(function () { return { v: zero(), dias: 0 }; });
    Object.keys(I.series).forEach(function (d) {
      if (p && (d < p.f || d >= p.next)) return;
      I.series[d].forEach(function (f) { var o = out[f[0]]; add(o.v, f); o.dias++; });
    });
    out.forEach(function (o) { o.t = tasas(o.v); });
    return out;
  }
  return { F: F, CAMPOS: Object.keys(F), resumen: resumen, porRuta: porRuta, tasas: tasas, periodos: P.periodos, GRAN: P.GRAN };
});
