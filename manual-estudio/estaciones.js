/* ═══════════════════════════════════════════════
   manual-estudio/estaciones.js: tabla «Estaciones» del Manual de ferrocarriles (#/estudio/estaciones/hoja)
   ─────────────────────────────────────────────────
   Hoja tipo Excel con el listado oficial de estaciones de Renfe (estaciones/renfe.js, generado por
   tools/estaciones-renfe/build.mjs). Búsqueda global, filtro y orden por columna desde la cabecera
   (como el autofiltro de Excel) y descarga en .xlsx de lo que se está viendo (filtrado y ordenado).
   · window.MEEstaciones.mount(view, { root }) → { destroy }. root = ShadowRoot del manual.
   · Edición, formato, formato condicional, columnas calculadas y tabla dinámica: motor en hoja.js y cinta en hoja-ui.js.
   · Se abre en modo lectura: «Editar» enseña la cinta y permite cambiar datos (state.edit, no se guarda).
   · Las fechas de los textos de ayuda salen de los datos (D.offer), que se regeneran cada semana.
   · Hoja: letras de columna, celda activa con cuadro de nombre y barra de contenido, selección por rangos (ratón y teclado),
     Ctrl+C, barra de estado y ancho de columna (arrastrar el borde, doble clic = autoajuste, Alt+←/→ con el teclado).
   · Sin dependencias: el .xlsx se escribe a mano (zip sin compresión + SpreadsheetML).
   · CSP estricta: sin estilos ni scripts en línea; los anchos de columna van por CSSOM.
   · Los filtros se conservan mientras dure la sesión de la página (estado del módulo).
   ═══════════════════════════════════════════════ */
