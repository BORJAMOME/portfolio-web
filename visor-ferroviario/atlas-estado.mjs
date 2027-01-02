/* Estado compartido del visor y enlace a la vista (hash de la URL). Lo importan los demás módulos atlas-*; él no importa ninguno.
   Las variables que cambian van en `estado`: un módulo no puede reasignar lo que importa de otro. */

export const estado={
  dataset:null,
  filtered:[],
  ready:false,
  selectedId:null,
  selectedStation:null,
  savedQueries:[],
  terrainEnabled:false,
  terrainController:undefined,
  basemapController:undefined,
  stationLabels:undefined,
  terrainSummary:"",
  terrainWarning:false,
  infoRevision:0,
  lineCatalog:undefined,
  infoOpener:null,
  pendingHash:null,
  restoringView:true,
  hashTimer:undefined,
  map:undefined,
  legendOpen:null,
  legendTouched:false,
  legendSections:new Map(),   // bloque de la leyenda → abierto o cerrado por quien usa el visor
  previaFuera:false,
  adifLines:null,
  adifMeta:null,
  electricMeta:null
};

export const CFG = window.AtlasConfig;
export const statusText = document.querySelector("#status");
export const loading = document.querySelector("#loading");
export const number = new Intl.NumberFormat("es-ES");
export const fecha = iso => iso ? iso.split("-").reverse().join("-") : "";
export const UNKNOWN_GAUGE=["in",["get","f_g"],["literal",["unknown","narrow"]]];
export const bounds = CFG.bounds;
export const padding = () => CFG.compact() ? {top:20,bottom:20,left:20,right:20} : {top:30,bottom:40,left:document.querySelector("#tools")?.hidden?40:(document.querySelector("#tools")?.offsetWidth||340)+24,right:40};
export const failedMapSources = new Set();
export const $ = s => document.querySelector(s);
export const motion = ms => CFG.reducedMotion() ? 0 : ms;

/* ── estado en la URL (versión 2): espacios de nombres separados ──
   tr/vi/col/gr: Tren, Vías, color y grosor (estado canónico, estado.js) · sel: ruta o turístico elegido
   dem: Demografía · cross: cruce municipal INE/oferta · p: población · tp: puertos y aeropuertos · ix: otras redes · r: ruta buscada
   c: cámara · m: inclinado · tv: relieve · b: fondo · l: capas base. Los enlaces v1 se migran en AtlasCapas.restore. */
