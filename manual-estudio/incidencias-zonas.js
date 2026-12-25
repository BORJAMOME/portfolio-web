/* ═══════════════════════════════════════════════
   manual-estudio/incidencias-zonas.js: «Dónde se concentran», bloque del histórico de la página «Incidencias»
   ─────────────────────────────────────────────────
   Mapa de provincias + ranking de provincias + ranking de rutas, con el periodo y el territorio del histórico. Medidas:
   · Retrasos = vistos con 15 min o más; Cancelaciones = las que informa Renfe;
   · Autobús = trenes que siguen en el horario de una ruta cortada (tools/rutas/autobus.json), desde el día del corte, y que Renfe
     no ha dado por vistos ni por cancelados;
   · Total = las tres, que no se solapan. Un tren cuenta en cada provincia donde para su ruta: los totales de provincia no se suman;
   · Accidentes = avisos de Cercanías y Rodalies con causa «persona» o «descarrilamiento» (capas/avisos/indice.json). Son avisos, no
     trenes, y de otros servicios: nunca entran en el total. Se descargan al elegirlos.
   · window.MEIncidenciasZonas = { cuentas, valor, clases, montar }. Las tres primeras son lógica pura (tools/rutas/incidencias-zonas.test.mjs).
   ═══════════════════════════════════════════════ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./retrasos-calc.js'), require('./avisos-calc.js'));
  else root.MEIncidenciasZonas = factory(root.MERetrasosCalc, root.MEAvisosCalc);
})(typeof self !== 'undefined' ? self : this, function (CR, CA) {
  'use strict';
  var F = CR.F, MIN_N = 10, TOP = 10, CAUSAS = { persona: 'Persona en la vía o arrollamiento', descarrilamiento: 'Descarrilamiento' };
  var MEDIDAS = [
    { k: 'total', l: 'Total', de: 'trenes con incidencia', d: 'de los trenes con dato o en autobús' },
    { k: 'ret', l: 'Retrasos', de: 'trenes con 15 min o más', d: 'de los trenes vistos' },
    { k: 'canc', l: 'Cancelaciones', de: 'trenes cancelados', d: 'de los trenes con dato' },
    { k: 'bus', l: 'Autobús', de: 'trenes sustituidos por autobús', d: 'de los trenes programados' },
    { k: 'acc', l: 'Accidentes', de: 'avisos', d: '' }
  ];
  var nf = new Intl.NumberFormat('es-ES'), pf = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* Cuentas de cada ruta en un periodo (null = todo). cortes[i] = [{desde, hasta}] si la ruta i está cortada y se viaja en autobús. */
  function cuentas(IR, cortes, p) {
    var out = IR.rutas.map(function () { return { prog: 0, vistos: 0, canc: 0, ret: 0, bus: 0 }; });
    Object.keys(IR.series).forEach(function (d) {
      if (p && (d < p.f || d >= p.next)) return;
      IR.series[d].forEach(function (f) {
        var o = out[f[0]], g = f[1 + F.prog], v = f[1 + F.vistos], c = f[1 + F.canc];
        o.prog += g; o.vistos += v; o.canc += c; o.ret += f[1 + F.ret15];
        if ((cortes[f[0]] || []).some(function (x) { return d >= x.desde && (!x.hasta || d <= x.hasta); })) o.bus += Math.max(0, g - v - c);
      });
    });
    return out;
  }
  function sumar(a, o) { ['prog', 'vistos', 'canc', 'ret', 'bus'].forEach(function (k) { a[k] = (a[k] || 0) + o[k]; }); return a; }
  // [casos, trenes sobre los que se calcula el porcentaje]
  function valor(o, k) { return k === 'ret' ? [o.ret, o.vistos] : k === 'canc' ? [o.canc, o.vistos + o.canc] : k === 'bus' ? [o.bus, o.prog] : [o.ret + o.canc + o.bus, o.vistos + o.canc + o.bus]; }
  // Hasta cinco clases con el mismo número de provincias; devuelve el valor mínimo de cada una.
  function clases(vals) {
    var v = vals.filter(function (x) { return x > 0; }).sort(function (a, b) { return a - b; }), out = [];
    for (var i = 0; i < 5; i++) { var x = v[Math.floor(i * v.length / 5)]; if (x != null && x !== out[out.length - 1]) out.push(x); }
    return out;
  }
  function claseDe(c, x) { var n = 0; c.forEach(function (m, i) { if (x >= m) n = i + 1; }); return n && 5 - c.length + n; }   // la más alta siempre es la 5

  /* opts: { IR, M, L (descifrar), rutas, avisos() → promesa, provincia(nombre), ruta(r), marca(k) }; state = { zona, modo } */
  function montar(box, opts) {
    var IR = opts.IR, M = opts.M, st = opts.state, rutas = opts.rutas.filter(function (r) { return r.i >= 0; }), cortes = [], vivo = true, A = null, errA = false, ctx = null, hayMapa = !!(M && M.provincias_n);
    rutas.forEach(function (r) { if (r.bus.length) cortes[r.i] = r.bus.map(function (b) { return M.autobus[b]; }); });
    /* contornos: un trazado por provincia, en Mercator */
    var P = {}, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, S = 34;
    if (hayMapa) M.provincias.forEach(function (c, i) {
      var pts = opts.L.descifrar(c, 1e3).map(function (q) { return [q[0] * S, -Math.log(Math.tan(Math.PI / 4 + q[1] * Math.PI / 360)) * 180 / Math.PI * S]; }), a = 0, cx = 0, cy = 0;
      pts.forEach(function (q, j) { var z = pts[(j + 1) % pts.length], k = q[0] * z[1] - z[0] * q[1]; a += k; cx += (q[0] + z[0]) * k; cy += (q[1] + z[1]) * k; x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
      var o = P[M.provincias_n[i]] || (P[M.provincias_n[i]] = { d: '', a: 0 });
      o.d += 'M' + pts.map(function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join('L') + 'Z';
      if (Math.abs(a) > o.a) { o.a = Math.abs(a); o.c = [cx / (3 * a), cy / (3 * a)]; }
    });
    var claves = Object.keys(P).sort(), CAJA = [x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12].map(function (v) { return v.toFixed(0); }).join(' ');

    box.innerHTML = '<div class="iz-h"><div><h3 id="iniz-t">Dónde se concentran</h3><p class="iz-idea" role="status"></p></div>' +
      '<div class="iz-ctl"><div class="in-seg" role="group" aria-label="Qué incidencias ver">' + MEDIDAS.map(function (m) { return '<button type="button" data-zona="' + m.k + '">' + m.l + '</button>'; }).join('') + '</div>' +
      '<div class="in-seg iz-modo" role="group" aria-label="Cómo contarlas"><button type="button" data-modo="n">Número</button><button type="button" data-modo="p">% de sus trenes</button></div></div></div>' +
      '<div class="iz-g"><figure class="iz-map"><svg' + (hayMapa ? ' viewBox="' + CAJA + '"' : '') + ' aria-hidden="true"></svg><figcaption class="iz-ley"></figcaption></figure><div class="iz-der"><p class="iz-tot"><span><i class="p-ret"></i>Retraso</span><span><i class="p-canc"></i>Cancelado</span><span><i class="p-bus"></i>En autobús</span></p><div class="iz-pro"></div><div class="iz-rut"></div></div></div><p class="in-note iz-nota"></p>';
    var $ = function (s) { return box.querySelector(s); };
    $('.iz-map').hidden = !hayMapa;
    function vale(n) { return hayMapa ? !!P[n] : n !== 'Fuera de España'; }

    function fila(x, max, attr, on) {   // una barra del ranking: es un botón que filtra o abre
      return '<li><button type="button" ' + attr + (on == null ? '' : ' aria-pressed="' + on + '"') + '><span class="iz-n">' + x.n + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span><span class="iz-v">' + x.t + (x.e ? '<small>' + x.e + '</small>' : '') + '</span><span class="iz-b">' + (x.p || [[1, '']]).map(function (q) { return q[0] ? '<i class="' + q[1] + '" data-w="' + (100 * x.v / max * q[0]).toFixed(1) + '"></i>' : ''; }).join('') + '</span></button></li>';
    }
    function lista(t, xs, attr, on, vacio) {
      var max = xs.length ? xs[0].v : 1;
      return '<h4>' + t + '</h4>' + (xs.length ? '<ol>' + xs.slice(0, TOP).map(function (x) { return fila(x, max, attr(x), on ? on(x) : null); }).join('') + '</ol>' : '<p class="iz-no">' + vacio + '</p>');
    }
    function partes(o, k) { var s = o.ret + o.canc + o.bus; return k !== 'total' || !s ? null : [[o.ret / s, 'p-ret'], [o.canc / s, 'p-canc'], [o.bus / s, 'p-bus']]; }   // en el total, la barra dice de qué se compone
    function reparto(o, k) { return k !== 'total' ? '' : '|' + [o.ret && 'Retrasos: ' + nf.format(o.ret), o.canc && 'Cancelados: ' + nf.format(o.canc), o.bus && 'En autobús: ' + nf.format(o.bus)].filter(Boolean).join('|'); }
    function canon(n) { var t = n.split('/'); return vale(t[0]) ? t[0] : vale(t[1] || '') ? t[1] : ''; }   // «Castellón/Castelló» → «Castellón»

    function draw(c) {
      if (c) ctx = c; if (!ctx || !vivo) return;
      var m = MEDIDAS.filter(function (x) { return x.k === st.zona; })[0] || MEDIDAS[0], acc = m.k === 'acc', pc = !acc && st.modo === 'p', prov = ctx.terr.indexOf('provincias|') === 0 ? ctx.terr.slice(11) : '';
      Array.prototype.forEach.call(box.querySelectorAll('[data-zona]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-zona') === m.k)); });
      Array.prototype.forEach.call(box.querySelectorAll('[data-modo]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-modo') === (pc ? 'p' : 'n'))); });
      $('.iz-modo').hidden = acc;
      if (acc && !A) {
        if (!errA) opts.avisos().then(function (I) { if (I) A = CA.decode(I), A.seg = I.seguimiento; else errA = true; draw(); });
        pinta({}, m, pc, prov); $('.iz-idea').textContent = errA ? 'No se han podido cargar los avisos.' : 'Cargando los avisos…'; $('.iz-pro').innerHTML = $('.iz-rut').innerHTML = $('.iz-nota').textContent = ''; return;
      }
      var Z = {}, idea, der;
      if (acc) {
        var av = A.rows.filter(function (r) { return CAUSAS[r.causa] && (!ctx.p || CA.enPeriodo(r, ctx.p, 'nuevos')); }).sort(function (a, b) { return b.ini - a.ini; });
        av.forEach(function (r) { r.provincias.forEach(function (n) { var k = canon(n); if (!k) return; Z[k] = Z[k] || { v: 0, t: '' }; Z[k].v++; }); });
        Object.keys(Z).forEach(function (k) { Z[k].t = nf.format(Z[k].v); Z[k].d = Z[k].v === 1 ? '1 aviso' : Z[k].v + ' avisos'; });
        idea = av.length ? (av.length === 1 ? '1 aviso' : av.length + ' avisos') + ' de Cercanías y Rodalies por personas en la vía, arrollamientos o descarrilamientos.' : 'Ningún aviso por accidente en este periodo.';
        var en = prov ? av.filter(function (r) { return r.provincias.map(canon).indexOf(prov) > -1; }) : av;
        der = '<h4>Avisos' + (prov ? ' en ' + esc(prov) : '') + '</h4>' + (en.length ? '<ul class="iz-av">' + en.slice(0, TOP).map(function (r) { return '<li><b>' + CA.periodos('dia', r.diaInicio, r.diaInicio)[0].label + ' · ' + esc(r.lineas.join(', ')) + '</b><span>' + esc(CAUSAS[r.causa]) + '</span><p>' + esc(r.texto.split(' // ').pop().replace(/^#\S+\s*/, '')) + '</p></li>'; }).join('') + '</ul>' : '<p class="iz-no">Ninguno en este periodo.</p>');
      } else {
        var C = cuentas(IR, cortes, ctx.p), T = {}, tot = {}, R = [];
        rutas.forEach(function (r) {
          var o = C[r.i]; if (!o.prog && !o.vistos && !o.canc) return;
          sumar(tot, o); r.provincias.forEach(function (n) { if (vale(n)) sumar(T[n] || (T[n] = {}), o); });
          var v = valor(o, m.k), q = pc ? (v[1] >= MIN_N ? v[0] / v[1] : 0) : v[0];
          if (v[0] && q && ctx.en(r)) R.push({ r: r, v: q, n: esc(r.nombre), s: r.servicio, t: pc ? pf.format(q) : nf.format(q), e: pc ? nf.format(v[0]) + ' de ' + nf.format(v[1]) : v[1] ? pf.format(v[0] / v[1]) : '', w: v[0], p: partes(o, m.k), d: reparto(o, m.k) });
        });
        Object.keys(T).forEach(function (n) {
          var v = valor(T[n], m.k); if (!v[1] || pc && v[1] < MIN_N) return;
          var q = v[0] / v[1]; Z[n] = { v: pc ? q : v[0], t: pc ? pf.format(q) : nf.format(v[0]), e: pc ? nf.format(v[0]) + ' de ' + nf.format(v[1]) : pf.format(q), d: nf.format(v[0]) + ' de ' + nf.format(v[1]) + ' trenes|' + pf.format(q) + reparto(T[n], m.k), p: partes(T[n], m.k) };
        });
        R.sort(function (a, b) { return b.v - a.v || b.w - a.w || a.n.localeCompare(b.n, 'es'); });
        var g = valor(tot, m.k), peor = orden(Z)[0];
        idea = !g[1] ? 'Sin datos en este periodo.' : !g[0] ? 'Ningún caso en este periodo.' : peor.n + (pc ? ' es donde más fallan: ' + peor.t + ' ' + m.d + ' en sus rutas.' : ' es la provincia con más: por ella pasan rutas que suman ' + peor.t + ' de los ' + nf.format(g[0]) + ' ' + m.de + '.');
        der = lista('Rutas con más' + (ctx.terr ? ' en ' + esc(ctx.terr.split('|')[1]) : ''), R, function (x) { return 'data-zr="' + esc(x.r.id) + '"' + (x.d ? ' data-pd="' + x.n + esc(x.d) + '"' : ''); }, null, 'Ninguna ruta en este periodo' + (ctx.terr ? ' y territorio' : '') + '.');
      }
      $('.iz-idea').textContent = idea;
      pinta(Z, m, pc, prov);
      $('.iz-pro').innerHTML = lista('Provincias con más', orden(Z).filter(function (x) { return x.v; }), function (x) { return 'data-zp="' + esc(x.n) + '" data-pd="' + esc(x.n + '|' + (x.d || x.t)) + '"'; }, function (x) { return x.n === prov; }, 'Ninguna provincia en este periodo.');
      $('.iz-rut').innerHTML = der;
      Array.prototype.forEach.call(box.querySelectorAll('[data-w]'), function (i) { i.style.width = Math.max(1, +i.getAttribute('data-w')) + '%'; });
      $('.iz-tot').hidden = m.k !== 'total';
      $('.iz-nota').textContent = acc ? 'Renfe no publica la causa en Alta Velocidad, Larga y Media Distancia: esto son avisos de Cercanías y Rodalies, guardados desde el ' + fecha(A.seg.desde) + ', y no entran en el total. No son un registro oficial de accidentes.' :
        'Un tren cuenta en cada provincia donde para su ruta, así que el mapa no dice dónde empezó el problema y sumar provincias repetiría trenes.' + (m.k === 'bus' || m.k === 'total' ? ' Autobús: trenes que siguen en el horario de una ruta cortada y Renfe no da por vistos ni por cancelados.' : '') + (pc ? ' En porcentaje solo salen las que tienen ' + MIN_N + ' trenes o más.' : '');
    }
    function fecha(d) { return CA.periodos('dia', d, d)[0].label; }
    function orden(Z) { return Object.keys(Z).map(function (n) { return Object.assign({ n: n }, Z[n]); }).sort(function (a, b) { return b.v - a.v || a.n.localeCompare(b.n, 'es'); }); }
    function pinta(Z, m, pc, prov) {
      if (!hayMapa) return;
      var c = clases(Object.keys(Z).map(function (n) { return Z[n].v; })), f = pc ? function (x) { return pf.format(x); } : function (x) { return nf.format(x); }, acc = m.k === 'acc', nada = acc ? 'Sin avisos' : 'Sin trenes';
      var dib = function (n) { var z = Z[n], k = z ? (z.v ? 'c' + claseDe(c, z.v) : 'c0') : acc ? 'c0' : 'nd'; return '<path class="' + k + (n === prov ? ' on' : '') + '" d="' + P[n].d + '" data-zp="' + esc(n) + '" data-pd="' + esc(n + '|' + (z ? z.d || z.t : pc ? 'Menos de ' + MIN_N + ' trenes' : nada)) + '"/>'; };
      $('.iz-map svg').innerHTML = '<defs><pattern id="iz-ray" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7"/></pattern></defs>' + claves.filter(function (n) { return n !== prov; }).map(dib).join('') + (P[prov] ? dib(prov) : '') +
        orden(Z).filter(function (x) { return x.v; }).slice(0, 8).reduce(function (a, x) {   // nombres de las primeras, si no se pisan
          var q = P[x.n].c; if (a.length < 5 && a.every(function (y) { var z = P[y.n].c; return Math.abs(z[0] - q[0]) > 72 || Math.abs(z[1] - q[1]) > 32; })) a.push(x); return a;
        }, []).map(function (x) { return '<text x="' + P[x.n].c[0].toFixed(0) + '" y="' + P[x.n].c[1].toFixed(0) + '"><tspan>' + esc(x.n) + '</tspan><tspan class="v" x="' + P[x.n].c[0].toFixed(0) + '" dy="15">' + x.t + '</tspan></text>'; }).join('');
      var max = Object.keys(Z).reduce(function (a, n) { return Math.max(a, Z[n].v); }, 0);
      $('.iz-ley').innerHTML = c.map(function (v, i) { var fin = i + 1 < c.length ? null : max; return '<span><i class="c' + (5 - c.length + i + 1) + '"></i>' + (fin == null && pc ? 'desde ' + f(v) : (fin == null ? c[i + 1] - 1 : fin) === v ? f(v) : f(v) + ' a ' + f(fin == null ? c[i + 1] - 1 : fin)) + '</span>'; }).join('') + '<span><i class="c0"></i>0</span>' + (acc ? '' : '<span><i class="nd"></i>' + (pc ? 'pocos trenes' : 'sin trenes') + '</span>');
    }
    function clic(e) {
      var t = e.target.closest('[data-zona],[data-modo],[data-zp],[data-zr]'); if (!t) return;
      e.stopPropagation();
      var a = function (k) { return t.getAttribute('data-' + k); }, foco = function (s) { var b = box.querySelector(s); if (b) b.focus({ preventScroll: true }); };
      if (a('zona')) { st.zona = a('zona'); errA = false; draw(); }
      else if (a('modo')) { st.modo = a('modo'); draw(); }
      else if (a('zp')) { var n = a('zp'); opts.provincia(n); if (t.tagName === 'BUTTON') foco('button[data-zp="' + n + '"]'); }
      else opts.ruta(a('zr'));
    }
    box.addEventListener('click', clic);
    return { draw: draw, destroy: function () { vivo = false; } };
  }
  return { cuentas: cuentas, valor: valor, clases: clases, claseDe: claseDe, montar: montar };
});
