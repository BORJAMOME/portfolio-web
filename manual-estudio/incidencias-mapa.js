/* ═══════════════════════════════════════════════
   manual-estudio/incidencias-mapa.js: mapa de incidencias en directo de AV/LD/MD (página «Incidencias» del Manual de ferrocarriles)
   ─────────────────────────────────────────────────
   Mapa MapLibre (el del visor, visor-ferroviario/vendor/) sin teselas externas: provincias, red y rutas salen de
   visor-ferroviario/capas/retrasos/mapa.json. Cada tramo toma el color de la peor incidencia visible que pasa por él; un
   punto que late marca el tren (posición estimada), la estación de salida del tren cancelado o el centro del tramo en autobús.
   · Base en grises con relieve de Europa y el norte de África (manual-estudio/relieve.js): fuera de España, sin nombres ni fronteras.
   · window.MEIncidenciasMapa.create(stage, {M, ficha, bus, lista, tabla}) → {pintar, enfocar, tema, cerrar, casa, destroy}.
     ficha(ruta), bus(i) y lista(rutas, tramos) devuelven el HTML del panel; lo escribe manual-estudio/incidencias.js.
   · El panel va a la derecha (en móvil, debajo) y la ruta elegida se encuadra en lo que deja libre: nunca la tapa.
   · Los puntos son decorativos (aria-hidden): lo mismo se lee en la tabla «Detalle», desde donde cada ruta abre su panel.
   · CSP: sin estilos en línea; el trabajador de MapLibre necesita worker-src blob: (area-privada.html).
   ═══════════════════════════════════════════════ */
