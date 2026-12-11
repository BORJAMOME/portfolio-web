/* ═══════════════════════════════════════════════
   manual-estudio/estaciones.js: tabla «Estaciones» del Manual de ferrocarriles (#/estudio/estaciones)
   ─────────────────────────────────────────────────
   Hoja tipo Excel con el listado oficial de estaciones de Renfe (estaciones/renfe.js, generado por
   tools/estaciones-renfe/build.mjs). Búsqueda global, filtro y orden por columna desde la cabecera
   (como el autofiltro de Excel) y descarga en .xlsx de lo que se está viendo (filtrado y ordenado).
   · window.MEEstaciones.mount(view, { root }) → { destroy }. root = ShadowRoot del manual.
   · Sin dependencias: el .xlsx se escribe a mano (zip sin compresión + SpreadsheetML).
   · CSP estricta: sin estilos ni scripts en línea; los anchos de columna van por CSSOM.
   · Los filtros se conservan mientras dure la sesión de la página (estado del módulo).
   ═══════════════════════════════════════════════ */
window.MEEstaciones = (function () {
  'use strict';

  var COLS = [
    { k: 'codigo', l: 'Código', w: 120, t: 'code' },
    { k: 'estacion', l: 'Estación', w: 260 },
    { k: 'poblacion', l: 'Población', w: 180 },
    { k: 'provincia', l: 'Provincia', w: 170 },
    { k: 'ccaa', l: 'Comunidad autónoma', w: 220, tip: 'Calculada a partir de la provincia con los nombres oficiales del INE; no viene en el fichero de Renfe. Vacía en las estaciones de Francia y Portugal.' },
    { k: 'pais', l: 'País', w: 108 },
    { k: 'cp', l: 'CP', w: 76, t: 'code' },
    { k: 'direccion', l: 'Dirección', w: 300 },
    { k: 'cercanias', l: 'Cercanías', w: 112, t: 'bool' },
    { k: 'ancho', l: 'Ancho métrico', w: 132, t: 'bool' },
    { k: 'comun', l: 'Código común', w: 132, t: 'code', tip: 'Código que comparten las estaciones de una misma ciudad (por ejemplo, MADRI agrupa cinco estaciones de Madrid). Deducido de los datos: Renfe no lo explica en el conjunto.' },
    { k: 'lat', l: 'Latitud', w: 128, t: 'num' },
    { k: 'lon', l: 'Longitud', w: 140, t: 'num' },
    { k: 'calidad', l: 'Calidad', w: 196, t: 'q', tip: 'Revisión propia del fichero de Renfe: «Corregido» si se ha cambiado algún valor con una fuente que lo demuestra, «Revisar» si queda algo sin resolver. El detalle y el valor original, en Avisos.' },
    { k: 'avisos', l: 'Avisos', w: 420, t: 'long' },
    { k: 'servicios', l: 'Servicios', w: 260, t: 'list', tip: 'Tipos de tren que paran en la estación (catálogo del manual: horarios oficiales de Renfe, OUIGO e iryo, semana del 7 al 13 de diciembre de 2026). El filtro selecciona las estaciones que tienen cualquiera de los servicios marcados. Ojo: «Cercanías = Sí» de Renfe parece indicar pertenencia a un núcleo; 72 estaciones lo tienen sin trenes de Cercanías esa semana.' },
    { k: 'operadores', l: 'Operadores', w: 170, t: 'list', tip: 'Empresas con trenes que paran en la estación (catálogo del manual: horarios oficiales de Renfe, OUIGO e iryo, semana del 7 al 13 de diciembre de 2026).' },
    { k: 'nucleo', l: 'Núcleo de Cercanías', w: 190, t: 'list', tip: 'Núcleo de Cercanías o Rodalies de sus líneas (catálogo del manual: horarios oficiales de Renfe, OUIGO e iryo, semana del 7 al 13 de diciembre de 2026).' },
    { k: 'lineas', l: 'Líneas', w: 180, t: 'list', tip: 'Líneas de Cercanías, Rodalies y otras redes identificadas en la estación (catálogo del manual).' },
    { k: 'paradas', l: 'Paradas al día', w: 156, t: 'int', tip: 'Paradas programadas de Renfe, OUIGO e iryo el miércoles 9 de diciembre de 2026 (día laborable de referencia del catálogo del manual). Es un día concreto, no una media.' },
    { k: 'primero', l: 'Primer tren', w: 130, t: 'code', tip: 'Hora de la primera parada programada el día laborable de referencia.' },
    { k: 'ultimo', l: 'Último tren', w: 130, t: 'code', tip: 'Hora de la última parada programada el día laborable de referencia. Las horas de 24:00 en adelante son de la madrugada siguiente (formato de los horarios GTFS).' },
    { k: 'apertura', l: 'Año de apertura', w: 168, t: 'int', fmt: 'year', tip: 'Año de apertura documentado en el catálogo del manual. Solo está en 547 estaciones: vacío significa «sin documentar», no «desconocido» ni «nueva».' },
    { k: 'vias', l: 'Vías con andén', w: 160, t: 'int', tip: 'Vías con andén documentadas en el catálogo del manual (651 estaciones). Vacío significa «sin documentar».' }
  ];
  var RN_W = 52;
  var EMPTY = '(Vacías)';
  var state = { q: '', f: {}, sort: null };   // f: { clave: [valores] } · sort: { k, dir: 1 | -1 }
  var nf = new Intl.NumberFormat('es-ES'), cf = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function colOf(k) { for (var i = 0; i < COLS.length; i++) if (COLS[i].k === k) return COLS[i]; return null; }

  /* ── valores ── */
  function isNum(c) { return c.t === 'num' || c.t === 'int'; }
  function shown(c, v) {   // texto visible (y de la lista del filtro)
    if (Array.isArray(v)) return v.join(', ');
    if (v === '' || v == null) return '';
    if (c.t === 'int') return c.fmt === 'year' ? String(v) : nf.format(v);
    if (c.t === 'bool') return v === 'SI' ? 'Sí' : v === 'NO' ? 'No' : v;
    if (c.t === 'num') return cf.format(v);
    return String(v);
  }
  function key(v) { return v === '' || v == null || (Array.isArray(v) && !v.length) ? EMPTY : String(v); }
  function keys(v) { return Array.isArray(v) ? (v.length ? v.map(String) : [EMPTY]) : [key(v)]; }   // listas: un valor por elemento
  function cmp(c, a, b) {
    if (Array.isArray(a)) a = a.join(', '); if (Array.isArray(b)) b = b.join(', ');
    var ea = a === '' || a == null, eb = b === '' || b == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;   // vacías siempre al final, como en Excel
    return isNum(c) && typeof a === 'number' ? a - b : coll.compare(String(a), String(b));
  }

  var BOTH = 'Corregido y revisar';
  /* resumen de calidad bajo el título, con atajos para filtrar */
  function qualityHTML(rows) {
    var n = function (v) { return rows.filter(function (r) { return r.calidad === v; }).length; };
    var fix = n('Corregido') + n(BOTH), rev = n('Revisar') + n(BOTH);
    if (!fix && !rev) return '';
    return '<p class="xs-qual"><span>Revisión de calidad del fichero:</span>' +
      '<button type="button" class="xs-qb" data-q="Corregido|' + BOTH + '"><span class="xs-dot fix" aria-hidden="true"></span>' + nf.format(fix) + ' con correcciones</button>' +
      '<button type="button" class="xs-qb" data-q="Revisar|' + BOTH + '"><span class="xs-dot rev" aria-hidden="true"></span>' + nf.format(rev) + ' para revisar</button>' +
      '<span class="xs-qn">Solo se corrige lo que una fuente demuestra (CartoCiudad del IGN o el propio fichero). El motivo y el valor original de Renfe están en «Avisos».</span></p>';
  }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var D = window.RenfeEstaciones, root = opts.root;
    var idx = {}; D.cols.forEach(function (k, i) { idx[k] = i; });
    var ROWS = D.rows.map(function (r) {
      var o = {}; COLS.forEach(function (c) { o[c.k] = r[idx[c.k]]; });
      o._s = norm(COLS.filter(function (c) { return !isNum(c); }).map(function (c) { return shown(c, o[c.k]); }).join(' '));
      return o;
    });
    var list = [], pop = null, popCol = null, popBtn = null, alive = true;

    var upd = D.updated ? D.updated.split('-').reverse().join('-') : '';
    view.innerHTML =
      '<div class="xs">' +
      '<div class="modehead"><div class="eyebrow">Estaciones</div><h1 class="th-title">Estaciones de Renfe</h1>' +
      '<p class="th-sub">Las ' + nf.format(ROWS.length) + ' estaciones del listado oficial de Renfe, con su código, ubicación y si tienen Cercanías o ancho métrico. Filtra y ordena cada columna desde su cabecera, como en Excel, y descarga lo que estés viendo.</p>' + qualityHTML(ROWS) + '</div>' +
      '<div class="xs-bar">' +
      '<label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar en todas las columnas</span><input id="xsq" type="search" placeholder="Buscar estación, población, código…" autocomplete="off"></label>' +
      '<p class="xs-count" id="xscount" role="status" aria-live="polite"></p>' +
      '<button class="btn" type="button" id="xsclear">Quitar filtros</button>' +
      '<button class="btn solid" type="button" id="xsxl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg><span id="xsxlt">Descargar Excel</span></button>' +
      '</div>' +
      '<div class="xs-chips" id="xschips" aria-label="Filtros activos"></div>' +
      '<div class="xs-grid" id="xsgrid" role="region" aria-label="Tabla de estaciones" tabindex="0">' +
      '<table class="xt"><caption class="sr">Estaciones de Renfe. Cada cabecera tiene un botón para ordenar y otro para filtrar.</caption><colgroup><col class="xc-rn">' + COLS.map(function (c) { return '<col data-cw="' + c.w + '">'; }).join('') + '</colgroup>' +
      '<thead><tr><th class="rn" scope="col"><span class="sr">Fila</span></th>' + COLS.map(function (c, i) {
        return '<th scope="col" data-k="' + c.k + '" class="' + (isNum(c) ? 'is-num ' : '') + (i < 2 ? 'fz fz' + i : '') + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><div class="xh">' +
          '<button type="button" class="xh-s" data-sort="' + c.k + '"><span>' + esc(c.l) + '</span><svg class="xh-ar" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 9 6.5H3z"/><path d="M6 9.5 3 5.5h6z" class="dn"/></svg></button>' +
          '<button type="button" class="xh-f" data-filter="' + c.k + '" aria-haspopup="dialog" aria-expanded="false" aria-label="Filtrar ' + esc(c.l) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg></button>' +
          '</div></th>';
      }).join('') + '</tr></thead><tbody id="xsbody"></tbody></table>' +
      '<p class="xs-none" id="xsnone" hidden>Ninguna estación coincide con la búsqueda y los filtros.</p></div>' +
      '<p class="xs-src">Fuente: <a href="' + esc(D.source.url) + '" target="_blank" rel="noopener">' + esc(D.source.label) + ' ↗</a> · ' + esc(D.source.license) + (upd ? ' · actualizado el ' + upd : '') + '. Los valores se muestran como los publica Renfe (en mayúsculas), salvo las correcciones de la columna «Calidad», cada una con su motivo y el valor original en «Avisos». La comunidad autónoma no viene en el fichero: se calcula a partir de la provincia ya corregida.' + (D.catalog ? ' Servicios, operadores, líneas, paradas, horarios, año de apertura y vías vienen del catálogo de estaciones del manual (' + nf.format(D.catalog.matched) + ' estaciones con el mismo código; ' + nf.format(D.catalog.missing) + ' en España no están en él y quedan vacías).' : '') + '</p>' +
      '</div>';

    var $ = function (s) { return view.querySelector(s); };
    view.addEventListener('click', function (e) {   // atajos del resumen de calidad: filtran la columna Calidad
      var b = e.target.closest('[data-q]'); if (!b) return;
      state.f = { calidad: b.getAttribute('data-q').split('|') }; state.q = ''; $('#xsq').value = ''; draw();
      $('#xsgrid').scrollLeft = $('#xsgrid').scrollWidth;
    });
    var grid = $('#xsgrid'), body = $('#xsbody'), wrap = $('.xs');
    Array.prototype.forEach.call(view.querySelectorAll('col[data-cw]'), function (c) { c.style.width = c.getAttribute('data-cw') + 'px'; });
    view.querySelector('col.xc-rn').style.width = RN_W + 'px';
    // ancho total fijo: con table-layout:fixed las columnas miden exactamente su <col> y las fijas no se solapan
    view.querySelector('.xt').style.width = COLS.reduce(function (t, c) { return t + c.w; }, RN_W) + 'px';
    var q = $('#xsq'); q.value = state.q;

    /* ── filtrado y orden ── */
    function pass(r, except) {
      if (state.q) { var ws = norm(state.q).trim().split(/\s+/); for (var i = 0; i < ws.length; i++) if (r._s.indexOf(ws[i]) < 0) return false; }
      for (var k in state.f) { if (k === except) continue; var sel = state.f[k]; if (!keys(r[k]).some(function (x) { return sel.indexOf(x) > -1; })) return false; }
      return true;
    }
    function compute() {
      list = ROWS.filter(function (r) { return pass(r, null); });
      if (state.sort) { var c = colOf(state.sort.k), d = state.sort.dir; list.sort(function (a, b) {
        var ea = key(a[c.k]) === EMPTY, eb = key(b[c.k]) === EMPTY;   // vacías al final en los dos sentidos, como en Excel
        if (ea !== eb) return ea ? 1 : -1;
        return d * cmp(c, a[c.k], b[c.k]) || coll.compare(a.codigo, b.codigo);
      }); }
    }
    function nFilters() { return Object.keys(state.f).length + (state.q.trim() ? 1 : 0); }
    function draw() {
      compute();
      var html = '';
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        html += '<tr><th class="rn" scope="row">' + (i + 1) + '</th>';
        for (var j = 0; j < COLS.length; j++) {
          var c = COLS[j], txt = shown(c, r[c.k]);
          html += '<td class="' + (isNum(c) ? 'is-num' + (c.t === 'int' ? ' is-int' : '') : c.t === 'code' ? 'is-code' : c.t === 'bool' ? 'is-bool' + (r[c.k] === 'SI' ? ' yes' : '') : c.t === 'q' ? 'is-q q-' + (r[c.k] === 'Corregido' ? 'fix' : r[c.k] === 'Sin incidencias' ? 'ok' : 'rev') : c.t === 'long' ? 'is-long' : '') + (j < 2 ? ' fz fz' + j : '') + '"' + (txt.length > 18 ? ' title="' + esc(txt) + '"' : '') + '>' + esc(txt) + '</td>';
        }
        html += '</tr>';
      }
      body.innerHTML = html;
      $('#xsnone').hidden = list.length > 0;
      var nf2 = nFilters();
      $('#xscount').innerHTML = nf2 ? '<b>' + nf.format(list.length) + '</b> de ' + nf.format(ROWS.length) + ' estaciones' : '<b>' + nf.format(ROWS.length) + '</b> estaciones';
      $('#xsclear').hidden = !nf2;
      var xl = $('#xsxl'); xl.disabled = !list.length;
      $('#xsxlt').textContent = nf2 ? 'Descargar Excel (' + nf.format(list.length) + ')' : 'Descargar Excel';
      // cabeceras: orden y filtro activos
      Array.prototype.forEach.call(view.querySelectorAll('thead th[data-k]'), function (th) {
        var k = th.getAttribute('data-k'), c = colOf(k), s = state.sort && state.sort.k === k ? state.sort.dir : 0, f = !!state.f[k];
        th.classList.toggle('is-f', f); th.classList.toggle('s-asc', s === 1); th.classList.toggle('s-desc', s === -1);
        if (s) th.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
        th.querySelector('.xh-s').setAttribute('aria-label', 'Ordenar por ' + c.l + (s === 1 ? ', ahora de menor a mayor' : s === -1 ? ', ahora de mayor a menor' : ''));
        th.querySelector('.xh-f').setAttribute('aria-label', 'Filtrar ' + c.l + (f ? ' (' + state.f[k].length + ' seleccionados)' : ''));
      });
      chips();
    }
    function chips() {
      var html = Object.keys(state.f).map(function (k) {
        var c = colOf(k), vals = state.f[k].map(function (v) { return v === EMPTY ? EMPTY : shown(c, isNum(c) ? Number(v) : v); });
        var txt = vals.length <= 3 ? vals.join(', ') : vals.slice(0, 2).join(', ') + ' y ' + (vals.length - 2) + ' más';
        return '<span class="xs-chip"><b>' + esc(c.l) + ':</b> ' + esc(txt) + '<button type="button" data-unf="' + k + '" aria-label="Quitar el filtro de ' + esc(c.l) + '">×</button></span>';
      });
      var el = $('#xschips'); el.innerHTML = html.join(''); el.hidden = !html.length;
    }

    /* ── filtro por columna (ventana tipo autofiltro de Excel) ── */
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
      // valores posibles con el resto de filtros aplicados (como Excel), más los ya elegidos en esta columna
      var counts = {}, raw = {};
      ROWS.forEach(function (r) { if (!pass(r, k)) return; keys(r[k]).forEach(function (kk) { counts[kk] = (counts[kk] || 0) + 1; raw[kk] = Array.isArray(r[k]) ? kk : r[k]; }); });
      (state.f[k] || []).forEach(function (v) { if (!(v in counts)) { counts[v] = 0; raw[v] = v === EMPTY ? '' : (isNum(c) ? Number(v) : v); } });
      var vals = Object.keys(counts).sort(function (a, b) { return cmp(c, raw[a], raw[b]); });
      var sel = {}; vals.forEach(function (v) { sel[v] = !state.f[k] || state.f[k].indexOf(v) > -1; });
      var labels = {}; vals.forEach(function (v) { labels[v] = v === EMPTY ? EMPTY : shown(c, raw[v]); });
      var az = isNum(c) ? ['De menor a mayor', 'De mayor a menor'] : ['De la A a la Z', 'De la Z a la A'];

      pop = document.createElement('div');
      pop.className = 'xf'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Filtro de ' + c.l);
      pop.innerHTML =
        '<div class="xf-h"><span>' + esc(c.l) + '</span><button type="button" class="xf-x" data-close aria-label="Cerrar">×</button></div>' +
        '<div class="xf-sort" role="group" aria-label="Ordenar"><button type="button" data-dir="1">' + az[0] + '</button><button type="button" data-dir="-1">' + az[1] + '</button></div>' +
        '<label class="search xf-q"><span class="sr">Buscar valores de ' + esc(c.l) + '</span><input type="search" placeholder="Buscar" autocomplete="off"></label>' +
        '<div class="xf-list" role="group" aria-label="Valores de ' + esc(c.l) + '"></div>' +
        '<p class="xf-msg" role="status" aria-live="polite"></p>' +
        '<div class="xf-foot"><button type="button" class="btn" data-reset>Borrar filtro</button><button type="button" class="btn solid" data-ok>Aplicar</button></div>';
      wrap.appendChild(pop);
      var listEl = pop.querySelector('.xf-list'), qi = pop.querySelector('input'), ok = pop.querySelector('[data-ok]'), msg = pop.querySelector('.xf-msg');
      if (!state.f[k]) pop.querySelector('[data-reset]').disabled = true;

      function matches() { var t = norm(qi.value.trim()); return t ? vals.filter(function (v) { return norm(labels[v]).indexOf(t) > -1; }) : vals; }
      function paintList() {
        var m = matches(), all = m.length && m.every(function (v) { return sel[v]; }), some = m.some(function (v) { return sel[v]; });
        var MAX = 400, cut = m.length > MAX;
        listEl.innerHTML = (m.length ? '<label class="xf-all"><input type="checkbox" data-all' + (all ? ' checked' : '') + '><span>' + (qi.value.trim() ? '(Seleccionar todos los resultados)' : '(Seleccionar todo)') + '</span></label>' : '') +
          m.slice(0, MAX).map(function (v, i) { return '<label><input type="checkbox" data-i="' + vals.indexOf(v) + '"' + (sel[v] ? ' checked' : '') + '><span class="xf-v">' + esc(labels[v] || ' ') + '</span><span class="xf-n">' + nf.format(counts[v]) + '</span></label>'; }).join('');
        var allBox = listEl.querySelector('[data-all]'); if (allBox) allBox.indeterminate = !all && some;
        msg.textContent = !m.length ? 'Ningún valor coincide.' : cut ? 'Se muestran ' + MAX + ' de ' + nf.format(m.length) + ' valores: escribe para acotar.' : '';
        ok.disabled = !chosen().length;
      }
      function chosen() { var base = qi.value.trim() ? matches() : vals; return base.filter(function (v) { return sel[v]; }); }
      listEl.addEventListener('change', function (e) {
        var t = e.target;
        if (t.hasAttribute('data-all')) { matches().forEach(function (v) { sel[v] = t.checked; }); }
        else sel[vals[+t.getAttribute('data-i')]] = t.checked;
        paintList();
      });
      qi.addEventListener('input', function () {
        // como en Excel: al buscar, se marcan todos los resultados y Aplicar filtra solo por ellos
        if (qi.value.trim()) matches().forEach(function (v) { sel[v] = true; });
        paintList();
      });
      qi.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); ok.click(); } });
      pop.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-close')) { closePop(true); return; }
        if (t.hasAttribute('data-dir')) { state.sort = { k: k, dir: +t.getAttribute('data-dir') }; closePop(true); draw(); return; }
        if (t.hasAttribute('data-reset')) { delete state.f[k]; closePop(true); draw(); return; }
        if (t.hasAttribute('data-ok')) {
          var ch = chosen();
          if (ch.length === vals.length && !qi.value.trim()) delete state.f[k]; else state.f[k] = ch;
          closePop(true); draw();
        }
      });
      pop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); closePop(true); return; }
        if (e.key === 'Tab') {   // el foco no sale de la ventana mientras está abierta
          var f = Array.prototype.filter.call(pop.querySelectorAll('button,input'), function (x) { return !x.disabled; });
          var a = root.activeElement, first = f[0], last = f[f.length - 1];
          if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
        }
      });
      paintList();
      place();
      qi.focus();
    }
    function place() {
      if (!pop || !popBtn) return;
      if (window.matchMedia('(max-width:640px)').matches) { pop.classList.add('sheet'); pop.style.left = ''; pop.style.top = ''; return; }
      pop.classList.remove('sheet');
      var wr = wrap.getBoundingClientRect(), br = popBtn.getBoundingClientRect(), pw = pop.offsetWidth;
      var left = Math.min(Math.max(br.right - pw, wr.left), wr.right - pw) - wr.left;
      pop.style.left = Math.max(0, left) + 'px';
      pop.style.top = (br.bottom - wr.top + 6) + 'px';
    }

    /* ── eventos ── */
    q.addEventListener('input', function () { state.q = q.value; draw(); });
    $('#xsclear').addEventListener('click', function () { state.q = ''; state.f = {}; q.value = ''; draw(); q.focus(); });
    $('#xsxl').addEventListener('click', function () { exportXlsx(list, D); });
    $('#xschips').addEventListener('click', function (e) { var b = e.target.closest('[data-unf]'); if (!b) return; delete state.f[b.getAttribute('data-unf')]; draw(); q.focus(); });
    view.querySelector('thead').addEventListener('click', function (e) {
      var s = e.target.closest('[data-sort]'), f = e.target.closest('[data-filter]');
      if (f) { openPop(f); return; }
      if (s) {
        var k = s.getAttribute('data-sort'), cur = state.sort && state.sort.k === k ? state.sort.dir : 0;
        state.sort = cur === 0 ? { k: k, dir: 1 } : cur === 1 ? { k: k, dir: -1 } : null;   // A→Z, Z→A, sin orden
        draw();
      }
    });
    function outside(e) {
      if (!pop) return;
      var path = e.composedPath ? e.composedPath() : [];
      if (path.indexOf(pop) > -1 || path.indexOf(popBtn) > -1) return;
      closePop(false);
    }
    function onKey(e) { if (e.key === 'Escape' && pop) closePop(true); }
    function onScroll() {   // la ventana sigue a su columna; se cierra solo si la columna sale de la vista
      if (!pop || pop.classList.contains('sheet')) return;
      var g = grid.getBoundingClientRect(), b = popBtn.getBoundingClientRect();
      if (b.right < g.left + 52 || b.left > g.right) closePop(false); else place();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    grid.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', place);

    draw();
    return {
      destroy: function () {
        if (!alive) return; alive = false;
        closePop(false);
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', place);
      }
    };
  }

  /* ══ Excel (.xlsx) sin dependencias ═══════════ */
  function xml(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function cellStr(ref, v, st) { return '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'; }
  function cellNum(ref, v, st) { return '<c r="' + ref + '"' + (st ? ' s="' + st + '"' : '') + '><v>' + v + '</v></c>'; }

  function sheet1(list) {
    var n = list.length + 1, last = colL(COLS.length - 1);
    var rows = '<row r="1">' + COLS.map(function (c, i) { return cellStr(colL(i) + '1', c.l, 1); }).join('') + '</row>';
    list.forEach(function (r, ri) {
      var rn = ri + 2;
      rows += '<row r="' + rn + '">' + COLS.map(function (c, i) {
        var v = r[c.k], ref = colL(i) + rn;
        if (v === '' || v == null || (Array.isArray(v) && !v.length)) return '';
        if (c.t === 'num') return cellNum(ref, v, 2);
        if (c.t === 'int') return cellNum(ref, v, 0);
        return cellStr(ref, shown(c, v), c.t === 'code' ? 3 : 0);
      }).join('') + '</row>';
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="A1:' + last + n + '"/>' +
      '<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" xSplit="2" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + COLS.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(8, Math.round(c.w / 7)) + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + rows + '</sheetData>' +
      '<autoFilter ref="A1:' + last + n + '"/>' +
      '</worksheet>';
  }
  function sheet2(D, list) {
    var f = Object.keys(state.f).map(function (k) { var c = colOf(k); return c.l + ': ' + state.f[k].map(function (v) { return v === EMPTY ? EMPTY : shown(c, isNum(c) ? Number(v) : v); }).join(', '); });
    if (state.q.trim()) f.unshift('Búsqueda: «' + state.q.trim() + '»');
    if (state.sort) { var sc = colOf(state.sort.k); f.push('Orden: ' + sc.l + (state.sort.dir === 1 ? ' (ascendente)' : ' (descendente)')); }
    var lines = [
      ['Fuente', D.source.label], ['Conjunto de datos', D.source.url], ['Fichero original', D.source.file], ['Licencia', D.source.license + ' (cita a Renfe como fuente)'],
      ['Datos actualizados por Renfe', D.updated || ''], ['Columna calculada', 'Comunidad autónoma: se deduce de la provincia (nombres del INE); no viene en el fichero de Renfe'], (D.catalog ? ['Columnas del manual', 'Servicios, Operadores, Núcleo de Cercanías, Líneas, Paradas al día, Primer y Último tren, Año de apertura y Vías con andén: catálogo de estaciones del Manual de ferrocarriles (' + D.catalog.matched + ' cruzadas por código; día laborable de referencia ' + D.catalog.weekday + ')'] : ['Columnas del manual', 'No disponibles']), ['Calidad y Avisos', 'Revisión propia: valores corregidos solo cuando una fuente lo demuestra (CartoCiudad del IGN o el propio fichero); el valor original de Renfe y lo que queda por revisar, en Avisos'], ['Descargado el', new Date().toLocaleString('es-ES')],
      ['Filas exportadas', list.length + ' de ' + D.rows.length], ['Filtros aplicados', f.length ? f.join(' · ') : 'Ninguno']
    ];
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="100" customWidth="1"/></cols><sheetData>' +
      lines.map(function (l, i) { return '<row r="' + (i + 1) + '">' + cellStr('A' + (i + 1), l[0], 1) + cellStr('B' + (i + 1), l[1], 0) + '</row>'; }).join('') +
      '</sheetData></worksheet>';
  }
  function workbookFiles(list, D) {
    var n = list.length + 1, last = colL(COLS.length - 1);
    return [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Estaciones" sheetId="1" r:id="rId1"/><sheet name="Fuente" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Estaciones!$A$1:$' + last + '$' + n + '</definedName></definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6E5E0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF87867E"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', sheet1(list)],
      ['xl/worksheets/sheet2.xml', sheet2(D, list)]
    ];
  }

  /* zip «stored» (sin compresión): cabeceras locales + directorio central */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0, d = new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f[0]), data = enc.encode(f[1]), crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function exportXlsx(list, D) {
    if (!list.length) return;
    var blob = zip(workbookFiles(list, D));
    var filtered = list.length !== D.rows.length || Object.keys(state.f).length || state.q.trim();
    var name = 'estaciones-renfe' + (filtered ? '-filtradas' : '') + '-' + new Date().toISOString().slice(0, 10) + '.xlsx';
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  return { mount: mount, _xlsx: function (list, D) { return workbookFiles(list, D); }, _zip: zip };
})();