window.MEEstaciones = (function () {
  'use strict';

  var BASE = [
    { k: 'codigo', l: 'Código', w: 120, p: 52, t: 'code' },
    { k: 'estacion', l: 'Estación', w: 260, p: 150, flex: 1 },
    { k: 'poblacion', l: 'Población', w: 180, p: 100, flex: 1 },
    { k: 'provincia', l: 'Provincia', w: 170, p: 84, flex: 1 },
    { k: 'ccaa', l: 'Comunidad autónoma', w: 220, p: 100, flex: 1, tip: 'Calculada a partir de la provincia con los nombres oficiales del INE; no viene en el fichero de Renfe. Vacía en las estaciones de Francia y Portugal.' },
    { k: 'pais', l: 'País', w: 108, p: 62 },
    { k: 'cp', l: 'CP', w: 76, p: 54, t: 'code' },
    { k: 'direccion', l: 'Dirección', w: 300, p: 130, flex: 1 },
    { k: 'cercanias', l: 'Cercanías (Renfe)', w: 132, p: 74, t: 'bool', tip: 'Marca que publica Renfe, sin corregir. No indica si hoy paran trenes de Cercanías: Puerta de Atocha está marcada con «Sí» y no tiene, y las estaciones de ancho métrico están con «No» aunque sí los tengan. Para eso, mira «Servicios». Vacía en las estaciones que Renfe no publica en sus listas.' },
    { k: 'ancho', l: 'Ancho métrico', w: 132, p: 58, t: 'bool', tip: '«Sí» si Renfe la marca como de ancho métrico o la incluye en su lista de FEVE. Algunas, como Oviedo o Santander, tienen además ancho ibérico.' },
    { k: 'comun', l: 'Código común', w: 132, p: 58, t: 'code', tip: 'Código que comparten las estaciones de una misma ciudad o paso fronterizo (MADRI agrupa cinco estaciones de Madrid). Deducido de los datos: Renfe no lo explica en el conjunto.' },
    { k: 'lat', l: 'Latitud', w: 128, p: 80, t: 'num', max: 90 },
    { k: 'lon', l: 'Longitud', w: 140, p: 80, t: 'num', max: 180 },
    { k: 'listas', l: 'Listas de Renfe', w: 230, p: 100, flex: 1, t: 'list', tip: 'Listas por servicio de data.renfe.com en las que aparece la estación: «AV, LD y MD» (Alta Velocidad, Larga y Media Distancia), «FEVE (ancho métrico)» y «Cercanías». Son de entre 2019 y 2021: dicen lo que Renfe publicó, no los trenes de hoy.' },
    { k: 'estado', l: 'Estado', w: 210, p: 112, flex: 1, tip: 'Situación en los horarios de la semana del {semana}. «Con trenes»: para alguno. «En autobús por obras»: los horarios anuncian trenes, pero Renfe presta el servicio por carretera (Zaragoza–Teruel–Sagunto). «Con trenes en otro código»: hay otro código con el mismo nombre a menos de 300 m que sí los tiene. «De otra red»: hoy la atiende otra empresa (FGC en Lleida–La Pobla). «Sin trenes esa semana»: puede estar cerrada, en obras o ser solo de temporada; los horarios no dicen la causa. «Fuera de España»: Renfe la publica, sin trenes esa semana.' },
    { k: 'servicios', l: 'Servicios', w: 260, p: 110, flex: 1, t: 'list', tip: 'Tipos de tren de Renfe con parada en la semana del {semana}, según los horarios publicados. OUIGO e iryo se ven en «Operadores». El filtro selecciona las estaciones que tienen ese servicio, aunque tengan otros.' },
    { k: 'operadores', l: 'Operadores', w: 170, p: 84, flex: 1, t: 'list', tip: 'Empresas con trenes que paran en la estación en la semana del {semana}, según los horarios publicados de Renfe, OUIGO e iryo. FGC y Euskotren, donde comparten estación, salen del catálogo del manual.' },
    { k: 'lineas', l: 'Líneas', w: 180, p: 60, flex: 1, t: 'list', tip: 'Líneas de Cercanías y Rodalies con trenes en la semana del {semana}, y las de FGC y Euskotren donde comparten estación.' },
    { k: 'paradas', l: 'Paradas al día', w: 156, p: 62, t: 'int', tip: 'Trenes de Renfe, OUIGO e iryo con parada el {dia}. Es un día concreto, no una media, y no cuenta los de FGC ni Euskotren. 0 = ese día no para ninguno, aunque sí otro día de la semana. Vacía = sin trenes en toda la semana.' },
    { k: 'primero', l: 'Primer tren', w: 130, p: 62, t: 'code', tip: 'Hora del primer tren en el que se puede subir el {dia}. El día empieza a las 04:00: un tren de las 00:20 cuenta como el último de la noche anterior.' },
    { k: 'ultimo', l: 'Último tren', w: 130, p: 58, t: 'code', tip: 'Hora del último tren que para el {dia}. Las horas de 24:00 en adelante son de la madrugada siguiente.' },
    { k: 'apertura', l: 'Año de apertura', w: 168, p: 68, t: 'int', fmt: 'year', tip: 'Año de apertura documentado en Wikidata, sin contrastar una a una: puede ser el del edificio actual o el de la línea. Vacío significa «sin documentar», no «nueva».' },
    { k: 'vias', l: 'Vías con andén', w: 160, p: 62, t: 'int', tip: 'Vías con andén documentadas en Wikidata, sin contrastar una a una. Vacío significa «sin documentar».' }
  ];
  var COLS = BASE;   // columnas a la vista: las de Renfe más los cambios del usuario (manual-estudio/hoja.js)
  var RN_W = 40, MIN_W = 28;   // p = ancho en pantalla (px) antes de ajustar a la página; w = ancho en el .xlsx
  var EMPTY = '(Vacías)';
  var state = { q: '', f: {}, sort: null, edit: false };   // f: { clave: [valores] } · sort: { k, dir: 1 | -1 }
  var nf = new Intl.NumberFormat('es-ES'), af = new Intl.NumberFormat('es-ES', { useGrouping: false, maximumFractionDigits: 4 }), cf = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function colOf(k) { for (var i = 0; i < COLS.length; i++) if (COLS[i].k === k) return COLS[i]; return null; }

  /* ── valores ── */
  function isNum(c) { return c.t === 'num' || c.t === 'int'; }
  function shown(c, v) {   // texto visible (y de la lista del filtro)
    if (Array.isArray(v)) return v.join(', ');
    if (v === '' || v == null) return '';
    if (typeof v !== 'number') return c.t === 'bool' ? (v === 'SI' ? 'Sí' : v === 'NO' ? 'No' : v) : String(v);
    if (c.t === 'int') return c.fmt === 'year' ? String(v) : nf.format(v);
    return c.t === 'num' ? cf.format(v) : af.format(v);
  }
  function key(v) { return v === '' || v == null || (Array.isArray(v) && !v.length) ? EMPTY : String(v); }
  function keys(v) { return Array.isArray(v) ? (v.length ? v.map(String) : [EMPTY]) : [key(v)]; }   // listas: un valor por elemento
  function cmp(c, a, b) {
    if (Array.isArray(a)) a = a.join(', '); if (Array.isArray(b)) b = b.join(', ');
    var ea = a === '' || a == null, eb = b === '' || b == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;   // vacías siempre al final, como en Excel
    return typeof a === 'number' && typeof b === 'number' ? a - b : coll.compare(String(a), String(b));
  }

  /* ── resumen de lo filtrado, como la barra de estado de Excel ── */
  function summaryHTML(list) {
    if (!list.length) return '';
    var pct = function (n) { return Math.round(100 * n / list.length) + ' %'; };
    var cer = list.filter(function (r) { return r.servicios.indexOf('Cercanías') > -1; }).length;
    var by = {}; list.forEach(function (r) { var k = r.ccaa || (r.pais && r.pais !== 'ESPAÑA' ? cap(r.pais) : 'Sin comunidad'); by[k] = (by[k] || 0) + 1; });
    var top = Object.keys(by).sort(function (a, b) { return by[b] - by[a] || coll.compare(a, b); });
    var parts = ['<span><b>' + nf.format(list.length) + '</b> estaciones</span>', '<span><b>' + pct(cer) + '</b> con trenes de Cercanías</span>'];
    parts.push('<span>' + top.slice(0, 4).map(function (k) { return esc(k) + ' <b>' + nf.format(by[k]) + '</b>'; }).join(' · ') + (top.length > 4 ? ' · <span class="xs-sumn">' + (top.length - 4) + ' más</span>' : '') + '</span>');
    return parts.join('');
  }
  function cap(s) { s = String(s).toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  var book = null;   // motor de la hoja montada: lo usa la exportación

  function day(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function texts(D) {   // la semana de referencia va en los datos, no escrita a mano
    var wd = new Date(D.offer.weekday + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' });
    BASE.forEach(function (c) { if (c.tip) c.tip = c.tip.replace('{semana}', day(D.offer.week)).replace('{dia}', wd + ' ' + day(D.offer.weekday)); });
  }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var D = window.RenfeEstaciones, root = opts.root;
    var idx = {}; D.cols.forEach(function (k, i) { idx[k] = i; });
    var BASEROWS = D.rows.map(function (r) { var o = { _id: r[idx.codigo] }; BASE.forEach(function (c) { o[c.k] = r[idx[c.k]]; }); return o; });
    texts(D);
    BASE.forEach(function (c) {   // valores de lista con coma dentro: hoja.js no los parte al escribir o pegar
      if (c.t !== 'list') return; var seen = {}; BASEROWS.forEach(function (r) { r[c.k].forEach(function (v) { if (v.indexOf(',') > -1) seen[v] = 1; }); }); c.commas = Object.keys(seen);
    });
    var H = book = window.MEHoja.create({ base: BASEROWS, cols: BASE, shown: shown, keys: keys }), ui = null, ROWS;
    H.load(); COLS = H.columns(); ROWS = H.build();
    var list = [], pop = null, popCol = null, popBtn = null, alive = true;

    view.innerHTML =
      '<div class="xs xs-xl">' +
      '<div class="modehead"><div class="eyebrow">Estaciones · hoja</div><h1 class="th-title">Estaciones de tren</h1>' +
      '<p class="th-sub">' + nf.format(BASEROWS.length) + ' estaciones que Renfe publica o que aparecen en sus horarios: ' + nf.format(D.offer.states['Con trenes']) + ' tienen trenes en la semana del ' + day(D.offer.week) + '; el resto no tiene esa semana, va en autobús por obras, está duplicado, es de otra red o queda fuera de España (columna «Estado»). Fuente: datos abiertos de Renfe y horarios de Renfe, OUIGO e iryo. Filtra y ordena desde cada cabecera y descarga lo que estés viendo.</p></div>' +
      '<div class="xs-bar">' +
      '<label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar en la tabla (todas las columnas menos las coordenadas)</span><input id="xsq" type="search" placeholder="Buscar estación, población, código…" autocomplete="off"></label>' +
      '<p class="xs-count" id="xscount" role="status" aria-live="polite"></p>' +
      '<a class="btn" href="#/estudio/estaciones">← Vista de consulta</a>' +
      '<button class="btn" type="button" id="xsclear">Quitar filtros</button>' +
      '<button class="btn" type="button" id="xsedit" aria-pressed="false">Editar</button>' +
      '<button class="btn" type="button" id="xsfit" hidden>Ajustar columnas a la página</button>' +
      '<button class="btn" type="button" id="xsmap" aria-expanded="false" aria-controls="xsmapbox">Ver en el mapa</button>' +
      '<a class="btn" id="xsvisor" href="./visor-ferroviario/index.html?estaciones" target="_blank" rel="noopener">Abrir en el visor ↗</a>' +
      '<button class="btn solid" type="button" id="xsxl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg><span id="xsxlt">Descargar Excel</span></button>' +
      '</div>' +
      '<div class="xs-chips" id="xschips" aria-label="Filtros activos"></div>' +
      '<p class="xs-mine" id="xsmine" hidden></p>' +
      '<figure class="xs-map" id="xsmapbox" hidden><svg id="xsmapsvg" role="img"></svg><figcaption id="xsmapcap"></figcaption></figure>' +
      '<div id="xlsheet"><div class="xb" id="xrib" role="toolbar" aria-label="Cinta de opciones"></div>' +
      '<div class="xl-bar"><input class="xl-name" id="xlname" type="text" aria-label="Celda activa: escribe una referencia para ir a ella" autocomplete="off" spellcheck="false"><input class="xl-fx" id="xlfx" type="text" aria-label="Contenido de la celda activa" autocomplete="off" spellcheck="false"><span class="sr" id="xlsay" aria-live="polite"></span></div>' +
      '<div class="xs-grid" id="xsgrid" role="region" aria-label="Tabla de estaciones. Flechas para moverse por las celdas, Mayús y flechas para seleccionar, Ctrl+C para copiar, F2 para editar si la edición está activada, Alt y flechas para cambiar el ancho de la columna." tabindex="0">' +
      '<table class="xt"><caption class="sr">Estaciones de tren. Cada cabecera tiene un botón para ordenar y otro para filtrar.</caption><colgroup></colgroup>' +
      '<thead></thead><tbody id="xsbody"></tbody></table>' +
      '<p class="xs-none" id="xsnone" hidden>Ninguna estación coincide con la búsqueda y los filtros.</p></div>' +
      '</div><div id="xlpivot" hidden></div>' +
      '<div class="xl-tabs"><div role="tablist" aria-label="Hojas"><button type="button" role="tab" data-sheet="hoja" aria-selected="true">Estaciones</button><button type="button" role="tab" data-sheet="pivot" aria-selected="false" tabindex="-1">Tabla dinámica</button></div><span id="xrmsg" role="status" aria-live="polite"></span></div>' +
      '<div class="xl-status"><p class="xs-sum" id="xssum"></p><p class="xl-stats" id="xlstats"></p></div>' +
      '</div>';

    var $ = function (s) { return view.querySelector(s); };
    var grid = $('#xsgrid'), body = $('#xsbody'), wrap = $('.xs');
    var table = $('.xt'), cols = [], widths = [];
    function head() {   // columnas y cabecera: se rehacen al insertar, eliminar, ocultar o cambiar de nombre
      table.querySelector('colgroup').innerHTML = '<col>' + COLS.map(function () { return '<col>'; }).join('');
      cols = Array.prototype.slice.call(table.querySelectorAll('col')); cols.shift().style.width = RN_W + 'px';
      table.tHead.innerHTML =
        '<tr class="xl-ls" aria-hidden="true"><th class="rn" data-all></th>' + COLS.map(function (c, i) { return '<th data-lc="' + i + '">' + colL(i) + '<span class="xl-rz" data-rz="' + i + '"></span></th>'; }).join('') + '</tr>' +
        '<tr class="xl-hs"><th class="rn" scope="col"><span class="sr">Fila</span></th>' + COLS.map(function (c, i) {
          return '<th scope="col" data-k="' + c.k + '" class="' + (isNum(c) ? 'is-num ' : '') + (i < 2 ? 'fz fz' + i : '') + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><div class="xh">' +
            '<button type="button" class="xh-s" data-sort="' + c.k + '"><span>' + esc(c.l) + '</span><svg class="xh-ar" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 9 6.5H3z"/><path d="M6 9.5 3 5.5h6z" class="dn"/></svg></button>' +
            '<button type="button" class="xh-f" data-filter="' + c.k + '" aria-haspopup="dialog" aria-expanded="false" aria-label="Filtrar ' + esc(c.l) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg></button>' +
            '</div><span class="xl-rz" data-rz="' + i + '" aria-hidden="true"></span></th>';
        }).join('') + '</tr>';
    }
    function rebuild() { COLS = H.columns(); prune(); ROWS = H.build(); body.textContent = ''; head(); applyWidths(); }   // anchos con la tabla vacía: así solo se maqueta una vez
    function prune() {   // deshacer o eliminar puede llevarse la columna por la que se ordenaba o filtraba
      if (state.sort && !colOf(state.sort.k)) state.sort = null;
      Object.keys(state.f).forEach(function (k) { if (!H.all.some(function (c) { return c.k === k; })) delete state.f[k]; });
    }
    /* lo filtrado y ordenado en la vista de consulta llega como filtro de códigos */
    var got = window.MEEstacionesSel; window.MEEstacionesSel = null;
    if (got) {
      state.q = ''; state.f = got.codes ? { codigo: got.codes } : {};
      state.sort = { k: got.sort.replace('-', ''), dir: got.sort.charAt(0) === '-' ? -1 : 1 };
    }
    prune(); head();

    /* ── anchos de columna ── */
    // sin anchos a mano, las columnas llenan la página: las de códigos y números casi no ceden y el resto lo absorben las de texto
    function fitted() {
      var fix = 0, flex = 0; COLS.forEach(function (c) { if (c.flex) flex += c.p; else fix += c.p; });
      if (window.matchMedia('(max-width:899px)').matches) return COLS.map(function (c) { return Math.round(c.p * 1.3); });
      var room = grid.clientWidth - RN_W, sf = Math.min(1.1, Math.max(.85, room / (fix + flex))), used = 0, out;
      out = COLS.map(function (c) { return c.flex ? 0 : Math.floor(c.p * sf); }); out.forEach(function (n) { used += n; });
      // una columna de texto no baja de la palabra más larga de su cabecera; lo que gana lo ceden las demás
      var need = COLS.map(function (c) { return c.flex ? Math.ceil(Math.max.apply(null, c.l.split(' ').map(function (t) { return t.length; })) * 6.1 + 12) : 0; }), left = room - used, tight = {}, again = true, sx;
      while (again) {
        again = false; var free = left, p = 0; COLS.forEach(function (c, i) { if (c.flex) { if (tight[i]) free -= need[i]; else p += c.p; } });
        sx = Math.max(.42, free / (p || 1)); COLS.forEach(function (c, i) { if (c.flex && !tight[i] && c.p * sx < need[i]) { tight[i] = again = true; } });
      }
      COLS.forEach(function (c, i) { if (c.flex) { out[i] = tight[i] ? need[i] : Math.floor(c.p * sx); left -= out[i]; } });
      if (left > 0 && flex) out[COLS.findIndex(function (c) { return c.flex; })] += left;   // píxeles sueltos del redondeo
      return out;
    }
    function applyWidths() {
      var w = H.doc.w; widths = w ? COLS.map(function (c) { return w[c.k] || c.p; }) : fitted();
      var t = RN_W; widths.forEach(function (n, i) { cols[i].style.width = n + 'px'; t += n; });
      // ancho total fijo: con table-layout:fixed las columnas miden exactamente su <col> y las fijas no se solapan
      table.style.width = t + 'px';
      table.style.setProperty('--fz1', RN_W + widths[0] + 'px');
      $('#xsfit').hidden = !w;
    }
    function setWidth(i, n) { var w = H.doc.w; if (!w) { w = H.doc.w = {}; COLS.forEach(function (c, j) { w[c.k] = widths[j]; }); } w[COLS[i].k] = Math.max(MIN_W, Math.round(n)); applyWidths(); }
    function autoFit(i) {   // doble clic en el borde: el ancho del contenido más largo de lo que se está viendo
      setWidth(i, MIN_W);
      var max = 0, label = view.querySelector('th[data-k="' + COLS[i].k + '"] .xh-s');
      Array.prototype.forEach.call(body.rows, function (tr) { max = Math.max(max, tr.cells[i + 1].scrollWidth); });
      setWidth(i, Math.max(max + 6, label.scrollWidth + 10));   // relleno derecho y borde de la celda
    }
    var drag = null;
    table.addEventListener('pointerdown', function (e) {
      var h = e.target.closest('[data-rz]'); if (!h || e.button) return;
      e.preventDefault(); closePop(false);
      var i = +h.getAttribute('data-rz'); drag = { i: i, x: e.clientX, w: widths[i], el: h };
      h.setPointerCapture(e.pointerId); h.classList.add('on');
    });
    table.addEventListener('pointermove', function (e) { if (drag && e.clientX !== drag.x) setWidth(drag.i, drag.w + e.clientX - drag.x); });
    function endDrag() { if (drag) { drag.el.classList.remove('on'); drag = null; H.save(); } }
    table.addEventListener('pointerup', endDrag); table.addEventListener('pointercancel', endDrag);
    table.addEventListener('dblclick', function (e) { var h = e.target.closest('[data-rz]'); if (h) { autoFit(+h.getAttribute('data-rz')); H.save(); } });
    $('#xsfit').addEventListener('click', function () { H.doc.w = null; H.save(); applyWidths(); grid.scrollLeft = 0; grid.focus(); });

    /* ── celda activa y selección ── */
    var act = [0, 0], end = [0, 0], painted = [], selecting = false;   // [fila, columna]
    function range() { return { r0: Math.min(act[0], end[0]), r1: Math.max(act[0], end[0]), c0: Math.min(act[1], end[1]), c1: Math.max(act[1], end[1]) }; }
    function cellAt(r, c) { var tr = body.rows[r]; return tr && tr.cells[c + 1]; }
    function paintSel() {
      painted.forEach(function (x) { x.classList.remove('sl', 'ac'); }); painted = [];
      var add = function (x, k) { if (x) { x.classList.add(k); painted.push(x); } };
      var letters = view.querySelectorAll('[data-lc]');
      if (!list.length) { $('#xlname').value = ''; $('#xlstats').textContent = ''; if (ui) ui.selected(); return; }
      var g = range(), many = g.r0 !== g.r1 || g.c0 !== g.c1, sum = 0, nums = 0, full = 0;
      for (var c = g.c0; c <= g.c1; c++) add(letters[c], 'sl');
      for (var r = g.r0; r <= g.r1; r++) {
        var tr = body.rows[r]; add(tr.cells[0], 'sl');
        for (var j = g.c0; j <= g.c1; j++) {
          if (many) add(tr.cells[j + 1], 'sl');
          var v = list[r][COLS[j].k]; if (key(v) === EMPTY) continue;
          full++; if (typeof v === 'number' && COLS[j].t !== 'num' && COLS[j].fmt !== 'year') { sum += v; nums++; }   // sumar años o coordenadas no dice nada
        }
      }
      add(cellAt(act[0], act[1]), 'ac');
      $('#xlname').value = colL(act[1]) + (act[0] + 1);
      $('#xlsay').textContent = $('#xlname').value + ', ' + COLS[act[1]].l + ': ' + (H.text(list[act[0]], COLS[act[1]]) || 'vacía') + (H.edited(list[act[0]], COLS[act[1]].k) ? '. Cambiada por ti; dato oficial: ' + (shown(COLS[act[1]], H.original(list[act[0]], COLS[act[1]].k)) || 'vacío') : '');
      $('#xlstats').innerHTML = many ? (nums ? '<span>Promedio: <b>' + new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(sum / nums) + '</b></span>' : '') + '<span>Recuento: <b>' + nf.format(full) + '</b></span>' + (nums ? '<span>Suma: <b>' + nf.format(sum) + '</b></span>' : '') : '';
      if (ui) ui.selected();
    }
    function select(a, b) { act = a; end = b || a; paintSel(); }
    function reveal(p) {   // deja la celda a la vista, sin quedar debajo de la cabecera ni de las columnas fijas
      var x = cellAt(p[0], p[1]); if (!x) return;
      var g = grid.getBoundingClientRect(), b = x.getBoundingClientRect(), top = g.top + table.tHead.offsetHeight + 1;
      var stuck = getComputedStyle(cellAt(p[0], 0)).position === 'sticky', left = g.left + RN_W + (stuck ? widths[0] + (widths[1] || 0) : 0) + 1;
      if (b.top < top) grid.scrollTop -= top - b.top; else if (b.bottom > g.top + grid.clientHeight) grid.scrollTop += b.bottom - g.top - grid.clientHeight;
      if (stuck && p[1] < 2) return;
      if (b.left < left) grid.scrollLeft -= left - b.left; else if (b.right > g.left + grid.clientWidth) grid.scrollLeft += b.right - g.left - grid.clientWidth;
    }
    function posOf(t) { var td = t.closest('td'); return td ? [td.parentNode.sectionRowIndex, td.cellIndex - 1] : null; }
    table.addEventListener('mousedown', function (e) {
      if (e.button || e.target.closest('button,input,[data-rz]')) return;
      var p = posOf(e.target), n = list.length - 1, m = COLS.length - 1, l = e.target.closest('[data-lc]'), rn = e.target.closest('tbody .rn');
      if (n < 0) return;
      e.preventDefault(); closePop(false); grid.focus({ preventScroll: true });
      if (p) { selecting = true; select(e.shiftKey ? act : p, p); }
      else if (l) { var c = +l.getAttribute('data-lc'); select(e.shiftKey ? [0, act[1]] : [0, c], [n, c]); }
      else if (rn) { var r = rn.parentNode.sectionRowIndex; select(e.shiftKey ? [act[0], 0] : [r, 0], [r, m]); }
      else if (e.target.closest('[data-all]')) select([0, 0], [n, m]);
    });
    table.addEventListener('mouseover', function (e) {
      var p = posOf(e.target); if (!p) return;
      if (selecting && e.buttons === 1) { if (p[0] !== end[0] || p[1] !== end[1]) select(act, p); return; }
      var td = e.target.closest('td'), was = H.edited(list[p[0]], COLS[p[1]].k); if (was) td.title = 'Cambiada por ti. Dato oficial: ' + (shown(COLS[p[1]], H.original(list[p[0]], COLS[p[1]].k)) || 'vacío') + (H.stale(list[p[0]], COLS[p[1]].k) ? ' (ha cambiado desde que lo editaste)' : ''); else if (td.scrollWidth > td.clientWidth) td.title = td.textContent; else td.removeAttribute('title');
    });
    function stopSel() { selecting = false; }
    document.addEventListener('mouseup', stopSel);
    grid.addEventListener('keydown', function (e) {
      if (e.target !== grid || !list.length) return;
      var n = list.length - 1, m = COLS.length - 1, ctrl = e.ctrlKey || e.metaKey, p = (e.shiftKey ? end : act).slice(), k = e.key;
      if (e.altKey) { if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); setWidth(act[1], widths[act[1]] + (k === 'ArrowRight' ? 10 : -10)); H.save(); reveal(act); } return; }
      var page = Math.max(1, Math.floor((grid.clientHeight - table.tHead.offsetHeight) / body.rows[0].offsetHeight) - 1);
      if (ctrl && k.toLowerCase() === 'a') { e.preventDefault(); select([0, 0], [n, m]); return; }
      if (k === 'ArrowUp') p[0] = ctrl ? 0 : p[0] - 1; else if (k === 'ArrowDown') p[0] = ctrl ? n : p[0] + 1;
      else if (k === 'ArrowLeft') p[1] = ctrl ? 0 : p[1] - 1; else if (k === 'ArrowRight') p[1] = ctrl ? m : p[1] + 1;
      else if (k === 'PageUp') p[0] -= page; else if (k === 'PageDown') p[0] += page;
      else if (k === 'Home') { p[1] = 0; if (ctrl) p[0] = 0; } else if (k === 'End') { p[1] = m; if (ctrl) p[0] = n; }
      else return;
      e.preventDefault();
      p = [Math.min(n, Math.max(0, p[0])), Math.min(m, Math.max(0, p[1]))];
      select(e.shiftKey ? act : p, p); reveal(p);
    });
    function copy(e) {   // se pega en Excel como celdas (tabuladores)
      if (!list.length) return;
      var g = range(), out = [];
      for (var r = g.r0; r <= g.r1; r++) out.push(COLS.slice(g.c0, g.c1 + 1).map(function (c) { return H.text(list[r], c).replace(/[\t\n]/g, ' '); }).join('\t'));
      e.clipboardData.setData('text/plain', out.join('\r\n')); e.preventDefault();
    }
    grid.addEventListener('copy', function (e) { if (e.target === grid) copy(e); });
    function move(dr, dc) { if (!list.length) return; var p = [Math.min(list.length - 1, Math.max(0, act[0] + dr)), Math.min(COLS.length - 1, Math.max(0, act[1] + dc))]; select(p); reveal(p); }
    var q = $('#xsq'); q.value = state.q;

    /* ── filtrado y orden ── */
    function pass(r, except) {
      if (r._void) return true;   // una fila recién insertada se ve aunque haya filtros
      if (state.q) { var ws = norm(state.q).trim().split(/\s+/); for (var i = 0; i < ws.length; i++) if (r._s.indexOf(ws[i]) < 0) return false; }
      for (var k in state.f) { if (k === except) continue; var sel = state.f[k]; if (!keys(r[k]).some(function (x) { return sel.indexOf(x) > -1; })) return false; }
      return true;
    }
    function compute() {
      list = ROWS.filter(function (r) { return pass(r, null); });
      if (state.sort) { var c = colOf(state.sort.k), d = state.sort.dir; list.sort(function (a, b) {
        var ea = key(a[c.k]) === EMPTY, eb = key(b[c.k]) === EMPTY;   // vacías al final en los dos sentidos, como en Excel
        if (ea !== eb) return ea ? 1 : -1;
        return d * cmp(c, a[c.k], b[c.k]) || coll.compare(String(a.codigo), String(b.codigo));
      }); }
    }
    function mine() {   // lo que el usuario ha cambiado no puede confundirse con el dato oficial
      var c = H.changes(), t = [[c.cells, 'celda cambiada', 'celdas cambiadas'], [c.added, 'fila añadida', 'filas añadidas'], [c.deleted, 'fila eliminada', 'filas eliminadas'], [c.cols, 'columna añadida', 'columnas añadidas'], [c.dropped, 'columna eliminada', 'columnas eliminadas'], [c.renamed, 'columna con otro nombre', 'columnas con otro nombre']]
        .filter(function (x) { return x[0]; }).map(function (x) { return nf.format(x[0]) + ' ' + (x[0] === 1 ? x[1] : x[2]); }), el = $('#xsmine');
      if (c.stale) t.push('<b>' + (c.stale === 1 ? 'en 1 celda el dato oficial ha cambiado' : 'en ' + nf.format(c.stale) + ' celdas el dato oficial ha cambiado') + ' desde que la editaste</b>');
      if (c.lost) t.push(c.lost === 1 ? '1 estación que editaste ya no está en los datos' : nf.format(c.lost) + ' estaciones que editaste ya no están en los datos');
      el.hidden = !t.length;
      el.innerHTML = t.length ? '<span><b>Tus cambios</b> (no son datos oficiales): ' + t.join(' · ') + '.</span>' + (c.cells ? '<button type="button" class="btn" data-next>' + (c.stale ? 'Revisar el siguiente' : 'Ir al siguiente') + '</button>' : '') : '';
    }
    $('#xsmine').addEventListener('click', function (e) { if (e.target.closest('[data-next]')) ui.next(); });
    $('#xsedit').addEventListener('click', function () { state.edit = !state.edit; editBtn(); ui.mode(); });
    function editBtn() { var b = $('#xsedit'); b.setAttribute('aria-pressed', String(state.edit)); b.textContent = state.edit ? 'Terminar edición' : 'Editar'; }
    editBtn();
    function summary() { mine(); $('#xssum').innerHTML = summaryHTML(list); if (!$('#xsmapbox').hidden) drawMap(); }
    function nFilters() { return Object.keys(state.f).length + (state.q.trim() ? 1 : 0); }
    function cellClass(c, r, j) {
      var v = r[c.k];
      return (isNum(c) || typeof v === 'number' ? 'is-num' + (c.t === 'int' ? ' is-int' : '') : c.t === 'code' ? 'is-code' : c.t === 'bool' ? 'is-bool' + (v === 'SI' ? ' yes' : '') : '') + (j < 2 ? ' fz fz' + j : '');
    }
    function draw(keep) {   // keep: conserva la celda activa (tras editar, deshacer o eliminar)
      if (ui) ui.before();
      var at = keep === true ? act : [0, 0];
      compute();
      var html = '';
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        html += '<tr><th class="rn" scope="row">' + (i + 1) + '</th>';
        for (var j = 0; j < COLS.length; j++) {
          html += '<td class="' + cellClass(COLS[j], r, j) + '">' + esc(H.text(r, COLS[j])) + '</td>';
        }
        html += '</tr>';
      }
      painted = []; body.innerHTML = html;
      if (ui) ui.drawn();
      select([Math.max(0, Math.min(at[0], list.length - 1)), Math.min(at[1], COLS.length - 1)]);
      $('#xsnone').hidden = list.length > 0;
      var nf2 = nFilters();
      $('#xscount').innerHTML = nf2 ? '<b>' + nf.format(list.length) + '</b> de ' + nf.format(ROWS.length) + ' estaciones' : '<b>' + nf.format(ROWS.length) + '</b> estaciones';
      $('#xsclear').hidden = !nf2;
      var xl = $('#xsxl'); xl.disabled = !list.length;
      $('#xsxlt').textContent = nf2 ? 'Descargar Excel (' + nf.format(list.length) + ')' : 'Descargar Excel';
      summary();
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
        var c = colOf(k) || H.all.filter(function (x) { return x.k === k; })[0] || { l: k }, vals = state.f[k].map(function (v) { return H.label(c, v); });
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
      (state.f[k] || []).forEach(function (v) { if (!(v in counts)) { counts[v] = 0; raw[v] = v === EMPTY ? '' : (isNum(c) && isFinite(Number(v)) ? Number(v) : v); } });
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
    var typing = 0;   // redibujar la tabla entera cuesta cerca de un segundo: se espera a que se deje de teclear
    q.addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(function () { if (alive) { state.q = q.value; draw(); } }, 180); });
    /* ── mapa de lo filtrado: todas las estaciones en gris y las filtradas en color (sin fondo: la red dibuja el país) ── */
    // encuadre: península y alrededores; las estaciones lejanas (París, Lyon… de la lista AV/LD/MD) no se dibujan
    function inFrame(r) { return typeof r.lat === 'number' && typeof r.lon === 'number' && r.lat > 35 && r.lat < 44.5 && r.lon > -10 && r.lon < 4.5; }
    var FRAME = BASEROWS.filter(inFrame);
    var proj = (function () {
      var la = FRAME.map(function (r) { return r.lat; }), lo = FRAME.map(function (r) { return r.lon; });
      var y0 = Math.min.apply(null, la), y1 = Math.max.apply(null, la), x0 = Math.min.apply(null, lo), x1 = Math.max.apply(null, lo);
      var k = Math.cos((y0 + y1) / 2 * Math.PI / 180), W = 1000, pad = 12, s = (W - 2 * pad) / ((x1 - x0) * k), H = Math.round((y1 - y0) * s + 2 * pad);
      return { W: W, H: H, x: function (v) { return (pad + (v - x0) * k * s).toFixed(1); }, y: function (v) { return (pad + (y1 - v) * s).toFixed(1); } };
    })();
    function dots(rows, r) { return rows.map(function (o) { return 'M' + proj.x(o.lon) + ' ' + proj.y(o.lat) + 'm-' + r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0-' + 2 * r + ' 0'; }).join(''); }
    function drawMap() {
      var svg = $('#xsmapsvg'), on = list.length < ROWS.length;
      svg.setAttribute('viewBox', '0 0 ' + proj.W + ' ' + proj.H);
      svg.setAttribute('aria-label', 'Mapa de puntos: ' + nf.format(list.length) + ' estaciones filtradas sobre las ' + nf.format(ROWS.length) + ' de la tabla, situadas por su latitud y longitud.');
      var sel = list.filter(inFrame), out = list.length - sel.length;
      svg.innerHTML = '<path class="m-all" d="' + dots(FRAME, 2.2) + '"/>' + (on ? '<path class="m-sel" d="' + dots(sel, 3.4) + '"/>' : '');
      $('#xsmapcap').textContent = (on ? nf.format(list.length) + ' estaciones filtradas (en color) sobre el total (en gris).' : 'Todas las estaciones. Filtra la tabla para resaltar una selección.') + ' Cada punto es una estación situada por sus coordenadas: un punto aislado o fuera de su zona suele ser una coordenada mal puesta.' + (out ? ' ' + nf.format(out) + (out === 1 ? ' estación queda' : ' estaciones quedan') + ' fuera del encuadre (en Francia, lejos de la frontera).' : '');
    }
    $('#xsmap').addEventListener('click', function () {
      var box = $('#xsmapbox'), open = box.hidden;
      box.hidden = !open; this.setAttribute('aria-expanded', String(open)); this.textContent = open ? 'Ocultar mapa' : 'Ver en el mapa';
      if (open) drawMap();
    });
    /* lo filtrado viaja al visor por localStorage (mismo origen): es demasiado largo para la URL */
    $('#xsvisor').addEventListener('click', function (e) {
      try { localStorage.setItem('bm_estaciones_sel', JSON.stringify({ points: list.filter(function (r) { return typeof r.lat === 'number' && typeof r.lon === 'number'; }).map(function (r) { return [r.lon, r.lat, r.estacion, r.codigo]; }) })); }
      catch (err) { e.preventDefault(); this.textContent = 'No se ha podido guardar la selección'; }
    });
    function clear() { clearTimeout(typing); state.q = ''; state.f = {}; q.value = ''; draw(); }
    $('#xsclear').addEventListener('click', function () { clear(); q.focus(); });
    $('#xsxl').addEventListener('click', function () { ui.before(); exportXlsx(list, D); });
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
      if (b.right < g.left + RN_W || b.left > g.right) closePop(false); else place();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    grid.addEventListener('scroll', onScroll, { passive: true });
    function onResize() { applyWidths(); place(); }
    window.addEventListener('resize', onResize);

    ui = window.MEHojaUI.attach(H, {
      root: root, wrap: wrap, grid: grid, table: table, body: body, state: state, shown: shown, keys: keys, cellClass: cellClass,
      get cols() { return COLS; }, get list() { return list; }, active: function () { return act; }, range: range, select: select, reveal: reveal, move: move, cellAt: cellAt, posOf: posOf, copy: copy,
      rebuild: rebuild, draw: draw, summary: summary, selection: paintSel, clear: clear, fit: applyWidths, setWidth: setWidth, autoFit: autoFit, width: function (i) { return widths[i]; },
      closePop: function () { closePop(false); }, openPop: function (k) { reveal([act[0], act[1]]); openPop(view.querySelector('[data-filter="' + k + '"]')); }
    });
    applyWidths(); draw();
    return {
      destroy: function () {
        if (!alive) return; alive = false;
        ui.destroy(); closePop(false);
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('mouseup', stopSel);
        window.removeEventListener('resize', onResize);
      }
    };
  }

  /* ══ Excel (.xlsx) sin dependencias ═══════════ */
  function xml(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function cellStr(ref, v, st) { return '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'; }
  function cellNum(ref, v, st) { return '<c r="' + ref + '"' + (st ? ' s="' + st + '"' : '') + '><v>' + v + '</v></c>'; }

  function sheet1(list, B) {
    var n = list.length + 1, last = colL(COLS.length - 1);
    var rows = '<row r="1">' + COLS.map(function (c, i) { return cellStr(colL(i) + '1', c.l, 1); }).join('') + '</row>';
    list.forEach(function (r, ri) {
      var rn = ri + 2;
      rows += '<row r="' + rn + '">' + COLS.map(function (c, i) {
        var v = r[c.k], ref = colL(i) + rn;
        var st = B.id(book.style(r, c.k), c.t);
        if (v === '' || v == null || (Array.isArray(v) && !v.length)) return st > 3 ? '<c r="' + ref + '" s="' + st + '"></c>' : '';
        return typeof v === 'number' ? cellNum(ref, v, st) : cellStr(ref, shown(c, v), st);
      }).join('') + '</row>';
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<dimension ref="A1:' + last + n + '"/>' +
      '<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" xSplit="2" topLeftCell="C2" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C2" sqref="C2"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + COLS.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(8, Math.round((book.doc.w && book.doc.w[c.k] ? Math.max(c.w, book.doc.w[c.k]) : c.w) / 7)) + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + rows + '</sheetData>' +
      '<autoFilter ref="A1:' + last + n + '"/>' + (list.length ? B.cond(COLS, colL, n) : '') +
      '</worksheet>';
  }
  function sheet2(D, list) {
    var f = Object.keys(state.f).map(function (k) { var c = colOf(k) || { l: k }; return c.l + ': ' + state.f[k].map(function (v) { return book.label(c, v); }).join(', '); });
    if (state.q.trim()) f.unshift('Búsqueda: «' + state.q.trim() + '»');
    if (state.sort) { var sc = colOf(state.sort.k) || { l: state.sort.k }; f.push('Orden: ' + sc.l + (state.sort.dir === 1 ? ' (ascendente)' : ' (descendente)')); }
    var ch = book.changes(), own = [[ch.cells, 'celdas con el valor cambiado'], [ch.added, 'filas añadidas'], [ch.deleted, 'filas eliminadas'], [ch.cols, 'columnas añadidas'], [ch.dropped, 'columnas eliminadas'], [ch.renamed, 'columnas con otro nombre'], [ch.hidden, 'columnas ocultas'], [ch.stale, 'celdas cambiadas cuyo dato oficial es ahora otro']].filter(function (x) { return x[0]; }).map(function (x) { return x[0] + ' ' + x[1]; });
    var lines = [
      ['Fuente', D.source.label], ['Conjunto de datos', D.source.url], ['Fichero original', D.source.file], ['Licencia', D.source.license + ' (cita a Renfe como fuente)'],
      ['Fichero de estaciones de Renfe', 'Versión del ' + (D.updated || '')], ['Columna calculada', 'Comunidad autónoma: se deduce de la provincia (nombres del INE); no viene en el fichero de Renfe'], (D.lists ? ['Listas de Renfe', 'Listas de estaciones por servicio de data.renfe.com (AV/LD/MD, FEVE y Cercanías por núcleo), unidas por código; ' + D.lists.added + ' estaciones solo están en estas listas, no en el listado completo'] : ['Listas de Renfe', 'No disponibles']), ['Oferta', 'Estado, Servicios, Operadores, Líneas, Paradas al día, Primer y Último tren: horarios publicados de Renfe, OUIGO e iryo, semana del ' + D.offer.week + ' (día laborable de referencia: ' + D.offer.weekday + ')'], ['Ficha física', 'Año de apertura y Vías con andén: Wikidata, a través del catálogo del Manual de ferrocarriles (' + D.catalog.updated + ')'], ['Correcciones', 'Revisión propia: algunos valores de Renfe están corregidos, solo cuando una fuente lo demuestra (CartoCiudad del IGN o el propio fichero)'], ['Descargado el', new Date().toLocaleString('es-ES')],
      ['Cambios propios', own.length ? own.join(' · ') + '. No son datos oficiales' : 'Ninguno'], ['Filas exportadas', list.length + ' de ' + book.rows.length], ['Filtros aplicados', f.length ? f.join(' · ') : 'Ninguno']
    ];
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="100" customWidth="1"/></cols><sheetData>' +
      lines.map(function (l, i) { return '<row r="' + (i + 1) + '">' + cellStr('A' + (i + 1), l[0], 1) + cellStr('B' + (i + 1), l[1], 0) + '</row>'; }).join('') +
      '</sheetData></worksheet>';
  }
  function sheet3(P) {   // tabla dinámica, como valores
    var B = P.book, bold = B.id({ b: 1 }, ''), body = B.id(P.t.pct ? { n: 'pct', d: 1 } : { n: 'num', d: P.t.rows.some(function (r) { return r.some(function (v) { return typeof v === 'number' && v % 1; }); }) ? 1 : 0 }, '');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="' + P.t.rows[0].length + '" width="24" customWidth="1"/></cols><sheetData>' +
      P.t.rows.map(function (r, i) { return '<row r="' + (i + 1) + '">' + r.map(function (v, j) { var ref = colL(j) + (i + 1); return v === '' ? '' : typeof v === 'number' ? cellNum(ref, v, body) : cellStr(ref, v, i === 0 ? 1 : i === P.t.rows.length - 1 ? bold : 0); }).join('') + '</row>'; }).join('') + '</sheetData></worksheet>';
  }
  function workbookFiles(list, D) {
    var n = list.length + 1, last = colL(COLS.length - 1), B = book.book(xml), T = book.pivotSheet(list), s1 = sheet1(list, B), s3 = T ? sheet3({ t: T, book: B }) : '';
    return [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + (T ? '<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' : '') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Estaciones" sheetId="1" r:id="rId1"/><sheet name="Fuente" sheetId="2" r:id="rId2"/>' + (T ? '<sheet name="Tabla dinámica" sheetId="3" r:id="rId4"/>' : '') + '</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Estaciones!$A$1:$' + last + '$' + n + '</definedName></definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' + (T ? '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>' : '') + '</Relationships>'],
      ['xl/styles.xml', B.styles('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.000000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6E5E0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF87867E"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')],
      ['xl/worksheets/sheet1.xml', s1],
      ['xl/worksheets/sheet2.xml', sheet2(D, list)]
    ].concat(T ? [['xl/worksheets/sheet3.xml', s3]] : []);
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
    var filtered = list.length !== book.rows.length || Object.keys(state.f).length || state.q.trim();
    var name = 'estaciones-renfe' + (filtered ? '-filtradas' : '') + '-' + new Date().toISOString().slice(0, 10) + '.xlsx';
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  return { mount: mount, _xlsx: function (list, D) { return workbookFiles(list, D); }, _zip: zip };
})();
