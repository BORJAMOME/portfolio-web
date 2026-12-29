/* ═══════════════════════════════════════════════
   manual-estudio/estaciones-3d.js: mapa en relieve de «Estaciones» (m=3 en la dirección; lo monta manual-estudio/estaciones-vista.js)
   ─────────────────────────────────────────────────
   Dónde se juntan más trenes. España se reparte en hexágonos de unos 10 km; cada uno se levanta según los trenes al día que suman
   las rutas activas que lo cruzan (las mismas que el mapa 2D, con sus filtros). La altura es proporcional a esa suma, sin raíces
   ni logaritmos; el color repite el dato con una escala que separa mejor los valores bajos.
   · Un tren cuenta una vez en cada hexágono por el que pasa: las sumas de hexágonos distintos no se pueden añadir entre sí.
   · window.MEEstaciones3D.create(THREE, box, { rows, base, date, dur }) → { update, focus, destroy }. THREE = el paquete recortado del
     sitio (tools/second-brain/build-three.mjs), sin clases nuevas. base = MEEstacionesMapa.load(): rutas y trazados ya proyectados.
   · Arrastrar gira, con Mayús o el botón derecho desplaza, rueda o pellizco acercan; teclado: flechas, +, − y 0.
   · Solo se dibuja cuando algo cambia. Con movimiento reducido no hay animación. Sin WebGL, create lanza un error y la vista sigue en 2D.
   ═══════════════════════════════════════════════ */
