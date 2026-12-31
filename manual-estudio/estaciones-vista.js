/* ═══════════════════════════════════════════════
   manual-estudio/estaciones-vista.js: vista de consulta de «Estaciones» (#/estudio/estaciones)
   ─────────────────────────────────────────────────
   Responde a «¿Qué papel juega cada estación en la red y cuáles se salen de lo normal?» con los datos de
   estaciones/renfe.js: cifras de lo filtrado, filtros (rangos con barra doble), tabla corta y ficha en diálogo centrado.
   La tabla completa con cinta de Excel (manual-estudio/estaciones.js) está en #/estudio/estaciones/hoja y
   recibe lo filtrado aquí por window.MEEstacionesSel.
   · window.MEEstacionesVista.mount(view, { root, catalog }) → { destroy }. catalog() carga estaciones/catalogo.js
     (foto, destinos y conexiones) la primera vez que se abre una ficha.
   · El estado viaja en la dirección (#/estudio/estaciones/ver/<parámetros>): copiarla es compartir la vista.
   · El mapa (m=1), con las rutas de la selección, es manual-estudio/estaciones-mapa.js; en 3D (m=3), estaciones-3d.js.
   · «Finde» es la media de sábado y domingo. Las horas se leen como en un reloj: 24:07 en el horario ferroviario es 00:07.
   · Mapa y comparación (c=códigos, hasta 4) comparten filtros, selección y dirección con la tabla.
   · Perfil por horas, trenes por destino, mayor espera y tiempo a Madrid: capas/estaciones-oferta.json del visor, que se
     regenera cada semana. Si no es de la misma semana que la tabla, no se enseña.
   · Solo usa datos oficiales: lo que se edite en la hoja no aparece aquí.
   · «Fuera de España» reúne todas las extranjeras, con trenes o sin ellos.
   · Cifras, medianas, puestos y reglas: solo estaciones «Con trenes» en la semana de referencia.
   · CSP estricta: sin estilos en línea; las barras y el bocadillo se colocan por CSSOM.
   ═══════════════════════════════════════════════ */
