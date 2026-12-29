/* ═══════════════════════════════════════════════
   manual-estudio/estaciones-mapa.js: mapa de «Estaciones» (lo monta manual-estudio/estaciones-vista.js)
   ─────────────────────────────────────────────────
   Lienzo 2D sin bibliotecas ni teselas (la CSP solo admite recursos propios). Estaciones de la selección con superficie
   proporcional a sus paradas y, en línea fina, las rutas que paran en ellas (estaciones/rutas-mapa.json, que se regenera
   cada semana con tools/estaciones-renfe/rutas-mapa.mjs).
   · window.MEEstacionesMapa.create(box, { rows, by, date, open }) → { update, hot, focus, resize, point, state, destroy }
   · Base en grises con relieve de Europa y el norte de África (manual-estudio/relieve.js). El grosor de cada tramo son los
     trenes al día que suman las rutas activas que pasan por él, en cuatro escalones (GROSOR).
   · MEEstacionesMapa.load() da los mismos datos ya proyectados al mapa 3D (manual-estudio/estaciones-3d.js).
   · Zoom: rueda, pellizco, doble clic, botones y teclado (+, −, 0, flechas). Con el mapa entero a la vista, la rueda hacia
     fuera y el dedo en vertical siguen moviendo la página.
   · Bocadillo: estación o tramo bajo el puntero; al pulsar una línea (o cualquier punto en táctil) se queda fijo.
   · Discontinua = no es un trazado: ruta sin dibujo publicado o última relación conocida de una estación hoy sin trenes.
   ═══════════════════════════════════════════════ */
