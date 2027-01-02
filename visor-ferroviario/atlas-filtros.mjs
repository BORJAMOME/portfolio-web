/* Recuentos, filtros y leyenda. */
import {estado, $, CFG, number, writeHash} from "./atlas-estado.mjs?v=b9f8663f";
import {clearSelection} from "./atlas-fichas.mjs?v=684cfd7c";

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
   Tarjeta compacta y plegable. Arriba, la variable activa: cinco claves como mucho (o su escala
   entera) y «Ver más»; debajo, cada capa restante en su propio plegable, con todas sus claves.
   Plegada queda en una línea con las muestras de color. Se pliega sola en pantallas compactas y, a 1100 px o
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
const LEGEND_KEYS=5;
const legendNote=text=>{const p=document.createElement("p");p.className="legend-note";p.textContent=text;return p;};
// Bloques en orden de prioridad: el primero es el que se lee sin abrir nada.
function legendSections(){
  const rail=window.AtlasCapas?.legendSections?.()||[],out=[],marks=rail.find(s=>s.id==="trazos")||{id:"trazos",title:"Trazos y símbolos",rows:[]};
  const row=(...nodes)=>{const li=document.createElement("li");li.append(...nodes);return li;};
  const cross=window.AtlasCross?.legend(),demography=window.AtlasDemography?.legend(),filled=window.AtlasDemography?.legendItems().some(i=>i.fill),sizes=window.AtlasPopulation?.legend();
  out.push(...rail.filter(s=>s.id==="recorrido"));
  if(cross)out.push({id:"cruce",title:"Cruce municipal",node:cross});
  if(demography&&filled)out.push({id:"demografia",title:demography.querySelector("strong").textContent,node:demography});
  out.push(...rail.filter(s=>s.id==="tren"||s.id==="vias"));
  const transit=window.AtlasCapas?.transitLegend?.()||[];
  if(transit.length)out.push({id:"lineas",title:"Líneas de Tren",scroll:true,rows:transit.map(item=>{const sw=document.createElement("i");sw.className="swatch";CFG.muestra(sw,item.color);return row(sw,item.name);})});
  if(sizes)out.push({id:"poblacion",title:"Población",node:sizes,open:true});
  if($('[data-layer="stations"]').checked){const key=document.createElement("i");key.className="poi-key station";marks.rows.push(row(key,"Estación de tren"));}
  for(const p of [...window.AtlasTransport?.legend()?.children||[]])marks.rows.push(row(...p.childNodes));
  for(const item of window.AtlasInfrastructure?.legendItems()||[]){const sw=document.createElement("i");sw.className="demo-swatch";sw.style.background=item.color;marks.rows.push(row(sw,item.name));}
  if(demography&&!filled)marks.rows.push(...demography.querySelectorAll("li"));
  if(marks.rows.length)out.push(marks);
  return out.filter(s=>s.node||s.rows.length);
}
function legendList(rows,scroll){const ul=document.createElement("ul");ul.className="legend-cols"+(scroll?" legend-scroll":"");ul.append(...rows);return ul;}
function legendDetails(id,title,open,...nodes){
  const d=document.createElement("details"),sm=document.createElement("summary");d.dataset.clave=id;d.open=estado.legendSections.get(id)??Boolean(open);
  sm.textContent=title;sm.addEventListener("click",()=>estado.legendSections.set(id,!d.open));d.append(sm,...nodes);return d;
}
function legendSection(s,main){
  const extra=[s.node,s.extra].filter(Boolean),rows=s.rows||[];
  if(!main)return legendDetails(s.id,s.title+(rows.length?" ("+rows.length+")":""),s.open,...(rows.length?[legendList(rows,s.scroll)]:[]),...extra);
  const box=document.createElement("section");box.className="legend-main";
  if(!s.node){const h=document.createElement("strong");h.textContent=s.title;box.append(h);}
  if(rows.length){
    // Una escala ordenada se enseña entera: sin alguna de sus clases no se puede leer.
    const pinned=rows.filter(r=>"fija" in r.dataset),free=rows.filter(r=>!("fija" in r.dataset)),room=s.scale||rows.length<=LEGEND_KEYS?rows.length:LEGEND_KEYS-pinned.length;
    box.append(legendList([...free.slice(0,room),...pinned]));
    if(free.length>room)box.append(legendDetails(s.id+"-mas","Ver "+(free.length-room)+" más",false,legendList(free.slice(room))));
  }
  box.append(...extra);return box;
}
export function renderLegend() {
  const host=$("#legend"),focused=document.activeElement?.closest?.("#legend [data-clave]")?.dataset.clave,scroll=host.scrollTop;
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
  const sections=legendSections(),wasFocused=focused&&"[data-clave="+focused+"]>summary";
  sections.forEach((s,i)=>legend.append(legendSection(s,i===0)));
  if(!sections.some(s=>["tren","vias"].includes(s.id)))legend.append(legendNote("Sin capas ferroviarias"));
  const sizes=legend.querySelector("details[data-clave=poblacion]");
  host.hidden=false;
  if(sizes&&!estado.legendSections.has("poblacion")&&host.scrollHeight>host.clientHeight+1)sizes.open=false;
  if(wasFocused)legend.querySelector(wasFocused)?.focus({preventScroll:true});
  if(estado.basemapController?.state()==="pnoa"){
    legend.append(legendNote("Fondo: ortofoto PNOA Máxima Actualidad de cerca y satélite Sentinel-2 de lejos (IGN), con imágenes de fechas distintas. Las vías llevan contorno claro para leerse sobre la imagen."));
  }
  syncTerrainLegend();
  for(const sw of [...legend.querySelectorAll(".legend-main :is(.swatch,.demo-swatch)")].slice(0,6))preview.append(sw.cloneNode());
  if(legend.querySelector(".legend-sizes")){const dot=document.createElement("i");dot.className="legend-dot";preview.append(dot);}
  host.hidden=!legend.childElementCount;
  host.classList.toggle("collapsed",!estado.legendOpen);host.scrollTop=scroll;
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
