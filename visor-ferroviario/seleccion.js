/* Selección de estaciones que llega desde la tabla «Estaciones» del Manual de ferrocarriles.
   La tabla guarda en localStorage (mismo origen) los puntos que tiene filtrados y abre el visor con «?estaciones»;
   aquí se dibujan sobre la red, se encuadran y se quitan desde su etiqueta. Solo datos públicos de estaciones;
   sin «?estaciones» en la URL este módulo no hace nada. */
(function () {
  const KEY = "bm_estaciones_sel", ID = "sel-estaciones";
  let map = null, data = null, popup = null;

  function read() {
    if (!new URLSearchParams(location.search).has("estaciones")) return null;
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "null");
      const points = (v?.points || []).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
      return points.length ? { points } : null;
    } catch { return null; }
  }

  function remove() {
    popup?.remove(); popup = null; data = null;
    if (map?.getLayer(ID)) map.removeLayer(ID);
    if (map?.getSource(ID)) map.removeSource(ID);
    history.replaceState(null, "", location.pathname + location.hash);
  }

  function init(options) {
    map = options.map; data = read();
    if (!data) return;
    map.addSource(ID, { type: "geojson", data: { type: "FeatureCollection", features: data.points.map(p => ({ type: "Feature", geometry: { type: "Point", coordinates: [p[0], p[1]] }, properties: { name: String(p[2] || ""), code: String(p[3] || "") } })) } });
    map.addLayer({ id: ID, type: "circle", source: ID, paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 3.5, 9, 5.5, 14, 8], "circle-color": "#5a0a4a", "circle-stroke-color": "#fbfbfb", "circle-stroke-width": 1.2 } });
    map.on("click", ID, event => {
      const p = event.features[0].properties, box = document.createElement("div"), b = document.createElement("strong");
      b.textContent = p.name; box.append(b, document.createElement("br"), "Código " + p.code);
      popup?.remove();
      popup = new maplibregl.Popup({ closeButton: true }).setLngLat(event.features[0].geometry.coordinates).setDOMContent(box).addTo(map);
    });
    map.on("mouseenter", ID, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", ID, () => { map.getCanvas().style.cursor = ""; });
    // Encuadre después del primer dibujado, para que no lo pise la restauración de la vista guardada en la URL.
    // Las estaciones lejanas (Francia) no abren el zoom a media Europa: se encuadran la península y sus alrededores.
    // margen: los paneles del visor más el buscador de arriba y la etiqueta de abajo
    const margins = () => { const m = options.padding(); return { left: m.left + 20, right: m.right + 40, top: m.top + 80, bottom: m.bottom + 60 }; };
    let done = false;
    const fit = () => {
      if (!data) return;
      const near = data.points.filter(p => p[1] > 35 && p[1] < 44.5 && p[0] > -10 && p[0] < 4.5), pts = near.length ? near : data.points;
      const lon = pts.map(p => p[0]), lat = pts.map(p => p[1]);
      map.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], { padding: margins(), maxZoom: 12, duration: 0 });
    };
    fit();
    map.once("idle", () => { if (!done) { done = true; fit(); window.AtlasSeleccion.fitted = true; } });
    options.onChange?.();
  }

  window.AtlasSeleccion = { init, remove, count: () => (data ? data.points.length : 0) };
})();