window.MEIncidenciasMapa = (function () {
  'use strict';
  var L = window.MEIncidenciasVivo;
  var LIMITE = [[-33, 23], [33, 60]];   // hasta donde llega el relieve
  var CASA = [[-9.6, 35.8], [4.4, 43.95]], TIPOS = ['bus', 'canc', 'leve', 'medio', 'grave'];   // de menos a más: el último manda en el color
  var CIUDADES = [['Madrid', -3.69, 40.42, 1], ['Barcelona', 2.14, 41.38, 1], ['València', -0.38, 39.47, 1], ['Sevilla', -5.98, 37.39, 1], ['Zaragoza', -0.91, 41.66, 1], ['Málaga', -4.43, 36.71, 1], ['Bilbao', -2.93, 43.26, 1], ['A Coruña', -8.41, 43.35, 1],
    ['Valladolid', -4.73, 41.64, 2], ['Alicante', -0.49, 38.34, 2], ['Córdoba', -4.79, 37.89, 2], ['Murcia', -1.13, 37.97, 2], ['Granada', -3.61, 37.18, 2], ['Oviedo', -5.85, 43.37, 2], ['Santander', -3.81, 43.46, 2], ['Pamplona', -1.66, 42.82, 2], ['Badajoz', -6.94, 38.89, 2], ['Vigo', -8.71, 42.23, 2], ['León', -5.58, 42.6, 2], ['Albacete', -1.85, 39, 2],
    ['Ourense', -7.87, 42.35, 3], ['Burgos', -3.67, 42.37, 3], ['Lleida', 0.63, 41.62, 3], ['Tarragona', 1.25, 41.11, 3], ['Girona', 2.82, 41.98, 3], ['Castelló', -0.05, 39.99, 3], ['Teruel', -1.1, 40.34, 3], ['Soria', -2.47, 41.76, 3], ['Cáceres', -6.38, 39.46, 3], ['Ciudad Real', -3.91, 38.98, 3], ['Jaén', -3.79, 37.78, 3], ['Almería', -2.46, 36.83, 3], ['Cádiz', -6.29, 36.53, 3], ['Huelva', -6.95, 37.25, 3], ['Algeciras', -5.45, 36.13, 3], ['Salamanca', -5.65, 40.97, 3], ['Logroño', -2.44, 42.46, 3], ['Donostia', -1.98, 43.32, 3], ['Cuenca', -2.14, 40.07, 3], ['Lugo', -7.55, 43.01, 3], ['Palencia', -4.53, 42.02, 3], ['Huesca', -0.41, 42.13, 3]];
  function quieto() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function linea(c) { return { type: 'LineString', coordinates: c }; }
  function feat(g, p) { return { type: 'Feature', geometry: g, properties: p || {} }; }
  function col(f) { return { type: 'FeatureCollection', features: f }; }

  function create(stage, o) {
    var gl = window.maplibregl, M = o.M, tramos = M.tramos.map(function (t) { return L.descifrar(t, 1e4); }), bus = M.autobus.map(function (b) { return L.descifrar(b.linea, 1e4); });
    var box = document.createElement('div'); box.className = 'im-map'; stage.appendChild(box);
    var map, listo = false, vivo = null, ver = {}, puntos = [], sitios = [], panel = null, barra = null, vuelta = null, sel = null, muerto = false, pend = null;
    var css = function () { var s = getComputedStyle(stage); return function (k) { return s.getPropertyValue('--im-' + k).trim(); }; };
    // Lo que tapan la leyenda (abajo) y, si está abierto, el panel (derecha). En móvil los dos van fuera del mapa.
    var margen = function () {
      if (stage.clientWidth <= 640 && !document.fullscreenElement) return 12;
      var ley = stage.querySelector('.im-ley'), p = { top: 16, bottom: (ley ? ley.offsetHeight : 0) + 28, right: 16, left: 16 };
      if (panel) p.right += panel.offsetWidth + 12;
      return p;
    };
    try {
      map = new gl.Map({
        container: box, style: { version: 8, glyphs: new URL('visor-ferroviario/fonts/', document.baseURI).href + '{fontstack}/{range}.pbf', sources: {}, layers: [] },
        bounds: CASA, fitBoundsOptions: { padding: margen() }, minZoom: 3.6, maxZoom: 13, maxBounds: LIMITE, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true,
        locale: { 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar', 'FullscreenControl.Enter': 'Pantalla completa', 'FullscreenControl.Exit': 'Salir de pantalla completa', 'Popup.Close': 'Cerrar', 'Map.Title': 'Mapa de incidencias', 'AttributionControl.ToggleAttribution': 'Ver las fuentes', 'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + rueda para acercar el mapa', 'CooperativeGesturesHandler.MacHelpText': '⌘ + rueda para acercar el mapa', 'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa' }
      });
    } catch (e) { box.remove(); throw e; }
    map.touchZoomRotate.disableRotation();
    map.addControl(new gl.NavigationControl({ showCompass: false }), 'top-left');   // las fuentes van en la nota de debajo del mapa
    map.addControl(new gl.FullscreenControl({ container: stage }), 'top-left');
    Array.prototype.forEach.call(box.querySelectorAll('.maplibregl-ctrl-group'), function (g) { g.classList.add('cr'); });

    var W = function (a, b, c) { return ['interpolate', ['linear'], ['zoom'], 4.5, a, 7, b, 11, c]; };
    function capas() {
      var C = css(), vacio = { type: 'geojson', data: col([]) };
      map.addLayer({ id: 'mar', type: 'background', paint: {} });
      map.addSource('prov', { type: 'geojson', data: col(M.provincias.map(function (p) { return feat({ type: 'Polygon', coordinates: [L.descifrar(p, 1e3)] }); })) });
      map.addSource('red', { type: 'geojson', data: col(tramos.map(function (t) { return feat(linea(t)); })) });
      map.addSource('inc', vacio); map.addSource('bus', vacio); map.addSource('sel', vacio);
      map.addSource('ciu', { type: 'geojson', data: col(CIUDADES.map(function (c) { return feat({ type: 'Point', coordinates: [c[1], c[2]] }, { n: c[0], r: c[3] }); })) });
      map.addSource('fuera', vacio);
      map.addLayer({ id: 'fuera', type: 'fill', source: 'fuera', paint: {} });
      window.MERelieve.tierra().then(function (P) { if (!muerto && map.getSource('fuera')) map.getSource('fuera').setData(col(P.map(function (p) { return feat({ type: 'Polygon', coordinates: p }); }))); });
      map.addLayer({ id: 'tierra', type: 'fill', source: 'prov', paint: {} });
      window.MERelieve.IMAGENES.forEach(function (r, i) {
        var b = r.caja;
        map.addSource('relieve' + i, { type: 'image', url: new URL(r.url, document.baseURI).href, coordinates: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] });
        map.addLayer({ id: 'relieve' + i, type: 'raster', source: 'relieve' + i, paint: { 'raster-fade-duration': 0 } });
      });
      map.addLayer({ id: 'lim', type: 'line', source: 'prov', paint: { 'line-width': .7 } });
      map.addLayer({ id: 'red', type: 'line', source: 'red', paint: { 'line-width': W(.7, 1.2, 2) } });
      map.addLayer({ id: 'sel', type: 'line', source: 'sel', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': W(9, 12, 18), 'line-opacity': .22 } });
      TIPOS.slice(1).forEach(function (k) { map.addLayer({ id: 'inc-' + k, type: 'line', source: 'inc', filter: ['==', ['get', 'k'], k], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': k === 'leve' ? W(1.6, 2.4, 4) : W(2.4, 3.4, 5), 'line-opacity': ['case', ['==', ['get', 's'], 0], .22, 1] } }); });
      map.addLayer({ id: 'bus-f', type: 'line', source: 'bus', layout: { 'line-join': 'round' }, paint: { 'line-width': W(4.4, 5.6, 8) } });
      map.addLayer({ id: 'bus', type: 'line', source: 'bus', layout: { 'line-join': 'round' }, paint: { 'line-width': W(2.6, 3.4, 5), 'line-dasharray': [1.6, 1.1], 'line-opacity': ['case', ['==', ['get', 's'], 0], .3, 1] } });
      map.addLayer({ id: 'ciu', type: 'symbol', source: 'ciu', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': ['match', ['get', 'r'], 1, 13, 11.5], 'symbol-sort-key': ['get', 'r'], 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': .7, 'text-padding': 4 }, paint: { 'text-halo-width': 1.4 } });
      tema();
    }
    function tema() {
      if (!map.getLayer('mar')) return;
      var C = css(), P = function (l, k, v) { map.setPaintProperty(l, k, v); };
      P('mar', 'background-color', C('mar')); P('tierra', 'fill-color', C('tierra')); P('lim', 'line-color', C('lim')); P('red', 'line-color', C('red')); P('fuera', 'fill-color', C('fuera')); window.MERelieve.IMAGENES.forEach(function (r, i) { P('relieve' + i, 'raster-opacity', +C('rel') || .6); });
      TIPOS.slice(1).forEach(function (k) { P('inc-' + k, 'line-color', C(k)); });
      P('bus', 'line-color', C('bus')); P('bus-f', 'line-color', C('tierra')); P('sel', 'line-color', C('canc')); P('ciu', 'text-color', C('txt')); P('ciu', 'text-halo-color', C('tierra'));
    }

    // Con una ruta (o un tramo en autobús) elegida, el resto se apaga: s = 0.
    var incidencias = [];
    function apagar() {
      map.getSource('inc').setData(col(incidencias.map(function (f) { return feat(f.geometry, { k: f.properties.k, r: f.properties.r, s: !sel || sel.r != null && f.properties.r.split(',').indexOf(String(sel.r)) > -1 ? 1 : 0 }); })));
      map.getSource('bus').setData(col(ver.bus ? bus.map(function (l, i) { return feat(linea(l), { b: i, s: !sel || sel.b === i ? 1 : 0 }); }) : []));
      map.getSource('sel').setData(col(!sel ? [] : sel.b != null ? [feat(linea(bus[sel.b]))] : M.rutas[sel.r].t.map(function (i) { return feat(linea(tramos[i])); })));
    }

    /* ── pintar ── trenes = [{num, ruta, k, ret, pos}] con k = leve | medio | grave | canc; ver = tipos encendidos en la leyenda */
    function pintar(trenes, tipos) {
      vivo = trenes; ver = tipos;
      if (!listo) return;
      var peor = {}, F = [];
      trenes.forEach(function (t) { if (!ver[t.k]) return; var n = TIPOS.indexOf(t.k); M.rutas[t.ruta].t.forEach(function (i) { var x = peor[i] || (peor[i] = { n: 0, r: {} }); x.n = Math.max(x.n, n); x.r[t.ruta] = 1; }); });
      Object.keys(peor).forEach(function (i) { F.push(feat(linea(tramos[i]), { k: TIPOS[peor[i].n], r: Object.keys(peor[i].r).join(',') })); });
      incidencias = F; apagar();
      puntos.forEach(function (p) { p.remove(); });
      var P = [], cuenta = {};
      trenes.forEach(function (t) {
        if (!ver[t.k]) return;
        var c = t.k === 'canc' ? M.estaciones[M.rutas[t.ruta].o].slice(1, 3) : L.punto(M, M.rutas[t.ruta].t.map(function (i) { return tramos[i]; }), t.pos);
        P.push([c, t.k, { r: t.ruta }]);
      });
      if (ver.bus) bus.forEach(function (l, i) { P.push([l[l.length >> 1], 'bus', { b: i }]); });
      P.sort(function (a, b) { return TIPOS.indexOf(a[1]) - TIPOS.indexOf(b[1]); });
      puntos = P.map(function (p, i) {
        var e = document.createElement('div'); e.className = 'im-pt k-' + p[1]; e.setAttribute('aria-hidden', 'true'); e.appendChild(document.createElement('i')); cuenta[p[1]] = i;
        return new gl.Marker({ element: e, subpixelPositioning: true }).setLngLat(p[0]).addTo(map);
      });
      // Marker pone su propio aria-label y role en el elemento: fuera, porque el punto es decorativo.
      puntos.forEach(function (m) { var e = m.getElement(); e.removeAttribute('aria-label'); e.removeAttribute('role'); e.removeAttribute('tabindex'); });
      sitios = P;
    }

    /* ── panel ── */
    function marcar(que) { sel = que; if (listo) apagar(); }
    function cerrar() { if (!panel) return; if (barra) barra.destroy(); barra = null; panel.remove(); panel = null; stage.classList.remove('con-panel'); marcar(null); }
    // Lleva lo elegido a la parte libre del mapa, solo si algo queda fuera de ella o debajo del panel.
    function encajar(lineas, siempre) {
      var b = new gl.LngLatBounds(); lineas.forEach(function (l) { l.forEach(function (c) { b.extend(c); }); });
      if (b.isEmpty()) return;
      var m = margen(), p = typeof m === 'number' ? { top: m, bottom: m, left: m, right: m } : m, w = box.clientWidth, h = box.clientHeight;
      var A = map.project(b.getNorthWest()), Z = map.project(b.getSouthEast());
      if (!siempre && A.x >= p.left && A.y >= p.top && Z.x <= w - p.right && Z.y <= h - p.bottom) return;
      map.fitBounds(b, { padding: { top: p.top + 20, bottom: p.bottom + 20, left: p.left + 44, right: p.right + 20 }, maxZoom: 8.5, duration: quieto() ? 0 : 500 });
    }
    function abrir(html, que, siempre) {
      var nuevo = !panel, zona;
      if (nuevo) {
        panel = document.createElement('aside'); panel.className = 'im-panel cr'; panel.setAttribute('aria-label', 'Detalle de la incidencia');
        panel.innerHTML = '<button type="button" class="im-cerrar" aria-label="Cerrar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="im-globo" tabindex="-1"></div>';
        box.insertAdjacentElement('afterend', panel); stage.classList.add('con-panel');
        panel.addEventListener('click', pulsar); panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); map.getCanvas().focus({ preventScroll: true }); } });
        barra = window.MECristal.desliza(panel.querySelector('.im-globo'));
      }
      zona = panel.querySelector('.im-globo'); zona.innerHTML = html; zona.scrollTop = 0; zona.focus({ preventScroll: true });
      marcar(que);
      if (que) encajar(que.b != null ? [bus[que.b]] : M.rutas[que.r].t.map(function (i) { return tramos[i]; }), siempre);
    }
    function pulsar(e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('im-cerrar')) { cerrar(); map.getCanvas().focus({ preventScroll: true }); }
      else if (b.hasAttribute('data-gruta')) { var r = +b.getAttribute('data-gruta'); abrir(volver() + o.ficha(r), { r: r }); }
      else if (b.hasAttribute('data-gbus')) { var i = +b.getAttribute('data-gbus'); abrir(volver() + o.bus(i), { b: i }); }
      else if (b.hasAttribute('data-gvolver') && vuelta) abrir(vuelta, null);
      else if (b.hasAttribute('data-gtabla') && o.tabla) { var t = +b.getAttribute('data-gtabla'); cerrar(); o.tabla(t); }
    }
    function volver() { return vuelta ? '<button type="button" class="im-volver" data-gvolver>← Todas las de este punto</button>' : ''; }
    function en(pt) {
      var q = function (capas, m) { return map.queryRenderedFeatures([[pt.x - m, pt.y - m], [pt.x + m, pt.y + m]], { layers: capas }); };
      // Los puntos, por distancia: preguntar a una capa falla mientras el mapa la prepara tras moverse.
      var f = sitios.filter(function (p) { var x = map.project(p[0]); return Math.hypot(x.x - pt.x, x.y - pt.y) < 13; }).map(function (p) { return { properties: p[2] }; });
      if (!f.length) f = q(['bus', 'inc-canc', 'inc-leve', 'inc-medio', 'inc-grave'], 5);
      var r = {}, b = {};
      f.forEach(function (x) { var p = x.properties; if (p.b != null) b[p.b] = 1; else String(p.r).split(',').forEach(function (i) { r[i] = 1; }); });
      return { r: Object.keys(r).map(Number), b: Object.keys(b).map(Number) };
    }
    function clic(e) {
      var h = en(e.point), n = h.r.length + h.b.length;
      if (!n) { cerrar(); return; }
      vuelta = null;
      if (n > 1) { vuelta = o.lista(h.r, h.b); abrir(vuelta, null); }
      else if (h.r.length) abrir(o.ficha(h.r[0]), { r: h.r[0] });
      else abrir(o.bus(h.b[0]), { b: h.b[0] });
    }
    function raton(e) { var h = en(e.point); map.getCanvas().style.cursor = h.r.length || h.b.length ? 'pointer' : ''; }
    // Desde la tabla o los KPI: abre la ficha de la ruta y la encuadra.
    function enfocar(ruta) {
      if (!listo) { pend = ruta; return; }
      vuelta = null; abrir(o.ficha(ruta), { r: ruta }, true);
    }

    map.once('load', function () {
      if (muerto) return;
      capas(); listo = true; if (vivo) pintar(vivo, ver);
      map.on('click', clic); map.on('mousemove', raton);
      stage.setAttribute('data-listo', '1');
      if (pend != null) { enfocar(pend); pend = null; }
    });
    var ley = stage.querySelector('.im-ley'), ro = window.ResizeObserver ? new ResizeObserver(function () { map.resize(); stage.style.setProperty('--ley-h', ley.offsetHeight + 12 + 'px'); }) : null; if (ro) ro.observe(stage);
    return {
      pintar: pintar, enfocar: enfocar, tema: tema, cerrar: cerrar,
      casa: function () { cerrar(); map.fitBounds(CASA, { padding: margen(), duration: quieto() ? 0 : 400 }); },
      _map: map,
      destroy: function () { muerto = true; if (ro) ro.disconnect(); cerrar(); map.remove(); box.remove(); }
    };
  }
  return { create: create };
})();