window.MEEstacionesMapa = (function () {
  'use strict';

  var Q = 1e4, RAD = Math.PI / 180, nf = new Intl.NumberFormat('es-ES'), data = null, entorno = null;
  var GROSOR = [[80, 5], [30, 3.2], [10, 1.9], [0, 1]];   // [trenes al día, ancho en px]
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function px(lon) { return lon * RAD; }
  function py(lat) { return -Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dur(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); }
  function short(n) { return n.replace(/-(Clara Campoamor|Almudena Grandes)$/, '').replace(/ - .*/, ''); }
  function decode(c) { var o = new Float64Array(c.length), x = 0, y = 0; for (var i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; o[i] = px(x / Q); o[i + 1] = py(y / Q); } return o; }
  function trace(p, c) { p.moveTo(c[0], c[1]); for (var i = 2; i < c.length; i += 2) p.lineTo(c[i], c[i + 1]); }
  function alrededor() {   // tierra de alrededor (Path2D) e imágenes de relieve, compartidas por el plano y el 3D
    if (!entorno) entorno = Promise.all([window.MERelieve.tierra()].concat(window.MERelieve.IMAGENES.map(function (r) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok({ img: i, caja: r.caja }); }; i.onerror = function () { ok(null); }; i.src = r.url; }); }))).then(function (x) {
      var p = new Path2D(); x[0].forEach(function (q) { q.forEach(function (a) { a.forEach(function (c, i) { p[i ? 'lineTo' : 'moveTo'](px(c[0]), py(c[1])); }); p.closePath(); }); });
      return { tierra: p, relieve: x.slice(1).filter(Boolean) };
    });
    return entorno;
  }
  function sombrea(c, r, alfa) { var b = r.caja; c.globalAlpha = alfa; c.imageSmoothingQuality = 'high'; c.drawImage(r.img, px(b[0]), py(b[1]), px(b[2]) - px(b[0]), py(b[3]) - py(b[1])); c.globalAlpha = 1; }
  function load() {
    if (!data) data = fetch('./estaciones/rutas-mapa.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (J) {
      J.land = new Path2D(); J.anillos = J.tierra.map(decode); J.anillos.forEach(function (c) { trace(J.land, c); J.land.closePath(); });
      J.groups = J.tramos.map(function (t) { var g = { on: t[0], lines: t[1].map(decode), path: new Path2D() }; g.aprox = g.on.every(function (i) { return J.rutas[i].e; }); g.lines.forEach(function (c) { trace(g.path, c); }); return g; });
      J.at = {}; J.rutas.forEach(function (r, i) { r.st.forEach(function (k) { (J.at[k] || (J.at[k] = [])).push(i); }); });
      return J;
    }).catch(function (e) { data = null; throw e; });
    return data;
  }

  function create(box, o) {
    var J = null, alive = true, still = window.matchMedia('(prefers-reduced-motion: reduce)');
    box.innerHTML = '<div class="em-stage"><canvas class="em-c" id="evcanvas" tabindex="0" role="application" aria-roledescription="mapa"></canvas>' +
      '<p class="em-n cr" id="evmapn" role="status"></p>' +
      '<div class="em-tools cr" role="group" aria-label="Controles del mapa">' +
      btn('in', 'Acercar', '<path d="M12 5v14M5 12h14"/>') + btn('out', 'Alejar', '<path d="M5 12h14"/>') + btn('fit', 'Volver al encuadre inicial', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>') + '</div>' +
      '<button type="button" class="em-dl cr" data-z="png"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg><span>Descargar mapa</span></button>' +
      '<div class="em-tip cr" id="evtip" hidden></div></div>';
    function btn(k, l, d) { return '<button type="button" data-z="' + k + '" aria-label="' + l + '" title="' + l + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg></button>'; }
    var cv = box.querySelector('canvas'), ctx = cv.getContext('2d'), tip = box.querySelector('.em-tip'), W = 0, H = 0, dpr = 1;
    var view = null, home = null, sel = [], inSel = {}, filtered = false, key = null, info = {}, active = [], isOn = {}, hist = [], hotNow = null, pinned = false, raf = 0, anim = 0, base = document.createElement('canvas'), baseKey = '', version = 0;

    var PTS = o.rows.filter(function (r) { return typeof r.lat === 'number' && typeof r.lon === 'number'; }), top = 1;
    PTS.forEach(function (r) { r._x = px(r.lon); r._y = py(r.lat); top = Math.max(top, r.paradas || 0); });
    var SPAIN = [px(-9.4), py(43.9), px(4.4), py(35.9)];

    var fondo = null; alrededor().then(function (b) { fondo = b; version++; if (alive) paint(); });

    /* ── encuadre ── */
    function fitTo(b) {   // [x0, y0, x1, y1] en coordenadas del mundo → vista
      var pad = Math.min(filtered ? 64 : 26, W * .08), w = Math.max(b[2] - b[0], .012), h = Math.max(b[3] - b[1], .012);
      return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: Math.min((W - 2 * pad) / w, (H - 2 * pad) / h) };
    }
    function bounds() {
      if (!filtered || !sel.length) return SPAIN;
      var b = [Infinity, Infinity, -Infinity, -Infinity], put = function (r) { b[0] = Math.min(b[0], r._x); b[1] = Math.min(b[1], r._y); b[2] = Math.max(b[2], r._x); b[3] = Math.max(b[3], r._y); };
      sel.forEach(put); hist.forEach(function (h) { stops(h).forEach(put); }); return b;
    }
    function limits() { var s = fitTo(SPAIN).s; return [s * .55, s * 60]; }
    function set(v) { var L = limits(); view = { x: clamp(v.x, px(-13), px(9)), y: clamp(v.y, py(50.5), py(34)), s: clamp(v.s, L[0], L[1]) }; cv.classList.toggle('is-zoomed', !!home && view.s > home.s * 1.05); box.setAttribute('data-zoom', (view.s / fitTo(SPAIN).s).toFixed(2)); paint(); }
    function go(v) {
      cancelAnimationFrame(anim); if (!view || still.matches) { set(v); return; }
      var a = view, t0 = performance.now();
      (function tick(t) { var k = clamp((t - t0) / 420, 0, 1), e = 1 - Math.pow(1 - k, 3); set({ x: a.x + (v.x - a.x) * e, y: a.y + (v.y - a.y) * e, s: a.s * Math.pow(v.s / a.s, e) }); if (k < 1 && alive) anim = requestAnimationFrame(tick); })(t0);
    }
    function zoom(f, cx, cy, smooth) {   // el punto bajo el puntero no se mueve
      var L = limits(), s = clamp(view.s * f, L[0], L[1]), wx = view.x + (cx - W / 2) / view.s, wy = view.y + (cy - H / 2) / view.s, v = { x: wx - (cx - W / 2) / s, y: wy - (cy - H / 2) / s, s: s };
      if (smooth) go(v); else { cancelAnimationFrame(anim); set(v); }
    }
    function sx(x, v, w) { return (x - v.x) * v.s + w / 2; }
    function sy(y, v, h) { return (y - v.y) * v.s + h / 2; }
    function radius(r, v, w) { var g = clamp(Math.pow(v.s / fitTo(SPAIN).s, .3), .8, 1.7) * clamp(Math.sqrt(w / 1000), .7, 1.2), few = filtered && sel.length < 300; return Math.max(few ? 2.8 : r.paradas ? 1.3 : 1.7, 17 * Math.sqrt((r.paradas || 0) / top)) * g; }

    /* ── dibujo ── */
    function paint() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (alive && view && W) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw(ctx, view, W, H, dpr); } }); }
    function colors() { var c = getComputedStyle(box), g = function (k) { return c.getPropertyValue(k).trim(); }; return { sea: g('--g-mar'), land: g('--g-tierra'), ext: g('--g-fuera'), line: g('--g-lim'), ctl: g('--g-red'), rel: +g('--g-rel') || .6, accent: g('--link-color'), ink: g('--text-heading-color'), muted: g('--g-txt'), font: g('--font-brand') || 'sans-serif' }; }
    function stops(h) { return h.st.map(function (k) { return o.by[k]; }).filter(function (r) { return r && r._x !== undefined; }); }
    function draw(c, v, w, h, k, still) {
      var C = colors(), world = function () { c.setTransform(k * v.s, 0, 0, k * v.s, k * (w / 2 - v.x * v.s), k * (h / 2 - v.y * v.s)); }, screen = function () { c.setTransform(k, 0, 0, k, 0, 0); };
      var stroke = function (path, color, width, alpha, dash) { c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width / v.s; c.setLineDash(dash ? dash.map(function (d) { return d / v.s; }) : []); c.stroke(path); c.setLineDash([]); c.globalAlpha = 1; };
      var hot = still ? null : hotNow;
      var dim = hot && (hot.routes.length || hot.hist.length) ? .3 : .7, bk = [v.x, v.y, v.s, w, h, k, dim, version, C.sea, C.accent].join(), main = c;
      var ground = function () {
        c.lineJoin = c.lineCap = 'round'; screen(); c.fillStyle = C.sea; c.fillRect(0, 0, w, h); if (!J) return;
        world(); if (fondo) { c.fillStyle = C.ext; c.fill(fondo.tierra, 'evenodd'); } c.fillStyle = C.land; c.fill(J.land);
        if (fondo) fondo.relieve.forEach(function (r) { sombrea(c, r, C.rel); });
        stroke(J.land, C.line, 1, 1);
        stroke(J.off, C.ctl, .8, .7); for (var q = GROSOR.length; q--;) stroke(J.on[q], C.accent, GROSOR[q][1] * clamp(Math.sqrt(w / 1000), .6, 1.2) * clamp(Math.pow(v.s / fitTo(SPAIN).s, .25), .8, 1.8), dim); stroke(J.onDash, C.accent, 1.1, dim, [4, 3]);
      };
      if (still) ground();
      else {   // el fondo (tierra y red) es lo caro: se guarda y al pasar el puntero solo se redibuja lo de encima
        if (bk !== baseKey) { if (base.width !== cv.width || base.height !== cv.height) { base.width = cv.width; base.height = cv.height; } c = base.getContext('2d'); ground(); c = main; baseKey = bk; }
        c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(base, 0, 0);
      }
      c.lineJoin = c.lineCap = 'round';
      if (J) {
        world();
        var over = hist.concat(hot && hot.hist || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
        over.forEach(function (x) { var p = new Path2D(), on = hot && hot.hist && hot.hist.indexOf(x) > -1; stops(x).forEach(function (r, i) { p[i ? 'lineTo' : 'moveTo'](r._x, r._y); }); stroke(p, C.accent, on ? 2.6 : 1.3, on ? 1 : .8, [5, 4]); });
        if (hot && hot.routes.length) {
          if (!hot.path) { hot.path = new Path2D(); hot.dash = new Path2D(); J.groups.forEach(function (g) { if (g.on.some(function (i) { return hot.set[i]; })) (g.aprox ? hot.dash : hot.path).addPath(g.path); }); }
          stroke(hot.path, C.land, 7, .95); stroke(hot.dash, C.land, 5.5, .95); stroke(hot.path, C.accent, 3.4, 1); stroke(hot.dash, C.accent, 2.6, 1, [5, 4]);
        }
      }
      screen();
      var seen = function (r) { var x = sx(r._x, v, w), y = sy(r._y, v, h); return x > -30 && y > -30 && x < w + 30 && y < h + 30; };
      if (filtered) { c.fillStyle = C.ctl; c.globalAlpha = .5; c.beginPath(); PTS.forEach(function (r) { if (inSel[r.codigo] || !seen(r)) return; var x = sx(r._x, v, w), y = sy(r._y, v, h); c.moveTo(x + 1.4, y); c.arc(x, y, 1.4, 0, 7); }); c.fill(); c.globalAlpha = 1; }
      var vis = sel.filter(seen), few = vis.length < 300;   // con toda la red a la vista, las estaciones no tapan las líneas
      vis.forEach(function (r) {
        var x = sx(r._x, v, w), y = sy(r._y, v, h), R = radius(r, v, w); c.beginPath(); c.arc(x, y, R, 0, 7);
        if (r.paradas && R < 2.6) { c.fillStyle = C.accent; c.globalAlpha = few ? .85 : .45; c.fill(); }
        else if (r.paradas) { c.fillStyle = C.accent; c.globalAlpha = few ? .26 : .16; c.fill(); c.globalAlpha = few ? .9 : .5; c.strokeStyle = C.accent; c.lineWidth = 1; c.stroke(); }
        else { c.fillStyle = C.land; c.fill(); c.strokeStyle = C.accent; c.lineWidth = R < 2.6 ? 1 : 1.5; c.stroke(); }   // hueco = sin trenes
        c.globalAlpha = 1;
      });
      /* nombres: de más a menos paradas, solo si caben sin pisarse */
      var used = [], max = Math.round(clamp(w / 60, 7, 22)), label = function (r, force) {
        var x = sx(r._x, v, w), y = sy(r._y, v, h), R = radius(r, v, w), t = short(r._name); c.font = '600 ' + (force ? 13 : 12) + 'px ' + C.font;
        var tw = c.measureText(t).width, left = x + R + 6 + tw > w - 8, bx = left ? x - R - 6 - tw : x + R + 6, b = [bx - 3, y - 9, bx + tw + 3, y + 9];
        if (!force && (bx < 6 || y < 14 || y > h - 10 || used.some(function (u) { return b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]; }))) return false;
        used.push(b); c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 4; c.strokeStyle = C.land; c.globalAlpha = .9; c.strokeText(t, bx, y); c.globalAlpha = 1; c.fillStyle = C.ink; c.fillText(t, bx, y); return true;
      }, ring = function (r) { c.beginPath(); c.arc(sx(r._x, v, w), sy(r._y, v, h), radius(r, v, w) + 3.5, 0, 7); c.strokeStyle = C.ink; c.lineWidth = 2; c.stroke(); };
      var chosen = !still && info.e && o.by[info.e]; if (chosen && chosen._x !== undefined) { ring(chosen); label(chosen, true); }
      if (hot && hot.st) { ring(hot.st); if (hot.st !== chosen) label(hot.st, true); }
      vis.some(function (r) { return used.length >= max || (label(r), false); });
      c.textAlign = 'center'; c.fillStyle = C.muted; c.globalAlpha = .75; c.font = '600 12px ' + C.font;   // países: solo donde no pisan un nombre ni una estación
      [['PORTUGAL', -8.05, 39.75], ['FRANCIA', 2.1, 44.9]].forEach(function (t) {
        var x = sx(px(t[1]), v, w), y = sy(py(t[2]), v, h), b = [x - 42, y - 10, x + 42, y + 10];
        if (used.some(function (u) { return b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]; }) || filtered && vis.some(function (r) { var a = sx(r._x, v, w), d = sy(r._y, v, h); return a > b[0] - 6 && a < b[2] + 6 && d > b[1] - 6 && d < b[3] + 6; })) return;
        c.fillText(t[0].split('').join('\u200a\u200a'), x, y);
      });
      c.globalAlpha = 1; c.textBaseline = 'alphabetic';
    }

    /* ── qué hay bajo el puntero ── */
    function routesOf(code) { return J ? J.at[J.mismo[code] || code] || [] : []; }
    function histOf(r) { return J && !r._live && r.pais !== 'ESPAÑA' && !J.mismo[r.codigo] ? J.historico.filter(function (h) { return h.st.indexOf(r.codigo) > -1; }) : []; }
    function target(st, routes, hs) { var s = {}; routes.forEach(function (i) { s[i] = 1; }); return { st: st, routes: routes, set: s, hist: hs || [] }; }
    function pick(x, y, reach) {
      var best = null, bd = Infinity; if (!view) return null;
      sel.forEach(function (r) { var d = Math.hypot(sx(r._x, view, W) - x, sy(r._y, view, H) - y) - radius(r, view, W); if (d < reach && d < bd) { bd = d; best = r; } });
      if (best) return target(best, routesOf(best.codigo), histOf(best));
      if (!J) return null;
      var wx = view.x + (x - W / 2) / view.s, wy = view.y + (y - H / 2) / view.s, m = reach / view.s, bg = null, bh = null; bd = m;
      var seg = function (ax, ay, bx, by) { if (Math.min(ax, bx) - bd > wx || Math.max(ax, bx) + bd < wx || Math.min(ay, by) - bd > wy || Math.max(ay, by) + bd < wy) return Infinity; var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, u = l ? clamp(((wx - ax) * dx + (wy - ay) * dy) / l, 0, 1) : 0; return Math.hypot(ax + u * dx - wx, ay + u * dy - wy); };
      J.groups.forEach(function (g) { if (g.live) g.lines.forEach(function (c) { for (var i = 2; i < c.length; i += 2) { var d = seg(c[i - 2], c[i - 1], c[i], c[i + 1]); if (d < bd) { bd = d; bg = g; } } }); });
      hist.forEach(function (h) { var s = stops(h); s.slice(1).forEach(function (b, i) { var d = seg(s[i]._x, s[i]._y, b._x, b._y); if (d < bd) { bd = d; bh = h; bg = null; } }); });
      return bh ? target(null, [], hist.filter(function (h) { return h === bh || h.n === bh.n && h.r === bh.r; })) : bg ? target(null, bg.on.filter(function (i) { return isOn[i]; })) : null;
    }

    /* ── bocadillo ── */
    function trains(r) { return r.l ? nf.format(r.l) + (r.l === 1 ? ' tren' : ' trenes') + ' al día' : nf.format(r.s) + (r.s === 1 ? ' tren' : ' trenes') + ' a la semana'; }
    function rlist(a, n) {
      a = a.map(function (i) { return J.rutas[i]; }).sort(function (x, y) { return y.l - x.l || y.s - x.s; });
      return '<ul>' + a.slice(0, n).map(function (r) { return '<li><span><b>' + esc(r.m) + '</b> ' + esc(r.n) + '</span><i>' + trains(r) + '</i></li>'; }).join('') + '</ul>' + (a.length > n ? '<p class="em-m">y ' + nf.format(a.length - n) + (a.length - n === 1 ? ' ruta más' : ' rutas más') + '</p>' : '');
    }
    function past(h) { return '<li><span><b>' + esc(h.n) + '</b> ' + esc(h.r) + '</span><i>hasta ' + esc(h.h) + '</i></li>'; }
    function tipHTML(t) {
      var r = t.st, h = '', one;
      if (r) {
        h = '<p class="em-t">' + esc(r._name) + '</p><p class="em-s">' + esc([r.muni, r._prov].filter(function (v, i, a) { return v && v !== r._name && a.indexOf(v) === i; }).join(' · ')) + '</p>';
        if (r._live) h += '<p class="em-k"><b>' + nf.format(r.paradas) + '</b> ' + (r.paradas === 1 ? 'parada' : 'paradas') + ' al día · <b>' + nf.format(r.destinos) + '</b> ' + (r.destinos === 1 ? 'destino directo' : 'destinos directos') + '</p>';
        else if (r.pais !== 'ESPAÑA') h += '<p class="em-k">' + (J && J.mismo[r.codigo] ? 'Código antiguo de Renfe: los trenes de esta estación figuran con el ' + esc(J.mismo[r.codigo]) + '.' : 'Ningún tren de Renfe para aquí esta semana.' + (t.hist.length ? '' : ' Sigue en su listado, pero no consta con seguridad qué servicio la usaba.')) + '</p>';
        else h += '<p class="em-k">' + esc(r.estado) + '.</p>';
        if (t.routes.length) h += rlist(t.routes, W < 560 ? 2 : 4);
      } else if (t.routes.length === 1) {
        one = J.rutas[t.routes[0]];
        h = '<p class="em-t">' + esc(one.n) + '</p><p class="em-s">' + esc([one.m, one.f !== one.m && one.f, one.u, one.op !== one.m && one.op].filter(Boolean).join(' · ')) + '</p><p class="em-k"><b>' + trains(one) + '</b>, sumando los dos sentidos' + (one.t ? ' · desde ' + dur(one.t) : '') + ' · ' + nf.format(one.st.length) + ' estaciones</p>' + (one.e ? '<p class="em-m">Línea aproximada: el horario no publica su trazado.</p>' : '');
      } else if (t.routes.length) h = '<p class="em-t">' + nf.format(t.routes.length) + ' rutas por este tramo</p>' + rlist(t.routes, W < 560 ? 3 : 6);
      if (t.hist.length) h += '<p class="em-m">' + (t.hist.length > 1 ? 'Últimos servicios confirmados' : 'Último servicio confirmado') + '</p><ul>' + t.hist.map(past).join('') + '</ul><p class="em-m">La línea discontinua une sus paradas; no es el trazado.' + (pinned ? ' Fuente: ' + t.hist.map(function (x) { return x.src; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (x, i, a) { return '<a href="' + esc(x) + '" target="_blank" rel="noopener">Wikipedia' + (a.length > 1 ? ' ' + (i + 1) : '') + '</a>'; }).join(', ') + '.' : '') + '</p>';
      if (pinned) h = '<button type="button" class="em-x" data-z="unpin" aria-label="Cerrar el bocadillo">×</button>' + h + (r ? '<button type="button" class="em-go" data-z="open">Ver la ficha</button>' : '');
      return h;
    }
    function show(t, x, y, pin) {
      if (!t && !hotNow && !pinned) return;
      if (t && !pin && !pinned && !tip.hidden && same(t, hotNow)) { place(x, y); return; }
      hotNow = t; pinned = !!(pin && t); cv.classList.toggle('is-hot', !!t); tip.classList.toggle('is-pin', pinned); tip.hidden = !t; paint(); if (!t) return;
      tip.innerHTML = tipHTML(t); place(x, y);
    }
    function same(a, b) { return !!b && a.st === b.st && a.routes.join() === b.routes.join() && a.hist.length === b.hist.length && a.hist[0] === b.hist[0]; }
    function place(x, y) {
      if (W < 560) { tip.style.left = '8px'; var t0 = Math.max(8, H - tip.offsetHeight - 8); tip.style.top = t0 + 'px'; if (pinned && y > t0 - 24) go({ x: view.x, y: view.y + (y - Math.max(30, t0 * .6)) / view.s, s: view.s }); return; }   // lo tocado sube a la franja libre
      var w = tip.offsetWidth, h = tip.offsetHeight, outL = x - w - 18 >= 8, outR = x + 18 + w <= W - 8, left = outL && (x < W / 2 || !outR) ? x - w - 18 : x + 18;   // hacia fuera: el interior del mapa queda libre
      tip.style.left = clamp(left, 8, Math.max(8, W - w - 8)) + 'px'; tip.style.top = clamp(y - h / 2, 8, Math.max(8, H - h - 8)) + 'px';
    }

    /* ── puntero, rueda y teclado ── */
    var P = new Map(), drag = null, moved = false, gap = 0, lastTap = 0;
    function at(e) { var b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
    function down(e) {
      if (e.button) return; var p = at(e); P.set(e.pointerId, p); if (P.size === 1) moved = false; cancelAnimationFrame(anim);
      if (e.pointerType === 'mouse' || cv.classList.contains('is-zoomed') || P.size > 1) { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* puntero ya soltado */ } }
      drag = P.size === 1 ? { x: p[0], y: p[1], v: view } : null;
      if (P.size === 2) { var a = Array.from(P.values()); gap = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); moved = true; }
    }
    function move(e) {
      var p = at(e), a;
      if (P.has(e.pointerId)) {
        P.set(e.pointerId, p);
        if (P.size === 2) { a = Array.from(P.values()); var d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (gap) zoom(d / gap, (a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2); gap = d; return; }
        if (drag && (moved || Math.hypot(p[0] - drag.x, p[1] - drag.y) > 5)) {
          moved = true; if (e.pointerType !== 'mouse' && !cv.classList.contains('is-zoomed')) return;
          cv.classList.add('is-drag'); if (!pinned) show(null); set({ x: drag.v.x - (p[0] - drag.x) / drag.v.s, y: drag.v.y - (p[1] - drag.y) / drag.v.s, s: drag.v.s });
        }
        return;
      }
      if (e.pointerType !== 'touch' && !pinned) show(pick(p[0], p[1], 9), p[0], p[1]);
    }
    function up(e) {
      var had = P.delete(e.pointerId), p = at(e), t; cv.classList.remove('is-drag'); gap = 0; drag = P.size === 1 ? { x: Array.from(P.values())[0][0], y: Array.from(P.values())[0][1], v: view } : null;
      if (!had || moved || e.type === 'pointercancel') return;
      if (e.pointerType === 'touch' && e.timeStamp - lastTap < 300) { lastTap = 0; zoom(2.2, p[0], p[1], true); return; }
      lastTap = e.timeStamp; t = pick(p[0], p[1], e.pointerType === 'touch' ? 20 : 9);
      if (t && t.st && e.pointerType !== 'touch') { show(null); o.open(t.st.codigo); } else show(t, p[0], p[1], true);
    }
    function wheel(e) { if (!view) return; if (e.deltaY > 0 && !e.ctrlKey && view.s <= fitTo(SPAIN).s * .8) return; e.preventDefault(); var p = at(e); if (!pinned) show(null); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0022)), p[0], p[1]); }
    function keys(e) {
      var k = e.key, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; if (e.ctrlKey || e.metaKey || e.altKey || !view) return;
      if (d) go({ x: view.x + d[0] * W * .18 / view.s, y: view.y + d[1] * H * .18 / view.s, s: view.s }); else if (k === '+' || k === '=') zoom(1.6, W / 2, H / 2, true); else if (k === '-') zoom(1 / 1.6, W / 2, H / 2, true); else if (k === '0') go(home); else return;
      e.preventDefault();
    }
    function click(e) {
      var b = e.target.closest('[data-z]'), z = b && b.getAttribute('data-z'); if (!b) return; e.stopPropagation();
      if (z === 'in') zoom(1.8, W / 2, H / 2, true); else if (z === 'out') zoom(1 / 1.8, W / 2, H / 2, true); else if (z === 'fit') { home = fitTo(bounds()); go(home); }
      else if (z === 'png') save(b); else if (z === 'open') { var c = hotNow.st.codigo; show(null); o.open(c); } else { show(null); cv.focus({ preventScroll: true }); }
    }
    function esc27(e) { if (e.key === 'Escape' && pinned) { e.preventDefault(); show(null); } }
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function (e) { if (!P.size && !pinned && e.pointerType !== 'touch') show(null); });
    cv.addEventListener('dblclick', function (e) { var p = at(e); if (!pick(p[0], p[1], 9)) { show(null); zoom(2.2, p[0], p[1], true); } });
    cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('keydown', keys); box.addEventListener('click', click); box.addEventListener('keydown', esc27);

    /* ── descarga: la vista actual, con título, filtros, fecha y fuentes ── */
    function wrap(c, t, w) { var out = [], l = ''; t.split(' ').forEach(function (x) { if (c.measureText(l + ' ' + x).width > w && l) { out.push(l); l = x; } else l = l ? l + ' ' + x : x; }); return out.concat(l); }
    function save(b) {
      var k = 2, w = Math.max(W, 1100), h = Math.round(w * .62), head = 92, c = document.createElement('canvas'), x = c.getContext('2d'), C = colors(), m = 32, foot, y;
      x.font = '12px ' + C.font; foot = wrap(x, 'Horarios de la semana del ' + o.date(J ? J.semana : info.week) + ': Renfe, OUIGO e iryo. Grosor de línea: trenes al día. ' + (J ? J.fuentes : '') + ' ' + window.MERelieve.FUENTE, w - 2 * m);
      c.width = w * k; c.height = (head + h + foot.length * 17 + 40) * k;
      x.setTransform(k, 0, 0, k, 0, 0); x.fillStyle = C.sea; x.fillRect(0, 0, w, c.height / k);
      var m0 = document.createElement('canvas'); m0.width = w * k; m0.height = h * k; draw(m0.getContext('2d'), { x: view.x, y: view.y, s: view.s * Math.min(w / W, h / H) }, w, h, k, true);
      x.drawImage(m0, 0, head, w, h);
      x.fillStyle = C.ink; x.font = '600 24px ' + C.font; x.fillText('Estaciones y rutas de tren', m, 42); x.fillStyle = C.muted; x.font = '14px ' + C.font; x.fillText(wrap(x, info.title, w - 2 * m)[0], m, 68);
      x.font = '12px ' + C.font; y = head + h + 28; foot.forEach(function (l) { x.fillText(l, m, y); y += 17; });
      c.toBlob(function (blob) { var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = 'mapa-estaciones-' + (J ? J.semana : info.week) + '.png'; box.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); b.querySelector('span').textContent = 'Mapa descargado'; setTimeout(function () { if (alive) b.querySelector('span').textContent = 'Descargar mapa'; }, 2200); }, 'image/png');
    }

    /* ── estado que llega de la vista ── */
    function relate() {   // rutas que paran en la selección
      active = []; isOn = {}; hist = []; version++;
      if (J) {
        J.rutas.forEach(function (r, i) { if (info.servicio && r.f !== info.servicio) return; if (filtered && !r.st.some(function (k) { return inSel[k]; })) return; active.push(i); isOn[i] = 1; });
        if (filtered) { sel.forEach(function (r) { if (J.mismo[r.codigo]) routesOf(r.codigo).forEach(function (i) { if (!isOn[i] && !info.servicio) { active.push(i); isOn[i] = 1; } }); histOf(r).forEach(function (h) { if (hist.indexOf(h) < 0) hist.push(h); }); }); }
        J.on = GROSOR.map(function () { return new Path2D(); }); J.onDash = new Path2D(); J.off = new Path2D();   // un solo trazo por capa: las vías paralelas no se oscurecen
        J.groups.forEach(function (g) { var n = 0; g.live = false; g.on.forEach(function (i) { if (isOn[i]) { g.live = true; n += J.rutas[i].l || 0; } }); (!g.live ? J.off : g.aprox ? J.onDash : J.on[GROSOR.findIndex(function (x) { return n >= x[0]; })]).addPath(g.path); });
      }
      box.querySelector('.em-n').innerHTML = '<b>' + nf.format(sel.length) + '</b> ' + (sel.length === 1 ? 'estación' : 'estaciones') + (J ? ' · <b>' + nf.format(active.length) + '</b> ' + (active.length === 1 ? 'ruta' : 'rutas') + (hist.length ? ' · <b>' + hist.length + '</b> ' + (hist.length === 1 ? 'relación' : 'relaciones') + ' sin servicio' : '') + '<span class="em-g"> · más gruesa, más trenes</span>' : '');
      cv.setAttribute('aria-label', 'Mapa con ' + nf.format(sel.length) + ' estaciones y ' + nf.format(active.length) + ' rutas. Más y menos cambian el zoom, las flechas lo mueven y el cero lo encuadra. La tabla contiene las mismas estaciones.');
      box.setAttribute('data-on', sel.length); box.setAttribute('data-rutas', active.length); box.setAttribute('data-hist', hist.length); box.setAttribute('data-ready', J ? '1' : '');
    }
    function resize() {
      var b = cv.parentNode, w = b.clientWidth, h = b.clientHeight; if (!w || !h) return; if (w === W && h === H && dpr === (window.devicePixelRatio || 1)) return;
      var ratio = W ? w / W : 1; W = w; H = h; dpr = window.devicePixelRatio || 1; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      home = fitTo(bounds()); if (view) set({ x: view.x, y: view.y, s: view.s * ratio }); else set(home);
    }
    var ro = new ResizeObserver(resize), mo = new MutationObserver(paint), mq = window.matchMedia('(prefers-color-scheme: dark)'), host = box.getRootNode().host; ro.observe(cv.parentNode);
    if (host) mo.observe(host, { attributes: true, attributeFilter: ['data-theme'] }); mq.addEventListener('change', paint);   // el lienzo no se repinta solo al cambiar de tema
    function update(list, i) {   // i: { e, filtered, servicio, title, week }
      var k = list.map(function (r) { return r.codigo; }).sort().join(), changed = k !== key || i.servicio !== info.servicio; info = i;
      if (changed) { key = k; filtered = i.filtered; sel = list.filter(function (r) { return r._x !== undefined; }).sort(function (a, b) { return (b.paradas || 0) - (a.paradas || 0); }); inSel = {}; sel.forEach(function (r) { inSel[r.codigo] = 1; }); show(null); relate(); resize(); if (W) { home = fitTo(bounds()); go(home); } }
      paint();
      if (!J) load().then(function (d) { if (!alive) return; J = d; relate(); if (W && filtered) { home = fitTo(bounds()); go(home); } paint(); }).catch(function () { if (alive) box.querySelector('.em-n').textContent = 'No se han podido cargar las rutas: se ven solo las estaciones.'; });
    }
    still.addEventListener('change', paint);
    return {
      update: update, resize: resize, activas: function () { return isOn; },
      hot: function (r) { if (pinned) return; var t = r && r._x !== undefined ? target(r, routesOf(r.codigo), histOf(r)) : null; if (!t && !hotNow) return; hotNow = t; tip.hidden = true; paint(); },
      focus: function () { cv.focus({ preventScroll: true }); },
      point: function (code) { var r = o.by[code], b = cv.getBoundingClientRect(); return [b.left + sx(r._x, view, W), b.top + sy(r._y, view, H)]; },
      destroy: function () { alive = false; cancelAnimationFrame(raf); cancelAnimationFrame(anim); ro.disconnect(); mo.disconnect(); mq.removeEventListener('change', paint); still.removeEventListener('change', paint); }
    };
  }
  return { create: create, load: load, alrededor: alrededor, sombrea: sombrea, px: px, py: py, dur: dur };
})();
