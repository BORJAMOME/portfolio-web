/* ═══════════════════════════════════════════════
   manual-estudio/incidencias-mapa.js: mapa de incidencias en directo de AV/LD/MD (página «Incidencias» del Manual de ferrocarriles)
   ─────────────────────────────────────────────────
   Mapa MapLibre (el del visor, visor-ferroviario/vendor/) sin teselas externas: provincias, red y rutas salen de
   visor-ferroviario/capas/retrasos/mapa.json. Cada tramo toma el color de la peor incidencia visible que pasa por él; un
   punto que late marca el tren (posición estimada), la estación de salida del tren cancelado o el centro del tramo en autobús.
   · window.MEIncidenciasMapa.create(stage, {M, ficha, bus, lista, tabla}) → {pintar, enfocar, tema, cerrar, casa, destroy}.
     ficha(ruta), bus(i) y lista(rutas, tramos) devuelven el HTML del globo; lo escribe manual-estudio/incidencias.js.
   · Los puntos son decorativos (aria-hidden): lo mismo se lee en la tabla «Detalle», desde donde cada ruta abre su globo.
   · CSP: sin estilos en línea; el trabajador de MapLibre necesita worker-src blob: (area-privada.html).
   ═══════════════════════════════════════════════ */
window.MEIncidenciasMapa = (function () {
  'use strict';
  var L = window.MEIncidenciasVivo;
  var LIMITE = [[-19, 31], [14, 48]], HOLGURA = [[-27, 23], [22, 54]];   // si un globo no cabe, el mapa cede más; «Ver toda España» recupera el límite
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
    var map, listo = false, vivo = null, ver = {}, puntos = [], sitios = [], globo = null, vuelta = null, muerto = false, pend = null;
    var css = function () { var s = getComputedStyle(stage); return function (k) { return s.getPropertyValue('--im-' + k).trim(); }; };
    // En ancho, España se centra en lo que deja libre la leyenda.
    var margen = function () { var w = stage.clientWidth; return w > 900 ? { top: 12, bottom: 12, right: 12, left: 288 } : 12; };
    try {
      map = new gl.Map({
        container: box, style: { version: 8, glyphs: new URL('visor-ferroviario/fonts/', document.baseURI).href + '{fontstack}/{range}.pbf', sources: {}, layers: [] },
        bounds: CASA, fitBoundsOptions: { padding: margen() }, minZoom: 3.6, maxZoom: 13, maxBounds: LIMITE, attributionControl: false, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true,
        locale: { 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar', 'FullscreenControl.Enter': 'Pantalla completa', 'FullscreenControl.Exit': 'Salir de pantalla completa', 'Popup.Close': 'Cerrar', 'Map.Title': 'Mapa de incidencias', 'AttributionControl.ToggleAttribution': 'Ver las fuentes', 'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl + rueda para acercar el mapa', 'CooperativeGesturesHandler.MacHelpText': '⌘ + rueda para acercar el mapa', 'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa' }
      });
    } catch (e) { box.remove(); throw e; }
    map.touchZoomRotate.disableRotation();
    map.addControl(new gl.AttributionControl({ compact: false, customAttribution: 'Renfe Operadora · IGN · INE' }), 'bottom-right');
    map.addControl(new gl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new gl.FullscreenControl({ container: stage }), 'bottom-right');

    var W = function (a, b, c) { return ['interpolate', ['linear'], ['zoom'], 4.5, a, 7, b, 11, c]; };
    function capas() {
      var C = css(), vacio = { type: 'geojson', data: col([]) };
      map.addLayer({ id: 'mar', type: 'background', paint: {} });
      map.addSource('prov', { type: 'geojson', data: col(M.provincias.map(function (p) { return feat({ type: 'Polygon', coordinates: [L.descifrar(p, 1e3)] }); })) });
      map.addSource('red', { type: 'geojson', data: col(tramos.map(function (t) { return feat(linea(t)); })) });
      map.addSource('inc', vacio); map.addSource('bus', vacio); map.addSource('sel', vacio);
      map.addSource('ciu', { type: 'geojson', data: col(CIUDADES.map(function (c) { return feat({ type: 'Point', coordinates: [c[1], c[2]] }, { n: c[0], r: c[3] }); })) });
      map.addLayer({ id: 'tierra', type: 'fill', source: 'prov', paint: {} });
      map.addLayer({ id: 'lim', type: 'line', source: 'prov', paint: { 'line-width': .7 } });
      map.addLayer({ id: 'red', type: 'line', source: 'red', paint: { 'line-width': W(.7, 1.2, 2) } });
      map.addLayer({ id: 'sel', type: 'line', source: 'sel', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': W(8, 10, 14), 'line-opacity': .28 } });
      TIPOS.slice(1).forEach(function (k) { map.addLayer({ id: 'inc-' + k, type: 'line', source: 'inc', filter: ['==', ['get', 'k'], k], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-width': k === 'leve' ? W(1.6, 2.4, 4) : W(2.4, 3.4, 5) } }); });
      map.addLayer({ id: 'bus-f', type: 'line', source: 'bus', layout: { 'line-join': 'round' }, paint: { 'line-width': W(4.4, 5.6, 8) } });
      map.addLayer({ id: 'bus', type: 'line', source: 'bus', layout: { 'line-join': 'round' }, paint: { 'line-width': W(2.6, 3.4, 5), 'line-dasharray': [1.6, 1.1] } });
      map.addLayer({ id: 'ciu', type: 'symbol', source: 'ciu', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': ['match', ['get', 'r'], 1, 13, 11.5], 'symbol-sort-key': ['get', 'r'], 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': .7, 'text-padding': 4 }, paint: { 'text-halo-width': 1.4 } });
      tema();
    }
    function tema() {
      if (!map.getLayer('mar')) return;
      var C = css(), P = function (l, k, v) { map.setPaintProperty(l, k, v); };
      P('mar', 'background-color', C('mar')); P('tierra', 'fill-color', C('tierra')); P('lim', 'line-color', C('lim')); P('red', 'line-color', C('red'));
      TIPOS.slice(1).forEach(function (k) { P('inc-' + k, 'line-color', C(k)); });
      P('bus', 'line-color', C('bus')); P('bus-f', 'line-color', C('tierra')); P('sel', 'line-color', C('canc')); P('ciu', 'text-color', C('txt')); P('ciu', 'text-halo-color', C('tierra'));
    }

    /* ── pintar ── trenes = [{num, ruta, k, ret, pos}] con k = leve | medio | grave | canc; ver = tipos encendidos en la leyenda */
    function pintar(trenes, tipos) {
      vivo = trenes; ver = tipos;
      if (!listo) return;
      var peor = {}, F = [];
      trenes.forEach(function (t) { if (!ver[t.k]) return; var n = TIPOS.indexOf(t.k); M.rutas[t.ruta].t.forEach(function (i) { var x = peor[i] || (peor[i] = { n: 0, r: {} }); x.n = Math.max(x.n, n); x.r[t.ruta] = 1; }); });
      Object.keys(peor).forEach(function (i) { F.push(feat(linea(tramos[i]), { k: TIPOS[peor[i].n], r: Object.keys(peor[i].r).join(',') })); });
      map.getSource('inc').setData(col(F));
      map.getSource('bus').setData(col(ver.bus ? bus.map(function (l, i) { return feat(linea(l), { b: i }); }) : []));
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

    /* ── globo ── */
    function marcar(ruta) { map.getSource('sel').setData(col(ruta == null ? [] : M.rutas[ruta].t.map(function (i) { return feat(linea(tramos[i])); }))); }
    function cerrar() { var g = globo; globo = null; if (g) g.remove(); marcar(null); }
    function encajar() {   // el globo cabe entero en el mapa: si se sale, se mueve el mapa
      if (!globo) return;
      var a = globo.getElement().getBoundingClientRect(), b = box.getBoundingClientRect(), m = 10, x = a.left < b.left + m ? a.left - b.left - m : a.right > b.right - m ? a.right - b.right + m : 0, y = a.top < b.top + m ? a.top - b.top - m : a.bottom > b.bottom - m ? a.bottom - b.bottom + m : 0;
      if (x || y) map.setMaxBounds(HOLGURA).panBy([x, y], { duration: quieto() ? 0 : 250 });
    }
    function abrir(donde, html, ruta) {
      var div = document.createElement('div'); div.className = 'im-globo'; div.innerHTML = html;
      if (globo) { globo.setDOMContent(div); globo.setLngLat(donde); }
      else {
        globo = new gl.Popup({ maxWidth: Math.min(410, box.clientWidth - 24) + 'px', offset: 12, closeOnClick: false, focusAfterOpen: false }).setLngLat(donde).setDOMContent(div).addTo(map);
        var este = globo; este.on('close', function () { if (globo === este) { globo = null; marcar(null); } });
      }
      marcar(ruta); div.tabIndex = -1; div.focus({ preventScroll: true });
      div.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-gruta')) { var r = +b.getAttribute('data-gruta'); abrir(donde, volver() + o.ficha(r), r); }
        else if (b.hasAttribute('data-gbus')) abrir(donde, volver() + o.bus(+b.getAttribute('data-gbus')), null);
        else if (b.hasAttribute('data-gvolver') && vuelta) abrir(donde, vuelta, null);
        else if (b.hasAttribute('data-gtabla') && o.tabla) { cerrar(); o.tabla(+b.getAttribute('data-gtabla')); }
      });
      requestAnimationFrame(encajar);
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
      if (n > 1) { vuelta = o.lista(h.r, h.b); abrir(e.lngLat, vuelta, null); }
      else if (h.r.length) abrir(e.lngLat, o.ficha(h.r[0]), h.r[0]);
      else abrir(e.lngLat, o.bus(h.b[0]), null);
    }
    function raton(e) { var h = en(e.point); map.getCanvas().style.cursor = h.r.length || h.b.length ? 'pointer' : ''; }
    // Desde la tabla: encuadra la ruta y abre su globo en el tren afectado o a mitad de recorrido.
    function enfocar(ruta) {
      if (!listo) { pend = ruta; return; }
      var b = new gl.LngLatBounds(), R = M.rutas[ruta], tren = vivo && vivo.filter(function (t) { return t.ruta === ruta && t.pos; }).sort(function (x, y) { return y.ret - x.ret; })[0];
      R.t.forEach(function (i) { tramos[i].forEach(function (c) { b.extend(c); }); });
      if (b.isEmpty()) return;
      var A = M.estaciones[R.o], B = M.estaciones[R.d], medio = L.punto(M, R.t.map(function (i) { return tramos[i]; }), tren ? tren.pos : { a: R.o, b: R.d, f: .5 });
      if (!medio) medio = [(A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
      cerrar(); vuelta = null;
      map.fitBounds(b, { padding: 70, maxZoom: 8.5, duration: 0 });
      abrir(medio, o.ficha(ruta), ruta);
    }

    map.once('load', function () {
      if (muerto) return;
      capas(); listo = true; if (vivo) pintar(vivo, ver);
      map.on('click', clic); map.on('mousemove', raton);
      stage.setAttribute('data-listo', '1');
      if (pend != null) { enfocar(pend); pend = null; }
    });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { map.resize(); }) : null; if (ro) ro.observe(stage);
    return {
      pintar: pintar, enfocar: enfocar, tema: tema, cerrar: cerrar,
      casa: function () { cerrar(); map.setMaxBounds(LIMITE).fitBounds(CASA, { padding: margen(), duration: quieto() ? 0 : 400 }); },
      _map: map,
      destroy: function () { muerto = true; if (ro) ro.disconnect(); cerrar(); map.remove(); box.remove(); }
    };
  }
  return { create: create };
})();
