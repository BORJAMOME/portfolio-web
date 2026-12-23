/* ═══════════════════════════════════════════════
   manual-estudio/estaciones-vista.js: vista de consulta de «Estaciones» (#/estudio/estaciones)
   ─────────────────────────────────────────────────
   Responde a «¿Qué papel juega cada estación en la red y cuáles se salen de lo normal?» con los datos de
   estaciones/renfe.js: cifras de lo filtrado, filtros (también por rango), tabla corta y ficha lateral.
   La tabla completa con cinta de Excel (manual-estudio/estaciones.js) está en #/estudio/estaciones/hoja y
   recibe lo filtrado aquí por window.MEEstacionesSel.
   · window.MEEstacionesVista.mount(view, { root, catalog }) → { destroy }. catalog() carga estaciones/catalogo.js
     (foto, destinos y conexiones) la primera vez que se abre una ficha.
   · El estado viaja en la dirección (#/estudio/estaciones/ver/<parámetros>): copiarla es compartir la vista.
   · Solo usa datos oficiales: lo que se edite en la hoja no aparece aquí.
   · Cifras, medianas, puestos y reglas: solo estaciones «Con trenes» en la semana de referencia.
   · CSP estricta: sin estilos en línea; las barras miden por CSSOM.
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
    { k: 'domingo', l: 'Domingo', num: 1 },
    { k: 'destinos', l: 'Destinos directos', num: 1 },
    { k: 'primero', l: 'Horario', dir: 1 },
    { k: 'habitantes', l: 'Habitantes', num: 1 }
  ];
  /* Reglas a la vista, sin índices compuestos: cada una se puede comprobar a mano en la tabla. */
  var RULES = [
    { k: 'menos5', l: 'Menos de 5 paradas', d: 'Estaciones con entre 1 y 4 paradas el laborable de referencia.', f: function (r) { return r.paradas > 0 && r.paradas < 5; } },
    { k: 'grande', l: 'Municipio grande, pocos trenes', d: 'Municipios de 20.000 habitantes o más donde ninguna estación pasa de 10 paradas al día. No cuenta FGC, Euskotren, metro ni autobús.', f: function (r) { return r.habitantes >= 20000 && r._max <= 10; } },
    { k: 'nudo', l: 'Municipio pequeño, muchos trenes', d: 'Municipios de menos de 2.000 habitantes con 50 paradas o más: suelen ser nudos, paradas de paso o estaciones que sirven a otra población.', f: function (r) { return r.habitantes !== '' && r.habitantes < 2000 && r.paradas >= 50; } },
    { k: 'finde', l: 'Pierden la mitad el domingo', d: 'Estaciones con 10 paradas o más el laborable y, como mucho, la mitad el domingo.', f: function (r) { return r.paradas >= 10 && r.domingo <= r.paradas / 2; } }
  ];
  var FIELDS = ['q', 'ccaa', 'provincia', 'servicio', 'estado', 'pmin', 'pmax', 'hmin', 'hmax', 'regla', 'orden', 'e'];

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
  function pct(x) { return pf.format(100 * x) + ' %'; }

  /* ── lógica pura (la usan también las pruebas) ── */
  function rowsOf(D) {
    var max = {}, rows = D.rows.map(function (a) { var r = {}; D.cols.forEach(function (k, i) { r[k] = a[i]; }); return r; });
    rows.forEach(function (r) {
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
    if (st.estado && skip !== 'estado' && r.estado !== st.estado) return false;
    if (!inRange(r.paradas, st.pmin, st.pmax) || !inRange(r.habitantes, st.hmin, st.hmax)) return false;
    var rule = st.regla && RULES.filter(function (x) { return x.k === st.regla; })[0];
    return !rule || (r._live && rule.f(r));
  }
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
    return { n: list.length, live: L.length, median: median(L.map(function (r) { return r.paradas; })), few: L.filter(RULES[0].f).length, total: all, n10: n10, share10: L.length >= 20 && all ? sum(top.slice(0, n10), 'paradas') / all : null, sunday: all ? sum(L, 'domingo') / all - 1 : null };
  }
  function read(hash) {   // se lee de la dirección sin decodificar antes: un «&» en la búsqueda no parte los parámetros
    var m = /^#\/estudio\/estaciones\/ver\/(.*)$/.exec(hash), p = new URLSearchParams(m ? m[1] : ''), st = {};
    FIELDS.forEach(function (k) { var v = (p.get(k) || '').slice(0, 80); if (/^[ph](min|max)$/.test(k) && !/^\d{1,8}$/.test(v)) v = ''; st[k] = v; });
    if (!COLS.some(function (c) { return c.k === st.orden.replace(/^-/, ''); })) st.orden = '-paradas';
    if (!RULES.some(function (r) { return r.k === st.regla; })) st.regla = '';
    return st;
  }
  function link(st) {
    var p = new URLSearchParams(); FIELDS.forEach(function (k) { if (st[k] && !(k === 'orden' && st[k] === '-paradas')) p.set(k, st[k]); });
    var s = p.toString(); return BASE + (s ? '/ver/' + s : '');
  }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var D = window.RenfeEstaciones, ROWS = rowsOf(D), by = {}, st = read(location.hash), list = [], shown = PAGE, back = null, alive = true, cat = null;
    ROWS.forEach(function (r) { by[r.codigo] = r; });
    var LIVE = ROWS.filter(function (r) { return r._live; }), O = D.offer, wd = date(O.weekday, { weekday: 'long' }) + ' ' + date(O.weekday), sun = 'domingo ' + date(O.sunday);
    var TIPS = {
      paradas: 'Trenes de Renfe, OUIGO e iryo con parada el ' + wd + '. Es un día concreto, no una media; no cuenta FGC ni Euskotren.',
      domingo: 'Paradas el ' + sun + ' y diferencia con el laborable de referencia.',
      destinos: 'Estaciones a las que se llega sin transbordo en la semana de referencia.',
      primero: 'Primer y último tren del ' + wd + '. De 24:00 en adelante es la madrugada siguiente.',
      habitantes: 'Población del municipio a 1 de enero de ' + D.ine.poblacion + ' (INE). No es la población que vive cerca de la estación.'
    };

    view.innerHTML = '<div class="ev"><div class="ev-main">' +
      '<div class="modehead"><div class="eyebrow">Estaciones</div><h1 class="th-title">¿Qué papel juega cada estación en la red?</h1>' +
      '<p class="ev-sub">Laborable de referencia: ' + esc(wd) + ' de ' + O.weekday.slice(0, 4) + (/-12-(2[3-9]|3\d)$|-01-0[1-6]$/.test(O.weekday) ? ', en fiestas: puede haber menos trenes de lo normal' : '') + '.</p></div>' +
      '<dl class="ev-kpis" id="evkpis"></dl>' +
      '<div class="ev-tools"><label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar por estación, municipio, provincia, línea o código</span><input id="evq" type="search" placeholder="Buscar estación, municipio, línea…" autocomplete="off"></label>' +
      '<button class="btn" type="button" id="evlink">Copiar enlace</button><a class="btn" id="evsheet" href="' + BASE + '/hoja">Hoja de Excel</a></div>' +
      '<details class="ev-filters" id="evfilters"><summary>Filtros <span id="evfn"></span></summary><div class="ev-frow">' +
      sel('ccaa', 'Comunidad') + sel('provincia', 'Provincia') + sel('servicio', 'Servicio') + sel('estado', 'Situación') +
      range('p', 'Paradas al día') + range('h', 'Habitantes del municipio') + '</div></details>' +
      '<div class="ev-rules" role="group" aria-label="Se salen de lo normal"><span class="ev-rl" aria-hidden="true">Se salen de lo normal</span>' + RULES.map(function (r) { return '<button type="button" data-rule="' + r.k + '" aria-pressed="false">' + esc(r.l) + ' <b>' + nf.format(LIVE.filter(r.f).length) + '</b></button>'; }).join('') + '</div>' +
      '<p class="ev-rd" id="evrd" hidden></p>' +
      '<div class="ev-count"><p id="evcount" role="status" aria-live="polite"></p><button class="btn" type="button" id="evclear" hidden>Quitar filtros</button></div>' +
      '<div class="ev-scroll"><table class="ev-t"><caption class="sr">Estaciones de tren. Las cabeceras ordenan la tabla y el nombre de cada estación abre su ficha.</caption><thead><tr>' +
      COLS.map(function (c) { return '<th scope="col" data-c="' + c.k + '"' + (c.num ? ' class="is-num"' : '') + (TIPS[c.k] ? ' title="' + esc(TIPS[c.k]) + '"' : '') + '><button type="button" data-sort="' + c.k + '">' + esc(c.l) + '<span aria-hidden="true"></span></button></th>'; }).join('') +
      '</tr></thead><tbody id="evbody"></tbody></table></div>' +
      '<div class="ev-more"><button class="btn" type="button" id="evmore">Mostrar 100 más</button></div>' +
      '<p class="ev-src">Fuentes: horarios publicados de Renfe, OUIGO e iryo; listado de estaciones de Renfe (datos abiertos); INE, población de ' + D.ine.poblacion + ' y renta de ' + D.ine.renta + '. Una «parada» es un tren que se detiene en la estación: un mismo tren cuenta una vez en cada una.</p>' +
      '</div><aside class="ev-card" id="evcard" aria-labelledby="evname" hidden></aside></div>';

    function sel(k, l) { return '<label class="ev-f">' + l + '<select data-f="' + k + '"></select></label>'; }
    function range(p, l) { return '<fieldset class="ev-f ev-r"><legend>' + l + '</legend><input type="number" inputmode="numeric" min="0" data-f="' + p + 'min" placeholder="Desde" aria-label="' + l + ': desde"><span aria-hidden="true">–</span><input type="number" inputmode="numeric" min="0" data-f="' + p + 'max" placeholder="Hasta" aria-label="' + l + ': hasta"></fieldset>'; }
    var $ = function (s) { return view.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(view.querySelectorAll(s)); };
    var card = $('#evcard'), wide = window.matchMedia('(min-width:1100px)'), roomy = window.matchMedia('(min-width:768px)');
    $('#evfilters').open = roomy.matches;

    function go() { try { history.replaceState(history.state, '', link(st)); } catch (e) { /* sin historial: la vista funciona igual */ } }
    var ANY = { ccaa: 'Todas', provincia: 'Todas', servicio: 'Todos', estado: 'Todas' };
    function facets() {   // cada lista ofrece solo lo que da resultados con el resto de filtros
      $$('select[data-f]').forEach(function (el) {
        var k = el.getAttribute('data-f'), n = {};
        ROWS.forEach(function (r) { if (pass(r, st, k)) (k === 'servicio' ? r.servicios : [r[k]]).forEach(function (v) { if (v) n[v] = (n[v] || 0) + 1; }); });
        if (st[k] && !n[st[k]]) n[st[k]] = 0;
        el.innerHTML = '<option value="">' + ANY[k] + '</option>' + Object.keys(n).sort(function (a, b) { return coll.compare(a, b); }).map(function (v) { return '<option value="' + esc(v) + '"' + (v === st[k] ? ' selected' : '') + '>' + esc(k === 'provincia' ? nice(v) : k === 'ccaa' ? region(v) : v) + ' (' + nf.format(n[v]) + ')</option>'; }).join('');
      });
    }
    function active() { return ['q', 'ccaa', 'provincia', 'servicio', 'estado', 'pmin', 'pmax', 'hmin', 'hmax', 'regla'].filter(function (k) { return String(st[k]).trim(); }); }
    function kpi(v, l, d) { return '<div><dt>' + l + '</dt><dd><strong>' + v + '</strong><span>' + d + '</span></dd></div>'; }
    function drawKpis() {
      var f = figures(list), few = f.live < 20;
      $('#evkpis').innerHTML =
        kpi(nf.format(f.live), 'Estaciones con trenes', f.n > f.live ? 'de ' + nf.format(f.n) + ' en el listado; el resto no tiene esa semana, va en autobús o es de otra red' : 'todas las de la selección') +
        kpi(f.median == null ? '—' : pf.format(f.median), 'Paradas al día en la estación mediana', f.live ? 'la mitad tiene menos; ' + nf.format(f.few) + ' no llegan a 5' : 'sin trenes en la selección') +
        kpi(f.share10 == null ? '—' : pct(f.share10), 'De las paradas, en el 10 % de estaciones con más', few ? 'no se calcula con menos de 20 estaciones' : 'son ' + nf.format(f.n10) + ' estaciones de ' + nf.format(f.live)) +
        kpi(f.sunday == null ? '—' : (f.sunday > 0 ? '+' : f.sunday < 0 ? '−' : '') + pct(Math.abs(f.sunday)), 'Paradas el domingo', f.live ? 'el ' + esc(sun) + ', frente al ' + esc(wd) : 'sin trenes en la selección');
    }
    function delta(r) { if (!has(r.domingo) || !r.paradas) return ''; var d = r.domingo / r.paradas - 1; return Math.abs(d) < .005 ? 'igual' : (d > 0 ? '+' : '−') + Math.round(Math.abs(d) * 100) + ' %'; }
    function num(v) { return has(v) ? nf.format(v) : '<span class="ev-na">—<span class="sr"> sin dato</span></span>'; }
    function rowHTML(r) {
      var note = r._live ? '' : '<span class="ev-st">' + esc(r.estado) + '</span>', muni = r.muni || nice(r.poblacion);
      return '<tr data-code="' + esc(r.codigo) + '"' + (st.e === r.codigo ? ' class="is-on"' : '') + '><th scope="row"><button type="button" data-open="' + esc(r.codigo) + '">' + esc(r._name) + '</button><small>' + (norm(muni) === norm(r.estacion) ? '' : esc(muni)) + '<span class="ev-mp">' + (norm(muni) === norm(r.estacion) ? '' : ' · ') + esc(r._prov) + '</span></small>' + note + '</th>' +
        '<td data-c="provincia">' + esc(r._prov) + '</td><td data-c="servicios">' + esc(r.servicios.join(', ')) + '</td>' +
        '<td data-c="paradas" class="is-num"><span class="ev-bar" aria-hidden="true"><i data-v="' + (r.paradas || 0) + '"></i></span><b>' + num(r.paradas) + '</b></td>' +
        '<td data-c="domingo" class="is-num">' + num(r.domingo) + ' <small>' + delta(r) + '</small></td>' +
        '<td data-c="destinos" class="is-num">' + num(r.destinos) + '</td><td data-c="primero">' + (r.primero ? esc(r.primero) + '–' + esc(r.ultimo) : num('')) + '</td><td data-c="habitantes" class="is-num">' + num(r.habitantes) + '</td></tr>';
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
      facets(); drawKpis(); drawRows(0);
      var n = active(), inBox = n.filter(function (k) { return k !== 'q' && k !== 'regla'; }).length, rule = RULES.filter(function (r) { return r.k === st.regla; })[0];
      $('#evclear').hidden = !n.length; $('#evfn').textContent = inBox ? '(' + inBox + ' activos)'.replace('1 activos', '1 activo') : '';
      $$('[data-rule]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-rule') === st.regla)); });
      $('#evrd').hidden = !rule; $('#evrd').textContent = rule ? rule.d : '';
      $$('thead th').forEach(function (th) { var k = th.getAttribute('data-c'), on = st.orden.replace('-', '') === k; if (on) th.setAttribute('aria-sort', st.orden.charAt(0) === '-' ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort'); });
      go();
    }
    function inputs() { $('#evq').value = st.q; $$('input[data-f]').forEach(function (i) { i.value = st[i.getAttribute('data-f')]; }); }

    /* ── ficha lateral ── */
    function fact(l, v, d) { return '<div><dt>' + l + '</dt><dd>' + v + (d ? '<small>' + d + '</small>' : '') + '</dd></div>'; }
    function role(r) {
      if (!r._live) return r.estado === 'En autobús por obras' ? 'Los horarios anuncian trenes, pero Renfe presta el servicio por carretera mientras duran las obras.' : 'Situación: ' + r.estado.charAt(0).toLowerCase() + r.estado.slice(1) + '.';
      var p = r._rank / LIVE.length, prov = LIVE.filter(function (x) { return x.provincia === r.provincia; }), pos = prov.filter(function (x) { return x.paradas > r.paradas; }).length + 1;
      var where = p <= .01 ? 'Está en el 1 % de estaciones con más paradas' : p <= .1 ? 'Está en el 10 % de estaciones con más paradas' : p <= .5 ? 'Está en la mitad de la red con más paradas' : 'Está en la mitad de la red con menos paradas';
      return where + ': puesto ' + nf.format(r._rank) + ' de ' + nf.format(LIVE.length) + (r.provincia && prov.length > 1 ? ', y ' + pos + '.ª de ' + prov.length + ' en ' + r._prov : '') + '.';
    }
    function odd(r) { return r._live ? RULES.filter(function (x) { return x.f(r); }) : []; }
    function days(r) {
      if (!has(r.paradas)) return ''; var m = Math.max(r.paradas, r.sabado, r.domingo, 1);
      return '<div class="ev-days"><h3>Paradas según el día</h3><ul>' + [['Laborable', r.paradas, O.weekday], ['Sábado', r.sabado, O.saturday], ['Domingo', r.domingo, O.sunday]].map(function (x) { return '<li><span>' + x[0] + ' <small>' + esc(date(x[2], { day: 'numeric', month: 'short' })) + '</small></span><span class="ev-bar" aria-hidden="true"><i data-w="' + 100 * x[1] / m + '"></i></span><b>' + nf.format(x[1]) + '</b></li>'; }).join('') + '</ul></div>';
    }
    function drawCard(focus) {
      var r = by[st.e]; $$('tr.is-on').forEach(function (t) { t.classList.remove('is-on'); });
      view.firstChild.classList.toggle('has-card', !!r); card.hidden = !r; modal();
      if (!r) { card.textContent = ''; return; }
      var tr = $('#evbody tr[data-code="' + CSS.escape(r.codigo) + '"]'); if (tr) tr.classList.add('is-on');
      var near = r.ine ? ROWS.filter(function (x) { return x.ine === r.ine && x !== r; }).sort(function (a, b) { return (b.paradas || 0) - (a.paradas || 0); }) : [];
      card.innerHTML = '<button type="button" class="ev-x" data-close aria-label="Cerrar la ficha">×</button><div id="evphoto"></div>' +
        '<p class="ev-place">' + esc([r.muni || nice(r.poblacion), r._prov, region(r.ccaa)].filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(' · ')) + '</p><h2 id="evname" tabindex="-1">' + esc(r._name) + '</h2>' +
        '<p class="ev-role">' + esc(role(r)) + '</p>' +
        odd(r).map(function (x) { return '<p class="ev-odd"><b>' + esc(x.l) + '.</b> ' + esc(x.d) + '</p>'; }).join('') +
        '<dl class="ev-facts">' + (has(r.paradas) ? fact('Paradas al día', nf.format(r.paradas)) + fact('Destinos directos', nf.format(r.destinos)) + fact('Primer y último tren', r.primero ? esc(r.primero + '–' + r.ultimo) : '—') : '') +
        (r.servicios.length ? fact('Servicios', esc(r.servicios.join(', '))) : '') + (r.operadores.length ? fact('Operadores', esc(r.operadores.join(', '))) : '') + (r.lineas.length ? fact('Líneas', esc(r.lineas.join(', '))) : '') + '</dl>' + days(r) +
        (r.ine ? '<h3>El municipio: ' + esc(r.muni) + '</h3><dl class="ev-facts">' + fact('Habitantes', nf.format(r.habitantes), String(D.ine.poblacion)) + fact('Mayores de 65', pf.format(r.mayores) + ' %', String(D.ine.poblacion)) + fact('Renta neta por persona', has(r.renta) ? nf.format(r.renta) + ' €' : 'sin publicar', has(r.renta) ? String(D.ine.renta) : '') + '</dl>' : '') +
        (near.length ? '<h3>Otras estaciones en el municipio</h3>' + jump(near.slice(0, 8)) + (near.length > 8 ? '<p class="ev-n">y ' + (near.length - 8) + ' más</p>' : '') : '') +
        '<div id="evextra"><p class="ev-n" role="status">Cargando destinos y conexiones…</p></div>' +
        '<p class="ev-act"><a class="btn" target="_blank" rel="noopener" href="./visor-ferroviario/index.html#' + esc(encodeURIComponent(JSON.stringify({ r: 'e:' + r.codigo + '~' + r._name + '~' + r.lon + '~' + r.lat }))) + '">Ver en el visor ↗</a></p>' +
        '<p class="ev-n">Código ' + esc(r.codigo) + (r.direccion ? ' · ' + esc(r.direccion) : '') + '</p>';
      card.scrollTop = 0; $$('.ev-days i').forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
      if (focus) $('#evname').focus({ preventScroll: wide.matches });
      extra(r);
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
        box.innerHTML = (to.length ? '<h3>Se llega sin transbordo a</h3>' + jump(to.slice(0, 8)) + (to.length > 8 ? '<details class="ev-all"><summary>Ver los ' + nf.format(to.length) + ' destinos</summary>' + jump(to.slice(8)) + '</details>' : '') + '<p class="ev-n">Ordenados por las paradas del destino. Catálogo del ' + esc(date(C.updated)) + ': puede no coincidir con la cifra de la semana.</p>' : '') +
          (s.nearby.length ? '<h3>Conexiones cercanas</h3><ul class="ev-near">' + s.nearby.slice(0, 8).map(function (x) { return '<li><b>' + esc(x.name) + '</b> ' + esc(x.mode) + (has(x.distance) ? ' · ' + nf.format(x.distance) + ' m' : '') + '</li>'; }).join('') + '</ul>' : '');
      }).catch(function () { if (alive && st.e === r.codigo) $('#evextra').innerHTML = '<p class="ev-n">No se han podido cargar la foto y los destinos.</p>'; });
    }
    function modal() { $('.ev-main').inert = !card.hidden && !wide.matches; }   // en pantallas estrechas la ficha tapa la página
    function openCard(code) { if (!by[code]) return; if (!card.contains(opts.root.activeElement)) back = code; st.e = code; go(); drawCard(true); }
    function closeCard() { var b; if (!st.e) return; st.e = ''; go(); drawCard(); b = back && $('#evbody [data-open="' + CSS.escape(back) + '"]'); (b || $('#evq')).focus(); }

    /* ── acciones ── */
    var typing = 0;
    function typed() {   // se leen todos los campos: pasar rápido de «desde» a «hasta» no pierde el primero
      if (!alive) return;
      st.q = $('#evq').value; $$('input[data-f]').forEach(function (i) { st[i.getAttribute('data-f')] = /^\d{1,8}$/.test(i.value) ? i.value : ''; });
      draw();
    }
    [$('#evq')].concat($$('input[data-f]')).forEach(function (i) { i.addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(typed, 180); }); });
    $$('select[data-f]').forEach(function (s) { s.addEventListener('change', function () {
      var k = s.getAttribute('data-f'); st[k] = s.value;
      if (k === 'ccaa' && st.provincia && !ROWS.some(function (r) { return r.ccaa === st.ccaa && r.provincia === st.provincia; }) && st.ccaa) st.provincia = '';
      draw();
    }); });
    function onClick(e) {
      var t = e.target.closest('button,a'), k; if (!t) { t = e.target.closest('tr[data-code]'); if (t && !String(window.getSelection())) openCard(t.getAttribute('data-code')); return; }
      if (t.hasAttribute('data-open')) openCard(t.getAttribute('data-open'));
      else if (t.hasAttribute('data-close')) closeCard();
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
    document.addEventListener('keydown', onKey); wide.addEventListener('change', modal);
    if (st.e && !by[st.e]) st.e = '';
    inputs(); draw(); drawCard(!wide.matches);
    return { destroy: function () { alive = false; clearTimeout(typing); document.removeEventListener('keydown', onKey); wide.removeEventListener('change', modal); } };
  }

  return { mount: mount, logic: { rowsOf: rowsOf, pass: pass, sorted: sorted, figures: figures, read: read, link: link, nice: nice, RULES: RULES } };
})();
