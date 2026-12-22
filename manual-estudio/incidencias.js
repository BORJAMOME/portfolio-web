/* ═══════════════════════════════════════════════
   manual-estudio/incidencias.js: página «Incidencias» del Manual de ferrocarriles (#/estudio/incidencias)
   ─────────────────────────────────────────────────
   Une dos registros del tiempo real de Renfe que cubren servicios distintos y por eso NO se suman:
   · avisos de Cercanías y Rodalies (visor-ferroviario/capas/avisos/indice.json, tools/avisos/), un aviso por fila;
   · cancelaciones y retrasos de Alta Velocidad, Larga y Media Distancia (capas/retrasos/indice.json, tools/rutas/), una ruta por fila.
   El periodo y el territorio son comunes: mandan en los dos bloques, en sus gráficos (mismo eje) y en las dos tablas del
   detalle. La búsqueda, los demás filtros de columna y el orden son de cada tabla, y sus cuentas los siguen.
   · window.MEIncidencias.mount(view, { root, avisos, trenes, tab, onTab, retry }) → { destroy }. root = ShadowRoot del manual;
     avisos y trenes = los índices (null si no se han podido cargar: la otra mitad funciona igual).
   · Cálculos en avisos-calc.js y retrasos-calc.js (probados con node --test); aquí solo se combinan y se pintan.
   · CSP estricta: sin estilos en línea; alturas y anchos por CSSOM. Excel con el zip de window.MEEstaciones._zip.
   ═══════════════════════════════════════════════ */