window.MEEstacionesVista = (function () {
  'use strict';

  var BASE = '#/estudio/estaciones', PAGE = 100;
  var nf = new Intl.NumberFormat('es-ES'), pf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  var COLS = [   // solo lo que ayuda a comparar; el resto está en la ficha y en la hoja
    { k: 'estacion', l: 'Estación', dir: 1 },
    { k: 'provincia', l: 'Provincia', dir: 1 },
    { k: 'servicios', l: 'Servicios', dir: 1 },
    { k: 'paradas', l: 'Paradas al día', num: 1 },
    { k: 'finde', l: 'Finde', num: 1 },
    { k: 'destinos', l: 'Destinos directos', num: 1 },
    { k: 'primero', l: 'Horario', dir: 1 },
    { k: 'habitantes', l: 'Habitantes', num: 1 }
  ];
  /* Reglas a la vista, sin índices compuestos: cada una se puede comprobar a mano en la tabla. */
  var RULES = [
    { k: 'menos5', l: 'Menos de 5 paradas', d: 'Estaciones con entre 1 y 4 paradas el laborable de referencia.', f: function (r) { return r.paradas > 0 && r.paradas < 5; } },
    { k: 'grande', l: 'Municipio grande, pocos trenes', d: 'Municipios de 20.000 habitantes o más donde ninguna estación pasa de 10 paradas al día. No cuenta FGC, Euskotren, metro ni autobús.', f: function (r) { return r.habitantes >= 20000 && r._max <= 10; } },
    { k: 'nudo', l: 'Municipio pequeño, muchos trenes', d: 'Municipios de menos de 2.000 habitantes con 50 paradas o más: suelen ser nudos, paradas de paso o estaciones que sirven a otra población.', f: function (r) { return r.habitantes !== '' && r.habitantes < 2000 && r.paradas >= 50; } },
    { k: 'finde', l: 'Pierden la mitad en finde', d: 'Estaciones con 10 paradas o más el laborable y, como mucho, la mitad de media entre sábado y domingo.', f: function (r) { return r.paradas >= 10 && has(r.finde) && r.finde <= r.paradas / 2; } }
  ];
  var FIELDS = ['q', 'ccaa', 'provincia', 'servicio', 'estado', 'pmin', 'pmax', 'hmin', 'hmax', 'regla', 'orden', 'e', 'c', 'm'], MAXC = 4, ABROAD = 'Fuera de España';

  /* Paradas de cada barra: pasos redondos y más finos abajo, donde está la mayoría. El primero y el último son «sin límite». */
  var STEPS = { p: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400], h: [0, 100, 250, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000, 35000, 50000, 75000, 100000, 200000, 300000, 500000, 1000000] };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function has(v) { return v !== '' && v != null; }
  var LOW = { de: 1, del: 1, la: 1, las: 1, el: 1, los: 1, y: 1, i: 1, e: 1, les: 1, els: 1, da: 1, do: 1, dos: 1, das: 1, o: 1, a: 1, en: 1 }, UP = { feve: 1, av: 1, tgv: 1, apd: 1, ii: 1, iii: 1, iv: 1, xiii: 1 };
  function nice(s) {   // Renfe publica los nombres en mayúsculas
    return String(s || '').toLowerCase().replace(/[\p{L}·]+/gu, function (w, i, all) {
      if (UP[w]) return w.toUpperCase();
      if (i && LOW[w] && /\s/.test(all[i - 1])) return w;
      if ((w === 'd' || w === 'l') && i && /['’]/.test(all[i + 1] || '')) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  }
  function region(s) { var m = /^(.+), (.+)$/.exec(s || ''); return m ? m[2] + (/['’]$/.test(m[2]) ? '' : ' ') + m[1] : s; }   // «Madrid, Comunidad de» → «Comunidad de Madrid»
  function median(a) { if (!a.length) return null; a = a.slice().sort(function (x, y) { return x - y; }); var m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function sum(a, k) { return a.reduce(function (t, r) { return t + (r[k] || 0); }, 0); }
  function date(iso, o) { return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', o || { day: 'numeric', month: 'long' }); }
  function reloj(t) { return String(t || '').replace(/^(2[4-9]|3\d)(?=:)/, function (h) { return String(h - 24).padStart(2, '0'); }); }   // el horario sigue contando tras medianoche; aquí, no
  function horario(r) { return reloj(r.primero) + '–' + reloj(r.ultimo); }
  function pct(x) { return pf.format(100 * x) + ' %'; }

  /* ── lógica pura (la usan también las pruebas) ── */
  function rowsOf(D) {
    var max = {}, rows = D.rows.map(function (a) { var r = {}; D.cols.forEach(function (k, i) { r[k] = a[i]; }); return r; });
    rows.forEach(function (r) {
      r.finde = has(r.sabado) && has(r.domingo) ? (r.sabado + r.domingo) / 2 : '';
      r._live = r.estado === 'Con trenes'; r._name = nice(r.estacion);
      r._prov = r.provincia ? nice(r.provincia) : nice(r.pais);
      r._s = norm([r.estacion, r.poblacion, r.muni, r.provincia, r.ccaa, r.codigo, r.servicios.join(' '), r.lineas.join(' ')].join(' '));
      if (r._live && r.ine) max[r.ine] = Math.max(max[r.ine] || 0, r.paradas);
    });
    rows.forEach(function (r) { r._max = r.ine ? max[r.ine] || 0 : Infinity; });
    // puesto por paradas: los empates comparten puesto
    var live = rows.filter(function (r) { return r._live; }).sort(function (a, b) { return b.paradas - a.paradas; });
    live.forEach(function (r, i) { r._rank = i && live[i - 1].paradas === r.paradas ? live[i - 1]._rank : i + 1; });
    return rows;
  }
  function pass(r, st, skip) {
    var q = norm(st.q || '').trim();
    if (q && !q.split(/\s+/).every(function (w) { return r._s.indexOf(w) > -1; })) return false;
    if (st.ccaa && skip !== 'ccaa' && r.ccaa !== st.ccaa) return false;
    if (st.provincia && skip !== 'provincia' && r.provincia !== st.provincia) return false;
    if (st.servicio && skip !== 'servicio' && r.servicios.indexOf(st.servicio) < 0) return false;
    if (st.estado && skip !== 'estado' && situations(r).indexOf(st.estado) < 0) return false;
    if (!inRange(r.paradas, st.pmin, st.pmax) || !inRange(r.habitantes, st.hmin, st.hmax)) return false;
    var rule = st.regla && RULES.filter(function (x) { return x.k === st.regla; })[0];
    return !rule || (r._live && rule.f(r));
  }
  function situations(r) { return r.pais && r.pais !== 'ESPAÑA' && r.estado !== ABROAD ? [r.estado, ABROAD] : [r.estado]; }   // Lyon tiene trenes y también está fuera
  function inRange(v, a, b) { if (!has(a) && !has(b)) return true; return has(v) && (!has(a) || v >= +a) && (!has(b) || v <= +b); }
  function sorted(list, orden) {
    var desc = orden.charAt(0) === '-', k = orden.replace('-', ''), d = desc ? -1 : 1;
    return list.slice().sort(function (a, b) {
      var x = k === 'servicios' ? a[k].join(', ') : a[k], y = k === 'servicios' ? b[k].join(', ') : b[k];
      if (has(x) !== has(y)) return has(x) ? -1 : 1;   // sin dato, siempre al final
      return d * (typeof x === 'number' && typeof y === 'number' ? x - y : coll.compare(x, y)) || coll.compare(a.estacion, b.estacion);
    });
  }
  function figures(list) {
    var L = list.filter(function (r) { return r._live; }), top = L.slice().sort(function (a, b) { return b.paradas - a.paradas; }), n10 = Math.ceil(L.length / 10), all = sum(L, 'paradas');
    return { n: list.length, live: L.length, median: median(L.map(function (r) { return r.paradas; })), few: L.filter(RULES[0].f).length, total: all, n10: n10, share10: L.length >= 20 && all ? sum(top.slice(0, n10), 'paradas') / all : null, weekend: all ? sum(L, 'finde') / all - 1 : null };
  }
  function read(hash) {   // se lee de la dirección sin decodificar antes: un «&» en la búsqueda no parte los parámetros
    var m = /^#\/estudio\/estaciones\/ver\/(.*)$/.exec(hash), p = new URLSearchParams(m ? m[1] : ''), st = {};
    FIELDS.forEach(function (k) { var v = (p.get(k) || '').slice(0, 80); if (/^[ph](min|max)$/.test(k) && !/^\d{1,8}$/.test(v)) v = ''; st[k] = v; });
    st.orden = st.orden.replace(/domingo$/, 'finde');   // enlaces de antes
    if (!COLS.some(function (c) { return c.k === st.orden.replace(/^-/, ''); })) st.orden = '-paradas';
    if (!RULES.some(function (r) { return r.k === st.regla; })) st.regla = '';
    st.m = st.m === '1' || st.m === '3' ? st.m : ''; st.c = /^[\w-]+(,[\w-]+)*$/.test(st.c) ? st.c.split(',').filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, MAXC).join(',') : '';
    return st;
  }
  function link(st) {
    var p = new URLSearchParams(); FIELDS.forEach(function (k) { if (st[k] && !(k === 'orden' && st[k] === '-paradas')) p.set(k, st[k]); });
    var s = p.toString(); return BASE + (s ? '/ver/' + s : '');
  }

  function profile(f) {   // trenes por hora desde las 04:00, donde empieza el día ferroviario
    var h = f[6].slice(4).concat(f[6].slice(0, 4)), max = Math.max.apply(null, h), at = (h.indexOf(max) + 4) % 24;
    return { h: h, max: max, at: at, off: h.filter(function (x) { return !x; }).length };
  }
  function mins(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var D = window.RenfeEstaciones, ROWS = rowsOf(D), by = {}, st = read(location.hash), list = [], shown = PAGE, back = null, alive = true, cat = null, offer = null;
    ROWS.forEach(function (r) { by[r.codigo] = r; });
    var LIVE = ROWS.filter(function (r) { return r._live; }), O = D.offer, wd = date(O.weekday, { weekday: 'long' }) + ' ' + date(O.weekday), sun = 'domingo ' + date(O.sunday);
    var TIPS = {
      paradas: 'Trenes de Renfe, OUIGO e iryo con parada el ' + wd + '. Es un día concreto, no una media; no cuenta FGC ni Euskotren.',
      finde: 'Media de paradas del sábado ' + date(O.saturday) + ' y el ' + sun + ', y diferencia con el laborable de referencia.',
      destinos: 'Estaciones a las que se llega sin transbordo en la semana de referencia.',
      primero: 'Primer y último tren del ' + wd + '. Un último tren pasada la medianoche es ya de la madrugada siguiente.',
      habitantes: 'Población del municipio a 1 de enero de ' + D.ine.poblacion + ' (INE). No es la población que vive cerca de la estación.'
    };

    view.innerHTML = '<div class="ev"><div class="ev-main">' +
      '<div class="modehead"><div class="eyebrow">Estaciones</div><h1 class="th-title">¿Qué papel juega cada estación en la red?</h1>' +
      '<p class="ev-sub">Laborable de referencia: ' + esc(wd) + ' de ' + O.weekday.slice(0, 4) + (/-12-(2[3-9]|3\d)$|-01-0[1-6]$/.test(O.weekday) ? ', en fiestas: puede haber menos trenes de lo normal' : '') + '.</p></div>' +
      '<dl class="ev-kpis" id="evkpis"></dl>' +
      '<div class="ev-tools"><label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar por estación, municipio, provincia, línea o código</span><input id="evq" type="search" placeholder="Buscar estación, municipio, línea…" autocomplete="off"></label>' +
      '<button class="btn" type="button" id="evmap" aria-pressed="false" aria-controls="evmapbox">Mapa</button><button class="btn" type="button" id="evlink">Copiar enlace</button><a class="btn" id="evsheet" href="' + BASE + '/hoja">Hoja de Excel</a></div>' +
      '<details class="ev-filters" id="evfilters"><summary>Filtros <span id="evfn"></span></summary><div class="ev-frow">' +
      sel('ccaa', 'Comunidad') + sel('provincia', 'Provincia') + sel('servicio', 'Servicio') + sel('estado', 'Situación') +
      '</div><div class="ev-frow ev-sliders">' + range('p', 'Paradas al día') + range('h', 'Habitantes del municipio') + '</div></details>' +
      '<div class="ev-rules" role="group" aria-label="Se salen de lo normal"><span class="ev-rl" aria-hidden="true">Se salen de lo normal</span>' + RULES.map(function (r) { return '<button type="button" data-rule="' + r.k + '" aria-pressed="false">' + esc(r.l) + ' <b>' + nf.format(LIVE.filter(r.f).length) + '</b></button>'; }).join('') + '</div>' +
      '<p class="ev-rd" id="evrd" hidden></p>' +
      '<section class="ev-cmp" id="evcmp" aria-label="Comparación de estaciones" hidden></section>' +
      '<section class="ev-map" id="evmapbox" aria-label="Mapa de estaciones y rutas" hidden></section>' +
      '<div class="ev-count"><p id="evcount" role="status" aria-live="polite"></p><button class="btn" type="button" id="evclear" hidden>Quitar filtros</button></div>' +
      '<div class="ev-scroll"><table class="ev-t"><caption class="sr">Estaciones de tren. Las cabeceras ordenan la tabla y el nombre de cada estación abre su ficha.</caption><thead><tr>' +
      COLS.map(function (c) { return '<th scope="col" data-c="' + c.k + '"' + (c.num ? ' class="is-num"' : '') + (TIPS[c.k] ? ' title="' + esc(TIPS[c.k]) + '"' : '') + '><button type="button" data-sort="' + c.k + '">' + esc(c.l) + '<span aria-hidden="true"></span></button></th>'; }).join('') +
      '</tr></thead><tbody id="evbody"></tbody></table></div>' +
      '<div class="ev-more"><button class="btn" type="button" id="evmore">Mostrar 100 más</button></div>' +
      coverage() + '</div><dialog class="ev-card cr" id="evcard" aria-labelledby="evname"></dialog></div>';

    function coverage() {   // de dónde sale cada columna, de cuándo es y cuántas estaciones la tienen
      var week = 'semana del ' + date(O.week, { day: 'numeric', month: 'short', year: 'numeric' }), H = 'Horarios de Renfe, OUIGO e iryo', S = 'Estaciones de Renfe (datos abiertos)';
      return '<details class="ev-cov"><summary>Fuente, fecha y cobertura de cada dato</summary><div class="ev-scroll"><table><thead><tr><th scope="col">Dato</th><th scope="col">Fuente</th><th scope="col">Fecha</th><th scope="col" class="is-num">Estaciones con dato</th></tr></thead><tbody>' +
        [['Nombre, provincia y situación', S + ' y horarios', D.updated, 'estacion'], ['Paradas al día', H, date(O.weekday, { day: 'numeric', month: 'short', year: 'numeric' }), 'paradas'], ['Sábado', H, date(O.saturday, { day: 'numeric', month: 'short', year: 'numeric' }), 'sabado'], ['Domingo', H, date(O.sunday, { day: 'numeric', month: 'short', year: 'numeric' }), 'domingo'],
          ['Destinos directos', H, week, 'destinos'], ['Servicios', H, week, 'servicios'], ['Primer y último tren', H, date(O.weekday, { day: 'numeric', month: 'short', year: 'numeric' }), 'primero'], ['Habitantes y mayores de 65', 'INE', '1 ene ' + D.ine.poblacion, 'habitantes'], ['Renta neta por persona', 'INE, Atlas de renta', D.ine.renta, 'renta'], ['Rutas del mapa', H + '; trazado de IGN, SNCF Réseau y © OpenStreetMap', week, 'primero']]
          .map(function (x) { var n = ROWS.filter(function (r) { return Array.isArray(r[x[3]]) ? r[x[3]].length : has(r[x[3]]); }).length; return '<tr><th scope="row">' + x[0] + '</th><td>' + x[1] + '</td><td>' + esc(x[2]) + '</td><td class="is-num">' + nf.format(n) + ' <small>' + pct(n / ROWS.length) + '</small></td></tr>'; }).join('') + '</tbody></table></div></details>';
    }
    function sel(k, l) { return '<label class="ev-f">' + l + '<select data-f="' + k + '"></select></label>'; }
    function range(p, l) {   // dos controles nativos superpuestos: teclado y lector de pantalla sin código propio
      var S = STEPS[p], k = p === 'p' ? 'paradas' : 'habitantes', n = S.map(function () { return 0; }), one = function (e, t, v) { return '<input type="range" min="0" max="' + (S.length - 1) + '" step="1" value="' + v + '" data-r="' + p + e + '" aria-label="' + l + ': ' + t + '">'; };
      ROWS.forEach(function (r) { if (!has(r[k])) return; var i = S.length - 1; while (i && r[k] < S[i]) i--; n[Math.min(i, S.length - 2)]++; });
      var top = Math.max.apply(null, n);
      return '<fieldset class="ev-f ev-r" data-range="' + p + '"><legend>' + l + '</legend><output class="ev-rv"></output><div class="ev-hist" aria-hidden="true">' + n.slice(0, -1).map(function (x) { return '<i data-h="' + 100 * Math.sqrt(x / top) + '"></i>'; }).join('') + '</div><div class="ev-track"><i class="ev-fill"></i>' + one('min', 'desde', 0) + one('max', 'hasta', S.length - 1) + '</div></fieldset>';
    }
    var $ = function (s) { return view.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(view.querySelectorAll(s)); };
    var barra = null, pista = window.MECristal.pista(view.firstChild), card = $('#evcard'), roomy = window.matchMedia('(min-width:768px)');
    $('#evfilters').open = roomy.matches;

    function go() { try { history.replaceState(history.state, '', link(st)); } catch (e) { /* sin historial: la vista funciona igual */ } }
    var ANY = { ccaa: 'Todas', provincia: 'Todas', servicio: 'Todos', estado: 'Todas' };
    function facets() {   // cada lista ofrece solo lo que da resultados con el resto de filtros
      $$('select[data-f]').forEach(function (el) {
        var k = el.getAttribute('data-f'), n = {};
        ROWS.forEach(function (r) { if (pass(r, st, k)) (k === 'servicio' ? r.servicios : k === 'estado' ? situations(r) : [r[k]]).forEach(function (v) { if (v) n[v] = (n[v] || 0) + 1; }); });
        if (st[k] && !n[st[k]]) n[st[k]] = 0;
        el.innerHTML = '<option value="">' + ANY[k] + '</option>' + Object.keys(n).sort(function (a, b) { return coll.compare(a, b); }).map(function (v) { return '<option value="' + esc(v) + '"' + (v === st[k] ? ' selected' : '') + '>' + esc(k === 'provincia' ? nice(v) : k === 'ccaa' ? region(v) : v) + ' (' + nf.format(n[v]) + ')</option>'; }).join('');
      });
    }
    function active() { return ['q', 'ccaa', 'provincia', 'servicio', 'estado', 'pmin', 'pmax', 'hmin', 'hmax', 'regla'].filter(function (k) { return String(st[k]).trim(); }); }
    function kpi(v, l, d, neg) { return '<div><dt>' + l + '</dt><dd><strong' + (neg ? ' class="ev-neg"' : neg === false && v.charAt(0) === '+' ? ' class="ev-pos"' : '') + '>' + v + '</strong><span>' + d + '</span></dd></div>'; }
    function drawKpis() {
      var f = figures(list), few = f.live < 20;
      $('#evkpis').innerHTML =
        kpi(nf.format(f.live), 'Estaciones con trenes', f.n > f.live ? 'de ' + nf.format(f.n) + ' en el listado; el resto no tiene esa semana, va en autobús o es de otra red' : 'todas las de la selección') +
        kpi(f.median == null ? '—' : pf.format(f.median), 'Paradas al día en la estación mediana', f.live ? 'la mitad tiene menos; ' + nf.format(f.few) + ' no llegan a 5' : 'sin trenes en la selección') +
        kpi(f.share10 == null ? '—' : pct(f.share10), 'De las paradas, en el 10 % de estaciones con más', few ? 'no se calcula con menos de 20 estaciones' : 'son ' + nf.format(f.n10) + ' estaciones de ' + nf.format(f.live)) +
        kpi(f.weekend == null ? '—' : (f.weekend > 0 ? '+' : f.weekend < 0 ? '−' : '') + pct(Math.abs(f.weekend)), 'Paradas en fin de semana', f.live ? 'media del sábado ' + esc(date(O.saturday)) + ' y el ' + esc(sun) + ', frente al ' + esc(wd) : 'sin trenes en la selección', f.weekend < 0);
    }
    function delta(r) {
      if (!has(r.finde) || !r.paradas) return ''; var d = r.finde / r.paradas - 1; if (Math.abs(d) < .005) return 'igual';
      var t = (d > 0 ? '+' : '−') + Math.round(Math.abs(d) * 100) + ' %'; return '<span class="' + (d < 0 ? 'ev-neg' : 'ev-pos') + '">' + t + '</span>';
    }
    function num(v) { return has(v) ? nf.format(v) : '<span class="ev-na">—<span class="sr"> sin dato</span></span>'; }
    function rowHTML(r) {
      var note = r._live ? '' : '<span class="ev-st">' + esc(r.estado) + '</span>', muni = r.muni || nice(r.poblacion);
      return '<tr data-code="' + esc(r.codigo) + '"' + (st.e === r.codigo ? ' class="is-on"' : '') + '><th scope="row"><button type="button" data-open="' + esc(r.codigo) + '">' + esc(r._name) + '</button><small>' + (norm(muni) === norm(r.estacion) ? '' : esc(muni)) + '<span class="ev-mp">' + (norm(muni) === norm(r.estacion) ? '' : ' · ') + esc(r._prov) + '</span><span class="ev-mo">' + (r.primero ? '<br>' + nf.format(r.destinos) + (r.destinos === 1 ? ' destino' : ' destinos') + ' · ' + esc(horario(r)) : '') + '</span></small>' + note + '</th>' +
        '<td data-c="provincia">' + esc(r._prov) + '</td><td data-c="servicios">' + esc(r.servicios.join(', ')) + '</td>' +
        '<td data-c="paradas" class="is-num"><span class="ev-bar" aria-hidden="true"><i data-v="' + (r.paradas || 0) + '"></i></span><b>' + num(r.paradas) + '</b></td>' +
        '<td data-c="finde" class="is-num">' + num(r.finde) + ' <small>' + delta(r) + '</small></td>' +
        '<td data-c="destinos" class="is-num">' + num(r.destinos) + '</td><td data-c="primero">' + (r.primero ? esc(horario(r)) : num('')) + '</td><td data-c="habitantes" class="is-num">' + num(r.habitantes) + '</td></tr>';
    }
    function drawRows(from) {
      var body = $('#evbody'), max = list.reduce(function (m, r) { return Math.max(m, r.paradas || 0); }, 1), html = list.slice(from, shown).map(rowHTML).join('');
      if (from) body.insertAdjacentHTML('beforeend', html); else body.innerHTML = html || '<tr><td colspan="' + COLS.length + '" class="ev-none">Ninguna estación coincide con la búsqueda y los filtros.</td></tr>';
      $$('.ev-bar i').forEach(function (i) { i.style.width = 100 * i.getAttribute('data-v') / max + '%'; });
      $('#evmore').parentNode.hidden = shown >= list.length;
      $('#evmore').textContent = 'Mostrar ' + Math.min(PAGE, list.length - shown) + ' más';
      $('#evcount').innerHTML = '<b>' + nf.format(list.length) + '</b> ' + (list.length === 1 ? 'estación' : 'estaciones') + (list.length < ROWS.length ? ' de ' + nf.format(ROWS.length) : '') + (shown < list.length ? ' · se ven las ' + nf.format(shown) + ' primeras' : '');
    }
    function draw() {
      list = sorted(ROWS.filter(function (r) { return pass(r, st); }), st.orden); shown = PAGE;
      facets(); drawKpis(); drawRows(0); drawMap(); drawCmp();
      var n = active(), inBox = n.filter(function (k) { return k !== 'q' && k !== 'regla'; }).length, rule = RULES.filter(function (r) { return r.k === st.regla; })[0];
      $('#evclear').hidden = !n.length; $('#evfn').textContent = inBox ? '(' + inBox + ' activos)'.replace('1 activos', '1 activo') : '';
      $$('[data-rule]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-rule') === st.regla)); });
      $('#evrd').hidden = !rule; $('#evrd').textContent = rule ? rule.d : '';
      $$('.ev-t thead th').forEach(function (th) { var k = th.getAttribute('data-c'), on = st.orden.replace('-', '') === k; if (on) th.setAttribute('aria-sort', st.orden.charAt(0) === '-' ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort'); });
      go();
    }
    function inputs() { $('#evq').value = st.q; sliders(true); }
    function stepOf(p, v) { var S = STEPS[p], i = 0; S.forEach(function (x, j) { if (Math.abs(x - v) < Math.abs(S[i] - v)) i = j; }); return i; }
    function sliders(place) {   // place: colocar los tiradores según el estado (si no, solo se repintan)
      ['p', 'h'].forEach(function (p) {
        var S = STEPS[p], end = S.length - 1, f = $('[data-range="' + p + '"]'), a = f.querySelector('[data-r$="min"]'), b = f.querySelector('[data-r$="max"]'), lo = st[p + 'min'], hi = st[p + 'max'];
        if (place) { a.value = has(lo) ? stepOf(p, +lo) : 0; b.value = has(hi) ? stepOf(p, +hi) : end; }
        var i = +a.value, j = +b.value, n = function (v) { return nf.format(v); }, t = !has(lo) && !has(hi) ? 'Todas' : !has(hi) ? n(lo) + ' o más' : !has(lo) ? 'Hasta ' + n(hi) : +lo === +hi ? n(lo) : n(lo) + ' – ' + n(hi);
        f.querySelector('.ev-rv').textContent = t; f.classList.toggle('is-set', has(lo) || has(hi));
        a.setAttribute('aria-valuetext', has(lo) ? n(lo) : 'sin mínimo'); b.setAttribute('aria-valuetext', has(hi) ? n(hi) : 'sin máximo');
        a.classList.toggle('is-top', i > end / 2);   // juntos a la derecha, el de la izquierda debe poder volver
        var fill = f.querySelector('.ev-fill'); fill.style.left = 'calc(var(--in) + (100% - 2 * var(--in)) * ' + i / end + ')'; fill.style.right = 'calc(var(--in) + (100% - 2 * var(--in)) * ' + (1 - j / end) + ')';
        Array.prototype.forEach.call(f.querySelectorAll('.ev-hist i'), function (x, q) { x.style.height = x.getAttribute('data-h') + '%'; x.classList.toggle('is-in', q >= i && (q < j || i === j && q === i)); });
      });
    }
    function slide(el) {
      var p = el.getAttribute('data-r').charAt(0), f = $('[data-range="' + p + '"]'), a = f.querySelector('[data-r$="min"]'), b = f.querySelector('[data-r$="max"]'), S = STEPS[p];
      var i = +a.value, j = +b.value, end = S.length - 1, gap = function (k) { return k < end && S[k + 1] - S[k] > 1 ? 1 : 0; };   // juntos solo donde hay un único valor (4 paradas, no 50.000 habitantes)
      if (el === a) { if (i > j) i = j; if (i === j && gap(j)) i = j ? j - 1 : 0; } else { if (j < i) j = i; if (i === j && gap(i)) j = i + 1; }
      a.value = i; b.value = j;
      st[p + 'min'] = +a.value ? String(S[a.value]) : ''; st[p + 'max'] = +b.value < S.length - 1 ? String(S[b.value]) : ''; sliders();
    }

    /* ── ficha: diálogo centrado y translúcido ── */
    function fact(l, v, d) { return '<div><dt>' + l + '</dt><dd>' + v + (d ? '<small>' + d + '</small>' : '') + '</dd></div>'; }
    function tile(l, v, d) { return '<div><dt>' + l + '</dt><dd><strong>' + v + '</strong><span>' + d + '</span></dd></div>'; }
    function role(r) {
      if (!r._live) return r.estado === 'En autobús por obras' ? 'Los horarios anuncian trenes, pero Renfe presta el servicio por carretera mientras duran las obras.' : 'Situación: ' + r.estado.charAt(0).toLowerCase() + r.estado.slice(1) + '.';
      var p = r._rank / LIVE.length, prov = LIVE.filter(function (x) { return x.provincia === r.provincia; }), pos = prov.filter(function (x) { return x.paradas > r.paradas; }).length + 1;
      var where = p <= .01 ? 'Está en el 1 % de estaciones con más paradas' : p <= .1 ? 'Está en el 10 % de estaciones con más paradas' : p <= .5 ? 'Está en la mitad de la red con más paradas' : 'Está en la mitad de la red con menos paradas';
      return where + ': puesto ' + nf.format(r._rank) + ' de ' + nf.format(LIVE.length) + (r.provincia && prov.length > 1 ? ', y ' + pos + '.ª de ' + prov.length + ' en ' + r._prov : '') + '.';
    }
    function odd(r) { return r._live ? RULES.filter(function (x) { return x.f(r); }) : []; }
    function days(r) {
      if (!has(r.paradas)) return ''; var m = Math.max(r.paradas, r.sabado, r.domingo, 1);
      return '<section class="ev-days"><h3>Paradas según el día</h3><ul>' + [['Laborable', r.paradas, O.weekday], ['Sábado', r.sabado, O.saturday], ['Domingo', r.domingo, O.sunday]].map(function (x) { return '<li><span>' + x[0] + ' <small>' + esc(date(x[2], { day: 'numeric', month: 'short' })) + '</small></span><span class="ev-bar" aria-hidden="true"><i data-w="' + 100 * x[1] / m + '"></i></span><b>' + nf.format(x[1]) + '</b></li>'; }).join('') + '</ul></section>';
    }
    function drawCard(focus) {
      var r = by[st.e]; $$('tr.is-on').forEach(function (t) { t.classList.remove('is-on'); });
      drawMap();
      if (!r) { if (barra) barra.destroy(); barra = null; if (card.open) card.close(); card.textContent = ''; return; }
      var tr = $('#evbody tr[data-code="' + CSS.escape(r.codigo) + '"]'); if (tr) tr.classList.add('is-on');
      var near = r.ine ? ROWS.filter(function (x) { return x.ine === r.ine && x !== r; }).sort(function (a, b) { return (b.paradas || 0) - (a.paradas || 0); }) : [];
      if (barra) barra.destroy();
      card.innerHTML = '<header class="ev-ch"><div><p class="ev-place">' + esc([r.muni || nice(r.poblacion), r._prov, region(r.ccaa)].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(' · ')) + '</p><h2 id="evname" tabindex="-1">' + esc(r._name) + '</h2></div>' +
        '<button type="button" class="ev-x" data-close aria-label="Cerrar la ficha"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>' +
        '<div class="ev-cb"><p class="ev-role">' + esc(role(r)) + '</p>' +
        (has(r.paradas) ? '<dl class="ev-tiles">' + tile('Paradas al día', nf.format(r.paradas), 'laborable') + tile('Finde', nf.format(r.finde), 'media · ' + delta(r)) + tile('Destinos directos', nf.format(r.destinos), 'sin transbordo') + tile('Horario', r.primero ? esc(horario(r)) : '—', 'primer y último tren') + '</dl>' : '') +
        odd(r).map(function (x) { return '<p class="ev-odd"><b>' + esc(x.l) + '.</b> ' + esc(x.d) + '</p>'; }).join('') +
        '<div class="ev-cols"><div class="ev-col"><div id="evphoto"></div>' +
        (r.servicios.length + r.operadores.length + r.lineas.length ? '<section><h3>Servicio</h3><dl class="ev-facts">' + (r.servicios.length ? fact('Servicios', esc(r.servicios.join(', '))) : '') + (r.operadores.length ? fact('Operadores', esc(r.operadores.join(', '))) : '') + (r.lineas.length ? fact('Líneas', esc(r.lineas.join(', '))) : '') + '</dl></section>' : '') + days(r) +
        (r.ine ? '<section><h3>El municipio: ' + esc(r.muni) + '</h3><dl class="ev-facts">' + fact('Habitantes', nf.format(r.habitantes), String(D.ine.poblacion)) + fact('Mayores de 65', pf.format(r.mayores) + ' %', String(D.ine.poblacion)) + fact('Renta neta por persona', has(r.renta) ? nf.format(r.renta) + ' €' : 'sin publicar', has(r.renta) ? String(D.ine.renta) : '') + '</dl></section>' : '') +
        (near.length ? '<section><h3>Otras estaciones en el municipio</h3>' + jump(near.slice(0, 8)) + (near.length > 8 ? '<p class="ev-n">y ' + (near.length - 8) + ' más</p>' : '') + '</section>' : '') +
        '</div><div class="ev-col"><div id="evhours"></div><div id="evextra"><p class="ev-n" role="status">Cargando destinos y conexiones…</p></div></div></div></div>' +
        '<footer class="ev-act"><p class="ev-n">Código ' + esc(r.codigo) + (r.direccion ? ' · ' + esc(r.direccion) : '') + '</p><button type="button" class="btn" data-cmp="' + esc(r.codigo) + '"></button><a class="btn" target="_blank" rel="noopener" href="./visor-ferroviario/index.html#' + esc(encodeURIComponent(JSON.stringify({ r: 'e:' + r.codigo + '~' + r._name + '~' + r.lon + '~' + r.lat }))) + '">Ver en el visor ↗</a></footer>';
      if (!card.open) card.showModal();
      barra = window.MECristal.desliza(card.querySelector('.ev-cb')); card.querySelector('.ev-cb').scrollTop = 0; $$('.ev-days i').forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
      if (focus) $('#evname').focus({ preventScroll: true });
      cmpBtn(); extra(r); hours(r);
    }
    function jump(a) { return '<ul class="ev-jump">' + a.map(function (x) { return '<li><button type="button" data-open="' + esc(x.codigo) + '">' + esc(x._name) + '</button><span>' + (has(x.paradas) ? nf.format(x.paradas) + (x.paradas === 1 ? ' parada' : ' paradas') : esc(x.estado.toLowerCase())) + '</span></li>'; }).join('') + '</ul>'; }
    function extra(r) {
      opts.catalog().then(function (C) {
        if (!alive || st.e !== r.codigo) return;
        if (!cat) { cat = {}; C.stations.forEach(function (s) { cat[s.id] = s; }); }
        var s = cat['adif:' + r.codigo], box = $('#evextra'), P = s && s.photo; if (!s) { box.innerHTML = '<p class="ev-n">El catálogo no tiene foto ni destinos de esta estación.</p>'; return; }
        if (P && /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(P.url || '') && /^https:\/\/commons\.wikimedia\.org\//.test(P.page || '') && /^https:\/\//.test(P.licenseUrl || '')) {
          $('#evphoto').innerHTML = '<figure class="ev-ph"><img src="' + esc(P.url) + '" alt="' + esc(r._name) + '" decoding="async" referrerpolicy="no-referrer"><figcaption>Foto: <a href="' + esc(P.page) + '" target="_blank" rel="noopener">' + esc(P.author) + '</a> · <a href="' + esc(P.licenseUrl) + '" target="_blank" rel="noopener">' + esc(P.license) + '</a></figcaption></figure>';
          $('#evphoto img').addEventListener('error', function () { $('#evphoto').textContent = ''; });
        }
        var to = s.destinations.map(function (i) { return C.stations[i]; }).filter(Boolean).map(function (x) { var m = /^adif:(.+)$/.exec(x.id); return m && by[m[1]]; }).filter(Boolean).sort(function (a, b) { return (b.paradas || 0) - (a.paradas || 0); });
        box.innerHTML = (to.length ? '<details class="ev-all"><summary>Todos los destinos directos del catálogo (' + nf.format(to.length) + ')</summary>' + jump(to) + '<p class="ev-n">Ordenados por las paradas del destino. Catálogo del ' + esc(date(C.updated)) + ': puede no coincidir con la cifra de la semana.</p></details>' : '') +
          (s.nearby.length ? '<h3>Conexiones cercanas</h3><ul class="ev-near">' + s.nearby.slice(0, 8).map(function (x) { return '<li><b>' + esc(x.name) + '</b> ' + esc(x.mode) + (has(x.distance) ? ' · ' + nf.format(x.distance) + ' m' : '') + '</li>'; }).join('') + '</ul>' : '');
      }).catch(function () { if (alive && st.e === r.codigo) $('#evextra').innerHTML = '<p class="ev-n">No se han podido cargar la foto y los destinos.</p>'; });
    }
    /* ── oferta por horas (visor) ── */
    function fichas() {
      if (!offer) offer = fetch('./visor-ferroviario/capas/estaciones-oferta.json').then(function (x) { if (!x.ok) throw new Error(x.status); return x.json(); }).then(function (J) {
        var m = {}; if (J.referencia.laborable === O.weekday) J.fichas.forEach(function (f) { m[J.estaciones[f[0]][0]] = { f: f, to: f[8].map(function (d) { return [J.estaciones[d[0]][0], d[1]]; }) }; });
        return m;
      }).catch(function () { offer = null; return {}; });
      return offer;
    }
    function bars(f) {
      var p = profile(f); if (!p.max) return '';
      var tot = p.h.reduce(function (a, n) { return a + n; }, 0);
      return '<div class="ev-hours" role="img" aria-label="Trenes por hora. ' + p.h.map(function (n, i) { return (i + 4) % 24 + ' h: ' + n; }).join('; ') + '. La hora con más: las ' + p.at + ', con ' + p.max + '. ' + p.off + ' horas sin trenes.">' + p.h.map(function (n, i) {
        var a = (i + 4) % 24; return '<span data-pd="De ' + a + ' a ' + (a + 1) % 24 + ' h|' + (n ? n + (n === 1 ? ' tren' : ' trenes') + '|' + pct(n / tot) + ' de los del día' : 'Sin trenes') + (n === p.max ? '|La hora con más' : '') + '"><i data-h="' + 100 * n / p.max + '"' + (n === p.max ? ' class="is-max"' : '') + '></i></span>';
      }).join('') + '</div><div class="ev-hx" aria-hidden="true"><span>4 h</span><span>10 h</span><span>16 h</span><span>22 h</span></div>';
    }
    function sizeBars(box) { Array.prototype.forEach.call(box.querySelectorAll('.ev-hours i'), function (i) { i.style.height = i.getAttribute('data-h') + '%'; }); }
    function hours(r) {
      fichas().then(function (F) {
        var x = F[r.codigo], box = $('#evhours'), p; if (!alive || st.e !== r.codigo || !x || !r.paradas) return;
        p = profile(x.f);
        box.innerHTML = (x.f[10] || x.f[11] ? '<dl class="ev-facts">' + (x.f[10] ? fact('Mayor espera entre trenes', mins(x.f[10]), 'en cualquier sentido') : '') + (x.f[11] ? fact('Tren directo a Madrid', mins(x.f[11]), 'el más rápido a Atocha, Chamartín o Príncipe Pío') : '') + '</dl>' : '') +
          (p.max ? '<h3>Trenes por hora, ' + esc(wd) + '</h3>' + bars(x.f) + '<p class="ev-n">Máximo: ' + p.max + (p.max === 1 ? ' tren' : ' trenes') + ' entre las ' + p.at + ' y las ' + (p.at + 1) % 24 + ' h.</p>' : '') +
          (x.to.length ? '<h3>Destinos con más trenes directos</h3><ul class="ev-jump">' + x.to.filter(function (d) { return by[d[0]]; }).map(function (d) { return '<li><button type="button" data-open="' + esc(d[0]) + '">' + esc(by[d[0]]._name) + '</button><span>' + nf.format(d[1]) + (d[1] === 1 ? ' tren' : ' trenes') + '</span></li>'; }).join('') + '</ul>' : '');
        sizeBars(box);
      });
    }

    /* ── comparación ── */
    function cmp() { return st.c ? st.c.split(',') : []; }
    function cmpBtn() { var b = card.querySelector('[data-cmp]'), on, full; if (!b) return; on = cmp().indexOf(st.e) > -1; full = !on && cmp().length >= MAXC; b.textContent = on ? 'Quitar de la comparación' : full ? 'Comparación llena (' + MAXC + ')' : 'Comparar'; b.disabled = full; }
    function toggleCmp(code) { var a = cmp(), i = a.indexOf(code); if (i > -1) a.splice(i, 1); else if (a.length < MAXC) a.push(code); st.c = a.join(','); go(); drawCmp(); cmpBtn(); }
    function drawCmp() {
      var a = cmp().map(function (k) { return by[k]; }), box = $('#evcmp'); box.hidden = !a.length; if (!a.length) { box.textContent = ''; return; }
      var line = function (l, f, small) { return '<tr><th scope="row">' + l + (small ? ' <small>' + small + '</small>' : '') + '</th>' + a.map(function (r) { return '<td>' + f(r) + '</td>'; }).join('') + '</tr>'; }, n = function (k, u) { return function (r) { return has(r[k]) ? nf.format(r[k]) + (u || '') : num(''); }; };
      box.innerHTML = '<div class="ev-count"><h2>Comparación</h2><button type="button" class="btn" data-cmpclear>Vaciar</button></div>' + (a.length < 2 ? '<p class="ev-n">' + esc(a[0]._name) + ' ya está. Abre la ficha de otra estación y pulsa «Comparar» (hasta ' + MAXC + ').</p>' :
        '<div class="ev-scroll"><table><thead><tr><td></td>' + a.map(function (r) { return '<th scope="col"><button type="button" class="ev-lk" data-open="' + esc(r.codigo) + '">' + esc(r._name) + '</button><button type="button" class="ev-rm" data-uncmp="' + esc(r.codigo) + '" aria-label="Quitar ' + esc(r._name) + '">×</button></th>'; }).join('') + '</tr></thead><tbody>' +
        line('Paradas al día', n('paradas')) + line('Puesto en la red', function (r) { return r._live ? nf.format(r._rank) : num(''); }) + line('Finde', function (r) { return num(r.finde) + ' <small>' + delta(r) + '</small>'; }) + line('Destinos directos', n('destinos')) + line('Horario', function (r) { return r.primero ? esc(horario(r)) : num(''); }) +
        line('Trenes por hora', function (r) { return '<div data-hx="' + esc(r.codigo) + '">' + num('') + '</div>'; }, 'cada una con su escala') + line('Servicios', function (r) { return r.servicios.length ? esc(r.servicios.join(', ')) : num(''); }) +
        line('Habitantes', n('habitantes'), 'municipio') + line('Mayores de 65', function (r) { return has(r.mayores) ? pf.format(r.mayores) + ' %' : num(''); }, 'municipio') + line('Renta por persona', n('renta', ' €'), 'municipio') + '</tbody></table></div>');
      if (a.length > 1) fichas().then(function (F) { if (!alive) return; $$('[data-hx]').forEach(function (d) { var x = F[d.getAttribute('data-hx')], h = x && bars(x.f); if (h) { d.innerHTML = h + '<small>máx. ' + profile(x.f).max + '</small>'; sizeBars(d); } }); });
    }

    /* ── mapa (manual-estudio/estaciones-mapa.js) ── */
    var map = null;
    function summary() {   // los filtros, en palabras: subtítulo de la descarga
      var r = RULES.filter(function (x) { return x.k === st.regla; })[0], rv = function (p, l) { return has(st[p + 'min']) || has(st[p + 'max']) ? l + ': ' + $('[data-range="' + p + '"] .ev-rv').textContent.toLowerCase() : ''; };
      return [st.q.trim() && '«' + st.q.trim() + '»', region(st.ccaa), st.provincia && nice(st.provincia), st.servicio, st.estado, rv('p', 'paradas al día'), rv('h', 'habitantes'), r && r.l].filter(Boolean).join(' · ');
    }
    function drawMap() {
      var box = $('#evmapbox'); box.hidden = !st.m; $('#evmap').setAttribute('aria-pressed', String(!!st.m)); if (!st.m) return;
      if (!map) { map = window.MEEstacionesMapa.create(box, { rows: ROWS, by: by, date: function (d) { return date(d, { day: 'numeric', month: 'long', year: 'numeric' }); }, open: function (code) { back = 'mapa'; openCard(code); } }); box.map = map; box.insertAdjacentHTML('beforeend', '<div class="em-modo cr" role="group" aria-label="Tipo de mapa"><button type="button" data-m="1">Plano</button><button type="button" data-m="3">Relieve 3D</button></div><p class="em-aviso cr" role="status" hidden></p>'); }
      var tres = st.m === '3'; box.classList.toggle('es-3d', tres);
      box.querySelectorAll('[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-m') === st.m)); });
      map.update(list, { e: st.e, filtered: list.length < ROWS.length, servicio: st.servicio, title: list.length < ROWS.length ? nf.format(list.length) + (list.length === 1 ? ' estación · ' : ' estaciones · ') + summary() : 'Las ' + nf.format(ROWS.length) + ' estaciones del listado', week: O.week });
      box.querySelector('.em-stage').hidden = tres; dibuja3(tres);
    }
    var map3 = null, pide3 = null, modo = st.m || '3';   // el botón «Mapa» abre el relieve; después, el último que se eligió
    function dibuja3(si) {   // Three.js y los hexágonos se cargan la primera vez que se pide
      var box = $('#evmapbox'), av = box.querySelector('.em-aviso'); if (!si) { if (map3) map3.hide(); return; }
      if (map3) { pinta3(); return; } if (pide3) return;
      av.hidden = false; av.textContent = 'Preparando el mapa en 3D…';
      pide3 = Promise.all([opts.tres(), window.MEEstacionesMapa.load()]).then(function (x) {
        if (!alive) return; map3 = box.map3 = window.MEEstaciones3D.create(x[0], box, { rows: ROWS, base: x[1], date: function (d) { return date(d, { day: 'numeric', month: 'long', year: 'numeric' }); } });
        av.hidden = true; if (st.m === '3') pinta3(); else map3.hide();
      }).catch(function (e) { if (!alive) return; if (window.console) console.warn('Estaciones · 3D:', e && e.message); pide3 = null; modo = '1'; st.m = st.m && '1'; go(); drawMap(); av.hidden = false; av.textContent = 'Este navegador no puede dibujar el mapa en 3D: se queda el plano.'; });
    }
    function pinta3() { if (map3) map3.update(map.activas(), { filtered: list.length < ROWS.length, title: list.length < ROWS.length ? summary() : 'todas las estaciones' }); }
    $('#evbody').addEventListener('pointerover', function (ev) { var tr = ev.target.closest('tr[data-code]'); if (map && st.m && tr) map.hot(by[tr.getAttribute('data-code')]); });
    $('#evbody').addEventListener('pointerleave', function () { if (map && st.m) map.hot(null); });

    function openCard(code) { if (!by[code]) return; if (!card.contains(opts.root.activeElement) && back !== 'mapa') back = code; st.e = code; go(); drawCard(true); }
    function closeCard() { var b; if (!st.e) return; st.e = ''; go(); drawCard(); b = back && $('#evbody [data-open="' + CSS.escape(back) + '"]'); if (back === 'mapa' && map) (st.m === '3' && map3 || map).focus(); else (b || $('#evq')).focus({ preventScroll: true }); back = null; }

    /* ── acciones ── */
    var typing = 0;
    function typed() { if (!alive) return; st.q = $('#evq').value; draw(); }
    function later(ms) { clearTimeout(typing); typing = setTimeout(typed, ms); }
    $('#evq').addEventListener('input', function () { later(180); });
    $$('input[data-r]').forEach(function (i) { i.addEventListener('input', function () { slide(i); later(90); }); });
    $$('select[data-f]').forEach(function (s) { s.addEventListener('change', function () {
      var k = s.getAttribute('data-f'); st[k] = s.value;
      if (k === 'ccaa' && st.provincia && !ROWS.some(function (r) { return r.ccaa === st.ccaa && r.provincia === st.provincia; }) && st.ccaa) st.provincia = '';
      draw();
    }); });
    function onClick(e) {
      var t = e.target.closest('button,a'), k; if (!t) { t = e.target.closest('tr[data-code]'); if (t && !String(window.getSelection())) openCard(t.getAttribute('data-code')); return; }
      if (t.hasAttribute('data-open')) openCard(t.getAttribute('data-open'));
      else if (t.hasAttribute('data-close')) closeCard();
      else if (t.hasAttribute('data-cmp')) toggleCmp(t.getAttribute('data-cmp'));
      else if (t.hasAttribute('data-uncmp')) { toggleCmp(t.getAttribute('data-uncmp')); (view.querySelector('[data-uncmp],[data-cmpclear]') || $('#evq')).focus(); }
      else if (t.hasAttribute('data-cmpclear')) { st.c = ''; go(); drawCmp(); cmpBtn(); $('#evq').focus(); }
      else if (t.id === 'evmap') { st.m = st.m ? '' : modo; go(); drawMap(); }
      else if (t.hasAttribute('data-m')) { modo = st.m = t.getAttribute('data-m'); go(); drawMap(); }
      else if (t.hasAttribute('data-rule')) { k = t.getAttribute('data-rule'); st.regla = st.regla === k ? '' : k; draw(); }
      else if (t.hasAttribute('data-sort')) {
        k = t.getAttribute('data-sort'); var c = COLS.filter(function (x) { return x.k === k; })[0];
        st.orden = st.orden === k ? '-' + k : st.orden === '-' + k ? k : (c.num ? '-' : '') + k; draw();
      }
      else if (t.id === 'evmore') { var from = shown; shown += PAGE; drawRows(from); var n = $$('#evbody [data-open]')[from]; if (n) n.focus(); }
      else if (t.id === 'evclear') { clearTimeout(typing); active().forEach(function (x) { st[x] = ''; }); inputs(); draw(); $('#evq').focus(); }
      else if (t.id === 'evlink') copy(t);
      else if (t.id === 'evsheet') window.MEEstacionesSel = { codes: list.length < ROWS.length ? list.map(function (r) { return r.codigo; }) : null, sort: st.orden };
    }
    function copy(b) {
      var url = location.href.split('#')[0] + link(st), done = function (t) { b.textContent = t; setTimeout(function () { if (alive) b.textContent = 'Copiar enlace'; }, 2200); };
      if (!navigator.clipboard) { done('Cópialo de la barra de direcciones'); return; }
      navigator.clipboard.writeText(url).then(function () { done('Enlace copiado'); }, function () { done('Cópialo de la barra de direcciones'); });
    }
    function onKey(e) { if (e.key === 'Escape' && st.e && !e.defaultPrevented) closeCard(); }
    view.firstChild.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    card.addEventListener('cancel', function (e) { e.preventDefault(); closeCard(); });
    card.addEventListener('click', function (e) { if (e.target === card) closeCard(); });   // pulsar fuera
    if (st.e && !by[st.e]) st.e = '';
    st.c = cmp().filter(function (k) { return by[k]; }).join(',');
    inputs(); draw(); drawCard(true);
    return { destroy: function () { alive = false; clearTimeout(typing); document.removeEventListener('keydown', onKey); if (map) map.destroy(); if (map3) map3.destroy(); if (barra) barra.destroy(); pista.destroy(); if (card.open) card.close(); } };
  }

  return { mount: mount, logic: { rowsOf: rowsOf, pass: pass, sorted: sorted, figures: figures, read: read, link: link, nice: nice, profile: profile, mins: mins, reloj: reloj, RULES: RULES, STEPS: STEPS } };
})();