export function readHash() {
  try { const value=JSON.parse(decodeURIComponent(location.hash.slice(1) || "{}")); return value&&typeof value==="object"&&!Array.isArray(value)?value:{}; } catch { return {}; }
}
estado.pendingHash = readHash();
export function currentView(){
  return {...(window.AtlasCapas?.getState() || {}), sel: window.AtlasCapas?.selection?.(), p: window.AtlasPopulation?.state(),
    tp: window.AtlasTransport?.state(), dem: window.AtlasDemography?.state(), cross:window.AtlasCross?.state(),
    ix: window.AtlasInfrastructure?.state(), r: window.AtlasRoute?.state(), m: estado.terrainEnabled ? 1 : undefined,
    b:estado.basemapController?.state(),td:estado.basemapController?.designState(),
    c:window.AtlasViewState.capture(estado.map), tv:window.AtlasViewState.terrain(estado.terrainController?.getState()),
    // Las capas ferroviarias y el mapa base ya tienen estado canónico; «l» conserva la visibilidad de estaciones.
    l:Object.fromEntries([...document.querySelectorAll('[data-layer="stations"]')].map(input=>[input.dataset.layer,input.checked]))};
}
export function persistHash() {
  clearTimeout(estado.hashTimer);
  if(!estado.ready||estado.restoringView)return;
  const state = currentView();
  if(state.p&&!state.p.on)delete state.p;
  if(state.sel&&!Object.keys(state.sel).length)delete state.sel;
  try {
    const hash="#" + encodeURIComponent(JSON.stringify(state));
    history.replaceState(null, "", hash);
    const web=document.querySelector("#web-view");if(web)web.href="https://borjamora.es/visor-ferroviario/"+hash;
  } catch {}
}
/* Etiquetas de lo que restringe el mapa (grupos de Tren y Vías, capas, fondo y relieve), con su botón para quitarlo. */
function activeChips(){
  const chips=[],CAP=window.AtlasCapas,E=window.AtlasEstado,s=CAP?.getCanonical?.();
  if(s&&E)for(const layer of ["tren","vias"]){
    if(!s[layer].on)continue;
    for(const [group,g] of Object.entries(s[layer].groups)){
      if(g.mode!=="sel")continue;
      const pool=layer==="vias"?E.GRUPOS_VIAS[group]?.items:group==="familia"?E.TREN.familias:group==="marca"?E.TREN.marca:null;
      const name=layer==="vias"?E.GRUPOS_VIAS[group].name:{familia:"Tren",marca:"Marcas",nucleo:"Núcleos",red:"Redes",turismo:"Turísticos"}[group];
      const text=g.values.length?g.values.map(v=>pool?.find(x=>x.id===v)?.name||v).join(", "):"ninguno";
      chips.push({label:name+": "+text,title:(layer==="tren"?"Tren":"Vías")+" · "+name,remove:()=>CAP.setState(E.clearGroup(CAP.getCanonical(),layer,group))});
    }
  }
  for(const input of document.querySelectorAll('#tools .cat[data-cat]:not([data-cat="vias"]):not([data-cat="tren"]) input[role=switch][id]:checked:not(#urban-stops-toggle)')){
    const name=input.closest(".layer")?.querySelector(".layer-name")?.textContent.trim();
    if(name)chips.push({label:name,title:"Capa",capa:true,remove:()=>{input.checked=false;input.dispatchEvent(new Event("change",{bubbles:true}));}});
  }
  const base=estado.basemapController?.state();
  if(base&&base!=="terracotta")chips.push({label:"Fondo "+window.AtlasBasemap.label(base),title:"Mapa base",remove:()=>estado.basemapController.set("terracotta")});
  if(estado.terrainEnabled)chips.push({label:"Vista 3D",title:"Vista del mapa",remove:()=>setTerrain(false)});
  const picked=window.AtlasSeleccion?.count()||0;
  if(picked)chips.push({label:"Selección del Manual ("+number.format(picked)+")",title:"Estaciones filtradas en la tabla del Manual",remove:()=>window.AtlasSeleccion.remove()});
  return chips;
}
export function renderChips(){
  const host=$("#active-chips");if(!host||!estado.ready)return;
  const chips=activeChips(),ul=host.querySelector("ul");ul.replaceChildren();
  // Las capas salen en «Superponer» (consulta.js); aquí, los filtros, el fondo, la vista 3D y la selección del Manual.
  const own=chips.filter(c=>!c.capa);
  for(const chip of own){
    const li=document.createElement("li");li.className="chip"+(chip.kind?" chip-"+chip.kind:"");
    if(chip.open){const b=document.createElement("button");b.type="button";b.className="chip-label";b.textContent=chip.label;b.title=chip.title+": cambiar";b.onclick=chip.open;li.append(b);}
    else{const span=document.createElement("span");span.className="chip-label";span.textContent=chip.label;span.title=chip.title;li.append(span);}
    if(chip.remove){const x=document.createElement("button");x.type="button";x.className="chip-remove";x.setAttribute("aria-label","Quitar "+chip.label);x.textContent="×";
      x.onclick=async()=>{await chip.remove();renderChips();const next=$("#active-chips:not([hidden]) .chip-remove")||$("#qb-filter");next.focus({preventScroll:true});};li.append(x);}
    ul.append(li);
  }
  const removable=chips.filter(c=>c.remove);
  if(removable.length>1&&own.length){const li=document.createElement("li"),b=document.createElement("button");b.type="button";b.className="chip-clear";b.textContent="Quitar todo";
    b.onclick=async()=>{for(const c of removable)await c.remove();renderChips();};li.append(b);ul.append(li);}
  host.hidden=!own.length;window.AtlasConsulta?.sync();
}
$("#active-chips ul")?.addEventListener("focusin",ev=>ev.target.scrollIntoView({block:"nearest",inline:"nearest"}));
export function writeHash() {
  window.AtlasPanel?.sync();renderChips();
  clearTimeout(estado.hashTimer);
  if(!estado.ready||estado.restoringView)return;
  if(!estado.previaFuera&&(estado.terrainEnabled||!consultaInicial(AtlasCapas.getCanonical())))quitarPrevia();
  estado.hashTimer = setTimeout(persistHash,150);
}
try { estado.savedQueries = JSON.parse(localStorage.getItem("ferro_atlas_queries") || "[]"); if(!Array.isArray(estado.savedQueries))estado.savedQueries=[]; } catch {}

function label(dimension, value) {
  if(dimension === "gauge" && value === "unknown") return "Sin dato";
  if(value === "unknown") return "Sin dato";
  if(value === "notApplicable") return "No aplica";
  if(value === "pending") return "Pendiente de verificación";
  if(dimension === "gauge" && ["mixed","other"].includes(value)) return AtlasCartography.style(value).name;
  if(dimension === "gauge" && value === "narrow") return "Estrecho · medida no publicada";
  if(dimension === "gauge") return ({"1668":"Ibérico · 1.668 mm","1435":"Estándar · 1.435 mm","1000":"Métrico · 1.000 mm"})[value] || number.format(Number(value))+" mm";
  if(dimension === "electric") return value === "yes" ? "Electrificada" : "Sin electrificar";
  return value === "1" ? "Vía única" : value === "2" ? "Vía doble" : value+" vías";
}

export function setTerrain(enabled) {
  if(!estado.ready||!estado.terrainController)return;
  estado.terrainController.setEnabled(enabled);
}
/* Vista previa (previa.json): un dibujo aproximado de las vías mientras llega y se prepara la red. No se puede pulsar, no
   entra en filtros, recuentos ni exportación, y se quita en cuanto la red está dibujada. Solo con la consulta inicial: con
   filtros, otro color o el 3D en el enlace enseñaría algo distinto de lo pedido. Si el fichero falta, no pasa nada. */
export const consultaInicial=state=>JSON.stringify(AtlasEstado.serialize(state))===JSON.stringify(AtlasEstado.serialize(AtlasEstado.initial()));
export function quitarPrevia(){
  estado.previaFuera=true;if(!estado.map)return;
  if(estado.map.getLayer("previa"))estado.map.removeLayer("previa");if(estado.map.getSource("previa"))estado.map.removeSource("previa");
}
