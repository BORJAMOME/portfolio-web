/* ═══════════════════════════════════════════════
   manual-estudio/hoja.js: motor de la hoja «Estaciones» (window.MEHoja), sin DOM
   ─────────────────────────────────────────────────
   Lo que cambia el usuario es una capa (doc) sobre los datos de Renfe, que nunca se modifican: valores, estilos, filas y
   columnas añadidas o eliminadas, columnas calculadas, reglas de formato condicional y tabla dinámica.
   Se guarda en localStorage de este navegador (bm_estaciones_hoja); «Restaurar original» la vacía.
   La interfaz (cinta, edición, menús) está en manual-estudio/hoja-ui.js.
   Con cada cambio se guarda también el dato oficial que tapa: si la siguiente edición de Renfe trae otro, se avisa (H.stale).
   · Fórmulas con analizador propio (la CSP no admite eval), por columna y con la sintaxis de tablas de Excel:
     [@Columna] es la celda de la misma fila y [Columna], la columna entera.
   ═══════════════════════════════════════════════ */
window.MEHoja = (function () {
  'use strict';
  var KEY = 'bm_estaciones_hoja', HEX = /^#[0-9a-f]{6}$/i;
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function blank(v) { return v === '' || v == null || (Array.isArray(v) && !v.length); }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function empty() { return { v: 1, e: {}, s: {}, cs: {}, o: {}, add: [], del: {}, cols: [], dc: {}, hid: {}, lab: {}, cf: [], pv: null, w: null, seq: 0 }; }

  /* ══ números escritos en español ══ */
  function toNum(t) {
    t = String(t).trim(); var pct = /%$/.test(t); t = t.replace(/\s*[€%]$/, '');
    var n = /^[-+]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : /^[-+]?\d+\.\d+$/.test(t) ? Number(t) : NaN;
    return isFinite(n) ? (pct ? n / 100 : n) : null;
  }
  function parse(c, t) {   // texto tecleado o pegado → valor según el tipo de columna
    var s = String(t).trim(), n;
    if (!s) return c.t === 'list' ? [] : '';
    // un valor puede llevar coma («AV, LD y MD»): los conocidos (c.commas) no se parten; con «;» se separa solo por «;»
    if (c.t === 'list' && s.indexOf(';') > -1) return s.split(';').map(function (x) { return x.trim(); }).filter(Boolean);
    if (c.t === 'list') { (c.commas || []).forEach(function (v) { s = s.split(v).join(v.replace(/,/g, '\u0001')); }); s = s.split(',').map(function (x) { return x.replace(/\u0001/g, ','); }).join('\u0002'); }
    if (c.t === 'list') return s.split('\u0002').map(function (x) { return x.trim(); }).filter(Boolean);
    if (c.t === 'bool') { n = norm(s); return n === 'si' ? 'SI' : n === 'no' ? 'NO' : s; }
    if (c.t === 'num' && /^[-+]?\d{1,3}\.\d+$/.test(s)) return Number(s);   // en una coordenada el punto es el decimal (40.416), nunca los miles
    if (c.t === 'num' || c.t === 'int' || (c.t === 'any' && !/^0\d/.test(s))) { n = toNum(s); return n == null ? s : n; }
    return s;
  }

  /* valor admisible: una coordenada fuera de rango o un texto en su columna es casi siempre un pegado equivocado */
  function valid(c, v) { return blank(v) || c.t !== 'num' || (num(v) && (!c.max || Math.abs(v) <= c.max)); }

  /* ══ fórmulas ══ */
  function fail(code) { throw { xl: code }; }
  function N(v) { if (blank(v)) return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; var n = toNum(v); return n == null ? fail('#¡VALOR!') : n; }
  function T(v) { return Array.isArray(v) ? v.join(', ') : v == null ? '' : v === true ? 'VERDADERO' : v === false ? 'FALSO' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); }
  function B(v) { return typeof v === 'string' ? v !== '' && norm(v) !== 'falso' : Array.isArray(v) ? v.length > 0 : !!v; }
  function flat(a) { var o = []; a.forEach(function (x) { if (x && x.col) o = o.concat(x.col); else o.push(x); }); return o; }
  function nums(a) { return flat(a).filter(num); }
  function sum(n) { return n.reduce(function (t, x) { return t + x; }, 0); }
  function top(n) { return n.reduce(function (t, x) { return x > t ? x : t; }, -Infinity); }
  function low(n) { return n.reduce(function (t, x) { return x < t ? x : t; }, Infinity); }
  var FN = {
    SUMA: function (a) { return sum(nums(a)); },
    PROMEDIO: function (a) { var n = nums(a); return n.length ? sum(n) / n.length : fail('#¡DIV/0!'); },
    MAX: function (a) { var n = nums(a); return n.length ? top(n) : 0; },
    MIN: function (a) { var n = nums(a); return n.length ? low(n) : 0; },
    CONTAR: function (a) { return nums(a).length; },
    CONTARA: function (a) { return flat(a).filter(function (v) { return !blank(v); }).length; },
    ABS: function (a) { return Math.abs(N(a[0])); },
    REDONDEAR: function (a) { var p = Math.pow(10, N(a[1])), n = N(a[0]); return Math.sign(n) * Math.round(Math.abs(n) * p) / p; },
    ENTERO: function (a) { return Math.floor(N(a[0])); },
    LARGO: function (a) { return T(a[0]).length; },
    MAYUSC: function (a) { return T(a[0]).toUpperCase(); },
    MINUSC: function (a) { return T(a[0]).toLowerCase(); },
    NOMPROPIO: function (a) { return T(a[0]).toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, function (m, x, y) { return x + y.toUpperCase(); }); },
    IZQUIERDA: function (a) { return T(a[0]).slice(0, a.length > 1 ? N(a[1]) : 1); },
    DERECHA: function (a) { var n = a.length > 1 ? N(a[1]) : 1; return n > 0 ? T(a[0]).slice(-n) : ''; },
    CONCATENAR: function (a) { return flat(a).map(T).join(''); },
    CONTIENE: function (a) { return norm(T(a[0])).indexOf(norm(T(a[1]))) > -1; },
    ESBLANCO: function (a) { return blank(a[0]); },
    Y: function (a) { return flat(a).every(B); },
    O: function (a) { return flat(a).some(B); },
    NO: function (a) { return !B(a[0]); }
  };
  var REF = /"(?:[^"]|"")*"|\[(@?)\[?([^\[\]]+)\]?\]/g;   // un texto entre comillas («" [País]"») no es una referencia
  // colBy(nombre) → clave; rows() → filas. Devuelve fn(fila); lanza Error con un mensaje legible si no se entiende
  function compile(src, colBy, rows) {
    var tk = [], i = 0, s = String(src).trim().replace(/^=/, ''), m, p = 0;
    while (i < s.length) {
      var rest = s.slice(i);
      if ((m = /^\s+/.exec(rest))) { i += m[0].length; continue; }
      if ((m = /^\d+(?:[.,]\d+)?/.exec(rest))) tk.push({ t: 'n', v: Number(m[0].replace(',', '.')) });
      else if ((m = /^"((?:[^"]|"")*)"/.exec(rest))) tk.push({ t: 's', v: m[1].replace(/""/g, '"') });
      else if ((m = /^\[(@?)\[?([^\[\]]+)\]?\]/.exec(rest))) tk.push({ t: 'r', row: !!m[1], v: m[2].trim() });
      else if ((m = /^[A-Za-zÁÉÍÓÚÑáéíóúñ][\wÁÉÍÓÚÑáéíóúñ.]*/.exec(rest))) tk.push({ t: 'f', v: m[0].toUpperCase() });
      else if ((m = /^(<>|<=|>=|[-+*\/^&=<>();%])/.exec(rest))) tk.push({ t: 'o', v: m[0] });
      else throw new Error('No se entiende «' + rest.charAt(0) + '». Los argumentos se separan con punto y coma.');
      i += m[0].length;
    }
    if (!tk.length) throw new Error('Escribe una fórmula.');
    function is(v) { return tk[p] && tk[p].t === 'o' && tk[p].v === v; }
    function node(dep, fn) { if (dep) return { dep: true, fn: fn }; var ok, val; return { dep: false, fn: function () { if (!ok) { val = fn({}); ok = 1; } return val; } }; }   // lo que no depende de la fila se calcula una vez
    function one(v) { return v && v.col ? fail('#¡VALOR!') : v; }
    function join(x, op, y) { return node(x.dep || y.dep, function (r) { return op(one(x.fn(r)), one(y.fn(r))); }); }
    function bin(next, ops) { return function () { var a = next(); while (tk[p] && tk[p].t === 'o' && ops[tk[p].v]) { var op = ops[tk[p++].v]; a = join(a, op, next()); } return a; }; }
    function cmp(a, b) { if (blank(a) && num(b)) a = 0; if (blank(b) && num(a)) b = 0; if (num(a) && num(b)) return a - b; a = norm(T(a)); b = norm(T(b)); return a < b ? -1 : a > b ? 1 : 0; }
    var pow = bin(unary, { '^': function (a, b) { return Math.pow(N(a), N(b)); } });
    var mul = bin(pow, { '*': function (a, b) { return N(a) * N(b); }, '/': function (a, b) { return N(b) === 0 ? fail('#¡DIV/0!') : N(a) / N(b); } });
    var add = bin(mul, { '+': function (a, b) { return N(a) + N(b); }, '-': function (a, b) { return N(a) - N(b); } });
    var cat = bin(add, { '&': function (a, b) { return T(a) + T(b); } });
    var expr = bin(cat, { '=': function (a, b) { return cmp(a, b) === 0; }, '<>': function (a, b) { return cmp(a, b) !== 0; }, '<': function (a, b) { return cmp(a, b) < 0; }, '>': function (a, b) { return cmp(a, b) > 0; }, '<=': function (a, b) { return cmp(a, b) <= 0; }, '>=': function (a, b) { return cmp(a, b) >= 0; } });
    function unary() {
      if (is('-')) { p++; var u = unary(); return node(u.dep, function (r) { return -N(one(u.fn(r))); }); }
      if (is('+')) { p++; return unary(); }
      var a = atom(); while (is('%')) { p++; a = join(a, function (x) { return N(x) / 100; }, node(false, function () { return 0; })); } return a;
    }
    function atom() {
      var t = tk[p++]; if (!t) throw new Error('La fórmula está incompleta.');
      if (t.t === 'n' || t.t === 's') return node(false, function () { return t.v; });
      if (t.t === 'r') {
        var k = colBy(t.v); if (!k) throw new Error('No hay ninguna columna «' + t.v + '» que se pueda usar aquí.');
        if (!t.row) return node(false, function () { return { col: rows().map(function (r) { return r[k]; }) }; });
        return node(true, function (r) { var v = r[k]; return typeof v === 'string' && /^#(¡|N\/A)/.test(v) ? fail(v) : v; });
      }
      if (t.t === 'f') {
        if (t.v === 'VERDADERO' || t.v === 'FALSO') return node(false, function () { return t.v === 'VERDADERO'; });
        if (!is('(')) throw new Error(/^[A-Z]{1,2}\d+$/.test(t.v) ? 'Las referencias como ' + t.v + ' no valen aquí: usa [@Columna].' : 'Falta el paréntesis después de ' + t.v + '.');
        p++; var args = [];
        if (!is(')')) { args.push(expr()); while (is(';')) { p++; args.push(expr()); } }
        if (!is(')')) throw new Error('Falta cerrar un paréntesis.'); p++;
        var dep = args.some(function (a) { return a.dep; }), min = t.v === 'SI' || t.v === 'SI.ERROR' || t.v === 'CONTIENE' || t.v === 'REDONDEAR' ? 2 : 1;
        if (args.length < min && (FN.hasOwnProperty(t.v) || /^SI/.test(t.v))) throw new Error(t.v + ' necesita ' + (min === 2 ? 'dos argumentos' : 'un argumento') + ' como mínimo, separados con punto y coma.');
        if (t.v === 'SI') return node(dep, function (r) { return B(one(args[0].fn(r))) ? one(args[1].fn(r)) : args[2] ? one(args[2].fn(r)) : false; });
        if (t.v === 'SI.ERROR') return node(dep, function (r) { try { return one(args[0].fn(r)); } catch (e) { if (!e.xl) throw e; return one(args[1].fn(r)); } });
        if (!FN.hasOwnProperty(t.v)) throw new Error('La función ' + t.v + ' no está disponible.');
        return node(dep, function (r) { return FN[t.v](args.map(function (a) { return a.fn(r); })); });
      }
      if (t.v === '(') { var x = expr(); if (!is(')')) throw new Error('Falta cerrar un paréntesis.'); p++; return x; }
      throw new Error('No se esperaba «' + t.v + '».');
    }
    var root = expr(); if (p < tk.length) throw new Error('Sobra «' + tk[p].v + '».');
    return function (r) {
      try { var v = one(root.fn(r)); return typeof v === 'number' ? (isFinite(v) ? v : '#¡NUM!') : typeof v === 'boolean' ? T(v) : v == null ? '' : v; }
      catch (e) { if (e.xl) return e.xl; throw e; }
    };
  }

  /* ══ formato ══ */
  var PRE = { rojo: ['#ffc7ce', '#9c0006', 'Rojo'], ambar: ['#ffeb9c', '#7a4b00', 'Amarillo'], verde: ['#c6efce', '#006100', 'Verde'], azul: ['#cfe2f3', '#0b3d66', 'Azul'] };
  var SCALE = ['#ffffff', '#63be7b'], BAR = '#9dc3e6';
  // tipo, nombre, número de valores que pide
  var CFT = [['gt', 'Mayor que', 1], ['lt', 'Menor que', 1], ['bt', 'Entre', 2], ['eq', 'Igual a', 1], ['tx', 'Contiene el texto', 1], ['bl', 'Celdas vacías', 0], ['dp', 'Valores duplicados', 0], ['tp', 'Valores superiores (cuántos)', 1], ['av', 'Por encima del promedio', 0], ['bv', 'Por debajo del promedio', 0], ['sc', 'Escala de color', 0], ['br', 'Barras de datos', 0]];
  function mix(a, b, t) { var o = '#'; for (var i = 1; i < 7; i += 2) { var x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16); o += ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2); } return o; }
  function ink(bg) { var l = [1, 3, 5].map(function (i) { var c = parseInt(bg.substr(i, 2), 16) / 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2] > .18 ? '#1f1f1f' : '#ffffff'; }
  function dec(st) { return st.d == null || st.d === '' ? (st.n === 'eur' ? 2 : st.n === 'pct' ? 1 : 0) : st.d; }
  var fmts = {};
  function fmtNum(v, st) {
    var d = dec(st), id = d + (st.n === 'dec' ? 'x' : ''), f = fmts[id] || (fmts[id] = new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: st.n !== 'dec' }));
    return f.format(st.n === 'pct' ? v * 100 : v) + (st.n === 'pct' ? ' %' : st.n === 'eur' ? ' €' : '');
  }

  /* ══ motor ══ */
  function create(o) {   // o: { base: [{_id, …}], cols: [...], shown(c, v), keys(v) }
    var doc = empty(), rows = [], all = [], baseBy = {}, rules = {};
    o.base.forEach(function (r) { baseBy[r._id] = r; });
    var H = { get doc() { return doc; }, get rows() { return rows; }, get all() { return all; }, undo: [], redo: [] };

    H.load = function () { try { var d = JSON.parse(localStorage.getItem(KEY)); doc = d && d.v === 1 ? Object.assign(empty(), d) : empty(); } catch (e) { doc = empty(); } };
    H.save = function () { try { localStorage.setItem(KEY, JSON.stringify(doc)); return true; } catch (e) { return false; } };
    H.commit = function (fn) { var b = JSON.stringify(doc); fn(doc); if (JSON.stringify(doc) === b) return false; H.undo.push(b); if (H.undo.length > 40) H.undo.shift(); H.redo = []; return true; };
    H.step = function (from, to) { if (!from.length) return false; var w = doc.w, gl = doc.nogl, fz = doc.nofz; to.push(JSON.stringify(doc)); doc = Object.assign(empty(), JSON.parse(from.pop())); doc.w = w; doc.nogl = gl; doc.nofz = fz; return true; };   // los anchos, la cuadrícula y la inmovilización no se deshacen
    H.reset = function () { return H.commit(function () { var s = doc.seq; doc = empty(); doc.seq = s; }); };

    /* columnas: originales + añadidas en su sitio, sin las eliminadas; las ocultas solo faltan en pantalla */
    H.columns = function () {
      all = o.cols.map(function (c) { return Object.assign({}, c); });
      doc.cols.forEach(function (c) { var i = all.findIndex(function (x) { return x.k === c.before; }); all.splice(i < 0 ? all.length : i, 0, { k: c.k, l: c.l, f: c.f, t: 'any', w: 130, p: 90 }); });
      all = all.filter(function (c) { return !doc.dc[c.k]; });
      all.forEach(function (c) { if (doc.lab[c.k]) c.l = doc.lab[c.k]; });
      return all.filter(function (c) { return !doc.hid[c.k]; });
    };
    H.colBy = function (name, before) {   // «before»: una columna calculada solo ve las calculadas anteriores (sin ciclos)
      var late = {}, seen = 0; if (before) doc.cols.forEach(function (c) { if (c.k === before) seen = 1; if (seen && (c.f || c.k === before)) late[c.k] = 1; });
      var n = norm(name), hit = all.filter(function (c) { return !late[c.k] && ('#' + c.k === name || norm(c.l) === n); })[0];
      return hit ? hit.k : null;
    };
    // las fórmulas se guardan con la clave de la columna, así que cambiarle el nombre no las rompe
    H.toKeys = function (f, before) { return f.replace(REF, function (m, at, n) { if (!n) return m; var k = H.colBy(n.trim(), before); return k ? '[' + at + '#' + k + ']' : m; }); };
    H.toLabels = function (f) { return f.replace(REF, function (m, at, n) { if (!n || n.charAt(0) !== '#') return m; var c = all.filter(function (x) { return '#' + x.k === n; })[0]; return '[' + at + (c ? c.l : '¿eliminada?') + ']'; }); };
    H.check = function (f, before) { compile(f, function (n) { return H.colBy(n, before); }, function () { return rows; }); };

    H.blankRow = function (id) { var r = { _id: id }; o.cols.forEach(function (c) { r[c.k] = c.t === 'list' ? [] : ''; }); return r; };
    H.build = function () {
      var ids = o.base.map(function (r) { return r._id; });
      doc.add.forEach(function (a) { var i = a.before ? ids.indexOf(a.before) : -1; ids.splice(i < 0 ? ids.length : i, 0, a.id); });
      rows = [];
      ids.forEach(function (id) { if (doc.del[id]) return; var r = Object.assign({}, baseBy[id] || H.blankRow(id), doc.e[id]); if (!baseBy[id]) r._own = 1; rows.push(r); });
      doc.cols.forEach(function (c) {
        if (!c.f) { rows.forEach(function (r) { if (r[c.k] == null) r[c.k] = ''; }); return; }
        var fn; try { fn = compile(c.f, function (n) { return H.colBy(n, c.k); }, function () { return rows; }); } catch (e) { fn = function () { return '#¡REF!'; }; }
        rows.forEach(function (r) { r[c.k] = fn(r); });
      });
      rows.forEach(H.index); H.prepare();
      return rows;
    };
    H.index = function (r) {   // texto para la búsqueda global; _void = fila añadida y aún vacía (no la esconde ningún filtro)
      r._s = norm(all.filter(function (c) { return c.t !== 'num'; }).map(function (c) { return o.shown(c, r[c.k]); }).join(' '));
      r._void = !!r._own && all.every(function (c) { return c.f || blank(r[c.k]); });
    };
    H.original = function (r, k) { var b = baseBy[r._id] || H.blankRow(''); return b[k] == null ? '' : b[k]; };
    H.edited = function (r, k) { var e = doc.e[r._id]; return !!(e && k in e && baseBy[r._id] && k in baseBy[r._id]); };
    H.set = function (r, k, v) {
      var e = doc.e[r._id] || (doc.e[r._id] = {}), b = H.original(r, k);
      var was = doc.o[r._id] || (doc.o[r._id] = {});   // dato oficial que se está tapando: si Renfe lo cambia, hay que avisar
      if (JSON.stringify(v) === JSON.stringify(b) || (blank(v) && blank(b))) { delete e[k]; delete was[k]; } else { e[k] = v; if (baseBy[r._id] && k in baseBy[r._id]) was[k] = b; }
      if (!Object.keys(e).length) delete doc.e[r._id]; if (!Object.keys(was).length) delete doc.o[r._id];
      r[k] = v;
    };
    /* el dato oficial ha cambiado desde que el usuario lo tapó con el suyo */
    H.stale = function (r, k) { var w = doc.o[r._id]; return H.edited(r, k) && !!w && k in w && JSON.stringify(w[k]) !== JSON.stringify(H.original(r, k)); };
    H.changes = function () {
      var n = 0, stale = 0, lost = 0, own = {};
      doc.add.forEach(function (a) { own[a.id] = 1; });
      Object.keys(doc.e).forEach(function (id) { if (!baseBy[id]) { if (!own[id]) lost++; return; } if (!doc.del[id]) Object.keys(doc.e[id]).forEach(function (k) { if (H.stale({ _id: id }, k)) stale++; }); }); Object.keys(doc.e).forEach(function (id) { if (!doc.del[id] && baseBy[id]) n += Object.keys(doc.e[id]).filter(function (k) { return k in baseBy[id]; }).length; });
      return { cells: n, added: doc.add.filter(function (a) { return !doc.del[a.id]; }).length, deleted: Object.keys(doc.del).filter(function (id) { return baseBy[id]; }).length, cols: doc.cols.filter(function (c) { return !doc.dc[c.k]; }).length,
        dropped: o.cols.filter(function (c) { return doc.dc[c.k]; }).length, renamed: o.cols.filter(function (c) { return doc.lab[c.k] && !doc.dc[c.k]; }).length, hidden: o.cols.filter(function (c) { return doc.hid[c.k] && !doc.dc[c.k]; }).length, stale: stale, lost: lost };
    };

    /* estilos: los de columna entera y, encima, los de celda ('' en una celda anula lo que pone la columna) */
    H.style = function (r, k) { var a = doc.cs[k], b = doc.s[r._id] && doc.s[r._id][k]; return a && b ? Object.assign({}, a, b) : a || b || null; };
    H.patch = function (list, keys, patch, whole) {
      var ps = Object.keys(patch);
      function put(box, k, col) { var s = Object.assign({}, box[k]); ps.forEach(function (p) { if (patch[p] != null) s[p] = patch[p]; else if (col && col[p]) s[p] = ''; else delete s[p]; }); if (Object.keys(s).length) box[k] = s; else delete box[k]; }
      keys.forEach(function (k) {
        if (!whole) { list.forEach(function (r) { var box = doc.s[r._id] || (doc.s[r._id] = {}); put(box, k, doc.cs[k]); if (!Object.keys(box).length) delete doc.s[r._id]; }); return; }
        put(doc.cs, k);
        Object.keys(doc.s).forEach(function (id) { var s = doc.s[id][k]; if (!s) return; ps.forEach(function (p) { delete s[p]; }); if (!Object.keys(s).length) delete doc.s[id][k]; if (!Object.keys(doc.s[id]).length) delete doc.s[id]; });
      });
    };
    H.text = function (r, c) { var v = r[c.k], st = num(v) && H.style(r, c.k); return st && st.n ? fmtNum(v, st) : o.shown(c, v); };

    /* formato condicional: cada regla se aplica a columnas enteras */
    H.prepare = function () {
      rules = {};
      doc.cf.forEach(function (f) { f.k.forEach(function (k) {
        var c = all.filter(function (x) { return x.k === k; })[0]; if (!c) return;
        var ns = rows.map(function (r) { return r[k]; }).filter(num), t = { f: f, c: c, min: low(ns), max: top(ns), avg: sum(ns) / (ns.length || 1) };
        if (f.t === 'tp') { ns.sort(function (a, b) { return b - a; }); t.cut = ns.length ? ns[Math.min(ns.length, f.a) - 1] : Infinity; }
        if (f.t === 'dp') { t.seen = {}; rows.forEach(function (r) { var x = '_' + norm(o.shown(c, r[k])); t.seen[x] = (t.seen[x] || 0) + 1; }); }
        (rules[k] || (rules[k] = [])).push(t);
      }); });
    };
    function hit(t, v) {
      var f = t.f, n = num(v), x = function () { return norm(o.shown(t.c, v)); };
      switch (f.t) {
        case 'gt': return n && v > f.a; case 'lt': return n && v < f.a; case 'bt': return n && v >= Math.min(f.a, f.b) && v <= Math.max(f.a, f.b);
        case 'eq': return n ? v === toNum(f.a) : !blank(v) && x() === norm(f.a);
        case 'tx': return !blank(v) && x().indexOf(norm(f.a)) > -1;
        case 'bl': return blank(v); case 'dp': return !blank(v) && t.seen['_' + x()] > 1;
        case 'tp': return n && v >= t.cut; case 'av': return n && v > t.avg; case 'bv': return n && v < t.avg;
      }
      return false;
    }
    H.cond = function (r, k) {
      var rs = rules[k], out = null, v = r[k]; if (!rs) return null;
      rs.forEach(function (t) {
        var f = t.f;
        if (f.t === 'sc' || f.t === 'br') { if (!num(v)) return; var q = t.max > t.min ? (v - t.min) / (t.max - t.min) : 1; out = Object.assign(out || {}, f.t === 'sc' ? { g: mix(SCALE[0], SCALE[1], q), c: null } : { bar: t.min >= 0 && t.max > 0 ? v / t.max : q }); }
        else if (hit(t, v)) { var p = PRE[f.p] || PRE.rojo; out = Object.assign(out || {}, { g: p[0], c: p[1] }); }
      });
      return out;
    };
    H.painted = function (k) { return !!(rules[k] || doc.cs[k]); };

    /* ── tabla dinámica ── */
    H.label = function (c, k) { if (k === '(Vacías)') return k; var n = c.t === 'num' || c.t === 'int' ? Number(k) : NaN; return o.shown(c, k !== '' && isFinite(n) ? n : k); };
    H.pivot = function (list, cfg) {   // cfg: { r, r2, c, v, op, pct }
      var by = {}; all.forEach(function (c) { by[c.k] = c; });
      var R = by[cfg.r]; if (!R) return { error: 'Elige un campo para las filas.' };
      var R2 = cfg.r2 !== cfg.r ? by[cfg.r2] : null, C = by[cfg.c], V = by[cfg.v], op = V ? cfg.op : 'n', cells = {}, rk = {}, ck = {};
      function id(a, b) { return JSON.stringify([a, b]); }
      function push(a, b, v) { var x = id(a, b); (cells[x] || (cells[x] = [])).push(v); }
      list.forEach(function (r) {
        var v = V ? r[V.k] : 1, a = [], b = C ? o.keys(r[C.k]) : [];
        o.keys(r[R.k]).forEach(function (x) { if (R2) o.keys(r[R2.k]).forEach(function (y) { a.push([x, y]); }); else a.push([x]); });
        a.forEach(function (x) { rk[JSON.stringify(x)] = x; push(x, null, v); b.forEach(function (y) { push(x, y, v); }); });
        b.forEach(function (y) { ck[y] = 1; push(null, y, v); }); push(null, null, v);   // el total cuenta cada fila una sola vez
      });
      function get(a, b) {
        var x = cells[id(a, b)]; if (op === 'n') return x ? x.length : null;
        x = (x || []).filter(num); if (!x.length) return null;
        return op === 'suma' ? sum(x) : op === 'prom' ? sum(x) / x.length : op === 'max' ? top(x) : op === 'min' ? low(x) : x.length;
      }
      var es = function (a, b) { return a.localeCompare(b, 'es', { numeric: true }); }, colK = Object.keys(ck).sort(es), z = function (v) { return v == null ? -Infinity : v; };
      if (colK.length > 40) return { error: '«' + C.l + '» tiene ' + colK.length + ' valores distintos. Para las columnas, elige un campo con 40 o menos.' };
      var out = Object.keys(rk).map(function (x) { var a = rk[x]; return { k: a, cells: colK.map(function (y) { return get(a, y); }), total: get(a, null) }; }), best = {};
      out.forEach(function (x) { var h = '_' + x.k[0]; best[h] = Math.max(h in best ? best[h] : -Infinity, z(x.total)); });
      function desc(a, b) { return a > b ? -1 : a < b ? 1 : 0; }
      out.sort(function (a, b) { return (a.k[0] !== b.k[0] ? desc(best['_' + a.k[0]], best['_' + b.k[0]]) || es(a.k[0], b.k[0]) : 0) || desc(z(a.total), z(b.total)) || es(a.k.join(), b.k.join()); });
      var F = [R].concat(R2 ? [R2] : []), grand = get(null, null);
      return { fields: F, cols: colK, colField: C, rows: out, colTotals: colK.map(function (y) { return get(null, y); }), grand: grand, part: !!(cfg.pct && (op === 'n' || op === 'suma' || op === 'cont') && grand),
        multi: F.concat(C ? [C] : []).filter(function (c) { return c.t === 'list'; }).map(function (c) { return c.l; }), value: V ? { suma: 'Suma', prom: 'Promedio', max: 'Máximo', min: 'Mínimo', cont: 'Recuento' }[op] + ' de ' + V.l : 'Estaciones' };
    };
    H.pivotSheet = function (list) {   // la misma tabla como matriz para el .xlsx
      var p = doc.pv && H.pivot(list, doc.pv); if (!p || p.error) return null;
      var f = function (v) { return v == null ? '' : p.part ? v / p.grand : v; };
      return { pct: p.part, n: p.fields.length, rows: [p.fields.map(function (c) { return c.l; }).concat(p.cols.map(function (k) { return H.label(p.colField, k); }), [p.cols.length ? 'Total' : p.value])]
        .concat(p.rows.map(function (r) { return r.k.map(function (k, j) { return H.label(p.fields[j], k); }).concat(r.cells.map(f), [f(r.total)]); }), [['Total general'].concat(p.fields.length > 1 ? [''] : [], p.colTotals.map(f), [f(p.grand)])]) };
    };

    /* ── piezas del .xlsx ── */
    H.book = function (xml) {   // registro de estilos; id(estilo, tipo de columna) → índice en cellXfs
      var fonts = [], fills = [], borders = [], nfs = [], xfs = [], seen = {}, dxf = [];
      function reg(a, x, base) { var i = a.indexOf(x); return (i < 0 ? a.push(x) - 1 : i) + base; }
      function rgb(h) { return 'FF' + h.slice(1).toUpperCase(); }
      return {
        id: function (st, t) {
          var base = t === 'num' ? 2 : t === 'code' ? 3 : 0; if (!st) return base;
          var key = JSON.stringify([st, base]); if (key in seen) return seen[key];
          var f = '<font>' + (st.b ? '<b/>' : '') + (st.i ? '<i/>' : '') + (st.x ? '<strike/>' : '') + (st.u ? '<u/>' : '') + '<sz val="' + (Number(st.z) || 11) + '"/>' + (HEX.test(st.c) ? '<color rgb="' + rgb(st.c) + '"/>' : '') + '<name val="' + xml(st.f || 'Calibri') + '"/></font>';
          var g = HEX.test(st.g) ? reg(fills, '<fill><patternFill patternType="solid"><fgColor rgb="' + rgb(st.g) + '"/><bgColor indexed="64"/></patternFill></fill>', 3) : 0;
          var side = function (n, ch) { return st.bd.indexOf(ch) > -1 ? '<' + n + ' style="thin"><color rgb="FF000000"/></' + n + '>' : '<' + n + '/>'; };
          var bd = st.bd ? reg(borders, '<border>' + side('left', 'l') + side('right', 'r') + side('top', 't') + side('bottom', 'b') + '<diagonal/></border>', 2) : 0, nf = base === 2 ? 164 : base === 3 ? 49 : 0;
          if (st.n) { var d = dec(st), z = d ? '.' + '0'.repeat(d) : ''; nf = reg(nfs, st.n === 'pct' ? '0' + z + '%' : st.n === 'eur' ? '#,##0' + z + ' "€"' : st.n === 'dec' ? '0' + z : '#,##0' + z, 165); }
          var al = (st.h ? ' horizontal="' + { l: 'left', c: 'center', r: 'right', j: 'justify' }[st.h] + '"' : '') + (st.v ? ' vertical="' + { t: 'top', m: 'center', b: 'bottom' }[st.v] + '"' : '') + (st.w ? ' wrapText="1"' : '');
          xfs.push('<xf numFmtId="' + nf + '" fontId="' + reg(fonts, f, 2) + '" fillId="' + g + '" borderId="' + bd + '" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"' + (al ? ' applyAlignment="1"><alignment' + al + '/></xf>' : '/>'));
          return (seen[key] = xfs.length + 3);
        },
        cond: function (cols, colL, n) {   // reglas nativas de Excel: siguen vivas al editar el archivo
          H.prepare();   // media y corte de toda la hoja, como en pantalla: el archivo puede llevar solo las filas filtradas
          var pr = 0, out = '';
          doc.cf.forEach(function (f) { f.k.forEach(function (k) {
            var i = cols.findIndex(function (c) { return c.k === k; }); if (i < 0) return;
            var L = colL(i), cell = L + '2', q = function (s) { return xml('"' + String(s).replace(/"/g, '""') + '"'); }, p = PRE[f.p] || PRE.rojo, at, inner = '', dx = '';
            if (f.t !== 'sc' && f.t !== 'br') dx = ' dxfId="' + reg(dxf, '<dxf><font><color rgb="' + rgb(p[1]) + '"/></font><fill><patternFill><bgColor rgb="' + rgb(p[0]) + '"/></patternFill></fill></dxf>', 0) + '"';
            if (f.t === 'gt' || f.t === 'lt') { at = 'type="cellIs" operator="' + (f.t === 'gt' ? 'greaterThan' : 'lessThan') + '"'; inner = '<formula>' + f.a + '</formula>'; }
            else if (f.t === 'bt') { at = 'type="cellIs" operator="between"'; inner = '<formula>' + Math.min(f.a, f.b) + '</formula><formula>' + Math.max(f.a, f.b) + '</formula>'; }
            else if (f.t === 'eq') { at = 'type="cellIs" operator="equal"'; inner = '<formula>' + (toNum(f.a) != null && /^(num|int|any)$/.test(cols[i].t) ? toNum(f.a) : q(f.a)) + '</formula>'; }
            else if (f.t === 'tx') { at = 'type="containsText" operator="containsText" text="' + xml(f.a) + '"'; inner = '<formula>NOT(ISERROR(SEARCH(' + q(f.a) + ',' + cell + ')))</formula>'; }
            else if (f.t === 'bl') { at = 'type="containsBlanks"'; inner = '<formula>LEN(TRIM(' + cell + '))=0</formula>'; }
            else if (f.t === 'dp') at = 'type="duplicateValues"';
            else if (/^(tp|av|bv)$/.test(f.t)) { var t = (rules[k] || []).filter(function (x) { return x.f === f; })[0], lim = !t ? 0 : f.t === 'tp' ? t.cut : t.avg; at = 'type="expression"'; inner = '<formula>AND(ISNUMBER(' + cell + '),' + cell + { tp: '&gt;=', av: '&gt;', bv: '&lt;' }[f.t] + (isFinite(lim) ? lim : '1E+300') + ')</formula>'; }
            else { at = f.t === 'sc' ? 'type="colorScale"' : 'type="dataBar"'; inner = f.t === 'sc' ? '<colorScale><cfvo type="min"/><cfvo type="max"/><color rgb="' + rgb(SCALE[0]) + '"/><color rgb="' + rgb(SCALE[1]) + '"/></colorScale>' : '<dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="' + rgb(BAR) + '"/></dataBar>'; }
            out += '<conditionalFormatting sqref="' + cell + ':' + L + n + '"><cfRule ' + at + dx + ' priority="' + (++pr) + '">' + inner + '</cfRule></conditionalFormatting>';
          }); });
          return out;
        },
        styles: function (x) {   // añade lo registrado al styles.xml base (2 fuentes, 3 rellenos, 2 bordes, 4 formatos)
          function put(tag, a, n) { if (a.length) x = x.replace(new RegExp('<' + tag + ' count="\\d+">([\\s\\S]*?)</' + tag + '>'), function (m, inner) { return '<' + tag + ' count="' + (n + a.length) + '">' + inner + a.join('') + '</' + tag + '>'; }); }
          put('numFmts', nfs.map(function (f, i) { return '<numFmt numFmtId="' + (165 + i) + '" formatCode="' + xml(f) + '"/>'; }), 1);
          put('fonts', fonts, 2); put('fills', fills, 3); put('borders', borders, 2); put('cellXfs', xfs, 4);
          return dxf.length ? x.replace('</styleSheet>', '<dxfs count="' + dxf.length + '">' + dxf.join('') + '</dxfs></styleSheet>') : x;
        }
      };
    };
    return H;
  }
  return { create: create, KEY: KEY, parse: parse, valid: valid, toNum: toNum, compile: compile, norm: norm, blank: blank, num: num, text: T, ink: ink, PRE: PRE, CFT: CFT, BAR: BAR, FN: Object.keys(FN) };
})();
