/* Recuentos, filtros y leyenda. */
import {estado, $, CFG, number, writeHash} from "./atlas-estado.mjs?v=eb6beb3d";
import {clearSelection} from "./atlas-fichas.mjs?v=4034ec9f";

/* Las facetas de Vías se pintan en capas.js desde el estado canónico (estado.js). */
export function updateStationCount(){
  if(!estado.map||!estado.dataset)return;
  const zoom=estado.map.getZoom(),enabled=$('[data-layer="stations"]').checked;
  // At z10 the point is only an invisible hit target; count visible symbols and
  // labels instead. Deduplicate tile fragments and icon/label pairs by station.
  const candidates=["stations"];
  const layers=enabled?candidates.filter(id=>{
    const layer=estado.map.getLayer(id);
    return layer&&estado.map.getLayoutProperty(id,"visibility")!=="none"&&
      zoom>=(layer.minzoom??0)&&zoom<(layer.maxzoom??24);
  }):[];
  const stations=new Set(layers.length?estado.map.queryRenderedFeatures({layers}).map(feature=>
    String(feature.properties?.CODIGO??feature.id??JSON.stringify(feature.geometry.coordinates))):[]);
  $("#station-count").textContent=number.format(stations.size);
}
/* Métricas de Vías desde el resultado canónico: mismos IDs que el mapa, la exportación y el 3D. */
export function applyFilters() {
  // El filtro y el estilo del mapa se reaplican siempre desde el estado canónico: un cambio de fondo o de capas base
  // no puede dejar dibujadas vías que la consulta excluye.
  if(estado.ready){const state=window.AtlasCapas?.getCanonical?.();if(state)$('[data-layer="rail"]').checked=state.vias.on;window.AtlasCapas?.applyVias?.();}
  estado.filtered=window.AtlasCapas?.filteredFeatures?.()||[];
  const visible=$('[data-layer="rail"]').checked&&window.AtlasCapas?.getCanonical?.().vias.on;
  const confirmed=estado.filtered.filter(f=>!f.properties.hermes&&f.properties.attr&&!["unknown"].includes(f.properties.f_g));
  $("#count").textContent=number.format(visible?estado.filtered.length:0);
  $("#km").textContent=number.format(visible?Math.round(estado.filtered.reduce((t,f)=>t+(f.properties.attr?Number(f.properties.length_m)||0:0),0)/1000):0);
  const withAttr=estado.filtered.filter(f=>!f.properties.hermes&&f.properties.attr).length;
  $("#gauge-coverage").textContent=visible&&withAttr?number.format(Math.round(confirmed.length/withAttr*100))+" %":"—";
  updateStationCount();
  renderLegend();
  writeHash();
  if(estado.selectedId!==null&&!estado.filtered.some(f=>f.id===estado.selectedId)){$("#info").hidden=true;clearSelection();}
}
$("#reset").onclick=()=>{const C=window.AtlasCapas,E=window.AtlasEstado;let st=C.getCanonical();for(const g of Object.keys(st.vias.groups))st=E.clearGroup(st,"vias",g);C.setState(st);};

/* ── leyenda: refleja el tema y las capas activas ──
   Tarjeta compacta y plegable: colores del tema en columnas, estados en una fila, puntos
   (estación, puerto, aeropuerto) en otra y círculos de población anidados. Plegada queda en
   una línea con las muestras de color. Se pliega sola en pantallas compactas y, a 1100 px o
   menos, mientras el panel de capas está abierto; si el usuario la toca, manda su elección. */
