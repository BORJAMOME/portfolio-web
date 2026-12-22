/* ═══════════════════════════════════════════════
   manual-estudio/hoja-ui.js: cinta de opciones y edición de la hoja «Estaciones» (window.MEHojaUI)
   ─────────────────────────────────────────────────
   attach(H, A): H = motor de manual-estudio/hoja.js · A = API de la tabla (manual-estudio/estaciones.js).
   Cinta (una sola parada de tabulación, flechas para recorrerla), edición en celda y en la barra de contenido, portapapeles,
   menús, buscar y reemplazar, formato condicional, columnas calculadas y hoja «Tabla dinámica».
   Solo lectura por defecto: sin «Editar» (A.state.edit) la cinta no se ve y ningún gesto cambia datos (locked()).
   Los cambios hechos en otra pestaña se incorporan solos (evento storage).
   CSP estricta: los estilos de celda van por CSSOM, nunca como atributos en el HTML.
   ═══════════════════════════════════════════════ */
window.MEHojaUI = (function () {
  'use strict';
  var M = window.MEHoja, num = M.num, blank = M.blank, norm = M.norm, toNum = M.toNum, parse = M.parse;
  var FONTS = ['Calibri', 'Arial', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New'], SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24];
  var PAL = [['#ffffff', 'Blanco'], ['#d9d9d9', 'Gris claro'], ['#7f7f7f', 'Gris'], ['#000000', 'Negro'], ['#c00000', 'Rojo oscuro'], ['#ff0000', 'Rojo'], ['#ffc000', 'Naranja'], ['#ffff00', 'Amarillo'], ['#92d050', 'Verde claro'], ['#00b050', 'Verde'], ['#00b0f0', 'Azul claro'], ['#0070c0', 'Azul'], ['#002060', 'Azul oscuro'], ['#5b064b', 'Morado'], ['#fce4d6', 'Melocotón'], ['#fff2cc', 'Crema'], ['#e2efda', 'Verde pálido'], ['#ddebf7', 'Azul pálido']];
  var NOFMT = { b: null, i: null, u: null, x: null, f: null, z: null, g: null, c: null, h: null, v: null, w: null, bd: null, n: null, d: null };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function svg(d) { return '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var I = {
    undo: svg('M3 6h6.500a3.500 3.500 0 0 1 0 7H6M3 6l3-3M3 6l3 3'), redo: svg('M13 6H6.500a3.500 3.500 0 0 0 0 7H10M13 6l-3-3M13 6l-3 3'), brush: svg('M3 2.500h9v3.500H3zM12 4h2v4H8v2M7 10h2v4H7z'), fill: svg('m3 8 5-5 5 5-5 5zM3 8h10M14.500 11v2'), border: svg('M2.500 2.500h11v11h-11zM8 2.500v11M2.500 8h11'),
    l: svg('M2 3h12M2 6.300h7M2 9.600h12M2 13h7'), c: svg('M2 3h12M4.500 6.300h7M2 9.600h12M4.500 13h7'), r: svg('M2 3h12M7 6.300h7M2 9.600h12M7 13h7'), j: svg('M2 3h12M2 6.300h12M2 9.600h12M2 13h12'),
    t: svg('M2 2.500h12M8 13V5.500M5.500 8 8 5.500 10.500 8'), m: svg('M2 8h12M8 1.500v4M8 14.500v-4'), b: svg('M2 13.500h12M8 3v7.500M5.500 8 8 10.500 10.500 8'), wrap: svg('M2 3h12M2 7.500h9.500a2.200 2.200 0 0 1 0 4.500H8M10 10l-2 2 2 2M2 12h3')
  };

  function attach(H, A) {
    var grid = A.grid, wrap = A.wrap, $ = function (s) { return wrap.querySelector(s); }, $$ = function (s, el) { return Array.prototype.slice.call((el || wrap).querySelectorAll(s)); };
    var panel = null, anchor = null, editing = null, brush = null, last = { g: '#ffff00', c: '#c00000' }, view = 'hoja', alive = true, fxFor = null;
    var rib = $('#xrib'), fx = $('#xlfx'), nameBox = $('#xlname');

    /* ══ cinta ══ */
    function btn(cmd, label, inner, kind) {   // kind: tog (interruptor) · menu (abre ventana) · txt (con texto)
      kind = kind || '';
      return '<button type="button" class="xb-b' + (/menu/.test(kind) ? ' xb-m' : '') + '" data-cmd="' + cmd + '" title="' + esc(label) + '" aria-label="' + esc(label.replace(/ \(.*/, '')) + '"' + (/tog/.test(kind) ? ' aria-pressed="false"' : '') + (/menu/.test(kind) ? ' aria-haspopup="dialog" aria-expanded="false"' : '') + '>' + inner + '</button>';
    }
    function txt(cmd, label, kind) { return btn(cmd, label, label, kind); }
    function group(name, html) { return '<div class="xb-g" role="group" aria-label="' + name + '"><div class="xb-c">' + html + '</div><span class="xb-n" aria-hidden="true">' + name + '</span></div>'; }
    rib.innerHTML =
      group('Deshacer', btn('undo', 'Deshacer (Ctrl+Z)', I.undo) + btn('redo', 'Rehacer (Ctrl+Y)', I.redo) + btn('brush', 'Copiar formato (después, selecciona el destino)', I.brush, 'tog')) +
      group('Fuente', '<select class="xb-s" data-st="f" aria-label="Fuente"><option value="">Fuente</option>' + FONTS.map(function (f) { return '<option>' + f + '</option>'; }).join('') + '</select><select class="xb-s" data-st="z" aria-label="Tamaño de fuente"><option value="">Tam.</option>' + SIZES.map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select>' +
        btn('b', 'Negrita (Ctrl+B)', '<b>N</b>', 'tog') + btn('i', 'Cursiva (Ctrl+I)', '<i>K</i>', 'tog') + btn('u', 'Subrayado (Ctrl+U)', '<u>S</u>', 'tog') + btn('x', 'Tachado', svg('M2 8h12M11 5c-.5-1.500-5.500-2-5.500.500 0 1 1 1.700 2.500 2.500M5 11c.5 1.800 6 2 6-.500'), 'tog') + btn('border', 'Bordes', I.border, 'menu') + btn('g', 'Color de relleno', I.fill + '<span class="xb-k" data-ink="g"></span>', 'menu') + btn('c', 'Color de fuente', '<b>A</b><span class="xb-k" data-ink="c"></span>', 'menu')) +
      group('Alineación', [['v:t', 'Alinear arriba'], ['v:m', 'Alinear en el medio'], ['v:b', 'Alinear abajo'], ['h:l', 'Alinear a la izquierda'], ['h:c', 'Centrar'], ['h:r', 'Alinear a la derecha'], ['h:j', 'Justificar']].map(function (a) { return btn(a[0], a[1], I[a[0].charAt(2)], 'tog'); }).join('') + btn('w', 'Ajustar texto', I.wrap, 'tog')) +
      group('Número', '<select class="xb-s" data-st="n" aria-label="Formato de número"><option value="">General</option><option value="num">Número (1.234)</option><option value="dec">Sin miles (1234)</option><option value="pct">Porcentaje</option><option value="eur">Euros</option></select>' + btn('d+', 'Aumentar decimales', '<span data-g="+,0"></span>') + btn('d-', 'Disminuir decimales', '<span data-g="−,0"></span>')) +
      group('Estilos', txt('cf', 'Formato condicional', 'menu')) +
      group('Celdas', txt('ins', 'Insertar', 'menu') + txt('del', 'Eliminar', 'menu') + txt('fmt', 'Formato', 'menu')) +
      group('Edición', txt('sort', 'Ordenar y filtrar', 'menu') + txt('find', 'Buscar y seleccionar', 'menu') + txt('clear', 'Borrar', 'menu')) +
      group('Análisis', txt('pivot', 'Tabla dinámica') + txt('calc', 'Columna calculada', 'menu')) +
      group('Vista', btn('gl', 'Líneas de cuadrícula', 'Cuadrícula', 'tog') + btn('fz', 'Inmovilizar código y estación', 'Inmovilizar', 'tog'));
    function rb(cmd) { return rib.querySelector('[data-cmd="' + cmd + '"]'); }
    var stops = $$('button,select', rib);
    stops.forEach(function (x, i) { x.tabIndex = i ? -1 : 0; });
    rib.addEventListener('keydown', function (e) {
      if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(e.key) < 0) return; e.preventDefault();
      var s = stops.filter(function (x) { return !x.disabled; }), i = s.indexOf(e.target);
      s[e.key === 'Home' ? 0 : e.key === 'End' ? s.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + s.length) % s.length].focus();
    });
    rib.addEventListener('focusin', function (e) { if (stops.indexOf(e.target) > -1) stops.forEach(function (x) { x.tabIndex = x === e.target ? 0 : -1; }); });

    function say(t) { $('#xrmsg').textContent = t; }
    function locked() { if (A.state.edit) return false; say('La hoja está en modo lectura: pulsa «Editar» para cambiarla.'); return true; }
    function mode() { rib.hidden = !A.state.edit; wrap.classList.toggle('ro', !A.state.edit); if (!A.state.edit) { brush = null; stop(true); closePanel(); } }
    function back() { grid.focus({ preventScroll: true }); }
    function sel() { var g = A.range(), L = A.list; return { g: g, rows: L.slice(g.r0, g.r1 + 1), cols: A.cols.slice(g.c0, g.c1 + 1), whole: L.length > 1 && L.length === H.rows.length && g.r0 === 0 && g.r1 === L.length - 1 }; }
    function cur() { var a = A.active(); return { r: A.list[a[0]], c: A.cols[a[1]], at: a }; }
    function ready() { if (A.list.length) return true; say('No hay filas a la vista: quita algún filtro o inserta una fila.'); return false; }
    function keysOf(cols) { return cols.map(function (c) { return c.k; }); }
    function plural(n, a, b) { return n === 1 ? '1 ' + a : n.toLocaleString('es-ES') + ' ' + b; }
    function raw(r, c) { var v = r[c.k]; return num(v) ? String(v).replace('.', ',') : A.shown(c, v); }

    /* ══ pintar ══ */
    var PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textDecoration', 'color', 'background', 'textAlign', 'verticalAlign', 'whiteSpace', 'borderTop', 'borderLeft', 'borderRight', 'borderBottom'];
    var HA = { l: 'left', c: 'center', r: 'right', j: 'justify' }, VA = { t: 'top', m: 'middle', b: 'bottom' }, SIDE = { t: 'borderTop', l: 'borderLeft', r: 'borderRight', b: 'borderBottom' };
    function paintCell(td, r, c) {
      var st = H.style(r, c.k), cd = H.cond(r, c.k), s = td.style;
      if (td.hasAttribute('style')) PROPS.forEach(function (p) { s[p] = ''; });
      td.classList.toggle('mod', H.edited(r, c.k));
      if (st) {
        if (st.f) s.fontFamily = '"' + st.f + '"'; if (st.z) s.fontSize = st.z + 'pt'; if (st.b) s.fontWeight = '700'; if (st.i) s.fontStyle = 'italic';
        if (st.u || st.x) s.textDecoration = (st.u ? 'underline' : '') + (st.x ? ' line-through' : '');
        if (st.g) { s.background = st.g; s.color = M.ink(st.g); } if (st.c) s.color = st.c;
        if (st.h) s.textAlign = HA[st.h]; if (st.v) s.verticalAlign = VA[st.v]; if (st.w) s.whiteSpace = 'normal';
        if (st.bd) Array.from(st.bd).forEach(function (b) { s[SIDE[b]] = '1px solid var(--text)'; });
      }
      if (cd) {
        if (cd.g) { s.background = cd.g; s.color = cd.c || M.ink(cd.g); }
        if (cd.bar != null) { var w = (cd.bar * 100).toFixed(1) + '%'; s.background = 'linear-gradient(90deg,' + M.BAR + ' ' + w + ',var(--xl-bg) ' + w + ')'; }
      }
    }
    function paintAll(force) {   // solo las columnas y filas que llevan algo encima
      var cols = A.cols, d = H.doc, on = cols.map(function (c) { return force || H.painted(c.k); }), any = on.some(Boolean);
      A.list.forEach(function (r, i) {
        var s = d.s[r._id], e = d.e[r._id]; if (!any && !s && !e) return; var tr = A.body.rows[i];
        cols.forEach(function (c, j) { if (on[j] || (s && s[c.k]) || (e && c.k in e)) paintCell(tr.cells[j + 1], r, c); });
      });
    }
    function refresh(rows, keys) {   // celdas tocadas, sin volver a dibujar la tabla
      var set = new Set(rows), js = []; A.cols.forEach(function (c, j) { if (keys.indexOf(c.k) > -1) js.push(j); });
      A.list.forEach(function (r, i) { if (set.has(r)) js.forEach(function (j) { var c = A.cols[j], td = A.body.rows[i].cells[j + 1]; td.textContent = H.text(r, c); td.className = A.cellClass(c, r, j) + (td.classList.contains('sl') ? ' sl' : '') + (td.classList.contains('ac') ? ' ac' : ''); paintCell(td, r, c); }); });
    }
    function done(msg) { if (!H.save()) say('Cambio hecho, pero no cabe en el almacenamiento del navegador: descarga el Excel para no perderlo.'); else if (msg != null) say(msg); sync(); }
    function full(msg, keep) { flags(); A.rebuild(); A.draw(keep); done(msg); }

    /* ══ cambios ══ */
    function style(patch) {
      if (locked() || !ready()) return; var s = sel(), ks = keysOf(s.cols);
      if (H.commit(function () { H.patch(s.rows, ks, patch, s.whole); })) { refresh(s.rows, ks); done(''); }
    }
    function outline() {   // borde exterior: cada celda del contorno lleva solo sus lados
      var s = sel(), n = s.rows.length - 1, m = s.cols.length - 1;
      H.commit(function () { s.rows.forEach(function (r, i) { s.cols.forEach(function (c, j) { var b = (i ? '' : 't') + (i === n ? 'b' : '') + (j ? '' : 'l') + (j === m ? 'r' : ''); if (b) H.patch([r], [c.k], { bd: b }, false); }); }); });
      refresh(s.rows, keysOf(s.cols)); done('');
    }
    function write(ch, msg) {   // ch: [[fila, columna, valor]]
      if (locked()) { A.selection(); return; }
      var free = ch.filter(function (x) { return !x[1].f; }), bad = free.filter(function (x) { return !M.valid(x[1], x[2]); });
      if (bad.length) { free = free.filter(function (x) { return bad.indexOf(x) < 0; }); msg = plural(bad.length, 'valor descartado', 'valores descartados') + ': ' + bad[0][1].l + ' va en grados, por ejemplo 40,416' + (bad[0][1].max ? ' (entre −' + bad[0][1].max + ' y ' + bad[0][1].max + ')' : '') + '.'; if (!free.length) { say(msg); A.selection(); return; } }
      if (!free.length) { if (ch.length) say('Es una columna calculada: cambia su fórmula en «Columna calculada».'); A.selection(); return; }
      if (!H.commit(function () { free.forEach(function (x) { H.set(x[0], x[1].k, x[2]); }); })) { A.selection(); return; }
      if (H.doc.cols.some(function (c) { return c.f; })) { full(msg || '', true); return; }   // puede cambiar cualquier columna calculada
      var rows = free.map(function (x) { return x[0]; }), ks = {}; free.forEach(function (x) { ks[x[1].k] = 1; });
      new Set(rows).forEach(H.index); H.prepare(); refresh(rows, Object.keys(ks)); if (H.doc.cf.length) paintAll(); A.selection(); A.summary(); done(msg || '');
    }
    function cells(fn) { var s = sel(), out = []; s.rows.forEach(function (r, i) { s.cols.forEach(function (c) { var x = fn(r, c, i, s); if (x) out.push([r, c, x[0]]); }); }); return out; }
    function wipe() { if (ready()) write(cells(function (r, c) { return [c.t === 'list' ? [] : '']; }), 'Contenido borrado.'); }
    function put(x, v) { if (/^=/.test(v)) { say('Las fórmulas van por columna: usa «Columna calculada».'); A.selection(); } else write([[x.r, x.c, parse(x.c, v)]]); }

    /* edición en la celda */
    function edit(start) {
      if (editing || locked() || !ready()) return; var x = cur(), td = A.cellAt(x.at[0], x.at[1]);
      if (x.c.f) { say('Es una columna calculada: cambia su fórmula en «Columna calculada».'); return; }
      closePanel(); A.reveal(x.at);
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'xl-ed'; inp.setAttribute('aria-label', x.c.l + ', fila ' + (x.at[0] + 1));
      inp.value = start != null ? start : raw(x.r, x.c); td.textContent = ''; td.classList.add('ed'); td.appendChild(inp); editing = { inp: inp, td: td, x: x }; inp.focus(); if (start == null) inp.select();
      inp.addEventListener('keydown', function (e) {
        e.stopPropagation(); var d = e.shiftKey ? -1 : 1;
        if (e.key === 'Escape') { e.preventDefault(); stop(false); back(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); stop(true); back(); A.move(e.key === 'Enter' ? d : 0, e.key === 'Tab' ? d : 0); }
      });
      inp.addEventListener('input', function () { fx.value = inp.value; });
      inp.addEventListener('blur', function () { stop(true); });
    }
    function stop(ok) {
      if (!editing) return; var e = editing, v = e.inp.value; editing = null; e.td.classList.remove('ed'); e.td.textContent = H.text(e.x.r, e.x.c);
      if (ok && v !== raw(e.x.r, e.x.c)) put(e.x, v); else A.selection();
    }

    /* ══ ventanas ══ */
    function closePanel(focus) {
      if (!panel) return; var a = anchor; panel.remove(); panel = null; anchor = null;
      if (a && a.hasAttribute('aria-expanded')) a.setAttribute('aria-expanded', 'false'); if (focus) { if (a) a.focus(); else back(); }
    }
    function open(at, title, html, o) {   // at: botón o { x, y }
      closePanel(); A.closePop(); o = o || {}; anchor = at.nodeType ? at : null; if (anchor && anchor.hasAttribute('aria-expanded')) anchor.setAttribute('aria-expanded', 'true');
      var p = panel = document.createElement('div'); p.className = 'xf xb-p' + (o.wide ? ' wide' : ''); p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', title); p._stay = o.stay;
      p.innerHTML = '<div class="xf-h"><span>' + esc(title) + '</span><button type="button" class="xf-x" data-x aria-label="Cerrar">×</button></div><div class="xb-in">' + html + '</div>'; wrap.appendChild(p);
      $$('[data-bg]', p).forEach(function (n) { n.style.background = n.getAttribute('data-bg'); });
      if (window.matchMedia('(max-width:640px)').matches) p.classList.add('sheet');
      else {
        var w = wrap.getBoundingClientRect(), b = anchor ? anchor.getBoundingClientRect() : { left: at.x, bottom: at.y }, y = Math.min(b.bottom + 4, Math.max(8, window.innerHeight - p.offsetHeight - 8));
        p.style.left = Math.max(0, Math.min(b.left - w.left, w.width - p.offsetWidth)) + 'px'; p.style.top = y - w.top + 'px';
      }
      p.addEventListener('keydown', function (e) {
        e.stopPropagation(); if (e.key === 'Escape') { closePanel(true); return; } if (e.key !== 'Tab') return;
        var f = $$('button,input,select,textarea', p).filter(function (x) { return !x.disabled && x.offsetParent; }), a = A.root.activeElement, z = f[f.length - 1];
        if (e.shiftKey && a === f[0]) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && a === z) { e.preventDefault(); f[0].focus(); }
      });
      p.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) closePanel(true); });
      var first = p.querySelector('.xb-in input,.xb-in select,.xb-in button:not([disabled])'); if (first) first.focus();
      return p;
    }
    function menu(at, title, items) {   // items: [texto, acción, desactivado] o null (separador)
      var p = open(at, title, '<div class="xb-list">' + items.map(function (x, i) { return x ? '<button type="button" data-n="' + i + '"' + (x[2] ? ' disabled' : '') + '>' + esc(x[0]) + '</button>' : '<hr>'; }).join('') + '</div>');
      p.addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (!b) return; closePanel(); back(); items[+b.getAttribute('data-n')][1](at); });
      p.addEventListener('keydown', function (e) { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; e.preventDefault(); var f = $$('[data-n]:not([disabled])', p), i = f.indexOf(A.root.activeElement); f[(i + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length].focus(); });
    }
    function field(label, inner) { return '<label class="xb-f"><span>' + label + '</span>' + inner + '</label>'; }
    function options(list, v) { return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); }
    function foot(ok) { return '<p class="xf-msg" role="status" aria-live="polite"></p><div class="xf-foot"><button type="button" class="btn solid" data-ok>' + ok + '</button></div>'; }
    function ask(at, title, label, value, fn) {   // fn(valor) devuelve un mensaje si no vale
      var p = open(at, title, field(label, '<input type="text" value="' + esc(value) + '">') + foot('Aplicar')), i = p.querySelector('input'); i.select();
      function go() { var err = fn(i.value.trim()); if (err) { p.querySelector('.xf-msg').textContent = err; i.focus(); } else { closePanel(); back(); } }
      i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } }); p.querySelector('[data-ok]').addEventListener('click', go);
    }

    function inks() { ['g', 'c'].forEach(function (p) { rib.querySelector('[data-ink="' + p + '"]').style.background = last[p]; }); }
    function colours(at, k, title) {
      var p = open(at, title, '<div class="xb-pal">' + PAL.map(function (c) { return '<button type="button" data-v="' + c[0] + '" data-bg="' + c[0] + '" title="' + c[1] + '" aria-label="' + c[1] + '"></button>'; }).join('') + '</div>' + field('Otro color', '<input type="color" value="' + last[k] + '">') + '<div class="xf-foot"><button type="button" class="btn" data-v="">' + (k === 'g' ? 'Sin relleno' : 'Automático') + '</button></div>');
      function use(v) { var o = {}; o[k] = v || null; if (v) last[k] = v; style(o); inks(); }
      p.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (!b) return; use(b.getAttribute('data-v')); closePanel(); back(); });
      p.querySelector('input').addEventListener('change', function () { use(this.value); });
    }

    /* formato condicional */
    function cfPanel(at) {
      if (!ready()) return; var s = sel(), ks = keysOf(s.cols), nums = s.cols.some(function (c) { return H.rows.some(function (r) { return num(r[c.k]); }); });
      var types = M.CFT.filter(function (t) { return nums || /^(eq|tx|bl|dp)$/.test(t[0]); }), kind = function (k) { return M.CFT.filter(function (x) { return x[0] === k; })[0]; };
      var p = open(at, 'Formato condicional', '<p class="xb-hint">Se aplica a toda la columna: <b>' + esc(s.cols.map(function (c) { return c.l; }).join(', ')) + '</b></p>' + field('Regla', '<select data-t>' + options(types) + '</select>') + '<div data-args></div><div data-preset>' + field('Color', '<select data-p>' + options(Object.keys(M.PRE).map(function (k) { return [k, M.PRE[k][2]]; })) + '</select>') + '</div>' + foot('Añadir regla') + '<div class="xb-rules"></div>', { wide: 1 });
      var ty = p.querySelector('[data-t]'), args = p.querySelector('[data-args]'), msg = p.querySelector('.xf-msg');
      function shape() { var t = kind(ty.value); args.innerHTML = (t[2] ? field(t[2] === 2 ? 'Desde' : 'Valor', '<input type="text" data-a value="' + (t[0] === 'tp' ? 10 : '') + '">') : '') + (t[2] === 2 ? field('Hasta', '<input type="text" data-b>') : ''); p.querySelector('[data-preset]').hidden = /^(sc|br)$/.test(t[0]); msg.textContent = ''; }
      function list() {
        p.querySelector('.xb-rules').innerHTML = !H.doc.cf.length ? '' : '<b>Reglas activas</b>' + H.doc.cf.map(function (f, i) {
          var t = kind(f.t), names = H.all.filter(function (c) { return f.k.indexOf(c.k) > -1; }).map(function (c) { return c.l; }).join(', ');
          return '<div><span>' + esc(names + ': ' + t[1].toLowerCase() + (t[2] ? ' ' + M.text(f.a) : '') + (t[2] === 2 ? ' y ' + M.text(f.b) : '')) + '</span><button type="button" class="xf-x" data-rm="' + i + '" aria-label="Eliminar la regla ' + (i + 1) + '">×</button></div>';
        }).join('');
      }
      function apply() { H.prepare(); paintAll(true); list(); done(''); }
      ty.addEventListener('change', shape); shape(); list();
      p.addEventListener('click', function (e) {
        var rm = e.target.closest('[data-rm]'); if (rm) { H.commit(function (d) { d.cf.splice(+rm.getAttribute('data-rm'), 1); }); apply(); ty.focus(); return; }
        if (!e.target.closest('[data-ok]')) return;
        var f = { k: ks, t: ty.value, p: p.querySelector('[data-p]').value }, a = args.querySelector('[data-a]'), b = args.querySelector('[data-b]'), text = f.t === 'tx' || f.t === 'eq';
        if (a) { f.a = text ? a.value.trim() : toNum(a.value); if (f.a === '' || f.a == null || (f.t === 'tp' && !(f.a >= 1 && f.a <= 1000 && f.a % 1 === 0))) { msg.textContent = text ? 'Escribe un valor.' : f.t === 'tp' ? 'Escribe un número entero entre 1 y 1000.' : 'Tiene que ser un número.'; a.focus(); return; } }
        if (b) { f.b = toNum(b.value); if (f.b == null) { msg.textContent = 'Tiene que ser un número.'; b.focus(); return; } }
        H.commit(function (d) { d.cf.push(f); }); apply(); msg.textContent = 'Regla añadida.';
      });
    }

    /* insertar, eliminar, ocultar y renombrar */
    function goto(id, k) { var i = id ? A.list.findIndex(function (r) { return r._id === id; }) : 0, j = k ? A.cols.findIndex(function (c) { return c.k === k; }) : 0; if (i > -1 && j > -1 && A.list.length) { A.select([i, j]); A.reveal([i, j]); } }
    function insRows(below) {
      var some = A.list.length > 0, s = sel(), n = some ? s.rows.length : 1, before = null, first;
      if (some) { var i = H.rows.indexOf(below ? s.rows[n - 1] : s.rows[0]) + (below ? 1 : 0); before = H.rows[i] ? H.rows[i]._id : null; }
      H.commit(function (d) { for (var j = 0; j < n; j++) { var id = 'n' + (++d.seq); first = first || id; d.add.push({ id: id, before: before }); } });
      full(plural(n, 'fila insertada', 'filas insertadas') + (A.state.sort ? '. Con la tabla ordenada, las filas vacías quedan al final.' : '.')); goto(first);
    }
    function delRows() { if (!ready()) return; var s = sel(); H.commit(function (d) { s.rows.forEach(function (r) { d.del[r._id] = 1; }); }); full(plural(s.rows.length, 'fila eliminada', 'filas eliminadas') + '. Ctrl+Z para recuperar.', true); }
    function free(b) { var n = 1; while (H.all.some(function (c) { return norm(c.l) === norm(b + ' ' + n); })) n++; return b + ' ' + n; }
    function insCol(right) {
      var s = sel(), i = H.all.findIndex(function (c) { return c.k === s.cols[right ? s.cols.length - 1 : 0].k; }) + (right ? 1 : 0), k;
      H.commit(function (d) { k = 'x' + (++d.seq); d.cols.push({ k: k, l: free('Columna'), before: H.all[i] ? H.all[i].k : null }); });
      full('Columna insertada. En «Formato» puedes cambiarle el nombre.'); goto(null, k);
    }
    function dropCols(hide) {
      var s = sel(), n = s.cols.length; if (n >= A.cols.length) { say('Tiene que quedar al menos una columna.'); return; }
      H.commit(function (d) { s.cols.forEach(function (c) { (hide ? d.hid : d.dc)[c.k] = 1; }); });
      s.cols.forEach(function (c) { delete A.state.f[c.k]; if (A.state.sort && A.state.sort.k === c.k) A.state.sort = null; });
      full((hide ? plural(n, 'columna oculta', 'columnas ocultas') : plural(n, 'columna eliminada', 'columnas eliminadas')) + '. Ctrl+Z para recuperar.', true);
    }
    function badName(v, k) { return !v || /[\[\]#]/.test(v) ? 'Escribe un nombre sin corchetes ni almohadillas.' : H.all.some(function (x) { return x.k !== k && norm(x.l) === norm(v); }) ? 'Ya hay una columna con ese nombre.' : ''; }

    /* columna calculada */
    function calcPanel(at) {
      var c = cur().c, mine = c.f ? c : null;
      var p = open(at, mine ? 'Editar columna calculada' : 'Columna calculada', field('Nombre', '<input type="text" data-l value="' + esc(mine ? mine.l : free('Cálculo')) + '">') + field('Fórmula', '<textarea rows="3" spellcheck="false" data-f>' + esc(mine ? H.toLabels(mine.f) : '=') + '</textarea>') +
        field('Añadir una columna a la fórmula', '<select data-c>' + options([['', 'Elegir…']].concat(H.all.filter(function (x) { return x !== mine; }).map(function (x) { return [x.l, x.l]; }))) + '</select>') +
        '<p class="xb-hint">Ejemplo: =SI.ERROR([@Paradas al día]/[@Vías con andén];"")</p><p class="xb-hint"><b>[@Columna]</b> es la celda de la misma fila; <b>[Columna]</b>, la columna entera: SUMA([Paradas al día]).</p><p class="xb-hint">Funciones: SI, SI.ERROR, ' + M.FN.join(', ') + '.</p>' + foot(mine ? 'Guardar' : 'Crear columna'), { wide: 1 });
      var f = p.querySelector('[data-f]'), l = p.querySelector('[data-l]'), pick = p.querySelector('[data-c]'), msg = p.querySelector('.xf-msg');
      pick.addEventListener('change', function () { if (!pick.value) return; f.setRangeText('[@' + pick.value + ']', f.selectionStart, f.selectionEnd, 'end'); pick.value = ''; f.focus(); });
      f.setSelectionRange(f.value.length, f.value.length);
      p.querySelector('[data-ok]').addEventListener('click', function () {
        var name = l.value.trim(), src = f.value.trim(), k = mine && mine.k, bad = badName(name, k), i = H.all.findIndex(function (x) { return x.k === c.k; });
        if (bad) { msg.textContent = bad; l.focus(); return; }
        try { H.check(src, k); } catch (e) { msg.textContent = e.message; f.focus(); return; }
        H.commit(function (d) { if (mine) { d.cols.forEach(function (x) { if (x.k === k) x.f = H.toKeys(src, k); }); d.lab[k] = name; } else { k = 'x' + (++d.seq); d.cols.push({ k: k, l: name, f: H.toKeys(src), before: H.all[i + 1] ? H.all[i + 1].k : null }); } });
        closePanel(); full('«' + name + '» calculada en ' + plural(H.rows.length, 'fila', 'filas') + '.'); goto(null, k); back();
      });
    }

    /* buscar, reemplazar e ir a */
    function findPanel(rep) {
      var p = open(rb('find'), rep ? 'Buscar y reemplazar' : 'Buscar', field('Buscar', '<input type="text" data-q>') + (rep ? field('Reemplazar por', '<input type="text" data-r>') : '') + '<label class="xb-ck"><input type="checkbox" data-case> Coincidir mayúsculas y tildes</label><label class="xb-ck"><input type="checkbox" data-whole> Celda completa</label><p class="xf-msg" role="status" aria-live="polite"></p><div class="xf-foot">' + (rep ? '<button type="button" class="btn" data-ra>Reemplazar todo</button><button type="button" class="btn" data-r1>Reemplazar</button>' : '') + '<button type="button" class="btn solid" data-nx>Siguiente</button></div>', { stay: 1, wide: rep });
      var q = p.querySelector('[data-q]'), msg = p.querySelector('.xf-msg'), exact = p.querySelector('[data-case]'), whole = p.querySelector('[data-whole]');
      function hits(editable) {   // en lo que se ve: filas filtradas y columnas visibles
        var out = [], t = exact.checked ? q.value : norm(q.value); if (!t) return out;
        A.list.forEach(function (r, i) { A.cols.forEach(function (c, j) { if (editable && c.f) return; var x = raw(r, c); if (!exact.checked) x = norm(x); if (whole.checked ? x === t : x.indexOf(t) > -1) out.push([i, j]); }); }); return out;
      }
      function none() { msg.textContent = q.value ? 'Sin resultados.' : 'Escribe qué quieres buscar.'; }
      function next() { var h = hits(), a = A.active(); if (!h.length) { none(); return; } var i = Math.max(0, h.findIndex(function (x) { return x[0] > a[0] || (x[0] === a[0] && x[1] > a[1]); })); A.select(h[i]); A.reveal(h[i]); msg.textContent = (i + 1).toLocaleString('es-ES') + ' de ' + plural(h.length, 'resultado', 'resultados'); }
      function swap(x) {   // sin mayúsculas ni tildes se compara letra a letra, para no descolocar posiciones
        var r = A.list[x[0]], c = A.cols[x[1]], w = p.querySelector('[data-r]').value, f = exact.checked ? String : norm, a = Array.from(raw(r, c).normalize('NFC')), b = a.map(f), n = Array.from(q.value.normalize('NFC')).map(f), out = '', i = 0;
        while (i < a.length) { if (n.every(function (ch, d) { return b[i + d] === ch; })) { out += w; i += n.length; } else out += a[i++]; } return [r, c, parse(c, out)];
      }
      p.addEventListener('click', function (e) {
        if (e.target.closest('[data-nx]')) next();
        else if (e.target.closest('[data-r1]')) { var a = A.active(), h = hits(true).filter(function (x) { return x[0] === a[0] && x[1] === a[1]; }); if (h.length) write([swap(h[0])]); next(); }
        else if (e.target.closest('[data-ra]')) { var all = hits(true); if (!all.length) { none(); return; } write(all.map(swap)); msg.textContent = plural(all.length, 'celda cambiada', 'celdas cambiadas') + '. Se puede deshacer.'; }
      });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); next(); } });
    }
    function nextCell(test, none) { if (!ready()) return; var a = A.active(), m = A.cols.length, n = A.list.length * m, s = a[0] * m + a[1]; for (var i = 1; i <= n; i++) { var x = (s + i) % n, r = Math.floor(x / m), j = x % m; if (test(A.list[r], A.cols[j])) { A.select([r, j]); A.reveal([r, j]); return; } } say(none); }
    function jump(t) {
      var m = /^\s*([a-z]{1,2})(\d+)\s*(?::\s*([a-z]{1,2})(\d+))?\s*$/i.exec(t); if (!m) return false;
      function at(l, n) { return [n - 1, Array.from(l.toUpperCase()).reduce(function (a, ch) { return a * 26 + ch.charCodeAt(0) - 64; }, 0) - 1]; }
      var a = at(m[1], m[2]), b = m[3] ? at(m[3], m[4]) : a; if ([a, b].some(function (x) { return x[0] < 0 || x[0] >= A.list.length || x[1] >= A.cols.length; })) return false;
      A.select(a, b); A.reveal(a); return true;
    }

    /* ══ órdenes ══ */
    function run(cmd, at) {
      var st = (A.list.length && H.style(cur().r, cur().c.k)) || {}, m = /^([vh]):(.)$/.exec(cmd), o = {}, c = cur().c, f = A.state.f;
      if (m) { o[m[1]] = st[m[1]] === m[2] ? null : m[2]; if (o.h === 'j') o.w = 1; style(o); return; }   // justificar solo se nota con el texto en varias líneas
      if (/^[biuxw]$/.test(cmd)) { o[cmd] = st[cmd] ? null : 1; style(o); return; }
      if (cmd === 'd+' || cmd === 'd-') { if (!ready()) return; var t = (/,(\d+)/.exec(H.text(cur().r, c)) || ['', ''])[1].length; style({ n: st.n || (c.fmt === 'year' ? 'dec' : 'num'), d: Math.max(0, Math.min(10, t + (cmd === 'd+' ? 1 : -1))) }); return; }
      switch (cmd) {
        case 'undo': if (H.step(H.undo, H.redo)) full('Deshecho.', true); break;
        case 'redo': if (H.step(H.redo, H.undo)) full('Rehecho.', true); break;
        case 'brush': if (!ready()) break; brush = brush ? null : Object.assign({}, NOFMT, st); say(brush ? 'Selecciona las celdas que reciben el formato (Esc para cancelar).' : ''); sync(); break;
        case 'g': colours(at, 'g', 'Color de relleno'); break;
        case 'c': colours(at, 'c', 'Color de fuente'); break;
        case 'border': menu(at, 'Bordes', [['Todos los bordes', function () { style({ bd: 'tblr' }); }], ['Borde exterior', function () { if (ready()) outline(); }], ['Borde inferior', function () { style({ bd: 'b' }); }], ['Sin bordes', function () { style({ bd: null }); }]]); break;
        case 'cf': cfPanel(at); break;
        case 'ins': menu(at, 'Insertar', [['Filas encima', function () { insRows(false); }], ['Filas debajo', function () { insRows(true); }], ['Columna a la izquierda', function () { insCol(false); }], ['Columna a la derecha', function () { insCol(true); }]]); break;
        case 'del': menu(at, 'Eliminar', [['Filas seleccionadas', delRows], ['Columnas seleccionadas', function () { dropCols(false); }]]); break;
        case 'fmt': menu(at, 'Formato', [
          ['Cambiar nombre de la columna…', function (a) { ask(a, 'Cambiar nombre de la columna', 'Nombre', c.l, function (v) { var bad = badName(v, c.k); if (bad) return bad; H.commit(function (d) { d.lab[c.k] = v; }); full('', true); }); }],
          ['Ancho de columna…', function (a) { var g = A.range(); ask(a, 'Ancho de columna', 'Ancho en píxeles', String(A.width(g.c0)), function (v) { var n = toNum(v); if (n == null || n < 28 || n > 900) return 'Escribe un número entre 28 y 900.'; for (var i = g.c0; i <= g.c1; i++) A.setWidth(i, n); H.save(); }); }],
          ['Autoajustar columnas', function () { if (!ready()) return; var g = A.range(); for (var i = g.c0; i <= g.c1; i++) A.autoFit(i); H.save(); }],
          ['Ocultar columnas', function () { dropCols(true); }], ['Mostrar columnas ocultas', function () { H.commit(function (d) { d.hid = {}; }); full('', true); }, !Object.keys(H.doc.hid).length]]); break;
        case 'sort': menu(at, 'Ordenar y filtrar', [
          ['Ordenar por «' + c.l + '» de menor a mayor (A → Z)', function () { A.state.sort = { k: c.k, dir: 1 }; A.draw(); }], ['Ordenar por «' + c.l + '» de mayor a menor (Z → A)', function () { A.state.sort = { k: c.k, dir: -1 }; A.draw(); }], ['Quitar el orden', function () { A.state.sort = null; A.draw(); }, !A.state.sort], null,
          ['Filtrar «' + c.l + '»…', function () { A.openPop(c.k); }], ['Filtrar por el valor de la celda', byValue, !A.list.length], ['Quitar todos los filtros', A.clear]]); break;
        case 'find': menu(at, 'Buscar y seleccionar', [
          ['Buscar… (Ctrl+F)', function () { findPanel(false); }], ['Reemplazar… (Ctrl+H)', function () { findPanel(true); }], ['Ir a…', function () { nameBox.focus(); nameBox.select(); }], null,
          ['Seleccionar toda la columna', function () { if (ready()) { var j = A.active()[1]; A.select([0, j], [A.list.length - 1, j]); } }], ['Seleccionar todo (Ctrl+A)', function () { if (ready()) A.select([0, 0], [A.list.length - 1, A.cols.length - 1]); }],
          ['Siguiente celda vacía', function () { nextCell(function (r, x) { return blank(r[x.k]); }, 'No hay celdas vacías.'); }], ['Siguiente celda modificada', function () { nextCell(function (r, x) { return H.edited(r, x.k); }, 'No hay celdas modificadas a la vista.'); }]]); break;
        case 'clear': menu(at, 'Borrar', [
          ['Contenido (Supr)', wipe], ['Formato', function () { style(NOFMT); }],
          ['Volver al valor de Renfe', function () { if (!ready()) return; var ch = cells(function (r, x) { return H.edited(r, x.k) ? [H.original(r, x.k)] : null; }); if (ch.length) write(ch, 'Valores originales recuperados.'); else say('No hay celdas modificadas en la selección.'); }], null,
          ['Todos mis cambios (hoja original)', function () { if (!H.reset()) return; A.state.sort = null; A.state.f = {}; flags(); full('Hoja original restaurada. Ctrl+Z para recuperar tus cambios.'); }]]); break;
        case 'calc': calcPanel(at); break;
        case 'pivot': show('pivot'); break;
        case 'gl': case 'fz': var k = cmd === 'gl' ? 'nogl' : 'nofz'; H.doc[k] = !H.doc[k]; flags(); done(''); break;
      }
    }
    function byValue() { var x = cur(); A.state.f[x.c.k] = A.keys(x.r[x.c.k]); A.draw(); }
    function flags() { mode(); wrap.classList.toggle('nogl', !!H.doc.nogl); wrap.classList.toggle('nofz', !!H.doc.nofz); }
    rib.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });   // la rejilla conserva el foco
    rib.addEventListener('click', function (e) { var b = e.target.closest('[data-cmd]'); if (!b) return; if (panel && anchor === b) { closePanel(true); return; } stop(true); closePanel(); run(b.getAttribute('data-cmd'), b); });
    rib.addEventListener('change', function (e) { var k = e.target.getAttribute('data-st'), v = e.target.value, o = {}; if (!k) return; o[k] = v ? (k === 'z' ? Number(v) : v) : null; if (k === 'n') o.d = null; style(o); });
    function sync() {   // la cinta refleja el formato de la celda activa
      if (!alive) return; var st = (A.list.length && H.style(cur().r, cur().c.k)) || {};
      $$('[aria-pressed]', rib).forEach(function (b) { var c = b.getAttribute('data-cmd'), m = /^([vh]):(.)$/.exec(c); b.setAttribute('aria-pressed', String(m ? st[m[1]] === m[2] : c === 'brush' ? !!brush : c === 'gl' ? !H.doc.nogl : c === 'fz' ? !H.doc.nofz : !!st[c])); });
      $$('[data-st]', rib).forEach(function (s) { s.value = st[s.getAttribute('data-st')] || ''; });
      rb('undo').disabled = !H.undo.length; rb('redo').disabled = !H.redo.length;
    }

    /* ══ teclado, portapapeles y ratón ══ */
    grid.addEventListener('keydown', function (e) {
      if (e.target !== grid || e.altKey) return; var k = e.key, low = k.toLowerCase(), used = true;
      if ((e.ctrlKey || e.metaKey) && /^[zybiuhd]$/.test(low) && locked()) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.ctrlKey || e.metaKey) {
        if (low === 'z') run(e.shiftKey ? 'redo' : 'undo'); else if (low === 'y') run('redo'); else if (/^[biu]$/.test(low)) run(low); else if (low === 'f' || low === 'h') findPanel(low === 'h');
        else if (low === 'd') { if (ready()) write(cells(function (r, c, i, s) { return i ? [s.rows[0][c.k]] : null; }), 'Relleno hacia abajo.'); } else used = false;
      } else if (k === 'F2') edit(); else if (k === 'Enter') A.move(e.shiftKey ? -1 : 1, 0); else if (k === 'Delete' || k === 'Backspace') wipe();
      else if (k === 'Escape' && brush) { brush = null; say(''); sync(); } else if (k.length === 1) edit(k === ' ' ? '' : k); else used = false;
      if (used) { e.preventDefault(); e.stopPropagation(); }
    });
    grid.addEventListener('cut', function (e) { if (e.target !== grid || !A.list.length) return; A.copy(e); if (!locked()) wipe(); });
    grid.addEventListener('paste', function (e) {
      if (e.target !== grid || locked() || !ready()) return; e.preventDefault();
      var t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, ''), m = t.split('\n').map(function (l) { return l.split('\t'); }), g = A.range(), one = m.length === 1 && m[0].length === 1, ch = [], r1 = one ? g.r1 : Math.min(A.list.length - 1, g.r0 + m.length - 1), cm = g.c0;
      for (var r = g.r0; r <= r1; r++) { var line = m[one ? 0 : r - g.r0], c1 = one ? g.c1 : Math.min(A.cols.length - 1, g.c0 + line.length - 1); cm = Math.max(cm, c1); for (var j = g.c0; j <= c1; j++) ch.push([A.list[r], A.cols[j], parse(A.cols[j], one ? t : line[j - g.c0])]); }
      write(ch, plural(ch.length, 'celda pegada', 'celdas pegadas') + (!one && g.r0 + m.length > A.list.length ? ': el resto no cabía en las filas a la vista.' : '.') + (!one && m.some(function (l) { return g.c0 + l.length > A.cols.length; }) ? ' Las columnas que sobraban por la derecha no se han pegado.' : '')); A.select([g.r0, g.c0], [r1, cm]);
    });
    A.table.addEventListener('dblclick', function (e) { if (e.target.closest('tbody td') && e.target.tagName !== 'INPUT') edit(); });
    A.body.addEventListener('contextmenu', function (e) {
      var p = A.posOf(e.target), g = A.range(); if (!p || editing) return; e.preventDefault(); if (p[0] < g.r0 || p[0] > g.r1 || p[1] < g.c0 || p[1] > g.c1) A.select(p);
      if (!A.state.edit) { menu({ x: e.clientX, y: e.clientY }, 'Celda ' + nameBox.value, [['Filtrar por este valor', byValue]]); return; }
      menu({ x: e.clientX, y: e.clientY }, 'Celda ' + nameBox.value, [['Editar (F2)', function () { edit(); }], ['Borrar contenido', wipe], ['Filtrar por este valor', byValue], null, ['Insertar filas encima', function () { insRows(false); }], ['Insertar columna a la izquierda', function () { insCol(false); }], ['Eliminar filas', delRows], ['Eliminar columnas', function () { dropCols(false); }], null, ['Formato condicional…', function () { cfPanel(rb('cf')); }]]);
    });
    A.table.addEventListener('mouseup', function () { if (!brush || A.root.activeElement !== grid) return; var b = brush; brush = null; style(b); say('Formato copiado.'); });
    nameBox.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); if (jump(nameBox.value)) back(); else { say('Escribe una celda de la hoja, por ejemplo B25 o B2:D10.'); nameBox.select(); } } else if (e.key === 'Escape') { A.selection(); back(); } });
    nameBox.addEventListener('blur', function () { A.selection(); });
    function fxDone(ok) { var x = fxFor; fxFor = null; if (!x) return; if (ok && !x.c.f && fx.value !== raw(x.r, x.c)) put(x, fx.value); else A.selection(); }
    fx.addEventListener('focus', function () { fxFor = A.list.length ? cur() : null; });
    fx.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); fxDone(e.key === 'Enter'); back(); });
    fx.addEventListener('blur', function () { fxDone(true); });
    function outside(e) { if (!panel || panel._stay) return; var p = e.composedPath(); if (p.indexOf(panel) < 0 && p.indexOf(anchor) < 0) closePanel(); }
    document.addEventListener('pointerdown', outside, true);
    function other(e) {   // otra pestaña ha guardado la hoja: sin esto, el siguiente cambio de aquí borraría los de allí
      if (e.key !== M.KEY && e.key !== null) return;
      stop(false); fxFor = null; closePanel(); A.closePop(); H.load(); H.undo.length = H.redo.length = 0;
      flags(); A.rebuild(); A.draw(true); say('Hoja actualizada con los cambios hechos en otra pestaña.');
    }
    window.addEventListener('storage', other);

    /* ══ hojas: Estaciones y Tabla dinámica ══ */
    var tabs = $('.xl-tabs'), pv = $('#xlpivot'), shownPivot = null;
    function show(v) {
      stop(true); closePanel(); A.closePop(); view = v; var on = v === 'pivot';
      if (on && !H.doc.pv) { H.doc.pv = { r: (H.all.filter(function (c) { return c.k === 'ccaa'; })[0] || H.all[0]).k, r2: '', c: '', v: '', op: 'suma', pct: false }; H.save(); }
      $('#xlsheet').hidden = on; pv.hidden = !on; $('#xlstats').hidden = on;
      $$('[data-sheet]', tabs).forEach(function (b) { var s = b.getAttribute('data-sheet') === v; b.setAttribute('aria-selected', String(s)); b.tabIndex = s ? 0 : -1; });
      if (on) pivotForm(); else A.fit();
    }
    tabs.addEventListener('click', function (e) { var b = e.target.closest('[data-sheet]'); if (b) show(b.getAttribute('data-sheet')); });
    tabs.addEventListener('keydown', function (e) { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); show(view === 'pivot' ? 'hoja' : 'pivot'); tabs.querySelector('[data-sheet="' + view + '"]').focus(); });
    function pivotForm() {
      var c = H.doc.pv, pair = function (x) { return [x.k, x.l]; }, dim = H.all.filter(function (x) { return x.t !== 'num'; }).map(pair), vals = H.all.filter(function (x) { return (x.t === 'int' && x.fmt !== 'year') || (x.t === 'any' && H.rows.some(function (r) { return num(r[x.k]); })); }).map(pair);
      function pick(k, label, list, none) { return field(label, '<select data-pv="' + k + '">' + options(none ? [['', none]].concat(list) : list, c[k]) + '</select>'); }
      pv.innerHTML = '<div class="pv-cfg" role="group" aria-label="Campos de la tabla dinámica">' + pick('r', 'Filas', dim) + pick('r2', 'Segundo nivel', dim, 'Ninguno') + pick('c', 'Columnas', dim, 'Ninguna') + pick('v', 'Valores', vals, 'Número de estaciones') + pick('op', 'Resumir por', [['suma', 'Suma'], ['prom', 'Promedio'], ['max', 'Máximo'], ['min', 'Mínimo'], ['cont', 'Recuento']]) + '<label class="xb-ck"><input type="checkbox" data-pv="pct"' + (c.pct ? ' checked' : '') + '> % del total</label></div><p class="pv-note" id="pvnote" role="status" aria-live="polite"></p><div class="xs-grid" id="pvout" tabindex="0" role="region" aria-label="Tabla dinámica"></div>';
      pivotDraw();
    }
    var pf = new Intl.NumberFormat('es-ES', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }), nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });
    function pivotDraw() {
      var c = H.doc.pv, p = shownPivot = H.pivot(A.list, c), out = $('#pvout'), note = $('#pvnote'); pv.querySelector('[data-pv="op"]').disabled = !c.v; pv.querySelector('[data-pv="pct"]').disabled = !!c.v && /prom|max|min/.test(c.op);
      if (p.error) { out.innerHTML = ''; note.textContent = p.error; return; }
      note.textContent = p.value + ' en ' + plural(A.list.length, 'estación a la vista', 'estaciones a la vista') + '. Pulsa una fila para ver sus estaciones.' + (p.multi.length ? ' En ' + p.multi.join(' y ') + ' una estación puede tener varios valores: cada uno recoge el dato completo de sus estaciones, no su parte, y los parciales pueden sumar más que el total.' : '');
      var best = p.rows.reduce(function (m, r) { return Math.max(m, r.total || 0); }, 0), cell = function (v, x) { return '<td class="is-num"' + (x || '') + '>' + (v == null ? '' : p.part ? pf.format(v / p.grand) : nf.format(v)) + '</td>'; }, th = function (t, n) { return '<th scope="col"' + (n ? ' class="is-num"' : '') + '>' + esc(t) + '</th>'; };
      out.innerHTML = '<table class="xt pv"><thead><tr>' + p.fields.map(function (f) { return th(f.l); }).join('') + p.cols.map(function (k) { return th(H.label(p.colField, k), 1); }).join('') + th(p.cols.length ? 'Total' : p.value, 1) + '</tr></thead><tbody>' +
        p.rows.map(function (r, i) { return '<tr>' + r.k.map(function (k, j) { var t = esc(H.label(p.fields[j], k)); return j ? '<td>' + t + '</td>' : '<th scope="row"><button type="button" data-go="' + i + '">' + t + '</button></th>'; }).join('') + r.cells.map(function (v) { return cell(v); }).join('') + cell(r.total, ' data-bar="' + (best > 0 && r.total > 0 ? (100 * r.total / best).toFixed(1) : 0) + '"') + '</tr>'; }).join('') +
        '</tbody><tfoot><tr><th scope="row"' + (p.fields.length > 1 ? ' colspan="2"' : '') + '>Total general</th>' + p.colTotals.map(function (v) { return cell(v); }).join('') + cell(p.grand) + '</tr></tfoot></table>';
      if (!p.cols.length) $$('[data-bar]', out).forEach(function (td) { var w = td.getAttribute('data-bar') + '%'; td.style.background = 'linear-gradient(90deg,var(--xl-soft) ' + w + ',var(--xl-bg) ' + w + ')'; });
    }
    pv.addEventListener('change', function (e) { var k = e.target.getAttribute('data-pv'), v = k === 'pct' ? e.target.checked : e.target.value; if (!k) return; H.commit(function (d) { d.pv[k] = v; }); done(''); pivotDraw(); });
    pv.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (!b) return; var p = shownPivot, r = p.rows[+b.getAttribute('data-go')]; p.fields.forEach(function (f, i) { A.state.f[f.k] = [r.k[i]]; }); show('hoja'); A.draw(); back(); });

    inks(); flags();
    return {
      mode: function () { mode(); A.selection(); say(A.state.edit ? 'Edición activada: tus cambios se guardan solo en este navegador.' : 'Modo lectura.'); },
      next: function () { var ch = H.changes(); nextCell(function (r, x) { return ch.stale ? H.stale(r, x.k) : H.edited(r, x.k); }, 'Tus cambios no están a la vista: quita los filtros o muestra las columnas ocultas.'); back(); },
      before: function () { stop(true); },   // antes de redibujar: guarda lo que se esté escribiendo
      drawn: function () { paintAll(); if (view === 'pivot') { if (H.doc.pv) pivotForm(); else show('hoja'); } },
      selected: function () { if (!alive) return; var x = cur(), ok = !!x.r; if (!fxFor) fx.value = !ok ? '' : x.c.f ? H.toLabels(x.c.f) : raw(x.r, x.c); fx.readOnly = !ok || !!x.c.f || !A.state.edit; sync(); },
      destroy: function () { stop(true); alive = false; closePanel(); document.removeEventListener('pointerdown', outside, true); window.removeEventListener('storage', other); }
    };
  }
  return { attach: attach };
})();