window.MEIncidencias = (function () {
  'use strict';
  var CA = window.MEAvisosCalc, CR = window.MERetrasosCalc, F = CR.F;
  var EMPTY = '(Vacías)', RN_W = 52, MAXR = 3000, MAXP = { dia: 31, semana: 26, mes: 24, anio: 50 };
  var POR = { dia: 'por día', semana: 'por semana', mes: 'por mes', anio: 'por año' };
  // Los avisos nombran las provincias como el INE (con el nombre doble) y las rutas, con el corto. Un filtro común necesita uno solo.
  var PROV = { 'Araba/Álava': 'Álava', 'Castellón/Castelló': 'Castellón', 'Valencia/Valéncia': 'Valencia', 'Alicante/Alacant': 'Alicante' };
  var nf = new Intl.NumberFormat('es-ES'), nf1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
  var pf = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }), pf0 = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  var dtf = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  var df = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' });
  // Estado del módulo: se conserva mientras dure la sesión de la página. terr = filtros de provincia y comunidad, comunes a las dos tablas.
  var state = {
    gran: 'semana', sel: null, todo: false, terr: {}, tab: 'avisos', dim: 'tipo', pivot: true,
    av: { q: '', f: {}, sort: { k: 'inicio', dir: -1 }, metric: 'nuevos' },
    rt: { q: '', f: {}, sort: { k: 'prog', dir: -1 }, metric: 'ret5' }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function pct(x) { return x == null ? '' : pf.format(x); }
  function fdia(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
  function plural(n, uno, varios) { return nf.format(n) + ' ' + (n === 1 ? uno : varios); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function dur(h) {
    if (h == null) return '';
    if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min';
    if (h < 48) { var t = Math.round(h * 60), mm = t % 60; return Math.floor(t / 60) + ' h' + (mm ? ' ' + mm + ' min' : ''); }
    return nf1.format(h / 24) + ' días';
  }
  function durCorta(h) { return h < 1 || h >= 48 ? dur(h) : nf1.format(h) + ' h'; }
  function cmpVal(a, b) {
    var ea = a === '' || a == null, eb = b === '' || b == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    return typeof a === 'number' && typeof b === 'number' ? a - b : coll.compare(String(a), String(b));
  }
  function keysOf(c, r) { var v = c.v(r); if (Array.isArray(v)) return v.length ? v : [EMPTY]; return v === '' || v == null ? [EMPTY] : [String(v)]; }
  function common(k) { return k === 'provincias' || k === 'comunidades'; }

  /* ══ columnas ══ v = valor(es) para filtrar; d = texto; s = valor para ordenar; x = número para el Excel; t = tipo de celda; m = multivalor */
  function complete(c) {
    if (c.m) { c.v = function (r) { return r[c.k]; }; c.d = function (r) { return r[c.k].join(', '); }; }
    if (!c.v) c.v = function (r) { return r[c.k]; };
    if (!c.d) c.d = function (r) { var x = c.v(r); return x == null ? '' : String(x); };
    if (!c.s) c.s = c.d;
    return c;
  }
  function colsAvisos(I) {
    var T = I.tipos, K = I.causas;
    return [
      { k: 'inicio', l: 'Inicio', w: 176, t: 'code', num: 1, v: function (r) { return df.format(r.ini); }, d: function (r) { return dtf.format(r.ini); }, s: function (r) { return r.ini; }, tip: 'Publicación de Renfe si es anterior a la primera captura; si no, la primera captura. El filtro agrupa por día.' },
      { k: 'tipo', l: 'Tipo', w: 230, v: function (r) { return T[r.tipo] || r.tipo; }, tip: 'Clasificación propia por reglas a partir del texto del aviso (el feed no trae tipo ni causa).' },
      { k: 'estado', l: 'Estado', w: 116, t: 'st', v: function (r) { return r.activo ? 'Activo' : 'Terminado'; } },
      { k: 'causa', l: 'Causa', w: 220, v: function (r) { return r.causa ? K[r.causa] || r.causa : ''; }, tip: 'Solo cuando el texto la dice. Vacía no significa «sin causa», sino que el aviso no la explica.' },
      { k: 'fin', l: 'Última captura', w: 176, t: 'code', num: 1, v: function (r) { return r.activo ? '' : df.format(r.finMs); }, d: function (r) { return r.activo ? '' : dtf.format(r.finMs); }, s: function (r) { return r.finMs; }, tip: 'Última vez que el aviso estaba en el feed. El fin real está entre esta hora y la captura siguiente (5 min en la captura continua).' },
      { k: 'duracion', l: 'Duración', w: 124, t: 'num', v: function (r) { return r.activo ? '' : dur(r.horas); }, s: function (r) { return r.activo ? null : r.horas; }, xl: 'Duración (horas)', x: function (r) { return r.activo ? null : Math.round(r.horas * 100) / 100; }, nofilter: true, tip: 'Del inicio a la última captura. Vacía si sigue activo.' },
      { k: 'servicio', l: 'Servicio', w: 128, m: 1 },
      { k: 'nucleos', l: 'Núcleo', w: 190, m: 1 },
      { k: 'lineas', l: 'Líneas', w: 230, m: 1 },
      { k: 'ambito', l: 'Ámbito', w: 132, tip: 'Estación, Línea (algunas líneas de un núcleo), Núcleo (todas sus líneas) o Varios núcleos.' },
      { k: 'estaciones', l: 'Estaciones citadas', w: 230, m: 1, tip: 'Estaciones que el aviso cita expresamente. Los avisos de línea afectan además a todas las estaciones de la línea (columnas de territorio).' },
      { k: 'municipios', l: 'Municipios', w: 250, m: 1, tip: 'Municipios del INE de las estaciones afectadas: las citadas y, en los avisos de línea, todas las de la línea.' },
      { k: 'provincias', l: 'Provincias', w: 190, m: 1 },
      { k: 'comunidades', l: 'Comunidades', w: 210, m: 1 },
      { k: 'texto', l: 'Texto del aviso', w: 520, t: 'long', nofilter: true },
      { k: 'versiones', l: 'Versiones', w: 112, t: 'num', s: function (r) { return r.versiones; }, x: function (r) { return r.versiones; }, tip: 'Veces que Renfe ha cambiado el texto del aviso.' },
      { k: 'precision', l: 'Precisión', w: 120, v: function (r) { return r.precision === 'semanal' ? 'Semanal' : 'Continua'; }, tip: 'Continua: captura cada 5 minutos. Semanal: aviso del histórico anterior (una consulta por semana), con fechas aproximadas.' },
      { k: 'id', l: 'ID de Renfe', w: 160, t: 'code' }
    ].map(complete);
  }
  function num(k, l, w, tip) { var g = function (r) { return r.v[F[k]]; }; return { k: k, l: l, w: w, t: 'num', nofilter: true, tip: tip, v: g, s: g, x: g, d: function (r) { return nf.format(g(r)); } }; }
  function rate(k, l, tip) { var g = function (r) { return r.t[k]; }; return { k: 'p' + k, l: l, w: 120, t: 'num', nofilter: true, tip: tip, v: g, s: g, d: function (r) { return pct(g(r)); }, x: function (r) { return g(r) == null ? null : Math.round(g(r) * 10000) / 10000; } }; }
  function colsTrenes() {
    var dias = function (r) { return r.dias; };
    return [
      { k: 'servicio', l: 'Servicio', w: 140 }, { k: 'origen', l: 'Origen', w: 210 }, { k: 'destino', l: 'Destino', w: 210 }, { k: 'familia', l: 'Familia', w: 190 },
      { k: 'corredores', l: 'Corredor', w: 170, m: 1, tip: 'Eje de la red de Adif por el que circula la ruta (puede ser más de uno).' },
      { k: 'regimen', l: 'Régimen', w: 250, tip: 'Servicio público por contrato con el Estado o una comunidad (OSP) o comercial.' }, { k: 'ambito', l: 'Ámbito', w: 150 },
      { k: 'provincias', l: 'Provincias', w: 230, m: 1, tip: 'Provincias de todas las estaciones de la ruta.' }, { k: 'comunidades', l: 'Comunidades', w: 230, m: 1 },
      { k: 'dias', l: 'Días válidos', w: 110, t: 'num', nofilter: true, s: dias, x: dias },
      num('prog', 'Programados', 120, 'Trenes de la ruta en el horario oficial (GTFS) los días válidos.'),
      num('vistos', 'Vistos', 100, 'Trenes que aparecen en circulación en el tiempo real.'),
      rate('visto', '% visto', 'Vistos / programados. El feed solo informa de una parte de los trenes: lo no visto NO es una cancelación.'),
      num('canc', 'Cancelados', 110, 'Marcados como cancelados y nunca vistos en circulación después de su salida.'),
      rate('canc', '% cancelados', 'Cancelados / (vistos + cancelados): sobre los trenes con dato.'),
      num('contra', 'Contradictorios', 130, 'Marcados como cancelados y vistos circulando: cuentan como vistos.'),
      num('ret5', 'Retraso ≥ 5', 110, 'Vistos cuyo último retraso informado es de 5 minutos o más.'), rate('ret5', '% ≥ 5 min', 'Sobre los vistos.'),
      num('ret15', 'Retraso ≥ 15', 120, 'Vistos cuyo último retraso informado es de 15 minutos o más.'), rate('ret15', '% ≥ 15 min', 'Sobre los vistos.'),
      num('sup', 'Fuera por corte', 130, 'Trenes que cruzan un corte vigente de la red: no cuentan como programados.'),
      num('doc', 'Corte documentado', 150, 'Programados que cruzan un corte documentado sin efecto en la oferta.'),
      { k: 'id', l: 'ID de ruta', w: 230, t: 'code' }
    ].map(complete);
  }

  var ICON = {
    lupa: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    baja: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    orden: '<svg class="xh-ar" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 9 6.5H3z"/><path d="M6 9.5 3 5.5h6z" class="dn"/></svg>',
    filtro: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg>'
  };
  var DIMS = [['tipo', 'Tipo'], ['causa', 'Causa'], ['nucleos', 'Núcleo'], ['lineas', 'Línea'], ['ambito', 'Ámbito'], ['provincias', 'Provincia'], ['comunidades', 'Comunidad'], ['municipios', 'Municipio'], ['servicio', 'Servicio']];

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var root = opts.root, IA = opts.avisos, IR = opts.trenes, alive = true;
    var segA = IA && IA.seguimiento || {}, segR = IR && IR.seguimiento || {}, hayR = !!(IR && segR.validos);
    if (opts.tab === 'avisos' || opts.tab === 'trenes') state.tab = opts.tab;

    /* ── datos ── */
    var D = IA ? CA.decode(IA) : { rows: [], corte: 0 }, sheets = {};
    D.rows.forEach(function (r) { r.provincias = r.provincias.map(function (p) { return PROV[p] || p; }); });
    if (IA) sheets.av = { id: 'av', st: state.av, rows: D.rows, cols: colsAvisos(IA), uno: 'aviso', varios: 'avisos', ph: 'Buscar estación, línea, municipio, texto…', tabla: 'Tabla de avisos', multi: 'Un aviso puede tener varios valores: pasa el filtro si tiene alguno de los elegidos.' };
    if (hayR) sheets.rt = { id: 'rt', st: state.rt, rows: IR.rutas.map(function (r, i) { return Object.assign({ _i: i }, r); }), cols: colsTrenes(), uno: 'ruta', varios: 'rutas', ph: 'Buscar ruta, estación, provincia…', tabla: 'Tabla de rutas', multi: 'Una ruta puede tener varios valores: pasa el filtro si tiene alguno de los elegidos.' };
    each(Object.keys(sheets), function (k) {
      var S = sheets[k], txt = S.cols.filter(function (c) { return S.id === 'av' || c.t !== 'num'; });
      S.rows.forEach(function (r) { r._s = norm(txt.map(function (c) { return c.d(r); }).join(' ')); });
    });
    function colOf(S, k) { return S.cols.filter(function (c) { return c.k === k; })[0] || null; }

    var minDia = function (a, b) { return !a ? b : !b ? a : a < b ? a : b; };
    var desdeA = D.rows.length ? CA.dayOf(Math.min.apply(null, D.rows.map(function (r) { return Date.parse(r.desde); }))) : segA.desde;
    var iniA = D.rows.length ? CA.dayOf(Math.min.apply(null, D.rows.map(function (r) { return r.ini; }))) : desdeA;
    var hoy = CA.dayOf(Date.now()), hasta = [segA.hasta, segR.hasta].filter(Boolean).sort().pop() || hoy, desde = minDia(desdeA, segR.desde) || hasta;
    var continua = D.rows.filter(function (r) { return r.precision !== 'semanal'; }).map(function (r) { return r.desde; }).sort()[0];
    var antes = D.rows.filter(function (r) { return CA.dayOf(r.ini) < desdeA; }).length;

    /* ── periodo común: el eje es el mismo en los dos gráficos ── */
    function periods() { return CA.periodos(state.gran, state.gran === 'anio' ? minDia(iniA, desde) : desde, hasta).slice(-MAXP[state.gran]); }
    function selected(ps) { return ps.filter(function (p) { return p.k === state.sel; })[0] || ps[ps.length - 1]; }
    function enCurso(p) { return p.next > CA.addDays(hasta, 1); }

    /* ── filtros: los de territorio son comunes; el resto, de cada tabla ── */
    function filtersOf(S) { return Object.assign({}, state.terr, S.st.f); }
    function setFilter(S, k, vals) { var o = common(k) ? state.terr : S.st.f; if (vals) o[k] = vals; else delete o[k]; }
    function pass(S, r, except) {
      if (S.st.q.trim()) { var ws = norm(S.st.q).trim().split(/\s+/); for (var i = 0; i < ws.length; i++) if (r._s.indexOf(ws[i]) < 0) return false; }
      var fs = filtersOf(S);
      for (var k in fs) if (k !== except && !keysOf(colOf(S, k), r).some(function (x) { return fs[k].indexOf(x) > -1; })) return false;
      return true;
    }
    function nFilters(S) { return Object.keys(filtersOf(S)).length + (S.st.q.trim() ? 1 : 0); }
    function modo() { return state.av.metric === 'nuevos' || state.av.metric === 'mediana' ? 'nuevos' : 'activos'; }

    /* ── HTML ── */
    var terr = { comunidades: {}, provincias: {} };
    each(Object.keys(sheets), function (s) { sheets[s].rows.forEach(function (r) { each(['comunidades', 'provincias'], function (k) { r[k].forEach(function (v) { terr[k][v] = 1; }); }); }); });
    delete terr.provincias['Fuera de España'];   // ya está entre las comunidades
    function options(k, l) { return '<optgroup label="' + l + '">' + Object.keys(terr[k]).sort(coll.compare).map(function (v) { return '<option value="' + esc(k + '|' + v) + '">' + esc(v) + '</option>'; }).join('') + '</optgroup>'; }
    function falta(que) { return '<div class="in-empty" role="status"><p>No se han podido cargar ' + que + '. El resto de la página funciona igual.</p><button class="btn" type="button" data-retry>Reintentar</button></div>'; }
    function sinDias() { return '<div class="in-empty" role="status"><p><b>Todavía no hay ningún día válido.</b> La captura del tiempo real empezó el ' + esc(fdia(segR.desde) || '—') + ' y ' + plural(Object.keys(IR.dias || {}).length, 'día cerrado no llega', 'días cerrados no llegan') + ' al mínimo (≥ 90 % de las capturas cada 5 minutos entre las 04:00 y las 24:00 y ningún hueco de más de 30 minutos). Se llenará sola con el primer día completo.</p></div>'; }
    function block(id, title, lead, alt) {
      return '<section class="in-blk" id="in-' + id + '" aria-labelledby="in-' + id + '-t"><div class="in-blk-h"><div><h2 id="in-' + id + '-t">' + title + '</h2><p class="in-lead">' + lead + '</p></div>' +
        (alt ? '' : '<button type="button" class="btn" data-go="' + (id === 'av' ? 'avisos' : 'trenes') + '" data-fk="go-' + id + '"></button>') + '</div>' +
        (alt || '<p class="in-cob"></p><div class="in-blk-g"><div class="in-kpis" role="group" aria-label="Medida del gráfico"></div><div class="in-chart"><h3 id="in-' + id + '-c"></h3><div class="in-bars" role="radiogroup" aria-labelledby="in-' + id + '-c"></div></div></div>') + '</section>';
    }
    function sheetHtml(S) {
      return '<div class="xs-bar">' +
        '<label class="search">' + ICON.lupa + '<span class="sr">Buscar en todas las columnas de ' + S.varios + '</span><input class="in-q" type="search" placeholder="' + S.ph + '" autocomplete="off"></label>' +
        '<p class="xs-count" role="status" aria-live="polite"></p>' +
        '<button class="btn in-clear" type="button">Quitar filtros</button>' +
        '<button class="btn solid in-xl" type="button">' + ICON.baja + '<span>Descargar Excel</span></button></div>' +
        '<div class="xs-chips" role="group" aria-label="Filtros activos"></div>' +
        '<div class="xs-grid" role="region" aria-label="' + S.tabla + '" tabindex="0"><table class="xt"><caption class="sr">' + S.tabla + '. Cada cabecera tiene un botón para ordenar y, las que se pueden filtrar, otro para filtrar.</caption>' +
        '<colgroup><col class="xc-rn">' + S.cols.map(function (c) { return '<col data-cw="' + c.w + '">'; }).join('') + '</colgroup>' +
        '<thead><tr><th class="rn" scope="col"><span class="sr">Fila</span></th>' + S.cols.map(function (c, i) {
          return '<th scope="col" data-k="' + c.k + '" class="' + (c.t === 'num' ? 'is-num ' : '') + (i < 2 ? 'fz fz' + i : '') + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><div class="xh">' +
            '<button type="button" class="xh-s" data-sort="' + c.k + '"><span>' + esc(c.l) + '</span>' + ICON.orden + '</button>' +
            (c.nofilter ? '' : '<button type="button" class="xh-f" data-filter="' + c.k + '" aria-haspopup="dialog" aria-expanded="false">' + ICON.filtro + '</button>') + '</div></th>';
        }).join('') + '</tr></thead><tbody></tbody></table><p class="xs-none" hidden>Nada coincide con el periodo, la búsqueda y los filtros.</p></div>';
    }
    var fuente = function (I) { return '<a href="' + esc(I.fuente.catalogo) + '" target="_blank" rel="noopener">' + esc(I.fuente.label) + ' ↗</a> · ' + esc(I.fuente.licence); };

    view.innerHTML =
      '<div class="xs in">' +
      '<div class="modehead"><div class="eyebrow">Tiempo real de Renfe</div><h1 class="th-title">Incidencias</h1>' +
      '<p class="th-sub">Qué falla en los trenes de Renfe, cuándo y dónde: los avisos de Cercanías y Rodalies y las cancelaciones y retrasos de Alta Velocidad, Larga y Media Distancia, con el mismo periodo y el mismo territorio.</p>' +
      '<p class="in-scope"><b>Son servicios distintos y no se suman.</b> Renfe no publica en datos abiertos avisos de Alta Velocidad, Larga ni Media Distancia, y aquí la puntualidad solo se mide en esos trenes. Datos cerrados hasta el <b>' + esc(fdia(hasta)) + '</b>.</p></div>' +

      '<div class="in-ctl" role="group" aria-label="Periodo y territorio de toda la página">' +
      '<div class="in-per"><p class="in-per-l" id="inper" role="status" aria-live="polite"></p><p class="in-note">Pulsa una barra para cambiar de periodo.</p></div>' +
      '<div class="in-seg" role="group" aria-label="Agrupar por">' + Object.keys(CA.GRAN).map(function (g) { return '<button type="button" data-gran="' + g + '">' + CA.GRAN[g] + '</button>'; }).join('') + '</div>' +
      '<label class="in-sel"><span>Territorio</span><select id="interr"><option value="">Todo</option><option value="*" hidden disabled>Varios</option>' + options('comunidades', 'Comunidades') + options('provincias', 'Provincias') + '</select></label></div>' +

      block('av', 'Cercanías y Rodalies: avisos', 'Lo que Renfe comunica al viajero: obras, averías, ascensores, huelgas, trenes suprimidos…', IA ? '' : falta('los avisos')) +
      block('rt', 'Alta Velocidad, Larga y Media Distancia: trenes', 'Lo que se ve en circulación. Un tren no visto <b>no</b> es un tren cancelado: Renfe solo informa de una parte.', !IR ? falta('las cancelaciones y los retrasos') : hayR ? '' : sinDias()) +
      '<ul class="in-legend"><li><span class="in-key"></span>Todos los días con captura completa</li><li><span class="in-key part"></span>Faltan días: en los avisos la cifra es un mínimo; en los trenes, sale de menos días</li><li><b>s. d.</b> Sin datos</li></ul>' +

      '<section class="in-det" id="indet" aria-labelledby="indet-t"><div class="in-det-h"><h2 id="indet-t">Detalle</h2>' +
      '<div class="in-seg" role="group" aria-label="Fechas de las tablas"><button type="button" data-todo="0"></button><button type="button" data-todo="1">Todas las fechas</button></div></div>' +
      '<div class="in-tabs" role="tablist" aria-label="Tablas de detalle">' + [['avisos', 'Avisos de Cercanías'], ['trenes', 'Trenes por ruta']].map(function (t) {
        return '<button type="button" role="tab" id="intab-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="inpan-' + t[0] + '">' + t[1] + ' <span class="in-n"></span></button>';
      }).join('') + '</div>' +
      '<div role="tabpanel" id="inpan-avisos" aria-labelledby="intab-avisos" class="xa">' + (IA ?
        '<p class="in-what"></p>' + sheetHtml(sheets.av) +
        '<details class="in-piv"><summary>Desglose de los avisos en el tiempo</summary><label class="in-sel"><span>Contar por</span><select id="indim">' + DIMS.map(function (d) { return '<option value="' + d[0] + '">' + d[1] + '</option>'; }).join('') + '</select></label>' +
        '<div class="in-piv-g" id="inpiv" role="region" aria-label="Avisos por dimensión y periodo" tabindex="0"></div>' +
        '<p class="in-note">Un aviso cuenta en cada valor que toca (una línea que cruza dos provincias cuenta en las dos), así que la suma de las filas puede superar el total.</p></details>' : falta('los avisos')) + '</div>' +
      '<div role="tabpanel" id="inpan-trenes" aria-labelledby="intab-trenes" class="xr">' + (hayR ? '<p class="in-what"></p>' + sheetHtml(sheets.rt) : IR ? sinDias() : falta('las cancelaciones y los retrasos')) + '</div></section>' +

      '<details class="in-met"><summary>Fuentes y cómo leer las cifras</summary>' +
      '<h3>Territorio</h3><p>El filtro de territorio deja los avisos que afectan a esa comunidad o provincia (las estaciones citadas o, si el aviso es de una línea, todas las de la línea) y las rutas de tren con alguna estación en ella.</p>' +
      (IA ? '<h3>Avisos de Cercanías y Rodalies</h3><p>Fuente: ' + fuente(IA) + '. El feed solo trae los avisos activos, sin fecha de fin, causa ni gravedad: el registro, las fechas de fin, el tipo, la causa y el territorio son elaboración propia (tools/avisos/), con los municipios del INE de las estaciones del GTFS de Cercanías.</p>' +
        '<p>«Nuevos» son los que empiezan en el periodo; «activos», los vivos en algún momento, así que uno largo cuenta en varios periodos.' + (continua ? ' La captura continua empezó el ' + esc(df.format(Date.parse(continua))) + '; antes solo hay una consulta semanal y esos avisos llevan precisión «Semanal».' : '') + (antes ? ' ' + plural(antes, 'aviso se publicó antes de empezar el seguimiento: cuenta como nuevo', 'avisos se publicaron antes de empezar el seguimiento: cuentan como nuevos') + ' en su fecha de publicación.' : '') + '</p>' : '') +
      (IR ? '<h3>Trenes de Alta Velocidad, Larga y Media Distancia</h3><p>Fuente: ' + fuente(IR) + '. Programados con el GTFS estático de cada día; vistos, cancelados y retrasos con capturas cada 5 minutos (tools/rutas/retrasos.mjs)' + (segR.desde ? ', desde el ' + esc(fdia(segR.desde)) : '') + '. Servicio, corredor, régimen y territorio: tabla de rutas del visor ferroviario.</p>' +
        '<p>No salen iryo ni OUIGO, y Renfe omite muchos de sus propios trenes. Los porcentajes de retraso son sobre los trenes vistos y usan el último retraso informado, que no siempre es el de llegada; el de cancelados, sobre los vistos más los cancelados. Solo suman los días con captura válida.</p>' : '') +
      '</details></div>';

    var $ = function (s) { return view.querySelector(s); }, wrap = $('.xs');
    each(Object.keys(sheets), function (k) {
      var S = sheets[k], el = S.el = $(k === 'av' ? '#inpan-avisos' : '#inpan-trenes');
      S.grid = el.querySelector('.xs-grid'); S.q = el.querySelector('.in-q'); S.q.value = S.st.q;
      each(el.querySelectorAll('col[data-cw]'), function (c) { c.style.width = c.getAttribute('data-cw') + 'px'; });
      el.querySelector('col.xc-rn').style.width = RN_W + 'px';
      el.querySelector('.xt').style.width = S.cols.reduce(function (t, c) { return t + c.w; }, RN_W) + 'px';
    });
    if (IA) { $('#indim').value = state.dim; $('.in-piv').open = state.pivot; }

    /* ── pintado ── */
    function draw() {
      var fk = root.activeElement && root.activeElement.getAttribute && root.activeElement.getAttribute('data-fk');
      var ps = periods(), sel = selected(ps);
      $('#inper').innerHTML = esc(sel.label) + (enCurso(sel) ? ' <span>(en curso)</span>' : '');
      each(view.querySelectorAll('[data-gran]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-gran') === state.gran)); });
      each(view.querySelectorAll('[data-todo]'), function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-todo') === '1') === state.todo)); });
      $('[data-todo="0"]').textContent = sel.label.split(' · ')[0];
      drawTerr();
      if (sheets.av) drawAvisos(ps, sel);
      if (sheets.rt) drawTrenes(ps, sel);
      drawTabs();
      if (fk) { var again = view.querySelector('[data-fk="' + fk + '"]'); if (again && again !== root.activeElement) again.focus({ preventScroll: true }); }
    }
    function drawTerr() {
      var ks = Object.keys(state.terr), v = !ks.length ? '' : ks.length === 1 && state.terr[ks[0]].length === 1 ? ks[0] + '|' + state.terr[ks[0]][0] : '*', s = $('#interr');
      s.value = v; if (s.selectedIndex < 0) s.value = '*';
      s.closest('.in-sel').classList.toggle('on', !!v);
    }
    function drawTabs() {
      each(view.querySelectorAll('[data-tab]'), function (b) {
        var on = b.getAttribute('data-tab') === state.tab, S = sheets[b.getAttribute('data-tab') === 'avisos' ? 'av' : 'rt'];
        b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
        b.querySelector('.in-n').textContent = S ? nf.format(S.list.length) : '';
        $('#inpan-' + b.getAttribute('data-tab')).hidden = !on;
      });
      var A = sheets[state.tab === 'avisos' ? 'av' : 'rt']; if (A) drawSheet(A);
    }

    /* Bloque: indicadores (cada uno es también la medida del gráfico) y barras del eje común.
       M: [{ k, l, n, s, val(x), fmt(v), corto(v) }]; xs[i] = resumen del periodo i, o null si no hay seguimiento. */
    function drawBlock(S, ps, sel, M, xs, part) {
      var el = $('#in-' + S.id), m = M.filter(function (x) { return x.k === S.st.metric; })[0];
      el.querySelector('.in-kpis').innerHTML = M.map(function (x) {
        return '<button type="button" class="in-kp" data-metric="' + S.id + '|' + x.k + '" data-fk="kp-' + S.id + x.k + '" aria-pressed="' + (x === m) + '"><span class="in-kp-l">' + x.l + '</span><span class="in-kp-n">' + esc(x.n) + '</span><span class="in-kp-s">' + esc(x.s) + '</span></button>';
      }).join('');
      el.querySelector('.in-chart h3').textContent = m.l + ' ' + POR[state.gran];
      var vals = xs.map(function (x) { return x ? m.val(x) : null; }), max = Math.max.apply(null, vals.map(function (v) { return v || 0; })) || 1, denso = ps.length > 14;
      var bars = el.querySelector('.in-bars');
      bars.classList.toggle('denso', denso); bars.classList.toggle('dias', denso && state.gran === 'dia');
      bars.innerHTML = ps.map(function (p, i) {
        var v = vals[i], on = p === sel, pa = !!xs[i] && part(xs[i]);
        var lab = p.label + ': ' + (v == null ? 'sin datos' : m.fmt(v)) + (xs[i] ? part(xs[i], true) : '');
        var pie = state.gran !== 'dia' || !denso ? esc(p.short) : +p.f.slice(8) + (i === 0 || p.f.slice(8) === '01' ? '<br>' + esc(p.short.split(' ')[1]) : '');   // el mes, solo donde cambia
        return '<button type="button" role="radio" class="in-bar' + (pa ? ' part' : '') + (on ? ' on' : '') + '" data-per="' + p.k + '" data-fk="per-' + S.id + p.k + '" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" title="' + esc(m.l + ' · ' + lab) + '" aria-label="' + esc(lab) + '">' +
          '<span class="in-bv">' + (v == null ? '<i>s. d.</i>' : esc(m.corto(v, max))) + '</span><span class="in-bp"><span class="in-bb" data-h="' + (v || 0) / max + '"></span></span><span class="in-bl">' + pie + '</span></button>';
      }).join('');
      each(bars.querySelectorAll('.in-bb'), function (b) { var h = +b.getAttribute('data-h'); b.style.height = (h ? Math.max(2, h * 100) : 0) + '%'; });
      var son = bars.querySelector('.on');   // si no caben todas, la elegida queda a la vista
      if (son && bars.scrollWidth > bars.clientWidth) bars.scrollLeft = son.offsetLeft - bars.offsetLeft - bars.clientWidth + son.offsetWidth;
    }
    function conFiltros(S, n) { return nFilters(S) ? ' Con los filtros: ' + nf.format(n) + ' de ' + plural(S.rows.length, S.uno, S.varios) + '.' : ''; }

    function drawAvisos(ps, sel) {
      var S = sheets.av, base = S.rows.filter(function (r) { return pass(S, r, null); });
      var cerr = base.filter(function (r) { return r.ini < D.corte; });   // los del día sin cerrar no entran en ningún periodo: así días y semanas suman lo mismo
      var xs = CA.resumen(cerr, state.gran, { desde: ps[0].f, hasta: hasta, corte: D.corte, dias: IA.dias }).map(function (x) { return x.cob.total ? x : null; });
      var cur = xs[ps.indexOf(sel)], ent = function (v) { return nf.format(Math.round(v)); }, dash = function (f) { return cur ? f(cur) : '—'; };
      drawBlock(S, ps, sel, [
        { k: 'nuevos', l: 'Avisos nuevos', n: dash(function (c) { return nf.format(c.nuevos); }), s: 'empiezan en el periodo', val: function (x) { return x.nuevos; }, fmt: ent, corto: ent },
        { k: 'activos', l: 'Avisos activos', n: dash(function (c) { return nf.format(c.activos); }), s: 'vivos en algún momento', val: function (x) { return x.activos; }, fmt: ent, corto: ent },
        { k: 'mediana', l: 'Duración mediana', n: dash(function (c) { return c.medianaH == null ? '—' : dur(c.medianaH); }), s: 'de los nuevos ya terminados', val: function (x) { return x.medianaH; }, fmt: dur, corto: durCorta },
        { k: 'horas', l: 'Horas de aviso', n: dash(function (c) { return ent(c.horas); }), s: 'suma dentro del periodo', val: function (x) { return x.horas; }, fmt: ent, corto: ent }
      ], xs, function (x, txt) { var p = x.cob.validos < x.cob.total; return txt ? (p ? ' (mínimo: captura completa ' + x.cob.validos + ' de ' + x.cob.total + ' días)' : '') : p; });
      var c = cur && cur.cob;
      $('#in-av .in-cob').textContent = (!c ? 'Sin datos en este periodo.' : c.validos < c.total ? 'Cifras mínimas: captura completa ' + c.validos + ' de ' + plural(c.total, 'día', 'días') + (c.semanal ? ' (' + c.semanal + ' con una consulta semanal)' : '') + '.' : 'Captura completa todos los días.') + conFiltros(S, base.length);
      var enPer = cerr.filter(function (r) { return CA.enPeriodo(r, sel, modo()); });
      S.list = state.todo ? base : enPer;
      var tras = base.length - cerr.length;
      S.what = state.todo ? 'Todos los avisos registrados' + (tras ? ', con ' + plural(tras, 'posterior', 'posteriores') + ' al último día cerrado' : '') : (modo() === 'nuevos' ? 'Avisos que empiezan en: ' : 'Avisos activos en: ') + sel.label;
      $('[data-go="avisos"]').textContent = enPer.length ? 'Ver ' + (enPer.length === 1 ? 'el aviso' : 'los ' + nf.format(enPer.length) + ' avisos') : 'Ver la tabla';
      if ($('.in-piv').open) drawPivot(cerr, ps, sel);
      S.cerr = cerr;
    }
    function drawPivot(base, ps, sel) {
      var upto = ps.indexOf(sel), cs8 = ps.slice(Math.max(0, upto - 7), upto + 1), p = CA.pivot(base, state.dim, cs8, modo(), 12);
      var lab = state.dim === 'tipo' ? IA.tipos : state.dim === 'causa' ? IA.causas : {}, name = function (k) { return lab[k] || k; }, dim = DIMS.filter(function (d) { return d[0] === state.dim; })[0][1];
      $('#inpiv').innerHTML = !p.filas.length ? '<p class="in-note">Sin avisos en estos periodos con los filtros actuales.</p>' :
        '<table class="in-pt"><caption>' + (modo() === 'nuevos' ? 'Avisos nuevos' : 'Avisos activos') + ', hasta ' + esc(sel.label) + '</caption><thead><tr><th scope="col">' + dim + '</th>' +
        cs8.map(function (c) { return '<th scope="col" class="is-num' + (c === sel ? ' on' : '') + '" title="' + esc(c.label) + '">' + esc(c.short) + '</th>'; }).join('') + '<th scope="col" class="is-num">Total</th></tr></thead><tbody>' +
        p.filas.map(function (f) { return '<tr><th scope="row" title="' + esc(name(f.k)) + '">' + esc(name(f.k)) + '</th>' + f.por.map(function (n, i) { return '<td class="is-num' + (cs8[i] === sel ? ' on' : '') + '">' + nf.format(n) + '</td>'; }).join('') + '<td class="is-num tot">' + nf.format(f.total) + '</td></tr>'; }).join('') +
        '</tbody></table>' + (p.resto ? '<p class="in-note">Y ' + plural(p.resto, 'valor más', 'valores más') + ' con menos avisos.</p>' : '');
    }

    function drawTrenes(ps, sel) {
      var S = sheets.rt, base = S.rows.filter(function (r) { return pass(S, r, null); }), keep = {}, porK = {};
      base.forEach(function (r) { keep[r._i] = true; });
      CR.resumen(IR, state.gran, nFilters(S) ? function (i) { return keep[i]; } : null).forEach(function (x) { porK[x.k] = x; });
      var xs = ps.map(function (p) { var x = porK[p.k]; return x && x.validos ? x : null; }), cur = xs[ps.indexOf(sel)], v = cur && cur.v, t = cur ? cur.t : {};
      var tasa = function (k) { return function (x) { return x.t[k]; }; }, ent = function (n) { return nf.format(n); };
      var cort = function (x, max) { return max < 0.1 || ps.length <= 8 ? pct(x) : pf0.format(x); }, P = function (k) { return t[k] == null ? '—' : pct(t[k]); };
      var de = function (n, tot) { return v ? nf.format(n) + ' de ' + nf.format(tot) : 'sin datos'; };
      drawBlock(S, ps, sel, [
        { k: 'ret5', l: 'Retraso ≥ 5 min', n: P('ret5'), s: v ? de(v[F.ret5], v[F.vistos]) + ' trenes vistos' : 'sin datos', val: tasa('ret5'), fmt: pct, corto: cort },
        { k: 'ret15', l: 'Retraso ≥ 15 min', n: P('ret15'), s: v ? de(v[F.ret15], v[F.vistos]) + ' trenes vistos' : 'sin datos', val: tasa('ret15'), fmt: pct, corto: cort },
        { k: 'canc', l: 'Cancelados', n: P('canc'), s: v ? de(v[F.canc], v[F.vistos] + v[F.canc]) + ' trenes con dato' : 'sin datos', val: tasa('canc'), fmt: pct, corto: cort },
        { k: 'vistos', l: 'Trenes vistos', n: v ? ent(v[F.vistos]) : '—', s: v ? P('visto') + ' de ' + nf.format(v[F.prog]) + ' programados' : 'sin datos', val: function (x) { return x.v[F.vistos]; }, fmt: ent, corto: ent }
      ], xs, function (x, txt) { var p = x.validos < x.dias; return txt ? (p ? ' (' + x.validos + ' de ' + x.dias + ' días válidos)' : '') : p; });
      var pk = porK[sel.k];
      $('#in-rt .in-cob').textContent = (!pk ? 'Sin datos en este periodo: el seguimiento de los trenes ' + (sel.next <= segR.desde ? 'empezó el ' + fdia(segR.desde) : 'está cerrado hasta el ' + fdia(segR.hasta)) + '.' : pk.validos < pk.dias ? 'Solo suman los días válidos: ' + pk.validos + ' de ' + pk.dias + '.' : 'Todos los días son válidos (' + pk.validos + ' de ' + pk.dias + ').') + conFiltros(S, base.length);
      var filas = function (p) { var tot = CR.porRuta(IR, p); return base.map(function (r) { var o = tot[r._i]; return Object.assign(Object.create(r), { v: o.v, t: o.t, dias: o.dias }); }).filter(function (r) { return r.dias > 0; }); };
      var enPer = filas(sel);
      S.list = state.todo ? filas(null) : enPer;
      S.what = state.todo ? 'Rutas con datos en todo el seguimiento (' + fdia(segR.desde) + ' – ' + fdia(segR.hasta) + ')' : 'Rutas con datos en: ' + sel.label;
      $('[data-go="trenes"]').textContent = enPer.length ? 'Ver ' + (enPer.length === 1 ? 'la ruta' : 'las ' + nf.format(enPer.length) + ' rutas') : 'Ver la tabla';
    }

    /* ── tabla ── */
    function cellClass(c, r) { return c.t === 'num' ? 'is-num' : c.t === 'code' ? 'is-code' : c.t === 'long' ? 'is-long' : c.t === 'st' ? 'is-st ' + (r.activo ? 'st-on' : 'st-off') : ''; }
    function drawSheet(S) {
      var st = S.st, el = S.el, list = S.list, fs = filtersOf(S), n = Math.min(list.length, MAXR), html = '';
      if (st.sort) { var sc = colOf(S, st.sort.k), dir = st.sort.dir; list.sort(function (a, b) { return dir * cmpVal(sc.s(a), sc.s(b)) || coll.compare(a.id, b.id); }); }
      for (var i = 0; i < n; i++) {
        html += '<tr><th class="rn" scope="row">' + (i + 1) + '</th>';
        for (var j = 0; j < S.cols.length; j++) { var c = S.cols[j], t = c.d(list[i]); html += '<td class="' + cellClass(c, list[i]) + (j < 2 ? ' fz fz' + j : '') + '"' + (t.length > 18 ? ' title="' + esc(t) + '"' : '') + '>' + esc(t) + '</td>'; }
        html += '</tr>';
      }
      el.querySelector('tbody').innerHTML = html;
      el.querySelector('.xs-none').hidden = list.length > 0;
      el.querySelector('.in-what').textContent = S.what;
      el.querySelector('.xs-count').innerHTML = (list.length === S.rows.length ? '<b>' + nf.format(list.length) + '</b> ' : '<b>' + nf.format(list.length) + '</b> de ' + nf.format(S.rows.length) + ' ') + (S.rows.length === 1 ? S.uno : S.varios) + (list.length > MAXR ? ' · se muestran las ' + nf.format(MAXR) + ' primeras filas (el Excel las lleva todas)' : '');
      el.querySelector('.in-clear').hidden = !nFilters(S);
      el.querySelector('.in-xl').disabled = !list.length;
      each(el.querySelectorAll('thead th[data-k]'), function (th) {
        var k = th.getAttribute('data-k'), c = colOf(S, k), s = st.sort && st.sort.k === k ? st.sort.dir : 0, f = fs[k];
        th.classList.toggle('is-f', !!f); th.classList.toggle('s-asc', s === 1); th.classList.toggle('s-desc', s === -1);
        if (s) th.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
        th.querySelector('.xh-s').setAttribute('aria-label', 'Ordenar por ' + c.l + (s === 1 ? ', ahora de menor a mayor' : s === -1 ? ', ahora de mayor a menor' : ''));
        var fb = th.querySelector('.xh-f'); if (fb) fb.setAttribute('aria-label', 'Filtrar ' + c.l + (f ? ' (' + f.length + ' seleccionados)' : ''));
      });
      var chips = el.querySelector('.xs-chips'), ks = Object.keys(fs);
      chips.innerHTML = ks.map(function (k) {
        var c = colOf(S, k), vals = fs[k], t = vals.length <= 3 ? vals.join(', ') : vals.slice(0, 2).join(', ') + ' y ' + (vals.length - 2) + ' más';
        return '<span class="xs-chip"><b>' + esc(c.l) + (common(k) ? ' (toda la página)' : '') + ':</b> ' + esc(t) + '<button type="button" data-unf="' + k + '" aria-label="Quitar el filtro de ' + esc(c.l) + '">×</button></span>';
      }).join('');
      chips.hidden = !ks.length;
    }

    /* ── autofiltro por columna (mismo aspecto que «Estaciones») ── */
    var pop = null, popBtn = null, popS = null;
    function closePop(focus) {
      if (!pop) return;
      pop.remove(); pop = null; popBtn.setAttribute('aria-expanded', 'false'); if (focus) popBtn.focus(); popBtn = null; popS = null;
    }
    function openPop(S, btn) {
      if (popBtn === btn) { closePop(true); return; }
      closePop(false);
      var k = btn.getAttribute('data-filter'), c = colOf(S, k), cur = filtersOf(S)[k], counts = {}, sortv = {}, sel = {};
      popBtn = btn; popS = S; btn.setAttribute('aria-expanded', 'true');
      S.rows.forEach(function (r) { if (!pass(S, r, k)) return; keysOf(c, r).forEach(function (x) { counts[x] = (counts[x] || 0) + 1; if (!(x in sortv)) sortv[x] = c.m || x === EMPTY ? x : c.s(r); }); });
      (cur || []).forEach(function (v) { if (!(v in counts)) { counts[v] = 0; sortv[v] = v; } });
      var vals = Object.keys(counts).sort(function (a, b) { if (a === EMPTY || b === EMPTY) return a === b ? 0 : a === EMPTY ? 1 : -1; return cmpVal(sortv[a], sortv[b]); });
      vals.forEach(function (v) { sel[v] = !cur || cur.indexOf(v) > -1; });
      var az = c.t === 'num' || c.num ? ['De menor a mayor', 'De mayor a menor'] : ['De la A a la Z', 'De la Z a la A'];
      pop = document.createElement('div');
      pop.className = 'xf'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Filtro de ' + c.l);
      pop.innerHTML =
        '<div class="xf-h"><span>' + esc(c.l) + '</span><button type="button" class="xf-x" data-close aria-label="Cerrar">×</button></div>' +
        '<div class="xf-sort" role="group" aria-label="Ordenar"><button type="button" data-dir="1">' + az[0] + '</button><button type="button" data-dir="-1">' + az[1] + '</button></div>' +
        '<label class="search xf-q"><span class="sr">Buscar valores de ' + esc(c.l) + '</span><input type="search" placeholder="Buscar" autocomplete="off"></label>' +
        '<div class="xf-list" role="group" aria-label="Valores de ' + esc(c.l) + '"></div><p class="xf-msg" role="status" aria-live="polite"></p>' +
        (common(k) ? '<p class="xf-msg xf-multi">El territorio se aplica a toda la página: avisos y trenes.</p>' : c.m ? '<p class="xf-msg xf-multi">' + S.multi + '</p>' : '') +
        '<div class="xf-foot"><button type="button" class="btn" data-reset' + (cur ? '' : ' disabled') + '>Borrar filtro</button><button type="button" class="btn solid" data-ok>Aplicar</button></div>';
      wrap.appendChild(pop);
      var listEl = pop.querySelector('.xf-list'), qi = pop.querySelector('input'), ok = pop.querySelector('[data-ok]'), msg = pop.querySelector('.xf-msg');
      function matches() { var t = norm(qi.value.trim()); return t ? vals.filter(function (v) { return norm(v).indexOf(t) > -1; }) : vals; }
      function chosen() { return matches().filter(function (v) { return sel[v]; }); }
      function paintList() {
        var m = matches(), all = m.length && m.every(function (v) { return sel[v]; }), some = m.some(function (v) { return sel[v]; }), MAX = 400;
        listEl.innerHTML = (m.length ? '<label class="xf-all"><input type="checkbox" data-all' + (all ? ' checked' : '') + '><span>' + (qi.value.trim() ? '(Seleccionar todos los resultados)' : '(Seleccionar todo)') + '</span></label>' : '') +
          m.slice(0, MAX).map(function (v) { return '<label><input type="checkbox" data-i="' + vals.indexOf(v) + '"' + (sel[v] ? ' checked' : '') + '><span class="xf-v">' + esc(v) + '</span><span class="xf-n">' + nf.format(counts[v]) + '</span></label>'; }).join('');
        var a = listEl.querySelector('[data-all]'); if (a) a.indeterminate = !all && some;
        msg.textContent = !m.length ? 'Ningún valor coincide.' : m.length > MAX ? 'Se muestran ' + MAX + ' de ' + nf.format(m.length) + ' valores: escribe para acotar.' : '';
        ok.disabled = !chosen().length;
      }
      listEl.addEventListener('change', function (e) {
        var t = e.target, i = t.getAttribute('data-i');
        if (i == null) matches().forEach(function (v) { sel[v] = t.checked; }); else sel[vals[+i]] = t.checked;
        paintList();
        var again = listEl.querySelector(i == null ? '[data-all]' : '[data-i="' + i + '"]'); if (again) again.focus();
      });
      qi.addEventListener('input', function () { if (qi.value.trim()) matches().forEach(function (v) { sel[v] = true; }); paintList(); });
      qi.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); ok.click(); } });
      pop.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-close')) { closePop(true); return; }
        if (t.hasAttribute('data-dir')) S.st.sort = { k: k, dir: +t.getAttribute('data-dir') };
        else if (t.hasAttribute('data-reset')) setFilter(S, k, null);
        else { var ch = chosen(); setFilter(S, k, ch.length === vals.length ? null : ch); }
        closePop(true); draw();
      });
      pop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); closePop(true); return; }
        if (e.key !== 'Tab') return;
        var f = Array.prototype.filter.call(pop.querySelectorAll('button,input'), function (x) { return !x.disabled; }), a = root.activeElement, first = f[0], last = f[f.length - 1];
        if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
      });
      paintList(); place(); qi.focus();
    }
    function place() {
      if (!pop) return;
      var sheet = window.matchMedia('(max-width:640px)').matches; pop.classList.toggle('sheet', sheet);
      if (sheet) { pop.style.left = ''; pop.style.top = ''; return; }
      var wr = wrap.getBoundingClientRect(), br = popBtn.getBoundingClientRect(), pw = pop.offsetWidth;
      pop.style.left = Math.max(0, Math.min(Math.max(br.right - pw, wr.left), wr.right - pw) - wr.left) + 'px';
      pop.style.top = (br.bottom - wr.top + 6) + 'px';
    }

    /* ── eventos ── */
    function setTab(t, focus) { closePop(false); state.tab = t; drawTabs(); if (opts.onTab) opts.onTab(t); if (focus) $('#intab-' + t).focus(); }
    function pick(id, k) { state.sel = k; state.todo = false; draw(); var b = view.querySelector('[data-fk="per-' + id + k + '"]'); if (b) b.focus({ preventScroll: true }); }
    function onClick(e) {
      var t = e.target.closest('button'); if (!t || (pop && pop.contains(t))) return;
      var a = function (n) { return t.getAttribute('data-' + n); }, pan = t.closest('[role="tabpanel"]'), S = pan && sheets[pan.id === 'inpan-avisos' ? 'av' : 'rt'], k, cur;
      if (t.hasAttribute('data-retry')) { if (opts.retry) opts.retry(); }
      else if (a('gran')) { state.gran = a('gran'); state.sel = null; draw(); }
      else if (a('metric')) { k = a('metric').split('|'); state[k[0]].metric = k[1]; draw(); }
      else if (a('per')) pick(t.closest('.in-blk').id.slice(3), a('per'));
      else if (a('todo')) { state.todo = a('todo') === '1'; draw(); }
      else if (a('tab')) setTab(a('tab'));
      else if (a('go')) { state.todo = false; draw(); setTab(a('go'), true); $('#indet').scrollIntoView({ block: 'start' }); }
      else if (!S) return;
      else if (a('unf')) { setFilter(S, a('unf'), null); draw(); S.q.focus(); }
      else if (a('filter')) openPop(S, t);
      else if (a('sort')) { k = a('sort'); cur = S.st.sort && S.st.sort.k === k ? S.st.sort.dir : 0; S.st.sort = cur === 0 ? { k: k, dir: 1 } : cur === 1 ? { k: k, dir: -1 } : null; draw(); }
      else if (t.classList.contains('in-clear')) { S.st.q = S.q.value = ''; S.st.f = {}; state.terr = {}; draw(); S.q.focus(); }
      else if (t.classList.contains('in-xl')) exportXlsx(S);
    }
    function onKeys(e) {   // flechas: periodos y pestañas
      var t = e.target, d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key], per = t.getAttribute && t.getAttribute('data-per'), tab = t.getAttribute && t.getAttribute('data-tab');
      if (!per && !tab || !d && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      if (tab) { setTab(tab === 'avisos' ? 'trenes' : 'avisos', true); return; }
      var ps = periods(), i = ps.map(function (p) { return p.k; }).indexOf(per);
      i = e.key === 'Home' ? 0 : e.key === 'End' ? ps.length - 1 : Math.max(0, Math.min(ps.length - 1, i + d));
      pick(t.closest('.in-blk').id.slice(3), ps[i].k);
    }
    wrap.addEventListener('click', onClick); wrap.addEventListener('keydown', onKeys);
    $('#interr').addEventListener('change', function (e) { var v = e.target.value, i = v.indexOf('|'); state.terr = {}; if (i > 0) state.terr[v.slice(0, i)] = [v.slice(i + 1)]; draw(); });
    if (IA) {
      $('#indim').addEventListener('change', function (e) { state.dim = e.target.value; draw(); });
      $('.in-piv').addEventListener('toggle', function (e) { var ps = periods(); state.pivot = e.target.open; if (state.pivot) drawPivot(sheets.av.cerr, ps, selected(ps)); });
    }
    each(Object.keys(sheets), function (k) {
      var S = sheets[k];
      S.q.addEventListener('input', function () { S.st.q = S.q.value; draw(); });
      S.grid.addEventListener('scroll', function () { if (!pop || popS !== S || pop.classList.contains('sheet')) return; var g = S.grid.getBoundingClientRect(), b = popBtn.getBoundingClientRect(); if (b.right < g.left + RN_W || b.left > g.right) closePop(false); else place(); }, { passive: true });
    });
    function outside(e) { if (!pop) return; var p = e.composedPath ? e.composedPath() : []; if (p.indexOf(pop) > -1 || p.indexOf(popBtn) > -1) return; closePop(false); }
    function onKey(e) { if (e.key === 'Escape' && pop) closePop(true); }
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey); window.addEventListener('resize', place);

    function exportXlsx(S) {
      if (!S.list.length || !window.MEEstaciones) return;
      var ps = periods(), sel = selected(ps), av = S.id === 'av', I = av ? IA : IR;
      var XC = S.cols.map(function (c) { return { l: c.xl || c.l, w: c.w, d: c.d, num: c.x }; });
      var lines = [['Fuente', I.fuente.label], ['Conjunto de datos', I.fuente.catalogo], ['Feed', I.fuente.url], ['Licencia', I.fuente.licence], ['Datos cerrados hasta', I.seguimiento.hasta || ''], ['Contenido', S.what]].concat(av ?
        [['Elaboración propia', 'Registro cada 5 minutos, fin, tipo, causa y territorio: tools/avisos/ (borjamora.es)'], ['No aditivo', 'Un aviso de línea cuenta en cada municipio, provincia y comunidad de la línea']] :
        [['Definiciones', '% visto = vistos / programados (no visto ≠ cancelado); % cancelados = cancelados / (vistos + cancelados); % retraso = sobre los vistos, último retraso informado'], ['Elaboración propia', 'tools/rutas/retrasos.mjs (borjamora.es)']],
        [['Descargado el', new Date().toLocaleString('es-ES')], ['Filas exportadas', S.list.length + ' de ' + S.rows.length], ['Filtros aplicados', filtros(S.cols, { q: S.st.q, f: filtersOf(S) })]]);
      var blob = window.MEEstaciones._zip(book(av ? 'Avisos' : 'Trenes', XC, S.list, lines)), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'incidencias-' + (av ? 'avisos' : 'trenes') + '-' + (state.todo ? 'todo' : sel.k) + (nFilters(S) ? '-filtrado' : '') + '.xlsx'; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    draw();
    return {
      destroy: function () {
        if (!alive) return; alive = false; closePop(false);
        document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', place);
      }
    };
  }

  /* ══ Excel: hoja de datos (cabecera fija, autofiltro) + hoja «Fuente» ══ */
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
  return { mount: mount };
})();