const legendAuto=()=>!CFG.compact()&&!(innerWidth<=1100&&!$("#tools").hidden);
export function syncTerrainLegend(){
  const body=$("#legend-body");if(!body)return;
  let note=body.querySelector('.legend-terrain');
  if(!estado.terrainEnabled&&!estado.terrainWarning){note?.remove();return;}
  if(!note){note=document.createElement('p');note.className='legend-terrain';body.append(note);}
  note.textContent=(estado.terrainEnabled?'Relieve 3D · ':'')+estado.terrainSummary.split('El terreno')[0].trim()+(estado.terrainWarning?' Relieve incompleto; puedes usar 2D.':'');
  note.dataset.warning=estado.terrainWarning?'1':'0';
}
export function renderLegend() {
  const host=$("#legend");
  host.replaceChildren();
  if(!estado.legendTouched)estado.legendOpen=legendAuto();
  const toggle=document.createElement("button");
  toggle.type="button";toggle.className="legend-toggle";toggle.setAttribute("aria-expanded",String(estado.legendOpen));toggle.setAttribute("aria-controls","legend-body");
  const label=document.createElement("span");label.className="legend-label";label.textContent="Leyenda";
  const preview=document.createElement("span");preview.className="legend-preview";preview.setAttribute("aria-hidden","true");
  toggle.append(label,preview);
  toggle.onclick=()=>{estado.legendOpen=!estado.legendOpen;estado.legendTouched=true;renderLegend();};
  const legend=document.createElement("div");legend.id="legend-body";legend.hidden=!estado.legendOpen;
  host.append(toggle,legend);
  window.AtlasCapas?.legend(legend);
  // Líneas urbanas y de Cercanías de Tren: todas se nombran (lista desplazable), sin ocultar ninguna.
  const transit=window.AtlasCapas?.transitLegend?.()||[];
  if(transit.length){
    const d=document.createElement("details");d.className="legend-transit";const sm=document.createElement("summary");sm.textContent="Líneas de Tren ("+transit.length+")";d.append(sm);
    const ul=document.createElement("ul");ul.className="legend-cols legend-scroll";
    for(const item of transit){const li=document.createElement("li"),sw=document.createElement("i");sw.className="swatch";sw.style.setProperty("--c",item.color);if(item.outline)sw.style.boxShadow="0 0 0 1px #657365";li.append(sw,document.createTextNode(item.name));ul.append(li);}
    d.append(ul);legend.append(d);
  }
  window.AtlasCapas?.trafficLegend?.(legend);
  // Puntos del mapa en una sola fila.
  const points=document.createElement("div");points.className="legend-points";
  if($('[data-layer="stations"]').checked){
    const p=document.createElement("p"),key=document.createElement("i");key.className="poi-key station";p.append(key,document.createTextNode("Estación de tren"));points.append(p);
  }
  const pois=window.AtlasTransport?.legend();
  if(pois)points.append(...pois.children);
  if(points.childElementCount)legend.append(points);
  const demography=window.AtlasDemography?.legend();if(demography)legend.append(demography);
  const cross=window.AtlasCross?.legend();if(cross)legend.prepend(cross);
  const infrastructure=window.AtlasInfrastructure?.legendItems()||[];
  for(const item of infrastructure){const row=document.createElement("div"),sw=document.createElement("i");row.className="infrastructure-legend";sw.className="demo-swatch";sw.style.background=item.color;row.append(sw,document.createTextNode(item.name));legend.append(row);}
  const sizes=window.AtlasPopulation?.legend();
  if(sizes)legend.append(sizes);
  if(estado.basemapController?.state()==="pnoa"){
    const p=document.createElement("p");
    p.className="legend-note";
    p.textContent="Fondo: ortofoto PNOA Máxima Actualidad de cerca y satélite Sentinel-2 de lejos (IGN), con imágenes de fechas distintas. Las vías llevan contorno claro para leerse sobre la imagen.";
    legend.append(p);
  }
  syncTerrainLegend();
  for(const sw of [...legend.querySelectorAll(".legend-cols .swatch")].slice(0,6))preview.append(sw.cloneNode());
  if(legend.querySelector(".legend-sizes")){const dot=document.createElement("i");dot.className="legend-dot";preview.append(dot);}
  host.hidden=!legend.childElementCount;
  host.classList.toggle("collapsed",!estado.legendOpen);
}

for(const checkbox of document.querySelectorAll("[data-layer]")) {
  checkbox.onchange=()=>{
    if(!estado.ready)return;
    const ids=checkbox.dataset.layer==="stations"?["stations","station-badges","station-labels"]:checkbox.dataset.layer==="rail"?["rail","rail-hit","rail-double","rail-electric"]:[checkbox.dataset.layer];
    for(const id of ids)if(estado.map.getLayer(id))estado.map.setLayoutProperty(id,"visibility",checkbox.checked?"visible":"none");
    if(checkbox.dataset.layer==="rail"){const state=window.AtlasCapas.getCanonical();window.AtlasCapas.setState(window.AtlasEstado.setLayer(state,"vias",checkbox.checked));}
    if(checkbox.dataset.layer==="topography"&&checkbox.checked)estado.basemapController?.set("topographic");
    estado.basemapController?.sync();
    applyFilters();
  };
}
