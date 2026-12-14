/* ═══════════════════════════════════════════════
   manual-estudio/avisos.js: tabla «Avisos» del Manual de ferrocarriles (#/estudio/avisos)
   ─────────────────────────────────────────────────
   Registro de los avisos de Renfe (Cercanías y Rodalies) capturados cada 5 minutos del feed GTFS-RT
   (visor-ferroviario/capas/avisos/indice.json, tools/avisos/). Arriba, las cuentas por día, semana, mes o año;
   debajo, la hoja tipo Excel con filtro y orden por columna (mismo aspecto que «Estaciones»).
   · window.MEAvisos.mount(view, { root, data }) → { destroy }. root = ShadowRoot del manual; data = el índice.
   · Cálculos en manual-estudio/avisos-calc.js (window.MEAvisosCalc), probados con node --test tools/avisos/calc.test.mjs.
   · Los filtros de la tabla (columnas y búsqueda) también filtran las cuentas; el periodo elegido solo filtra la tabla
     si se pide («Ver en la tabla»).
   · CSP estricta: sin estilos en línea; alturas y anchos por CSSOM. Excel con el escritor sin dependencias de
     manual-estudio/estaciones.js (window.MEEstaciones._zip).
   ═══════════════════════════════════════════════ */
window.MEAvisos = (function () {
  'use strict';
  var C = window.MEAvisosCalc;
  var EMPTY = '(Vacías)', RN_W = 52;
  var nf = new Intl.NumberFormat('es-ES'), nf1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  var dtf = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  var df = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' });
  // Estado del módulo: se conserva mientras dure la sesión de la página.
  var state = { q: '', f: {}, sort: { k: 'inicio', dir: -1 }, gran: 'semana', metric: 'nuevos', sel: null, perFilter: false, dim: 'tipo' };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function dur(h) {
    if (h == null) return '';
    if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
    if (h < 48) { var hh = Math.floor(h), mm = Math.round((h - hh) * 60); return hh + ' h' + (mm ? ' ' + mm + ' min' : ''); }
    return nf1.format(h / 24) + ' días';
  }

  /* ── columnas: v = valor(es) para filtrar; s = valor para ordenar; t = tipo de celda ── */
  function cols(I) {
    var T = I.tipos, K = I.causas;
    return [
      { k: 'inicio', l: 'Inicio', w: 150, t: 'code', v: function (r) { return df.format(r.ini); }, d: function (r) { return dtf.format(r.ini); }, s: function (r) { return r.ini; }, tip: 'Publicación de Renfe si es anterior a la primera captura; si no, la primera captura. El filtro agrupa por día.' },
      { k: 'tipo', l: 'Tipo', w: 230, v: function (r) { return T[r.tipo] || r.tipo; }, tip: 'Clasificación propia por reglas a partir del texto del aviso (el feed no trae tipo ni causa).' },
      { k: 'estado', l: 'Estado', w: 116, t: 'st', v: function (r) { return r.activo ? 'Activo' : 'Terminado'; } },
      { k: 'causa', l: 'Causa', w: 220, v: function (r) { return r.causa ? K[r.causa] || r.causa : ''; }, tip: 'Solo cuando el texto la dice. Vacía no significa «sin causa», sino que el aviso no la explica.' },
      { k: 'fin', l: 'Última captura', w: 150, t: 'code', v: function (r) { return r.activo ? '' : df.format(r.finMs); }, d: function (r) { return r.activo ? '' : dtf.format(r.finMs); }, s: function (r) { return r.finMs; }, tip: 'Última vez que el aviso estaba en el feed. El fin real está entre esta hora y la captura siguiente (5 min en la captura continua).' },
      { k: 'duracion', l: 'Duración', w: 124, t: 'num', v: function (r) { return r.activo ? '' : dur(r.horas); }, s: function (r) { return r.activo ? null : r.horas; }, nofilter: true, tip: 'Del inicio a la última captura. Vacía si sigue activo.' },
      { k: 'servicio', l: 'Servicio', w: 128, m: 1 },
      { k: 'nucleos', l: 'Núcleo', w: 190, m: 1 },
      { k: 'lineas', l: 'Líneas', w: 230, m: 1 },
      { k: 'ambito', l: 'Ámbito', w: 132, v: function (r) { return r.ambito; }, tip: 'Estación, Línea (algunas líneas de un núcleo), Núcleo (todas sus líneas) o Varios núcleos.' },
      { k: 'estaciones', l: 'Estaciones citadas', w: 230, m: 1, tip: 'Estaciones que el aviso cita expresamente. Los avisos de línea afectan además a todas las estaciones de la línea (columnas de territorio).' },
      { k: 'municipios', l: 'Municipios', w: 250, m: 1, tip: 'Municipios del INE de las estaciones afectadas: las citadas y, en los avisos de línea, todas las de la línea.' },
      { k: 'provincias', l: 'Provincias', w: 190, m: 1 },
      { k: 'comunidades', l: 'Comunidades', w: 210, m: 1 },
      { k: 'texto', l: 'Texto del aviso', w: 520, t: 'long', v: function (r) { return r.texto; }, nofilter: true },
      { k: 'versiones', l: 'Versiones', w: 112, t: 'num', v: function (r) { return r.versiones; }, s: function (r) { return r.versiones; }, tip: 'Veces que Renfe ha cambiado el texto del aviso.' },
      { k: 'precision', l: 'Precisión', w: 120, v: function (r) { return r.precision === 'semanal' ? 'Semanal' : 'Continua'; }, tip: 'Continua: captura cada 5 minutos. Semanal: aviso del histórico anterior (una consulta por semana), con fechas aproximadas.' },
      { k: 'id', l: 'ID de Renfe', w: 160, t: 'code', v: function (r) { return r.id; } }
    ].map(function (c) {
      if (c.m) { c.v = function (r) { return r[c.k]; }; c.d = function (r) { return r[c.k].join(', '); }; }
      if (!c.d) c.d = function (r) { var x = c.v(r); return x == null ? '' : String(x); };
      if (!c.s) c.s = function (r) { return c.d(r); };
      return c;
    });
  }
  function keysOf(c, r) { var v = c.v(r); if (Array.isArray(v)) return v.length ? v : [EMPTY]; return v === '' || v == null ? [EMPTY] : [String(v)]; }
  function cmpVal(a, b) {
    var ea = a === '' || a == null, eb = b === '' || b == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    return typeof a === 'number' && typeof b === 'number' ? a - b : coll.compare(String(a), String(b));
  }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var I = opts.data, root = opts.root, D = C.decode(I), ROWS = D.rows, COLS = cols(I);
    var colOf = function (k) { for (var i = 0; i < COLS.length; i++) if (COLS[i].k === k) return COLS[i]; return null; };
    ROWS.forEach(function (r) { r._s = norm(COLS.map(function (c) { return c.d(r); }).join(' ')); });
    var seg = I.seguimiento || {}, hasta = seg.hasta || C.dayOf(Date.now());
    var desde = ROWS.length ? C.dayOf(Math.min.apply(null, ROWS.map(function (r) { return Date.parse(r.desde); }))) : hasta;
    var antes = ROWS.filter(function (r) { return C.dayOf(r.ini) < desde; }).length;
    var continua = ROWS.filter(function (r) { return r.precision !== 'semanal'; }).map(function (r) { return r.desde; }).sort()[0];
    var list = [], base = [], pop = null, popCol = null, popBtn = null, alive = true;

    var DIMS = [['tipo', 'Tipo'], ['causa', 'Causa'], ['nucleos', 'Núcleo'], ['lineas', 'Línea'], ['ambito', 'Ámbito'], ['provincias', 'Provincia'], ['comunidades', 'Comunidad'], ['municipios', 'Municipio'], ['servicio', 'Servicio']];
    var METRICS = [['nuevos', 'Avisos nuevos'], ['activos', 'Avisos activos'], ['horas', 'Horas de aviso']];
    var hastaTxt = hasta ? df.format(C.midnight(hasta) + 12 * 3600e3) : '';

    view.innerHTML =
      '<div class="xs xa">' +
      '<div class="modehead"><div class="eyebrow">Avisos</div><h1 class="th-title">Avisos e incidencias de Renfe</h1>' +
      '<p class="th-sub">Cada aviso que Renfe publica en Cercanías y Rodalies (obras, averías, ascensores, huelgas, retrasos de un tren…), registrado cada 5 minutos con su línea, sus estaciones y su territorio. Cuéntalos por día, semana, mes o año y baja hasta el aviso concreto en la tabla.</p>' +
      '<p class="xa-scope"><b>Qué no está:</b> Renfe no publica avisos de Alta Velocidad, Larga Distancia ni Media Distancia en datos abiertos. Datos cerrados hasta el <b>' + esc(hastaTxt) + '</b>' + (continua ? '; captura continua desde el ' + esc(df.format(Date.parse(continua))) : '') + '. Antes solo hay una consulta semanal: esos avisos llevan precisión «Semanal».</p></div>' +

      /* ── cuentas por periodo ── */
      '<section class="xa-per" aria-labelledby="xa-per-t"><div class="xa-per-h"><h2 id="xa-per-t">Cuántos avisos</h2>' +
      '<div class="xa-seg" role="group" aria-label="Periodo">' + Object.keys(C.GRAN).map(function (g) { return '<button type="button" data-gran="' + g + '">' + C.GRAN[g] + '</button>'; }).join('') + '</div>' +
      '<div class="xa-seg" role="group" aria-label="Medida">' + METRICS.map(function (m) { return '<button type="button" data-metric="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div>' +
      '<p class="xa-note" id="xanote"></p>' +
      '<div class="xa-kpis" id="xakpis"></div>' +
      '<div class="xa-chart" id="xachart" role="group" aria-label="Avisos por periodo. Pulsa una barra para ver ese periodo."></div>' +
      '<p class="xa-legend"><span class="xa-key"></span>Cobertura completa <span class="xa-key part"></span>Cobertura parcial o semanal: la cifra es un mínimo</p>' +
      '<div class="xa-piv"><div class="xa-piv-h"><h3 id="xa-piv-t">Por dimensión</h3><label class="xa-sel"><span class="sr">Dimensión</span><select id="xadim">' + DIMS.map(function (d) { return '<option value="' + d[0] + '">' + d[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="xa-piv-g" id="xapiv" role="region" aria-labelledby="xa-piv-t" tabindex="0"></div>' +
      '<p class="xa-note">Un aviso cuenta en cada valor que toca (una línea que cruza dos provincias cuenta en las dos), así que la suma de las filas puede superar el total.</p></div>' +
      '</section>' +

      /* ── hoja ── */
      '<h2 class="xa-h2">Todos los avisos</h2>' +
      '<div class="xs-bar">' +
      '<label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar en todas las columnas</span><input id="xaq" type="search" placeholder="Buscar estación, línea, municipio, texto…" autocomplete="off"></label>' +
      '<p class="xs-count" id="xacount" role="status" aria-live="polite"></p>' +
      '<button class="btn" type="button" id="xaclear">Quitar filtros</button>' +
      '<button class="btn solid" type="button" id="xaxl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg><span id="xaxlt">Descargar Excel</span></button>' +
      '</div>' +
      '<div class="xs-chips" id="xachips" aria-label="Filtros activos"></div>' +
      '<div class="xs-grid" id="xagrid" role="region" aria-label="Tabla de avisos" tabindex="0">' +
      '<table class="xt"><caption class="sr">Avisos de Renfe. Cada cabecera tiene un botón para ordenar y otro para filtrar.</caption><colgroup><col class="xc-rn">' + COLS.map(function (c) { return '<col data-cw="' + c.w + '">'; }).join('') + '</colgroup>' +
      '<thead><tr><th class="rn" scope="col"><span class="sr">Fila</span></th>' + COLS.map(function (c, i) {
        return '<th scope="col" data-k="' + c.k + '" class="' + (c.t === 'num' ? 'is-num ' : '') + (i < 2 ? 'fz fz' + i : '') + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><div class="xh">' +
          '<button type="button" class="xh-s" data-sort="' + c.k + '"><span>' + esc(c.l) + '</span><svg class="xh-ar" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 9 6.5H3z"/><path d="M6 9.5 3 5.5h6z" class="dn"/></svg></button>' +
          (c.nofilter ? '' : '<button type="button" class="xh-f" data-filter="' + c.k + '" aria-haspopup="dialog" aria-expanded="false" aria-label="Filtrar ' + esc(c.l) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg></button>') +
          '</div></th>';
      }).join('') + '</tr></thead><tbody id="xabody"></tbody></table>' +
      '<p class="xs-none" id="xanone" hidden>Ningún aviso coincide con la búsqueda y los filtros.</p></div>' +
      '<p class="xs-src">Fuente: <a href="' + esc(I.fuente.catalogo) + '" target="_blank" rel="noopener">' + esc(I.fuente.label) + ' ↗</a> · ' + esc(I.fuente.licence) + '. El feed solo trae los avisos activos, sin fecha de fin, causa ni gravedad: el registro, las fechas de fin, el tipo, la causa y el territorio son elaboración propia (tools/avisos/). Territorio: municipios del INE de las estaciones del GTFS de Cercanías.' + (antes ? ' ' + nf.format(antes) + ' avisos se publicaron antes de empezar el seguimiento; cuentan como nuevos en su fecha de publicación.' : '') + '</p>' +
      '</div>';

    var $ = function (s) { return view.querySelector(s); };
    var grid = $('#xagrid'), body = $('#xabody'), wrap = $('.xs');
    Array.prototype.forEach.call(view.querySelectorAll('col[data-cw]'), function (c) { c.style.width = c.getAttribute('data-cw') + 'px'; });
    view.querySelector('col.xc-rn').style.width = RN_W + 'px';
    view.querySelector('.xt').style.width = COLS.reduce(function (t, c) { return t + c.w; }, RN_W) + 'px';
    var q = $('#xaq'); q.value = state.q; $('#xadim').value = state.dim;

    /* ── filtrado ── */
    function pass(r, except) {
      if (state.q) { var ws = norm(state.q).trim().split(/\s+/); for (var i = 0; i < ws.length; i++) if (r._s.indexOf(ws[i]) < 0) return false; }
      for (var k in state.f) {
        if (k === except) continue;
        var ks = keysOf(colOf(k), r), ok = false;
        for (var j = 0; j < ks.length; j++) if (state.f[k].indexOf(ks[j]) > -1) { ok = true; break; }
        if (!ok) return false;
      }
      return true;
    }
    function periods() {
      var ps = C.periodos(state.gran, state.gran === 'anio' ? C.dayOf(Math.min.apply(null, ROWS.map(function (r) { return r.ini; }).concat([C.midnight(desde)]))) : desde, hasta);
      var max = { dia: 31, semana: 26, mes: 24, anio: 50 }[state.gran];
      return ps.slice(-max);
    }
    function selected(ps) { var s = null; ps.forEach(function (p) { if (p.k === state.sel) s = p; }); return s || ps[ps.length - 1]; }
    function compute() {
      base = ROWS.filter(function (r) { return pass(r, null); });
      var ps = periods(), p = selected(ps), modo = state.metric === 'nuevos' ? 'nuevos' : 'activos';
      list = state.perFilter && p ? base.filter(function (r) { return C.enPeriodo(r, p, modo); }) : base.slice();
      if (state.sort) { var c = colOf(state.sort.k), d = state.sort.dir; list.sort(function (a, b) { return d * cmpVal(c.s(a), c.s(b)) || b.ini - a.ini; }); }
    }
    function nFilters() { return Object.keys(state.f).length + (state.q.trim() ? 1 : 0) + (state.perFilter ? 1 : 0); }

    /* ── panel de periodos ── */
    function drawPanel() {
      var ps = periods(), res = C.resumen(base, state.gran, { desde: ps[0].f, hasta: hasta, corte: D.corte, dias: I.dias }).slice(-ps.length), sel = selected(ps);
      var cur = null; res.forEach(function (x) { if (x.k === sel.k) cur = x; });
      Array.prototype.forEach.call(view.querySelectorAll('[data-gran]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-gran') === state.gran)); });
      Array.prototype.forEach.call(view.querySelectorAll('[data-metric]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-metric') === state.metric)); });
      var filt = Object.keys(state.f).length || state.q.trim();
      $('#xanote').textContent = (filt ? 'Cuentas con los filtros de la tabla (' + nf.format(base.length) + ' de ' + nf.format(ROWS.length) + ' avisos). ' : '') + 'Pulsa una barra para ver ese periodo.';
      // indicadores del periodo elegido
      var cob = cur.cob, partial = cob.validos < cob.total;
      var kp = [['Avisos nuevos', nf.format(cur.nuevos), 'empiezan en el periodo'], ['Avisos activos', nf.format(cur.activos), 'vivos en algún momento'], ['Horas de aviso', nf.format(Math.round(cur.horas)), 'suma de horas dentro del periodo'],
        ['Duración mediana', cur.medianaH == null ? '—' : dur(cur.medianaH), 'de los nuevos ya terminados'], ['Cobertura', cob.validos + ' de ' + cob.total + ' días', partial ? 'cifras mínimas' + (cob.semanal ? ' · ' + cob.semanal + ' con consulta semanal' : '') : 'captura completa']];
      $('#xakpis').innerHTML = '<p class="xa-kp-t">' + esc(sel.label) + (sel.k === ps[ps.length - 1].k && cob.total < Math.round((sel.b - sel.a) / 864e5) ? ' <span>(en curso)</span>' : '') + '</p>' +
        kp.map(function (k, i) { return '<div class="xa-kp' + (i === 4 && partial ? ' part' : '') + '"><span class="xa-kp-l">' + k[0] + '</span><span class="xa-kp-n">' + k[1] + '</span><span class="xa-kp-s">' + k[2] + '</span></div>'; }).join('') +
        '<button type="button" class="btn xa-totable" id="xatotable" aria-pressed="' + state.perFilter + '">' + (state.perFilter ? 'Quitar el periodo de la tabla' : 'Ver estos avisos en la tabla') + '</button>';
      // barras
      var val = function (x) { return state.metric === 'horas' ? x.horas : x[state.metric]; };
      var max = Math.max(1, Math.max.apply(null, res.map(val))), mlabel = METRICS.filter(function (m) { return m[0] === state.metric; })[0][1];
      $('#xachart').innerHTML = '<div class="xa-bars">' + res.map(function (x) {
        var v = val(x), part = x.cob.validos < x.cob.total || !x.cob.total, txt = mlabel + ' · ' + x.label + ': ' + nf.format(Math.round(v)) + (part ? ' (cobertura ' + x.cob.validos + ' de ' + x.cob.total + ' días: mínimo)' : '');
        return '<button type="button" class="xa-bar' + (part ? ' part' : '') + (x.k === sel.k ? ' on' : '') + '" data-per="' + x.k + '" aria-pressed="' + (x.k === sel.k) + '" title="' + esc(txt) + '"><span class="xa-bv">' + (v ? nf.format(Math.round(v)) : '') + '</span><span class="xa-bb" data-h="' + (v / max) + '"></span><span class="xa-bl">' + esc(x.short) + '</span><span class="sr">' + esc(txt) + '</span></button>';
      }).join('') + '</div>';
      Array.prototype.forEach.call(view.querySelectorAll('.xa-bb'), function (b) { var h = +b.getAttribute('data-h'); b.style.height = (h ? Math.max(2, h * 100) : 0) + '%'; });
      var bars = $('.xa-bars'); if (bars) bars.scrollLeft = bars.scrollWidth;
      drawPivot(ps, sel);
    }
    function drawPivot(ps, sel) {
      var upto = ps.indexOf(sel), cols8 = ps.slice(Math.max(0, upto - 7), upto + 1), modo = state.metric === 'nuevos' ? 'nuevos' : 'activos';
      var p = C.pivot(base, state.dim, cols8, modo, 12), lab = state.dim === 'tipo' ? I.tipos : state.dim === 'causa' ? I.causas : null;
      var name = function (k) { return lab && lab[k] ? lab[k] : k; };
      $('#xapiv').innerHTML = p.filas.length ? '<table class="xa-pt"><caption class="sr">' + esc((modo === 'nuevos' ? 'Avisos nuevos' : 'Avisos activos') + ' por ' + $('#xadim').selectedOptions[0].textContent.toLowerCase() + ' y periodo') + '</caption><thead><tr><th scope="col">' + esc($('#xadim').selectedOptions[0].textContent) + '</th>' +
        cols8.map(function (c) { return '<th scope="col" class="is-num' + (c.k === sel.k ? ' on' : '') + '" title="' + esc(c.label) + '">' + esc(c.short) + '</th>'; }).join('') + '<th scope="col" class="is-num">Total</th></tr></thead><tbody>' +
        p.filas.map(function (f) { return '<tr><th scope="row" title="' + esc(name(f.k)) + '">' + esc(name(f.k)) + '</th>' + f.por.map(function (n, i) { return '<td class="is-num' + (cols8[i].k === sel.k ? ' on' : '') + (n ? '' : ' zero') + '">' + (n ? nf.format(n) : '·') + '</td>'; }).join('') + '<td class="is-num tot">' + nf.format(f.total) + '</td></tr>'; }).join('') +
        '</tbody></table>' + (p.resto ? '<p class="xa-note">Y ' + nf.format(p.resto) + ' valores más con menos avisos. Filtra la tabla para verlos.</p>' : '') :
        '<p class="xa-note">Sin avisos en estos periodos con los filtros actuales.</p>';
    }

    /* ── tabla ── */
    function cellClass(c, r) {
      return c.t === 'num' ? 'is-num' : c.t === 'code' ? 'is-code' : c.t === 'long' ? 'is-long' : c.t === 'st' ? 'is-st ' + (r.activo ? 'st-on' : 'st-off') : '';
    }
    function draw() {
      compute();
      var html = '', MAXR = 3000, n = Math.min(list.length, MAXR);
      for (var i = 0; i < n; i++) {
        var r = list[i];
        html += '<tr><th class="rn" scope="row">' + (i + 1) + '</th>';
        for (var j = 0; j < COLS.length; j++) { var c = COLS[j], txt = c.d(r); html += '<td class="' + cellClass(c, r) + (j < 2 ? ' fz fz' + j : '') + '"' + (txt.length > 18 ? ' title="' + esc(txt) + '"' : '') + '>' + esc(txt) + '</td>'; }
        html += '</tr>';
      }
      body.innerHTML = html;
      $('#xanone').hidden = list.length > 0;
      var nf2 = nFilters();
      $('#xacount').innerHTML = (nf2 ? '<b>' + nf.format(list.length) + '</b> de ' + nf.format(ROWS.length) + ' avisos' : '<b>' + nf.format(ROWS.length) + '</b> avisos') + (list.length > MAXR ? ' · se muestran los ' + nf.format(MAXR) + ' primeros (el Excel lleva todos)' : '');
      $('#xaclear').hidden = !nf2;
      $('#xaxl').disabled = !list.length;
      $('#xaxlt').textContent = nf2 ? 'Descargar Excel (' + nf.format(list.length) + ')' : 'Descargar Excel';
      Array.prototype.forEach.call(view.querySelectorAll('thead th[data-k]'), function (th) {
        var k = th.getAttribute('data-k'), c = colOf(k), s = state.sort && state.sort.k === k ? state.sort.dir : 0, f = !!state.f[k];
        th.classList.toggle('is-f', f); th.classList.toggle('s-asc', s === 1); th.classList.toggle('s-desc', s === -1);
        if (s) th.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
        th.querySelector('.xh-s').setAttribute('aria-label', 'Ordenar por ' + c.l + (s === 1 ? ', ahora de menor a mayor' : s === -1 ? ', ahora de mayor a menor' : ''));
        var fb = th.querySelector('.xh-f'); if (fb) fb.setAttribute('aria-label', 'Filtrar ' + c.l + (f ? ' (' + state.f[k].length + ' seleccionados)' : ''));
      });
      chips();
      drawPanel();
    }
    function chips() {
      var html = Object.keys(state.f).map(function (k) {
        var c = colOf(k), vals = state.f[k], txt = vals.length <= 3 ? vals.join(', ') : vals.slice(0, 2).join(', ') + ' y ' + (vals.length - 2) + ' más';
        return '<span class="xs-chip"><b>' + esc(c.l) + ':</b> ' + esc(txt) + '<button type="button" data-unf="' + k + '" aria-label="Quitar el filtro de ' + esc(c.l) + '">×</button></span>';
      });
      if (state.perFilter) { var p = selected(periods()); html.unshift('<span class="xs-chip"><b>Periodo:</b> ' + esc(p.label) + ' · ' + (state.metric === 'nuevos' ? 'nuevos' : 'activos') + '<button type="button" data-unper aria-label="Quitar el filtro de periodo">×</button></span>'); }
      var el = $('#xachips'); el.innerHTML = html.join(''); el.hidden = !html.length;
    }

    /* ── autofiltro por columna (mismo comportamiento que «Estaciones») ── */
    function closePop(focus) {
      if (!pop) return;
      pop.remove(); pop = null;
      if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); if (focus) popBtn.focus(); }
      popCol = null; popBtn = null;
    }
    function openPop(btn) {
      var k = btn.getAttribute('data-filter'), c = colOf(k);
      if (popCol === k) { closePop(true); return; }
      closePop(false);
      popCol = k; popBtn = btn; btn.setAttribute('aria-expanded', 'true');
      var counts = {}, sortv = {};
      ROWS.forEach(function (r) { if (!pass(r, k)) return; keysOf(c, r).forEach(function (kk) { counts[kk] = (counts[kk] || 0) + 1; if (!(kk in sortv)) sortv[kk] = c.m || kk === EMPTY ? kk : c.s(r); }); });
      (state.f[k] || []).forEach(function (v) { if (!(v in counts)) { counts[v] = 0; sortv[v] = v; } });
      var vals = Object.keys(counts).sort(function (a, b) { if (a === EMPTY || b === EMPTY) return a === b ? 0 : a === EMPTY ? 1 : -1; return cmpVal(sortv[a], sortv[b]); });
      var sel = {}; vals.forEach(function (v) { sel[v] = !state.f[k] || state.f[k].indexOf(v) > -1; });
      var az = c.t === 'num' || k === 'inicio' || k === 'fin' ? ['De menor a mayor', 'De mayor a menor'] : ['De la A a la Z', 'De la Z a la A'];
      pop = document.createElement('div');
      pop.className = 'xf'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Filtro de ' + c.l);
      pop.innerHTML =
        '<div class="xf-h"><span>' + esc(c.l) + '</span><button type="button" class="xf-x" data-close aria-label="Cerrar">×</button></div>' +
        '<div class="xf-sort" role="group" aria-label="Ordenar"><button type="button" data-dir="1">' + az[0] + '</button><button type="button" data-dir="-1">' + az[1] + '</button></div>' +
        '<label class="search xf-q"><span class="sr">Buscar valores de ' + esc(c.l) + '</span><input type="search" placeholder="Buscar" autocomplete="off"></label>' +
        '<div class="xf-list" role="group" aria-label="Valores de ' + esc(c.l) + '"></div>' +
        '<p class="xf-msg" role="status" aria-live="polite"></p>' +
        (c.m ? '<p class="xf-msg xf-multi">Un aviso puede tener varios valores: pasa el filtro si tiene alguno de los elegidos.</p>' : '') +
        '<div class="xf-foot"><button type="button" class="btn" data-reset>Borrar filtro</button><button type="button" class="btn solid" data-ok>Aplicar</button></div>';
      wrap.appendChild(pop);
      var listEl = pop.querySelector('.xf-list'), qi = pop.querySelector('input'), ok = pop.querySelector('[data-ok]'), msg = pop.querySelector('.xf-msg');
      if (!state.f[k]) pop.querySelector('[data-reset]').disabled = true;
      function matches() { var t = norm(qi.value.trim()); return t ? vals.filter(function (v) { return norm(v).indexOf(t) > -1; }) : vals; }
      function chosen() { var b = qi.value.trim() ? matches() : vals; return b.filter(function (v) { return sel[v]; }); }
      function paintList() {
        var m = matches(), all = m.length && m.every(function (v) { return sel[v]; }), some = m.some(function (v) { return sel[v]; }), MAX = 400;
        listEl.innerHTML = (m.length ? '<label class="xf-all"><input type="checkbox" data-all' + (all ? ' checked' : '') + '><span>' + (qi.value.trim() ? '(Seleccionar todos los resultados)' : '(Seleccionar todo)') + '</span></label>' : '') +
          m.slice(0, MAX).map(function (v) { return '<label><input type="checkbox" data-i="' + vals.indexOf(v) + '"' + (sel[v] ? ' checked' : '') + '><span class="xf-v">' + esc(v) + '</span><span class="xf-n">' + nf.format(counts[v]) + '</span></label>'; }).join('');
        var allBox = listEl.querySelector('[data-all]'); if (allBox) allBox.indeterminate = !all && some;
        msg.textContent = !m.length ? 'Ningún valor coincide.' : m.length > MAX ? 'Se muestran ' + MAX + ' de ' + nf.format(m.length) + ' valores: escribe para acotar.' : '';
        ok.disabled = !chosen().length;
      }
      listEl.addEventListener('change', function (e) {
        var t = e.target;
        if (t.hasAttribute('data-all')) matches().forEach(function (v) { sel[v] = t.checked; }); else sel[vals[+t.getAttribute('data-i')]] = t.checked;
        paintList();
      });
      qi.addEventListener('input', function () { if (qi.value.trim()) matches().forEach(function (v) { sel[v] = true; }); paintList(); });
      qi.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); ok.click(); } });
      pop.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-close')) { closePop(true); return; }
        if (t.hasAttribute('data-dir')) { state.sort = { k: k, dir: +t.getAttribute('data-dir') }; closePop(true); draw(); return; }
        if (t.hasAttribute('data-reset')) { delete state.f[k]; closePop(true); draw(); return; }
        if (t.hasAttribute('data-ok')) { var ch = chosen(); if (ch.length === vals.length && !qi.value.trim()) delete state.f[k]; else state.f[k] = ch; closePop(true); draw(); }
      });
      pop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); closePop(true); return; }
        if (e.key === 'Tab') {
          var f = Array.prototype.filter.call(pop.querySelectorAll('button,input'), function (x) { return !x.disabled; });
          var a = root.activeElement, first = f[0], last = f[f.length - 1];
          if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
        }
      });
      paintList(); place(); qi.focus();
    }
    function place() {
      if (!pop || !popBtn) return;
      if (window.matchMedia('(max-width:640px)').matches) { pop.classList.add('sheet'); pop.style.left = ''; pop.style.top = ''; return; }
      pop.classList.remove('sheet');
      var wr = wrap.getBoundingClientRect(), br = popBtn.getBoundingClientRect(), pw = pop.offsetWidth;
      pop.style.left = Math.max(0, Math.min(Math.max(br.right - pw, wr.left), wr.right - pw) - wr.left) + 'px';
      pop.style.top = (br.bottom - wr.top + 6) + 'px';
    }

    /* ── eventos ── */
    view.addEventListener('click', function (e) {
      var g = e.target.closest('[data-gran]'), m = e.target.closest('[data-metric]'), b = e.target.closest('[data-per]');
      if (g) { state.gran = g.getAttribute('data-gran'); state.sel = null; draw(); return; }
      if (m) { state.metric = m.getAttribute('data-metric'); draw(); return; }
      if (b) { state.sel = b.getAttribute('data-per'); draw(); var nb = view.querySelector('[data-per="' + state.sel + '"]'); if (nb) nb.focus(); return; }
      if (e.target.closest('#xatotable')) { state.perFilter = !state.perFilter; draw(); if (state.perFilter) grid.scrollIntoView({ block: 'nearest' }); return; }
      if (e.target.closest('[data-unper]')) { state.perFilter = false; draw(); q.focus(); }
    });
    $('#xadim').addEventListener('change', function (e) { state.dim = e.target.value; drawPanel(); });
    q.addEventListener('input', function () { state.q = q.value; draw(); });
    $('#xaclear').addEventListener('click', function () { state.q = ''; state.f = {}; state.perFilter = false; q.value = ''; draw(); q.focus(); });
    $('#xaxl').addEventListener('click', function () { exportXlsx(list, I, COLS); });
    $('#xachips').addEventListener('click', function (e) { var x = e.target.closest('[data-unf]'); if (!x) return; delete state.f[x.getAttribute('data-unf')]; draw(); q.focus(); });
    view.querySelector('thead').addEventListener('click', function (e) {
      var s = e.target.closest('[data-sort]'), f = e.target.closest('[data-filter]');
      if (f) { openPop(f); return; }
      if (s) { var k = s.getAttribute('data-sort'), cur = state.sort && state.sort.k === k ? state.sort.dir : 0; state.sort = cur === 0 ? { k: k, dir: 1 } : cur === 1 ? { k: k, dir: -1 } : null; draw(); }
    });
    function outside(e) { if (!pop) return; var p = e.composedPath ? e.composedPath() : []; if (p.indexOf(pop) > -1 || p.indexOf(popBtn) > -1) return; closePop(false); }
    function onKey(e) { if (e.key === 'Escape' && pop) closePop(true); }
    function onScroll() { if (!pop || pop.classList.contains('sheet')) return; var g = grid.getBoundingClientRect(), b = popBtn.getBoundingClientRect(); if (b.right < g.left + 52 || b.left > g.right) closePop(false); else place(); }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    grid.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', place);

    draw();
    return {
      destroy: function () {
        if (!alive) return; alive = false; closePop(false);
        document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', place);
      }
    };
  }

  /* ══ Excel: misma estructura que «Estaciones» (hoja de datos + hoja «Fuente») ══ */
  function xml(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function cs(ref, v, st) { return '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'; }
  function cn(ref, v) { return '<c r="' + ref + '"><v>' + v + '</v></c>'; }
  // Libro genérico: hoja de datos (cabecera fija, autofiltro) + hoja «Fuente». XC: columnas con l, w y num(r) o d(r).
  function book(sheet, XC, list, lines) {
    var n = list.length + 1, last = colL(XC.length - 1);
    var rows = '<row r="1">' + XC.map(function (c, i) { return cs(colL(i) + '1', c.l, 1); }).join('') + '</row>';
    list.forEach(function (r, ri) {
      var rn = ri + 2;
      rows += '<row r="' + rn + '">' + XC.map(function (c, i) { var ref = colL(i) + rn; if (c.num) { var v = c.num(r); return v == null ? '' : cn(ref, v); } var t = c.d(r); return t ? cs(ref, t, 0) : ''; }).join('') + '</row>';
    });
    var s1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:' + last + n + '"/>' +
      '<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" xSplit="2" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + XC.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(8, Math.round(c.w / 7)) + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + rows + '</sheetData><autoFilter ref="A1:' + last + n + '"/></worksheet>';
    var s2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="100" customWidth="1"/></cols><sheetData>' +
      lines.map(function (l, i) { return '<row r="' + (i + 1) + '">' + cs('A' + (i + 1), l[0], 1) + cs('B' + (i + 1), l[1], 0) + '</row>'; }).join('') + '</sheetData></worksheet>';
    return pkg(sheet, last, n, s1, s2);
  }
  function filtros(COLS, st) {
    var f = Object.keys(st.f).map(function (k) { var c = COLS.filter(function (x) { return x.k === k; })[0]; return c.l + ': ' + st.f[k].join(', '); });
    if (st.q.trim()) f.unshift('Búsqueda: «' + st.q.trim() + '»');
    return f.length ? f.join(' · ') : 'Ninguno';
  }
  function files(list, I, COLS) {
    var XC = COLS.map(function (c) { return c.k === 'duracion' ? { k: 'horas', l: 'Duración (horas)', w: 120, num: function (r) { return r.activo ? null : Math.round(r.horas * 100) / 100; } } : c.k === 'versiones' ? { k: c.k, l: c.l, w: c.w, num: function (r) { return r.versiones; } } : c; });
    var lines = [['Fuente', I.fuente.label], ['Conjunto de datos', I.fuente.catalogo], ['Feed', I.fuente.url], ['Licencia', I.fuente.licence],
      ['Elaboración propia', 'Registro cada 5 minutos, fin, tipo, causa y territorio: tools/avisos/ (borjamora.es)'], ['Datos cerrados hasta', I.seguimiento.hasta || ''],
      ['No aditivo', 'Un aviso de línea cuenta en cada municipio, provincia y comunidad de la línea'], ['Descargado el', new Date().toLocaleString('es-ES')],
      ['Filas exportadas', list.length + ' de ' + I.filas.length], ['Filtros aplicados', filtros(COLS, state)]];
    return book('Avisos', XC, list, lines);
  }
  function pkg(sheet, last, n, s1, s2) {
    return [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + sheet + '" sheetId="1" r:id="rId1"/><sheet name="Fuente" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">' + sheet + '!$A$1:$' + last + '$' + n + '</definedName></definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6E5E0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF87867E"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', s1], ['xl/worksheets/sheet2.xml', s2]
    ];
  }
  function exportXlsx(list, I, COLS) {
    if (!list.length || !window.MEEstaciones) return;
    var blob = window.MEEstaciones._zip(files(list, I, COLS));
    var name = 'avisos-renfe' + (list.length !== I.filas.length ? '-filtrados' : '') + '-' + new Date().toISOString().slice(0, 10) + '.xlsx';
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  return { mount: mount, _files: files, _book: book, _filtros: filtros };
})();