window.MEEstaciones3D = (function () {
  'use strict';
  var K = 400, R = .5, DX = Math.sqrt(3) * R, DZ = 1.5 * R, ALTO = 26, LOSA = 1.3;
  // De menos a más, siempre en el mismo sentido de claridad: hacia lo oscuro en claro y hacia lo claro en oscuro.
  var GAMA = { claro: ['#f0dcc0', '#f2b277', '#e2694f', '#a42662', '#3f0f45'], oscuro: ['#4a2a52', '#8f2f6b', '#dc5a55', '#f7a868', '#fdf0c4'] };
  var nf = new Intl.NumberFormat('es-ES');
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hex(c) { return [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
  function tono(g, t) { var x = clamp(t, 0, 1) * (g.length - 1), i = Math.min(g.length - 2, Math.floor(x)), a = hex(g[i]), b = hex(g[i + 1]); return a.map(function (v, j) { return Math.round(v + (b[j] - v) * (x - i)); }); }
  function trenes(n) { return nf.format(n) + (n === 1 ? ' tren' : ' trenes'); }

  /* Hexágonos que cruza cada ruta. grupos = [{on: [rutas], lines: [Float64Array x,y]}] en Mercator (radianes). */
  function celdas(grupos, cx, cy) {
    var map = {}, out = [];
    grupos.forEach(function (g) {
      g.lines.forEach(function (c) {
        for (var i = 2; i < c.length; i += 2) {
          var ax = (c[i - 2] - cx) * K, az = (c[i - 1] - cy) * K, bx = (c[i] - cx) * K, bz = (c[i + 1] - cy) * K, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (R * .5)));
          for (var s = 0; s <= n; s++) {
            var x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n, q = celda(x, z), k = q[0] + ',' + q[1], o = map[k];
            if (!o) { o = map[k] = { x: q[0] * DX + (q[1] & 1 ? DX / 2 : 0), z: q[1] * DZ, r: {} }; out.push(o); }
            g.on.forEach(function (r) { o.r[r] = 1; });
          }
        }
      });
    });
    out.forEach(function (o) { o.rutas = Object.keys(o.r).map(Number); delete o.r; });
    return out;
  }
  function celda(x, z) {   // el centro más cercano entre las dos filas posibles
    var r0 = Math.floor(z / DZ), best = null, bd = Infinity;
    [r0, r0 + 1].forEach(function (r) { var off = r & 1 ? DX / 2 : 0, q = Math.round((x - off) / DX), d = Math.hypot(q * DX + off - x, r * DZ - z); if (d < bd) { bd = d; best = [q, r]; } });
    return best;
  }

  function create(THREE, box, o) {
    var J = o.base, px = window.MEEstacionesMapa.px, py = window.MEEstacionesMapa.py, alive = true, still = window.matchMedia('(prefers-reduced-motion: reduce)');
    var X0 = px(-9.5), X1 = px(4.5), Y0 = py(43.95), Y1 = py(35.85), cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
    var stage = document.createElement('div'); stage.className = 'em-stage e3-stage';
    function btn(k, l, d) { return '<button type="button" data-z3="' + k + '" aria-label="' + l + '" title="' + l + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg></button>'; }
    stage.innerHTML = '<canvas class="em-c" id="evcanvas3" tabindex="0" role="application" aria-roledescription="mapa en 3D"></canvas><div class="e3-ls" aria-hidden="true"></div>' +
      '<div class="em-tools cr" role="group" aria-label="Controles del mapa en 3D">' + btn('in', 'Acercar', '<path d="M12 5v14M5 12h14"/>') + btn('out', 'Alejar', '<path d="M5 12h14"/>') + btn('fit', 'Volver al encuadre inicial', '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>') + '</div>' +
      '<button type="button" class="em-dl cr" data-z3="png"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg><span>Descargar mapa</span></button>' +
      '<div class="e3-ley cr"><p><b>Trenes al día</b> que cruzan cada zona de unos 10 km</p><canvas width="200" height="10" aria-hidden="true"></canvas><p class="e3-n"><span></span><span></span><span></span></p></div><div class="em-tip cr" id="evtip3" hidden></div>';
    var cv = stage.querySelector('canvas'), tip = stage.querySelector('.em-tip'), capa = stage.querySelector('.e3-ls'), W = 0, H = 0;
    var gl = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });   // sin WebGL, lanza
    box.appendChild(stage);
    gl.shadowMap.enabled = true; gl.shadowMap.autoUpdate = false; gl.setClearColor(0x000000, 0);
    var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 900), hemi = new THREE.HemisphereLight(0xffffff, 0xd8d8de, 1.75), sol = new THREE.DirectionalLight(0xffffff, 2.3);
    sol.position.set(-62, 74, -46); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.bias = -.0006; sol.shadow.normalBias = .04;
    var sh = sol.shadow.camera; sh.left = -64; sh.right = 64; sh.top = 58; sh.bottom = -58; sh.near = 10; sh.far = 240; sc.add(hemi, sol, sol.target);

    /* ── losa: contorno de España con su relieve ── */
    var AW = (X1 - X0) * K, AH = (Y1 - Y0) * K, TW = 2048, TH = Math.round(TW * AH / AW), tela = document.createElement('canvas'), sombra = document.createElement('canvas'), fondo = null;
    tela.width = sombra.width = TW; tela.height = sombra.height = TH;
    var tex = new THREE.CanvasTexture(tela), texS = new THREE.CanvasTexture(sombra); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    var plano = new THREE.PlaneGeometry(AW, AH), suelo = new THREE.Mesh(plano, new THREE.MeshLambertMaterial({ map: tex, alphaTest: .5 })), base = new THREE.Mesh(plano, new THREE.MeshBasicMaterial({ map: texS, transparent: true, depthWrite: false }));
    suelo.rotation.x = base.rotation.x = -Math.PI / 2; suelo.receiveShadow = true; base.position.y = -LOSA + .06; base.scale.setScalar(1.03); sc.add(base, suelo);
    /* ── alrededores: Europa y el norte de África al pie de la losa, solo relieve; se desvanecen hacia los lados ── */
    var E = [px(-26), py(56), px(22), py(24)], EW = (E[2] - E[0]) * K, EH = (E[3] - E[1]) * K, telaE = document.createElement('canvas'), texE, plaE;
    telaE.width = 2048; telaE.height = Math.round(2048 * EH / EW); texE = new THREE.CanvasTexture(telaE); texE.colorSpace = THREE.SRGBColorSpace; texE.anisotropy = tex.anisotropy;
    plaE = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), new THREE.MeshBasicMaterial({ map: texE, transparent: true, depthWrite: false }));
    plaE.rotation.x = -Math.PI / 2; plaE.position.set(((E[0] + E[2]) / 2 - cx) * K, -LOSA, ((E[1] + E[3]) / 2 - cy) * K); plaE.renderOrder = -1; sc.add(plaE);
    function alrededores() {
      var c = telaE.getContext('2d'), w = telaE.width, h = telaE.height, k = w / (E[2] - E[0]), g;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h); if (!fondo) return;
      c.fillStyle = C.sea; c.fillRect(0, 0, w, h); c.setTransform(k, 0, 0, k, -E[0] * k, -E[1] * k); c.fillStyle = C.ext; c.fill(fondo.tierra, 'evenodd'); fondo.relieve.forEach(function (r) { window.MEEstacionesMapa.sombrea(c, r, C.rel * .85); });
      c.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2); c.globalCompositeOperation = 'destination-in'; g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(.5, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
      c.globalCompositeOperation = 'source-over'; texE.needsUpdate = true;
    }
    var canto = new THREE.Mesh(paredes(), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); sc.add(canto);
    function paredes() {
      var P = [], N = [], I = [];
      J.anillos.forEach(function (c) {
        for (var i = 0; i < c.length; i += 2) {
          var j = (i + 2) % c.length, ax = (c[i] - cx) * K, az = (c[i + 1] - cy) * K, bx = (c[j] - cx) * K, bz = (c[j + 1] - cy) * K, l = Math.hypot(bx - ax, bz - az), n = P.length / 3; if (!l) continue;
          P.push(ax, 0, az, bx, 0, bz, ax, -LOSA, az, bx, -LOSA, bz); for (var q = 0; q < 4; q++) N.push((bz - az) / l, 0, -(bx - ax) / l); I.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
        }
      });
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setIndex(I); return g;
    }
    var oscuro = false, C = {};
    function tema() {
      var s = getComputedStyle(box), g = function (k) { return s.getPropertyValue(k).trim(); }, c, k = TW / (X1 - X0);
      C = { sea: g('--g-mar'), land: g('--g-tierra'), ext: g('--g-fuera'), lim: g('--g-lim'), red: g('--g-red'), rel: +g('--g-rel') || .6, ink: g('--text-heading-color'), muted: g('--g-txt'), font: g('--font-brand') || 'sans-serif' };
      var m = document.createElement('canvas').getContext('2d'); m.fillStyle = C.land; oscuro = parseInt(m.fillStyle.slice(1, 3), 16) < 128;
      c = tela.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, TW, TH); c.setTransform(k, 0, 0, k, -X0 * k, -Y0 * k); c.fillStyle = C.land; c.fill(J.land); c.lineJoin = 'round';
      if (fondo) { c.save(); c.clip(J.land); fondo.relieve.forEach(function (r) { window.MEEstacionesMapa.sombrea(c, r, C.rel); }); c.restore(); }
      alrededores();
      c = sombra.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, TW, TH); c.shadowColor = oscuro ? 'rgba(0,0,0,.8)' : 'rgba(30,32,40,.42)'; c.shadowBlur = 46; c.shadowOffsetX = 1e4;   // solo la sombra: la forma queda fuera del lienzo
      c.setTransform(k, 0, 0, k, -X0 * k - 1e4, -Y0 * k); c.fillStyle = '#000'; c.fill(J.land);
      tex.needsUpdate = texS.needsUpdate = true; canto.material.color.set(C.lim); hemi.groundColor.set(oscuro ? 0x55555c : 0xd8d8de);
      c = stage.querySelector('.e3-ley canvas').getContext('2d'); for (var i = 0; i < 200; i++) { c.fillStyle = 'rgb(' + tono(gama(), i / 199).join() + ')'; c.fillRect(i, 0, 1, 10); }
      colorea(); sucio(true);
    }
    function gama() { return oscuro ? GAMA.oscuro : GAMA.claro; }
    window.MEEstacionesMapa.alrededor().then(function (b) { fondo = b; if (alive) tema(); });

    /* ── prismas ── */
    var Z = celdas(J.groups, cx, cy).filter(function (c) { return Math.abs(c.x) < AW / 2 + 2 && Math.abs(c.z) < AH / 2 + 2; }), n = Z.length, geo = new THREE.CylinderGeometry(R * .95, R * .95, 1, 6), malla;
    Z.forEach(function (c) {   // fuera de España (tramos hacia Francia y Portugal) se apoyan en el suelo de alrededor, no en el aire
      c.y = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(function (d) { return enTierra(c.x + d[0], c.z + d[1]); }) ? 0 : -LOSA;
    });
    function enTierra(x, z) { var a = x / K + cx, b = z / K + cy, si = false; J.anillos.forEach(function (c) { for (var i = 0, j = c.length - 2; i < c.length; j = i, i += 2) if (c[i + 1] > b !== c[j + 1] > b && a < (c[j] - c[i]) * (b - c[i + 1]) / (c[j + 1] - c[i + 1]) + c[i]) si = !si; }); return si; }
    geo.translate(0, .5, 0); malla = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: .78, metalness: 0, flatShading: true }), n);
    malla.castShadow = malla.receiveShadow = true; malla.frustumCulled = false; sc.add(malla);
    var val = new Float32Array(n), alt = new Float32Array(n), de = new Float32Array(n), max = 1, on = {}, M4 = new THREE.Matrix4(), col = new THREE.Color(), hot = -1, crece = null, picos = [];
    var esc01 = function (v) { return Math.pow(v / max, .42); };
    function colorea() { for (var i = 0; i < n; i++) pinta(i); if (malla.instanceColor) malla.instanceColor.needsUpdate = true; }
    function pinta(i) { var c = tono(gama(), esc01(val[i])); col.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); if (i === hot) col.lerp(new THREE.Color(0xffffff), .45); malla.setColorAt(i, col); }
    function levanta(k) {   // k = 0…1; las zonas más lejanas del centro salen un poco después
      for (var i = 0; i < n; i++) {
        var d = Math.min(1, Math.hypot(Z[i].x, Z[i].z) / 60) * .35, u = clamp((k - d) / .65, 0, 1), e = 1 - Math.pow(1 - u, 3), h = alt[i] = de[i] + (val[i] / max * ALTO - de[i]) * e, w = h > .001 ? 1 : 0;
        M4.makeScale(w, Math.max(h, val[i] ? .12 : 0) || 1e-6, w); M4.setPosition(Z[i].x, Z[i].y, Z[i].z); malla.setMatrixAt(i, M4);
      }
      malla.instanceMatrix.needsUpdate = true; malla.boundingSphere = null;   // Three.js la guarda en el primer paso del ratón: si era antes de colocar las torres, no salía ningún bocadillo
    }

    /* ── cámara: va suave hacia donde se le pide ── */
    var INI = { a: -.32, p: .86, d: 200, x: 0, z: 3 }, casa = INI, q = Object.assign({}, INI), v = Object.assign({}, INI), raf = 0, ult = 0;
    function encuadra(b) {   // [x0, z0, x1, z1] → distancia a la que cabe
      var w = Math.max(b[2] - b[0], 14), h = Math.max(b[3] - b[1], 12), t = Math.tan(cam.fov * Math.PI / 360), asp = W / H || 1.6;
      return { a: INI.a, p: INI.p, d: clamp(Math.max((w * .56) / (t * asp), (h * .5 + 6) / t) * (H > W ? 1.02 : .94), 34, 420), x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 };
    }
    function va(x) { Object.assign(q, x); q.p = clamp(q.p, .12, 1.42); q.d = clamp(q.d, 24, 440); q.x = clamp(q.x, -56, 56); q.z = clamp(q.z, -46, 46); if (still.matches) Object.assign(v, q); stage.setAttribute('data-d', q.d.toFixed(1)); stage.setAttribute('data-a', q.a.toFixed(3)); sucio(); }
    var sombraSucia = true;
    function sucio(s) { if (s) sombraSucia = true; if (!raf && alive) raf = requestAnimationFrame(cuadro); }
    function cuadro(t) {
      raf = 0; if (!alive || !W || stage.hidden) { ult = 0; return; }
      var dt = ult ? Math.min(50, t - ult) : 16, f = 1 - Math.exp(-dt / 110), mas = false; ult = t;
      ['a', 'p', 'd', 'x', 'z'].forEach(function (k) { var dif = q[k] - v[k]; if (Math.abs(dif) > (k === 'a' || k === 'p' ? 5e-4 : .02)) { v[k] += dif * f; mas = true; } else v[k] = q[k]; });
      if (crece !== null) { if (crece < 0) crece = t; var k = still.matches ? 1 : clamp((t - crece) / 1300, 0, 1); levanta(k); sombraSucia = true; if (k < 1) mas = true; else { crece = null; stage.setAttribute('data-listo', '1'); } }
      dibuja(); if (mas) sucio(); else ult = 0;
    }
    function dibuja() {
      var s = Math.sin(v.p); cam.position.set(v.x + v.d * s * Math.sin(v.a), v.d * Math.cos(v.p), v.z + v.d * s * Math.cos(v.a)); cam.lookAt(v.x, 2, v.z);
      if (sombraSucia) { gl.shadowMap.needsUpdate = true; sombraSucia = false; }
      gl.render(sc, cam); rotula();
    }

    /* ── nombres de los picos ── */
    var V = new THREE.Vector3(), PTS = o.rows.filter(function (r) { return r._live && r._x !== undefined; }).map(function (r) { return { r: r, x: (r._x - cx) * K, z: (r._y - cy) * K }; });
    function cerca(c, radio) { var m = null, d = Infinity; PTS.forEach(function (p) { var e = Math.hypot(p.x - c.x, p.z - c.z), w = radio ? (e < radio ? -p.r.paradas : Infinity) : e; if (w < d) { d = w; m = p.r; } }); return m; }
    function busca() {
      picos = []; Array.from(val.keys()).filter(function (i) { return val[i]; }).sort(function (a, b) { return val[b] - val[a]; }).some(function (i) {
        if (val[i] < max * .03 || picos.length >= 12) return true;
        if (picos.some(function (p) { return Math.hypot(Z[p.i].x - Z[i].x, Z[p.i].z - Z[i].z) < 7; })) return false;
        var r = cerca(Z[i], 2.2) || cerca(Z[i]), nom = r && (r.muni || r._name).split('/')[0]; if (!nom || picos.some(function (p) { return p.nom === nom; })) return false; picos.push({ i: i, nom: nom }); return false;
      });
      capa.innerHTML = picos.map(function (p) { return '<span><b>' + esc(p.nom) + '</b>' + nf.format(val[p.i]) + '</span>'; }).join('');
      picos.forEach(function (p, i) { p.el = capa.children[i]; p.w = p.el.offsetWidth; p.h = p.el.offsetHeight; });
    }
    function sitio(i) { V.set(Z[i].x, Z[i].y + alt[i], Z[i].z).project(cam); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; }
    function rotula() {
      var ya = []; picos.forEach(function (p) {   // la torre de un pico ya rotulado también ocupa sitio
        var s = sitio(p.i), pie = V.set(Z[p.i].x, Z[p.i].y, Z[p.i].z).project(cam).y, b = [s[0] - p.w / 2 - 4, s[1] - p.h - 10, s[0] + p.w / 2 + 4, s[1]], no = b[0] < 4 || b[2] > W - 4 || b[1] < 4 || b[3] > H || ya.some(function (u) { return b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]; });
        p.ve = !no; p.s = s; p.el.classList.toggle('no', no); if (!no) { ya.push(b, [s[0] - 6, s[1], s[0] + 6, (1 - pie) / 2 * H]); p.el.style.transform = 'translate(' + (s[0] - p.w / 2).toFixed(1) + 'px,' + (s[1] - p.h - 8).toFixed(1) + 'px)'; }
      });
    }

    /* ── bocadillo ── */
    var rayo = new THREE.Raycaster(), m2 = new THREE.Vector2();
    function bajo(x, y) { m2.set(x / W * 2 - 1, 1 - y / H * 2); rayo.setFromCamera(m2, cam); var h = rayo.intersectObject(malla, false)[0]; return h && val[h.instanceId] ? h.instanceId : -1; }
    function marca(i, x, y) {
      if (i !== hot) {
        var a = hot; hot = i; if (a >= 0) pinta(a); if (i >= 0) pinta(i); malla.instanceColor.needsUpdate = true; sucio(); tip.hidden = i < 0; cv.classList.toggle('is-hot', i >= 0);
        if (i >= 0) {
          var rs = Z[i].rutas.filter(function (r) { return on[r] && J.rutas[r].l; }).map(function (r) { return J.rutas[r]; }).sort(function (p, s) { return s.l - p.l; }), e = cerca(Z[i], .9) || cerca(Z[i]);
          tip.innerHTML = '<p class="em-t">' + esc(e ? 'Zona de ' + e._name : 'Zona sin estación') + '</p><p class="em-k"><b>' + trenes(val[i]) + '</b> al día · <b>' + nf.format(rs.length) + '</b> ' + (rs.length === 1 ? 'ruta' : 'rutas') + '</p><ul>' + rs.slice(0, 5).map(function (r) { return '<li><span><b>' + esc(r.m) + '</b> ' + esc(r.n) + '</span><i>' + trenes(r.l) + '</i></li>'; }).join('') + '</ul>' + (rs.length > 5 ? '<p class="em-m">y ' + nf.format(rs.length - 5) + ' más</p>' : '');
        }
      }
      if (i >= 0) { var w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = clamp(x + 18 + w <= W - 8 ? x + 18 : x - w - 18, 8, Math.max(8, W - w - 8)) + 'px'; tip.style.top = clamp(y - h / 2, 8, Math.max(8, H - h - 8)) + 'px'; }
    }

    /* ── puntero, rueda y teclado ── */
    var P = new Map(), ini = null, movido = false, pin = 0;
    function en(e) { var b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
    function mueve(dx, dz) { var k = v.d * .0011, s = Math.sin(q.a), c = Math.cos(q.a); va({ x: q.x - (dx * c + dz * s) * k, z: q.z - (dz * c - dx * s) * k }); }
    function abajo(e) { var p = en(e); P.set(e.pointerId, p); movido = P.size > 1; ini = p; pin = 0; if (e.pointerType === 'mouse') { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* ya soltado */ } } }
    function pasa(e) {
      var p = en(e); if (!P.has(e.pointerId)) { if (e.pointerType !== 'touch') marca(bajo(p[0], p[1]), p[0], p[1]); return; }
      var a = P.get(e.pointerId), dx = p[0] - a[0], dy = p[1] - a[1]; P.set(e.pointerId, p);
      if (P.size === 2) { var x = Array.from(P.values()), d = Math.hypot(x[0][0] - x[1][0], x[0][1] - x[1][1]); if (pin) va({ d: q.d * pin / d }); pin = d; mueve(dx / 2, dy / 2); return; }
      if (!movido && Math.hypot(p[0] - ini[0], p[1] - ini[1]) < 5) return;
      movido = true; marca(-1); cv.classList.add('is-drag');
      if (e.shiftKey || e.buttons & 2) mueve(dx, dy); else va({ a: q.a - dx * .006, p: q.p - (e.pointerType === 'touch' ? 0 : dy * .005) });
    }
    function arriba(e) { var p = en(e), t = P.delete(e.pointerId); cv.classList.remove('is-drag'); pin = 0; if (t && !movido && e.type === 'pointerup' && e.pointerType === 'touch') marca(bajo(p[0], p[1]), p[0], p[1]); }
    function rueda(e) { if (e.deltaY > 0 && !e.ctrlKey && q.d >= casa.d * 1.25) return; e.preventDefault(); marca(-1); va({ d: q.d * Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .01 : .0016)) }); }
    function teclas(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return; var k = e.key;
      if (k === 'ArrowLeft') va({ a: q.a + .2 }); else if (k === 'ArrowRight') va({ a: q.a - .2 }); else if (k === 'ArrowUp') va({ p: q.p - .12 }); else if (k === 'ArrowDown') va({ p: q.p + .12 }); else if (k === '+' || k === '=') va({ d: q.d / 1.3 }); else if (k === '-') va({ d: q.d * 1.3 }); else if (k === '0') va(casa); else return;
      e.preventDefault(); marca(-1);
    }
    function clic(e) { var b = e.target.closest('[data-z3]'), z = b && b.getAttribute('data-z3'); if (!z) return; e.stopPropagation(); if (z === 'in') va({ d: q.d / 1.4 }); else if (z === 'out') va({ d: q.d * 1.4 }); else if (z === 'fit') va(casa); else guarda(b); }
    cv.addEventListener('pointerdown', abajo); cv.addEventListener('pointermove', pasa); cv.addEventListener('pointerup', arriba); cv.addEventListener('pointercancel', arriba); cv.addEventListener('pointerleave', function (e) { if (!P.size && e.pointerType !== 'touch') marca(-1); });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); }); cv.addEventListener('wheel', rueda, { passive: false }); cv.addEventListener('keydown', teclas); stage.addEventListener('click', clic);

    /* ── descarga: lo que se ve, con título, escala y fuentes ── */
    function guarda(b) {
      var k = 2, pie = 74, cab = 92, m = 32, c = document.createElement('canvas'), x = c.getContext('2d'), pr = gl.getPixelRatio();
      c.width = W * k; c.height = (H + cab + pie) * k; x.scale(k, k); x.fillStyle = C.sea; x.fillRect(0, 0, W, H + cab + pie);
      gl.setPixelRatio(k); gl.setSize(W, H, false); dibuja(); x.drawImage(cv, 0, cab, W, H); gl.setPixelRatio(pr); gl.setSize(W, H, false); dibuja();
      x.textAlign = 'center'; x.lineJoin = 'round'; picos.forEach(function (p) { if (!p.ve) return; [['600 13px ', p.nom, -24], ['12px ', nf.format(val[p.i]), -9]].forEach(function (l) { x.font = l[0] + C.font; x.lineWidth = 4; x.strokeStyle = C.land; x.strokeText(l[1], p.s[0], p.s[1] + cab + l[2]); x.fillStyle = C.ink; x.fillText(l[1], p.s[0], p.s[1] + cab + l[2]); }); });
      x.textAlign = 'left'; x.fillStyle = C.ink; x.font = '600 24px ' + C.font; x.fillText('Dónde se juntan más trenes', m, 42); x.fillStyle = C.muted; x.font = '14px ' + C.font; x.fillText('Trenes al día que cruzan cada zona de unos 10 km (máximo: ' + nf.format(max) + ') · ' + info.title, m, 68, W - 2 * m);
      x.font = '12px ' + C.font; x.fillText('Horarios de la semana del ' + o.date(J.semana) + ': Renfe, OUIGO e iryo. Altura proporcional a la suma de trenes de las rutas que cruzan cada zona.', m, H + cab + 30, W - 2 * m); x.fillText(J.fuentes + ' ' + window.MERelieve.FUENTE, m, H + cab + 48, W - 2 * m);
      c.toBlob(function (blob) { var a = document.createElement('a'), u = URL.createObjectURL(blob), s = b.querySelector('span'); a.href = u; a.download = 'mapa-3d-trenes-' + J.semana + '.png'; box.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); s.textContent = 'Mapa descargado'; setTimeout(function () { if (alive) s.textContent = 'Descargar mapa'; }, 2200); }, 'image/png');
    }

    /* ── estado que llega de la vista ── */
    var info = {}, clave = null;
    function update(activas, i) {   // activas = { ruta: 1 }; i = { title, filtered }
      var k = Object.keys(activas).join(), b = [Infinity, Infinity, -Infinity, -Infinity], total = 0; info = i; stage.hidden = false; mide(); if (k === clave) { sucio(); return; }
      clave = k; on = activas; marca(-1); max = 0; stage.removeAttribute('data-listo');
      for (var j = 0; j < n; j++) { de[j] = alt[j]; val[j] = Z[j].rutas.reduce(function (t, r) { return t + (on[r] ? J.rutas[r].l || 0 : 0); }, 0); if (val[j] > max) max = val[j]; if (val[j]) { total++; b = [Math.min(b[0], Z[j].x), Math.min(b[1], Z[j].z), Math.max(b[2], Z[j].x), Math.max(b[3], Z[j].z)]; } }
      stage.setAttribute('data-max', max); stage.setAttribute('data-zonas', total); max = max || 1; colorea(); busca(); crece = -1;
      var l = stage.querySelectorAll('.e3-n span'); [0, .5, 1].forEach(function (t, j) { l[j].textContent = nf.format(j ? Math.round(max * Math.pow(t, 1 / .42)) : 0); });
      cv.setAttribute('aria-label', !total ? 'Mapa en 3D sin trenes en la selección.' : 'Mapa en 3D. Donde se juntan más trenes al día: ' + picos.slice(0, 6).map(function (p) { return p.nom + ', ' + nf.format(val[p.i]); }).join('; ') + '. Las flechas lo giran, más y menos cambian el zoom y el cero lo encuadra. La tabla contiene las mismas estaciones.');
      casa = encuadra(total && i.filtered ? b : [-AW / 2, -AH / 2, AW / 2, AH / 2]); va(casa); sucio(true);
    }
    function mide() { var w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || w === W && h === H) return; W = w; H = h; gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); picos.forEach(function (p) { p.w = p.el.offsetWidth; p.h = p.el.offsetHeight; }); sucio(); }
    var ro = new ResizeObserver(mide), mo = new MutationObserver(function () { tema(); }), mq = window.matchMedia('(prefers-color-scheme: dark)'), host = box.getRootNode().host;
    ro.observe(stage); if (host) mo.observe(host, { attributes: true, attributeFilter: ['data-theme'] }); mq.addEventListener('change', tema);
    mide(); tema();
    return {
      update: update, hide: function () { stage.hidden = true; marca(-1); }, focus: function () { cv.focus({ preventScroll: true }); },
      _val: function () { return Z.map(function (c, i) { return { x: c.x, z: c.z, v: val[i], rutas: c.rutas }; }); }, _sitio: function (i) { return sitio(i); },
      destroy: function () { alive = false; cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); mq.removeEventListener('change', tema); [geo, plano, canto.geometry, plaE.geometry, plaE.material, texE, suelo.material, base.material, canto.material, malla.material, tex, texS].forEach(function (x) { x.dispose(); }); malla.dispose(); gl.dispose(); gl.forceContextLoss(); stage.remove(); }
    };
  }
  return { create: create, celdas: celdas, celda: celda };
})();
