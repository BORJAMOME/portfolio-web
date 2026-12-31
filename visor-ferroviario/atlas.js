/* Módulo ES: sus nombres no son globales. Lo que usan otros scripts y las pruebas sale por window.AtlasVisor. */
const CFG = window.AtlasConfig;
const statusText = document.querySelector("#status");
const loading = document.querySelector("#loading");
const number = new Intl.NumberFormat("es-ES");
const fecha = iso => iso ? iso.split("-").reverse().join("-") : "";
const UNKNOWN_GAUGE=["in",["get","f_g"],["literal",["unknown","narrow"]]];
const bounds = CFG.bounds;
const padding = () => CFG.compact() ? {top:20,bottom:20,left:20,right:20} : {top:30,bottom:40,left:document.querySelector("#tools")?.hidden?40:(document.querySelector("#tools")?.offsetWidth||340)+24,right:40};
let dataset = null;
let filtered = [];
let ready = false;
let selectedId = null;
let selectedStation = null;
let savedQueries = [];
let terrainEnabled = false;
let terrainController;
let basemapController;
let stationLabels;
let terrainSummary="",terrainWarning=false;
const failedMapSources = new Set();
let infoRevision = 0;
let lineCatalog;
let infoOpener = null;
let pendingHash = null;
let restoringView = true;
const $ = s => document.querySelector(s);
const motion = ms => CFG.reducedMotion() ? 0 : ms;

window.AtlasVisor=Object.freeze({
  // Lo que usan capas.js, panel.js y themes.js
  toast, connections, selectStation:markStation,
  renderLegend(){if(dataset)renderLegend();},
  // Lo que leen las pruebas de tools/visor/
  get map(){return map;}, get dataset(){return dataset;}, get adifLines(){return adifLines;},
  get basemapController(){return basemapController;}, get terrainController(){return terrainController;},
  stationInfo, sectionInfo, loadLineCatalog, adifLineFields, logicalExport, exportSnapshot, persistHash,
  terrainNetwork(){
    const st=window.AtlasCapas.scene3d();
    return {base:filtered.filter(f=>!f.properties.hermes).length,overlay:st.overlay.length,vias:window.AtlasCapas.result().vias.ids.length};
  }
});

/* ── estado en la URL (versión 2): espacios de nombres separados ──
   tr/vi/col/gr: Tren, Vías, color y grosor (estado canónico, estado.js) · sel: ruta o turístico elegido
   dem: Demografía · cross: cruce municipal INE/oferta · p: población · tp: puertos y aeropuertos · ix: otras redes · r: ruta buscada
   c: cámara · m: inclinado · tv: relieve · b: fondo · l: capas base. Los enlaces v1 se migran en AtlasCapas.restore. */
function readHash() {
  try { const value=JSON.parse(decodeURIComponent(location.hash.slice(1) || "{}")); return value&&typeof value==="object"&&!Array.isArray(value)?value:{}; } catch { return {}; }
}
pendingHash = readHash();
let hashTimer;
function currentView(){
  return {...(window.AtlasCapas?.getState() || {}), sel: window.AtlasCapas?.selection?.(), p: window.AtlasPopulation?.state(),
    tp: window.AtlasTransport?.state(), dem: window.AtlasDemography?.state(), cross:window.AtlasCross?.state(),
    ix: window.AtlasInfrastructure?.state(), r: window.AtlasRoute?.state(), m: terrainEnabled ? 1 : undefined,
    b:basemapController?.state(),td:basemapController?.designState(),
    c:window.AtlasViewState.capture(map), tv:window.AtlasViewState.terrain(terrainController?.getState()),
    // Las capas ferroviarias y el mapa base ya tienen estado canónico; «l» conserva la visibilidad de estaciones.
    l:Object.fromEntries([...document.querySelectorAll('[data-layer="stations"]')].map(input=>[input.dataset.layer,input.checked]))};
}
function persistHash() {
  clearTimeout(hashTimer);
  if(!ready||restoringView)return;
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
    if(name)chips.push({label:name,title:"Capa",remove:()=>{input.checked=false;input.dispatchEvent(new Event("change",{bubbles:true}));}});
  }
  const base=basemapController?.state();
  if(base&&base!=="terracotta")chips.push({label:"Fondo "+window.AtlasBasemap.label(base),title:"Mapa base",remove:()=>basemapController.set("terracotta")});
  if(terrainEnabled)chips.push({label:"Vista 3D",title:"Vista del mapa",remove:()=>setTerrain(false)});
  const picked=window.AtlasSeleccion?.count()||0;
  if(picked)chips.push({label:"Selección del Manual ("+number.format(picked)+")",title:"Estaciones filtradas en la tabla del Manual",remove:()=>window.AtlasSeleccion.remove()});
  return chips;
}
function renderChips(){
  const host=$("#active-chips");if(!host||!ready)return;
  const chips=activeChips(),ul=host.querySelector("ul");ul.replaceChildren();
  for(const chip of chips){
    const li=document.createElement("li");li.className="chip"+(chip.kind?" chip-"+chip.kind:"");
    if(chip.open){const b=document.createElement("button");b.type="button";b.className="chip-label";b.textContent=chip.label;b.title=chip.title+": cambiar";b.onclick=chip.open;li.append(b);}
    else{const span=document.createElement("span");span.className="chip-label";span.textContent=chip.label;span.title=chip.title;li.append(span);}
    if(chip.remove){const x=document.createElement("button");x.type="button";x.className="chip-remove";x.setAttribute("aria-label","Quitar "+chip.label);x.textContent="×";
      x.onclick=async()=>{await chip.remove();renderChips();const next=$("#active-chips:not([hidden]) .chip-remove")||$("#map");next.focus({preventScroll:true});};li.append(x);}
    ul.append(li);
  }
  const removable=chips.filter(c=>c.remove);
  if(removable.length>1){const li=document.createElement("li"),b=document.createElement("button");b.type="button";b.className="chip-clear";b.textContent="Quitar todo";
    b.onclick=async()=>{for(const c of removable)await c.remove();renderChips();};li.append(b);ul.append(li);}
  host.hidden=!removable.length;
}
$("#active-chips ul")?.addEventListener("focusin",ev=>ev.target.scrollIntoView({block:"nearest",inline:"nearest"}));
function writeHash() {
  window.AtlasPanel?.sync();renderChips();
  clearTimeout(hashTimer);
  if(!ready||restoringView)return;
  if(!previaFuera&&(terrainEnabled||!consultaInicial(AtlasCapas.getCanonical())))quitarPrevia();
  hashTimer = setTimeout(persistHash,150);
}
try { savedQueries = JSON.parse(localStorage.getItem("ferro_atlas_queries") || "[]"); if(!Array.isArray(savedQueries))savedQueries=[]; } catch {}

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

let map;
try {
  map = new maplibregl.Map({
    container:"map", bounds, fitBoundsOptions:{padding:padding()},
    maxBounds:CFG.maxBounds, minZoom:3, maxZoom:17, attributionControl:false,
    style:{version:8,glyphs:"fonts/{fontstack}/{range}.pbf",sources:{},
      layers:[{id:"background",type:"background",paint:{"background-color":"#FBFBFB"}}]}
  });
} catch(error) {
  loading.textContent = "El navegador no ha podido iniciar WebGL. Abre este atlas en Chrome, Edge o Firefox con aceleración gráfica.";
  console.error(error);
}
if(map) {
  map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),"top-right");
  map.addControl(new maplibregl.ScaleControl({unit:"metric"}),"bottom-left");
  map.addControl(new maplibregl.AttributionControl({compact:true}),"bottom-right");
  map.getCanvas().addEventListener("webglcontextlost",()=>{failedMapSources.add("webgl");updateMapStatus();statusText.textContent="Se ha interrumpido el renderizado del mapa. Esperando recuperación gráfica…";});
  map.getCanvas().addEventListener("webglcontextrestored",()=>{failedMapSources.delete("webgl");updateMapStatus();});
  const coordinate = new Intl.NumberFormat("es-ES",{minimumFractionDigits:4,maximumFractionDigits:4});
  map.on("mousemove",event=>{
    const {lat,lng}=event.lngLat;
    $("#coordinates").textContent=coordinate.format(Math.abs(lat))+"° "+(lat>=0?"N":"S")+" · "+coordinate.format(Math.abs(lng))+"° "+(lng>=0?"E":"O");
  });
  // El controlador del terreno comunica sus fallos en el panel de relieve.
  map.on("error",event=>{
    const message=String(event.error?.message||"");
    if(event.error?.name==="AbortError"||/abort/i.test(message))return;
    if(["ign-terrain","ign-shading","terrain"].includes(event.sourceId))return;
    if(basemapController?.ignores(event.sourceId))return;
    console.error(event.error);
    failedMapSources.add(event.sourceId||"unknown");
    updateMapStatus();
  });
  map.on("sourcedata",event=>{
    // Idle also fires after failed requests: only content from the failed source
    // can clear its warning. Metadata or success from another source cannot.
    if(event.sourceDataType!=="content"||!event.isSourceLoaded)return;
    if(failedMapSources.delete(event.sourceId))updateMapStatus();
  });
}
// Archivos de datos que no han llegado: el visor sigue, pero lo dice con lo que cambia. Sin aviso, un trazado sin abrir pasaría por vía existente.
const missing=new Set();
const optional=(file,effect)=>Object.assign(fetch(file).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).catch(e=>{console.warn(file,e);missing.add(effect);return null;}),{file,effect});
// Los que señalan tramos por su posición solo valen con la red con la que se hicieron: si no es esta, cuentan como no cargados.
async function sameNetwork(pending){
  const json=await pending;if(!json)return null;
  try{await AtlasCapas.checkNetwork(json,pending.file,dataset.rail.features);return json;}
  catch(e){console.warn(e.message);missing.add(pending.effect);return null;}
}
const missingData=()=>[...missing,...(window.AtlasCapas?.loadState?.("cuts")==="error"?["cortes de vía (no se avisa de los tramos sin trenes)"]:[])];
const baseStatus=()=>dataset&&missingData().length?"Datos sin cargar: "+missingData().join("; ")+". Recarga la página.":mapStatus();
const mapStatus=()=>
  failedMapSources.size?"Una capa del mapa no ha podido cargarse. Las demás capas siguen disponibles."
    :terrainWarning?"Relieve incompleto: parte del terreno no ha cargado. La red sigue disponible en Plano."
    :dataset
      ?number.format(dataset.rail.features.length)+" tramos IGN de toda España · "
        +(dataset.meta?.retrieved?"IGN consultado el "+dataset.meta.retrieved.split("-").reverse().join("-"):"")
        +(window.AtlasCapas?.loadState?.("services")==="error"?" · horarios no disponibles: reintenta en Tren":"")
    :"Cargando datos…";

function updateMapStatus(){
  if(failedMapSources.size||dataset&&missingData().length)statusText.dataset.warning="1";
  else delete statusText.dataset.warning;
  statusText.textContent=baseStatus();
}

function setTerrain(enabled) {
  if(!ready||!terrainController)return;
  terrainController.setEnabled(enabled);
}
$("#mode").onclick=()=>setTerrain(true);
function toast(text){const t=$("#toast");if(!t)return;t.textContent=text;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.hidden=true;},4200);}
if($("#explorer"))$("#explorer").onclick=()=>{
  if(!ready||!terrainController)return;
  const opened=terrainController.openExplorer({center:map.getCenter().toArray(),station:selectedStation});
  if(opened&&!opened.inside)toast("El explorador 3D cubre seis paisajes de montaña. Se abre el más cercano: "+opened.name+".");
};
$("#flat").onclick=()=>setTerrain(false);
$("#home").onclick=()=>map?.fitBounds(bounds,{padding:padding(),bearing:0,pitch:terrainEnabled?55:0,duration:motion(900)});
// Encuadres de la península, Baleares, Canarias y las rutas a Francia (la cobertura no se limita a la península).
$("#view-jump")?.addEventListener("change",function(){const v=CFG.views[this.value];if(v&&map)map.fitBounds(v.bounds,{padding:padding(),bearing:0,duration:motion(900)});this.value="";});
$("#toggle-panel").onclick=function(){
  const panel=$("#tools");
  panel.hidden=!panel.hidden;
  this.setAttribute("aria-expanded",String(!panel.hidden));
};
if(CFG.compact())$("#toggle-panel").click();
// Móvil: los filtros son una hoja inferior; el mapa reserva su altura y se centra en la parte visible.
{
  const panel=$("#tools");let last=-1;
  const fit=()=>{if(!map)return;const h=CFG.compact()&&!panel.hidden?Math.round(panel.getBoundingClientRect().height):0;
    if(h===last)return;last=h;map.easeTo({padding:{top:0,left:0,right:0,bottom:h},duration:motion(250)});};
  new MutationObserver(fit).observe(panel,{attributes:true,attributeFilter:["hidden"]});
  if(window.ResizeObserver)new ResizeObserver(fit).observe(panel);
}

/* ── ficha (hoja inferior en móvil) ── */
function clearSelection(){
  if(selectedId!==null&&map?.getSource("rail"))map.setFeatureState({source:"rail",id:selectedId},{selected:false});
  selectedId=null;
}
function closeInfo(){
  infoRevision++;markStation(null);
  $("#info").hidden=true;
  clearSelection();
  window.AtlasCapas?.clearSelection();
  window.AtlasPopulation?.clearSelection();
  window.AtlasRoute?.clearMap();
  infoOpener?.focus?.();infoOpener=null;
  writeHash();
}
$("#close").onclick=closeInfo;
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  if(window.AtlasTerrainScene?.isOpen())return;
  if(!$("#info").hidden){closeInfo();event.preventDefault();}
  else if(CFG.compact()&&!$("#tools").hidden){$("#toggle-panel").click();$("#toggle-panel").focus();}
});
/* Ficha: antetítulo, título, subtítulo, etiquetas (líneas o marcas), cifras clave y atributos.
   La procedencia de cada dato queda en la atribución del mapa y en CAPAS.md, no en la ficha. */
function fillList(list,fields){
  for(const [key,value] of Object.entries(fields||{})) {
    if(value===undefined||value===null||value==="")continue;
    const dt=document.createElement("dt"),dd=document.createElement("dd");
    dt.textContent=key;
    if(value instanceof Node)dd.append(value);else dd.textContent=value?.title??value;
    list.append(dt,dd);
  }
}
function sourcesBlock(sources){
  const box=document.createElement("details"),summary=document.createElement("summary"),dl=document.createElement("dl");
  box.className="info-how";summary.textContent="De dónde sale cada dato";dl.className="info-dl";fillList(dl,sources);box.append(summary,dl);return box;
}
function showInfo(kind,title,fields,opts={},actions,media) {
  if(opts?.url!==undefined)opts={};                       // llamadas antiguas: (…, fuente, acciones, imagen)
  opts={actions,media,...opts};
  infoRevision++;
  if($("#info").hidden)infoOpener=document.activeElement!==document.body?document.activeElement:null;
  $("#kind").textContent=kind;
  $("#name").textContent=title;
  const subtitle=$("#info-subtitle");subtitle.hidden=!opts.subtitle;subtitle.textContent=opts.subtitle||"";
  const chips=$("#info-chips");chips.replaceChildren();chips.hidden=!opts.chips?.length;
  for(const chip of opts.chips||[]){const li=document.createElement("li");li.textContent=chip.label;if(chip.color){li.style.setProperty("--c",chip.color);li.classList.add("coloured");}if(chip.title)li.title=chip.title;chips.append(li);}
  const facts=$("#info-facts");facts.replaceChildren();facts.hidden=!opts.facts?.length;
  for(const fact of opts.facts||[]){const div=document.createElement("div"),strong=document.createElement("strong"),span=document.createElement("span");strong.textContent=fact.value;span.textContent=fact.label;div.append(strong,span);facts.append(div);}
  const extra=$("#info-extra");
  for(const profile of extra.querySelectorAll('.profile'))profile.dispatchEvent(new Event('profile-dispose'));
  extra.replaceChildren();extra.hidden=!opts.extra;if(opts.extra)extra.append(opts.extra);
  // Una ficha que no es de ruta retira el trazo de la ruta anterior.
  $("#info").dataset.route=opts.route?"1":"";if(!opts.route)window.AtlasRoute?.clearMap();
  const figure=$("#info-media");figure.hidden=!opts.media;
  if(opts.media){const img=figure.querySelector("img");img.src=opts.media.src;img.alt=opts.media.alt;figure.querySelector("figcaption").textContent=opts.media.caption;}
  const list=$("#attributes");
  list.replaceChildren();fillList(list,fields);
  // Fichas de tramo: lo del tramo y lo de su línea, en bloques; la procedencia de cada dato, plegada.
  const own=$("#info-own"),more=$("#info-more");own.hidden=!opts.own;own.textContent=opts.own||"";
  more.replaceChildren();more.hidden=!opts.sources&&!opts.line;
  if(opts.sources)more.append(sourcesBlock(opts.sources));
  if(opts.line){
    const h=document.createElement("h3"),dl=document.createElement("dl");h.textContent=opts.line.title;dl.className="info-dl";fillList(dl,opts.line.fields);
    more.append(h,dl,sourcesBlock(opts.line.sources));
  }
  if(opts.actions?.length){
    const dt=document.createElement("dt"),dd=document.createElement("dd"),ul=document.createElement("ul");
    dt.textContent=opts.actionsLabel||"Rutas";ul.className="info-actions";
    for(const action of opts.actions){const li=document.createElement("li"),b=document.createElement("button");b.type="button";b.textContent=action.label;b.onclick=action.action;li.append(b);ul.append(li);}
    dd.append(ul);list.append(dt,dd);
  }
  $("#info").hidden=false;
  // En móvil la ficha ocupa la hoja inferior: se pliega el panel para que no se superpongan.
  if(CFG.compact()&&!$("#tools").hidden){$("#tools").hidden=true;$("#toggle-panel").setAttribute("aria-expanded","false");}
  if(!opts.keepFocus)$("#name").focus({preventScroll:true});
  writeHash();
}
/* Conexiones de una estación con otros modos: metro o metro ligero a pie (≤ 400 m) y aeropuertos o puertos cercanos (≤ 3 km). */
function connections(coordinates){
  const out=[];
  const near=window.AtlasThemes?.nearbyStations?.(coordinates,400)||[];
  for(const s of near)out.push(s.network+": "+s.name+" ("+s.lines.join(", ")+") a "+number.format(Math.round(s.metres/10)*10)+" m");
  for(const x of window.AtlasTransport?.near?.(coordinates,3000)||[])out.push(x.kind+": "+x.name+" a "+(x.metres<1000?number.format(Math.round(x.metres/10)*10)+" m":number.format(Math.round(x.metres/100)/10)+" km"));
  return out.length?out.join("\n"):undefined;
}
const stationLines=(code,c)=>{const l=window.AtlasThemes?.nearLines?.(c,150)||[];return l.length?l.map(x=>(x.network||'')+' '+x.code).join(' · ')+' (trazado a ≤ 150 m)':undefined;};
// Nombres del catálogo en mayúsculas → forma de rótulo («MADRID-PRÍNCIPE PÍO» → «Madrid-Príncipe Pío»).
function stationLabel(name){
  name=String(name||"");if(name!==name.toLocaleUpperCase("es"))return name;
  return name.toLocaleLowerCase("es").replace(/(^|[\s\-/(.])\p{L}/gu,w=>w.toLocaleUpperCase("es"))
    .replace(/\s(De|Del|La|Las|Los|El|Y|En)\s/g,w=>w.toLocaleLowerCase("es"));
}
function markStation(feature){
  selectedStation=feature||null;
  stationLabels?.select(feature);
  map?.getSource("station-selected")?.setData({type:"FeatureCollection",features:feature?[{type:"Feature",geometry:feature.geometry,properties:{}}]:[]});
}
async function stationInfo(feature) {
  markStation(feature);
  // Parada de otra red (metro, tranvía, FGC, SFM, Tenerife…): su ficha la da el catálogo de líneas.
  if(feature?.properties?.urbanSid){await AtlasThemes.prepareConnections();AtlasThemes.stationInfo(feature.properties.urbanSid);return;}
  const revision=++infoRevision;
  const p=feature.properties;
  // La ficha de estación muestra los servicios con parada acreditada, sea cual sea el tema activo.
  try{await Promise.all([AtlasCapas.loadServices(),AtlasCapas.loadCuts(),AtlasThemes.prepareConnections(),AtlasTransport.load()]);}catch{}
  if(revision!==infoRevision)return;
  if(AtlasCapas.hasStation(p.CODIGO)){AtlasCapas.stationInfo(AtlasCapas.hasStation(p.CODIGO));return;}
  // Estación sin rutas trazadas en el atlas (sobre todo Cercanías de ancho ibérico): sus trenes salen de
  // capas/estaciones-oferta.json (oferta.js), que incluye todos los operadores y núcleos.
  const cut=AtlasCapas.cutAtStation(p.CODIGO),road=cut&&AtlasCapas.cutNotice(cut),mark=road?AtlasCapas.bySchedule:f=>f;
  const fields={
    "Dirección":p.DIRECION,
    "Ubicación corregida":p.place_fix,
    "Código":String(p.CODIGO),
    "Líneas que paran aquí":stationLines(String(p.CODIGO),feature.geometry.coordinates)||undefined,
    "Ubicación":p.gtfs?"Coordenadas de los horarios publicados (GTFS): la estación no figura en el catálogo de estaciones de Renfe.":undefined,
    "Conexiones con otros transportes":connections(feature.geometry.coordinates)
  },opts={subtitle:[p.POBLACION,p.PROVINCIA||(p.PAIS!=="ESPAÑA"&&p.PAIS)].filter(Boolean).join(" · "),chips:road?[road.chip]:[],extra:road?.block()};
  showInfo("Estación Renfe",p.DESCRIPCION,fields,opts);
  const shown=infoRevision;
  window.AtlasOffer?.forStationCode(p.CODIGO).then(o=>{
    if(infoRevision!==shown)return;
    if(o)showInfo("Estación Renfe",p.DESCRIPCION,fields,{...opts,facts:mark(o.facts),extra:road?road.block(o.block):o.block,keepFocus:true});
    else showInfo("Estación Renfe",p.DESCRIPCION,{...fields,"Servicios con parada":"Ningún tren de viajeros con horario público para aquí en la semana de referencia."},{...opts,keepFocus:true});
  }).catch(e=>{console.warn(e);if(infoRevision===shown)showInfo("Estación Renfe",p.DESCRIPCION,{...fields,"Servicios con parada":"No se han podido cargar los horarios de esta estación. Vuelve a abrir la ficha para reintentarlo."},{...opts,keepFocus:true});});
}
function loadLineCatalog() {
  lineCatalog ??= fetch("line-catalog.geojson").then(response => {
    if(!response.ok) throw new Error("Catálogo de líneas no disponible");
    return response.json();
  }).then(AtlasLineIdentity.build).catch(error => { lineCatalog = undefined; console.warn(error); return null; });
  return lineCatalog;
}
function classOf(dim,p){
  const d=CFG.classifications[dim];
  return d.items.find(i=>(i.values||[i.id]).includes(String(p[d.prop])))||d.items.find(i=>i.id==="none"||i.id==="unknown");
}
async function sectionInfo(rendered, location) {
  const requestRevision=++infoRevision;
  const original = dataset.rail.features[rendered.id];
  const feature = original?.properties.id === rendered.properties.id ? original : rendered;
  const p = feature.properties;
  clearSelection();
  selectedId=rendered.id;
  map.setFeatureState({source:"rail",id:selectedId},{selected:true});
  const coordinates = [location.lng, location.lat];
  const station = AtlasLineIdentity.nearestStation(coordinates, dataset.stations.features);
  const pick=(dim,id)=>CFG.viasColor[dim].items.find(i=>i.id===id)||CFG.viasColor[dim].items.at(-1);
  const net = pick("entidad",p.f_e), perf = pick("prestaciones",p.f_p);
  const rfig = ["adif","adifav","port","lfp","other"].includes(net.id);
  const tracks = p.f_v, electric = p.f_el;
  const facts = [
    // Ancho: clase confirmada; la inferencia por topología o por la línea se dice aparte y no confirma la clase.
    (()=>{const g=p.f_g,src=p.f_inf?"inferido "+(GAUGE_SOURCE[p.gauge_src]||"")+": "+(p.f_inf==="narrow"?"estrecho":p.f_inf+" mm"):p.gauge_fix?GAUGE_SOURCE[p.gauge_src]||"":p.fill_g?"de la línea":"";
      return {value:pick("ancho",g).name.replace(" · "," "),label:"ancho de vía"+(src?" · "+src:"")};})(),
    ...(tracks!=="unknown"?[{value:tracks==="1"?"Única":tracks==="2"?"Doble":tracks+" vías",label:"vía"}]:[]),
    ...(electric!=="unknown"?[{value:electric==="yes"?"Sí":"No",label:"electrificada"+(p.fill_e?" · de la línea":"")}]:[])
  ];
  try{await Promise.all([AtlasCapas.loadServices(),AtlasCapas.loadCuts()]);}catch{}
  if(requestRevision!==infoRevision)return;
  const cut=AtlasCapas.cutOnEdge(rendered.id),road=cut&&AtlasCapas.cutNotice(cut);
  const services = AtlasCapas.servicesOnEdge?.(rendered.id) || [];
  const eje=p.f_ej&&p.f_ej!=="unknown"?AtlasEstado.GRUPOS_VIAS.eje.items.find(e=>e.id===p.f_ej)?.name:null,red=fecha(dataset.meta?.retrieved),rinf=p.vmax_src==="rinf";
  const base = {
    "Titularidad y gestión":net.id==="none"?"Sin dato: no coincide con el catálogo de Adif ni con los trazados oficiales de FGC, FGV, ETS, Metro Bilbao, SFM, Metropolitano de Tenerife o el CRTM. No se considera privada.":net.name,
    "Tipo de red":pick("tipo",p.f_t).name,
    "Tipo de línea":perf.id==="unknown"?"Sin dato: no figura en el catálogo de Adif":perf.name,
    "Velocidad máxima de la vía":p.vmax?number.format(p.vmax)+" km/h"+(rinf?"":" · dato comunitario, no oficial"):"Sin dato en las fuentes consultadas",
    "Electrificación":(electric==="unknown"?"Sin dato"
      :(electric==="yes"?"Sí":"No")+(p.el_src?", según el registro europeo RINF":p.fill_e?", como toda la línea de Adif":""))
      +(p.el_rinf
        ?". El registro europeo RINF la declara "+(p.el_rinf==="yes"?"con catenaria":"sin electrificar")+", y OpenStreetMap no lo confirma"
        :""),
    "Estado de la vía":pick("estado",p.f_s).name+(road?". Ahora no circulan trenes de viajeros":""),
    "Corredor":p.f_c?p.f_c.split(",").filter(Boolean).map(id=>AtlasEstado.CORREDOR.find(c=>c.id===id)?.name).join(" · ")+(p.line?"":" · deducido"):undefined,
    "Eje de Adif":eje?eje+(p.f_ejd?" · deducido":""):undefined,
    "Red Ferroviaria de Interés General":rfig?"Sí · deducido de su titular":undefined,
    // Solo hay horarios integrados de Renfe, OUIGO y las Cercanías métricas: en otras redes no se afirma la ausencia.
    "Servicios que circulan":services.length?services.join(" · "):(["adif","adifav","lfp"].includes(net.id)?"Ningún servicio de viajeros de los horarios integrados usa este tramo.":undefined),
    "Estación más próxima":station?station.name+" · a "+(station.metres<1000?number.format(Math.round(station.metres/10)*10)+" m":number.format(Math.round(station.metres/100)/10)+" km"):undefined,
    "Longitud del tramo seleccionado":number.format(Math.round(p.length_m))+" m"
  };
  // Procedencia y método de cada dato del tramo, con su fecha.
  const sources = {
    "Trazado, ancho, vías y electrificación":"Red de transporte del IGN"+(red?", descargada el "+red:"")+". Lo que el IGN no publica se completa con el dato de la línea entera («de la línea»), que el Atlas Estratégico de España transcribe de Adif, o se infiere, y entonces se indica.",
    "Electrificación":p.el_src?(p.el_ign===null?"El IGN no la da.":"El IGN la da "+(p.el_ign?"electrificada":"sin electrificar")+".")+" Se usa el registro europeo RINF, consultado el "+fecha(electricMeta.rinf.consultado)+", porque OpenStreetMap coincide con él.":undefined,
    "Titularidad y tipo de línea":net.id==="none"?undefined:"Por coincidencia del trazado (≤ 35 m) con el catálogo de Adif o con el trazado oficial de cada red. Alta velocidad o convencional: catálogo de Adif.",
    "Velocidad máxima de la vía":p.vmax?(rinf?"Registro europeo RINF"+(AtlasCapas.velocidadFecha()?", consultado el "+fecha(AtlasCapas.velocidadFecha()):"")+": la que declara Adif para la sección entre estaciones.":"OpenStreetMap, dato comunitario.")+" No incluye limitaciones temporales.":undefined,
    "Estado de la vía":"Describe la infraestructura, no si hoy pasan trenes. Vía existente: figura en el catálogo de Adif o en una red con horario vigente.",
    "Corredor":p.f_c?(p.line?"Línea "+p.line+" del catálogo de Adif.":"Deducido por la continuidad de la vía: el tramo no figura con línea en el catálogo de Adif."):undefined,
    "Eje de Adif":eje?(p.f_ejd?"Deducido: es el de la línea de Adif más próxima siguiendo la vía.":p.net==="lfp"?"Asignado a la concesión LFP Perthus, que no tiene código de línea de Adif.":"El de la línea de Adif del tramo.")+" Agrupa las líneas por su código.":undefined,
    "Red Ferroviaria de Interés General":rfig?"Deducido de su titular o gestor; ninguna fuente del visor lo indica tramo a tramo.":undefined,
    "Trenes y servicios":"Horarios publicados por los operadores, asignados a la vía por el recorrido entre paradas."
  };
  const opts = {own:"Este tramo",sources,subtitle:station?"Cerca de "+station.name:undefined,chips:[...(road?[road.chip]:[]),...(perf.id!=="unknown"?[{label:perf.name,color:perf.color}]:[]),...(net.id!=="none"?[{label:net.name,color:net.color}]:[])],facts,extra:road?.block()};
  showInfo("Tramo ferroviario", "Tramo ferroviario", {...base,"Línea":"Buscando en el catálogo de Adif…"}, opts);
  const revision = infoRevision;
  const match = await loadLineCatalog();
  if(revision !== infoRevision || $("#info").hidden) return;
  const identity = feature === original ? match?.(feature.geometry.coordinates) : null;
  // Trenes al día por el tramo: la misma cifra que el grosor «por trenes al día» (trafico-tramos.json), una sola para mapa y ficha.
  const finish = (kind,title,fields,o) => {
    showInfo(kind,title,fields,o);
    const rev = infoRevision;
    AtlasCapas.trafficFor?.(rendered.id).then(x => {
      if(!x || rev !== infoRevision || $("#info").hidden) return;
      // «Ningún servicio…» sale de los recorridos integrados (sin iryo ni Cercanías de ancho ibérico): con trenes contados, sobra.
      const {["Servicios que circulan"]:svc,...rest}=fields;
      showInfo(kind,title,{...rest,...(svc&&!svc.startsWith("Ningún")&&{"Servicios que circulan":svc}),[road?"Trenes un día laborable según el horario publicado (ahora, por carretera)":"Trenes un día laborable"]:x.by.map(([n,c])=>n+" "+number.format(c)).join(" · ")+" ("+x.scope+")"},
        {...o,keepFocus:true,facts:[{value:number.format(x.trains),label:"trenes al día"+(road?" · según el horario":"")},...o.facts].slice(0,3)});
    }).catch(e=>console.warn(e));
  };
  if(!identity) {
    finish("Tramo ferroviario", "Tramo ferroviario", match?base:{...base,"Línea":"No se ha podido cargar el catálogo de Adif. Vuelve a abrir la ficha para reintentarlo."}, opts);
    return;
  }
  const section = identity.sections[0];
  const endpoints = section.origin && section.destination ? section.origin+" – "+section.destination : null;
  const sharedValue = key => { const value = section[key]; return value && identity.sections.every(item => item[key] === value) ? value : null; };
  const axis = sharedValue("axis"), status = sharedValue("status");
  const corridors = AtlasCapas.corridorsForLine?.(identity.code) || [];
  const lineTitle = section.line_name || (identity.sections.length === 1 && endpoints) || "Línea "+identity.code;
  finish("Tramo ferroviario · línea "+identity.code, lineTitle, base, {...opts,line:{title:"Su línea: "+identity.code,fields:{
    ...(identity.sections.length === 1 && endpoints && {"Origen y destino":endpoints}),
    ...(corridors.length && {"Corredor de alta velocidad":corridors.join(" · ")}),
    ...(axis && {"Eje en el catálogo":axis}),
    ...(status && {"Estado en el catálogo de Adif":status}),
    ...adifLineFields(adifLines?.[identity.code],p.vmax)
  },sources:{
    "Línea, origen y destino, eje y estado":"Catálogo de líneas y tramos de Adif. El tramo se identifica por coincidencia del trazado.",
    ...(adifLines?.[identity.code]&&{"Velocidad de diseño, uso, electrificación y longitud":"Atlas Estratégico de España"+(adifMeta?.release?", edición "+adifMeta.release.replace("datos-",""):"")+", que transcribe datos de Adif (CC BY 4.0). Son de la línea entera, no de este tramo."})
  }}, subtitle:endpoints && endpoints!==lineTitle ? endpoints : opts.subtitle,
      chips:[...opts.chips,...corridors.map(name=>({label:"Corredor "+name}))]});
}
/* Atributos de la línea entera según Adif (vía la capa del Atlas Estratégico de España). Son de la línea,
   no del tramo seleccionado: la velocidad es la de DISEÑO, no la comercial, y el 0 que declara Adif no se muestra. */
function adifLineFields(l,vmax){
  if(!l)return {};
  const electrification={total:"Toda la línea",ninguna:"Ninguna",parcial:l.tramos_electrificados&&l.n_tramos?"Parcial · "+l.tramos_electrificados+" de "+l.n_tramos+" tramos de Adif":"Parcial"}[l.electrificacion];
  return {
    "Velocidad de diseño de la línea":l.velocidad_diseno_kmh>0
      ?number.format(l.velocidad_diseno_kmh)+" km/h"
        +(vmax>l.velocidad_diseno_kmh
          ?". Es un único valor para toda la línea y en este tramo se queda corto: vale la velocidad máxima de la vía, "+number.format(vmax)
            +" km/h"
          :" · no es la velocidad comercial")
      :undefined,
    "Uso de la línea":l.uso?{viajeros:"Viajeros",mercancías:"Mercancías",mixto:"Mixto: viajeros y mercancías"}[l.uso]||l.uso:undefined,
    "Electrificación de la línea":electrification,
    "Longitud de la línea":l.longitud_medida_km?number.format(l.longitud_medida_km)+" km · medida sobre el trazado":undefined
  };
}

/* Las facetas de Vías se pintan en capas.js desde el estado canónico (estado.js). */
function updateStationCount(){
  if(!map||!dataset)return;
  const zoom=map.getZoom(),enabled=$('[data-layer="stations"]').checked;
  // At z10 the point is only an invisible hit target; count visible symbols and
  // labels instead. Deduplicate tile fragments and icon/label pairs by station.
  const candidates=["stations"];
  const layers=enabled?candidates.filter(id=>{
    const layer=map.getLayer(id);
    return layer&&map.getLayoutProperty(id,"visibility")!=="none"&&
      zoom>=(layer.minzoom??0)&&zoom<(layer.maxzoom??24);
  }):[];
  const stations=new Set(layers.length?map.queryRenderedFeatures({layers}).map(feature=>
    String(feature.properties?.CODIGO??feature.id??JSON.stringify(feature.geometry.coordinates))):[]);
  $("#station-count").textContent=number.format(stations.size);
}
/* Métricas de Vías desde el resultado canónico: mismos IDs que el mapa, la exportación y el 3D. */
function applyFilters() {
  // El filtro y el estilo del mapa se reaplican siempre desde el estado canónico: un cambio de fondo o de capas base
  // no puede dejar dibujadas vías que la consulta excluye.
  if(ready){const state=window.AtlasCapas?.getCanonical?.();if(state)$('[data-layer="rail"]').checked=state.vias.on;window.AtlasCapas?.applyVias?.();}
  filtered=window.AtlasCapas?.filteredFeatures?.()||[];
  const visible=$('[data-layer="rail"]').checked&&window.AtlasCapas?.getCanonical?.().vias.on;
  const confirmed=filtered.filter(f=>!f.properties.hermes&&f.properties.attr&&!["unknown"].includes(f.properties.f_g));
  $("#count").textContent=number.format(visible?filtered.length:0);
  $("#km").textContent=number.format(visible?Math.round(filtered.reduce((t,f)=>t+(f.properties.attr?Number(f.properties.length_m)||0:0),0)/1000):0);
  const withAttr=filtered.filter(f=>!f.properties.hermes&&f.properties.attr).length;
  $("#gauge-coverage").textContent=visible&&withAttr?number.format(Math.round(confirmed.length/withAttr*100))+" %":"—";
  updateStationCount();
  renderLegend();
  writeHash();
  if(selectedId!==null&&!filtered.some(f=>f.id===selectedId)){$("#info").hidden=true;clearSelection();}
}
$("#reset").onclick=()=>{const C=window.AtlasCapas,E=window.AtlasEstado;let st=C.getCanonical();for(const g of Object.keys(st.vias.groups))st=E.clearGroup(st,"vias",g);C.setState(st);};

/* ── leyenda: refleja el tema y las capas activas ──
   Tarjeta compacta y plegable: colores del tema en columnas, estados en una fila, puntos
   (estación, puerto, aeropuerto) en otra y círculos de población anidados. Plegada queda en
   una línea con las muestras de color. Se pliega sola en pantallas compactas y, a 1100 px o
   menos, mientras el panel de capas está abierto; si el usuario la toca, manda su elección. */
let legendOpen=null,legendTouched=false;
const legendAuto=()=>!CFG.compact()&&!(innerWidth<=1100&&!$("#tools").hidden);
function syncTerrainLegend(){
  const body=$("#legend-body");if(!body)return;
  let note=body.querySelector('.legend-terrain');
  if(!terrainEnabled&&!terrainWarning){note?.remove();return;}
  if(!note){note=document.createElement('p');note.className='legend-terrain';body.append(note);}
  note.textContent=(terrainEnabled?'Relieve 3D · ':'')+terrainSummary.split('El terreno')[0].trim()+(terrainWarning?' Relieve incompleto; puedes usar 2D.':'');
  note.dataset.warning=terrainWarning?'1':'0';
}
function renderLegend() {
  const host=$("#legend");
  host.replaceChildren();
  if(!legendTouched)legendOpen=legendAuto();
  const toggle=document.createElement("button");
  toggle.type="button";toggle.className="legend-toggle";toggle.setAttribute("aria-expanded",String(legendOpen));toggle.setAttribute("aria-controls","legend-body");
  const label=document.createElement("span");label.className="legend-label";label.textContent="Leyenda";
  const preview=document.createElement("span");preview.className="legend-preview";preview.setAttribute("aria-hidden","true");
  toggle.append(label,preview);
  toggle.onclick=()=>{legendOpen=!legendOpen;legendTouched=true;renderLegend();};
  const legend=document.createElement("div");legend.id="legend-body";legend.hidden=!legendOpen;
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
  if(basemapController?.state()==="pnoa"){
    const p=document.createElement("p");
    p.className="legend-note";
    p.textContent="Fondo: ortofoto PNOA Máxima Actualidad de cerca y satélite Sentinel-2 de lejos (IGN), con imágenes de fechas distintas. Las vías llevan contorno claro para leerse sobre la imagen.";
    legend.append(p);
  }
  syncTerrainLegend();
  for(const sw of [...legend.querySelectorAll(".legend-cols .swatch")].slice(0,6))preview.append(sw.cloneNode());
  if(legend.querySelector(".legend-sizes")){const dot=document.createElement("i");dot.className="legend-dot";preview.append(dot);}
  host.hidden=!legend.childElementCount;
  host.classList.toggle("collapsed",!legendOpen);
}

/* ── consultas y exportación ── */
function renderSaved() {
  const select=$("#saved-query");
  select.replaceChildren(new Option("Recuperar consulta…",""));
  savedQueries.forEach((q,i)=>select.append(new Option(q.name,String(i))));
}
renderSaved();
$("#save-query").onclick=()=>{
  const name=$("#query-name").value.trim();
  if(!name){$("#action-message").textContent="Escribe un nombre para guardar la consulta.";return;}
  savedQueries=savedQueries.filter(q=>q.name!==name);
  persistHash();
  savedQueries.push({name,view:readHash()});
  try{localStorage.setItem("ferro_atlas_queries",JSON.stringify(savedQueries));renderSaved();$("#action-message").textContent="Consulta guardada en este navegador.";}
  catch{$("#action-message").textContent="El navegador no permite guardar consultas.";}
};
$("#saved-query").onchange=async function(){
  if(this.value===""||!ready||restoringView)return;
  const query=savedQueries[Number(this.value)];if(!query)return;
  // Consultas antiguas (sin vista completa): se migran sus capas y filtros con la misma regla que los enlaces v1.
  if(!query.view){
    await AtlasCapas.restore({...(query.capas||{}),...(query.filters||{})});
    if(query.population)await AtlasPopulation.restore(query.population);
    return;
  }
  restoringView=true;this.disabled=true;
  try{
    const view=query.view;
    const initialCamera=window.AtlasViewState.camera(view.c);
    if(initialCamera){map.stop();map.jumpTo({...initialCamera,pitch:terrainEnabled?initialCamera.pitch:0});}
    await AtlasCapas.restore(view);
    await AtlasPopulation.restore(view.p||{on:false});
    await AtlasTransport.restore(view.tp||'');
    await window.AtlasDemography?.restore(view.dem??(view.d&&typeof view.d==="object"?view.d:undefined));
    await window.AtlasCross?.restore(view.cross);
    await window.AtlasInfrastructure?.restore(view.ix);
    if(view.r)await window.AtlasRoute?.restore(view.r);else window.AtlasRoute?.reset();
    basemapController.restoreTerritory(view.td);
    await basemapController.set(view.b??(view.l?.topography?'topographic':undefined));
    terrainController?.restoreState({...window.AtlasTerritoryDesign.defaults(view.b),exaggeration:1,profiles:{},...window.AtlasViewState.terrain(view.tv)});
    setTerrain(view.m===1||view.m===true);
    for(const [id,value] of Object.entries(window.AtlasViewState.layers(view.l))){
      const input=document.querySelector('[data-layer="'+id+'"]');
      if(input){input.checked=value;input.onchange();}
    }
    const camera=window.AtlasViewState.camera(view.c);
    if(camera){map.stop();map.jumpTo({...camera,pitch:terrainEnabled?camera.pitch:0});}
    $("#action-message").textContent="Consulta restaurada con su encuadre, fondo y capas.";
  }catch(error){$("#action-message").textContent="No se pudo restaurar toda la consulta: "+error.message;}
  finally{restoringView=false;this.disabled=false;writeHash();renderLegend();}
};
$("#web-view").addEventListener("click",persistHash);
$("#web-view").addEventListener("auxclick",persistHash);
// Otro enlace compartido abierto en esta misma pestaña: la vista propia se escribe con replaceState, que no lanza hashchange.
addEventListener("hashchange",()=>{if(/^#(%7B|\{)/i.test(location.hash))location.reload();});
addEventListener("mm:sale",persistHash);   // el menú principal lleva a la Cabina y al Análisis con esta vista
$("#share").onclick=async()=>{
  persistHash();
  try{await navigator.clipboard.writeText(location.href);$("#action-message").textContent="Enlace copiado con el tema, los filtros, la cámara, el fondo, el relieve y las capas.";}
  catch{$("#action-message").textContent="Copia la dirección del navegador para conservar esta vista.";}
};
/* GeoJSON del conjunto lógico seleccionado completo (Vías y Tren), con IDs, capa y metadatos; no es la imagen del encuadre. */
/* De dónde sale cada atributo que puede no ser del propio tramo (null: sin dato). */
function origins(p){
  const extra=p.hermes?"Hermes o anuncio oficial":null;
  return {
    entidad_origen:p.f_e==="none"?null:extra||(p.f_e==="soller"?"OpenStreetMap":"deducida: coincidencia de trazado (≤ 35 m)"),
    ancho_origen:p.f_inf?"inferido, sin confirmar: "+p.f_inf:p.f_g==="unknown"?null:extra||(p.gauge_fix?(p.gauge_src==="adif"?"Adif":"IGN (mixto)"):p.fill_g?"línea de Adif (Atlas Estratégico de España)":"IGN"),
    electrificacion_origen:p.f_el==="unknown"?null:extra||(p.el_src?"RINF y OpenStreetMap":(p.fill_e?"línea de Adif (Atlas Estratégico de España)":"IGN")+(p.el_rinf?" (RINF declara lo contrario)":"")),
    eje:p.f_ej&&p.f_ej!=="unknown"?p.f_ej:null,
    eje_origen:!p.f_ej||p.f_ej==="unknown"?null:extra||(p.f_ejd?"deducido: línea de Adif más próxima por la red":p.net==="lfp"?"asignado a la concesión LFP Perthus":"línea de Adif del tramo")
  };
}
function logicalExport(){
  const C=window.AtlasCapas,res=C.result(),features=[];
  if(res.vias.on)
    for(const f of C.filteredFeatures())
      features.push({type:"Feature",geometry:f.geometry,
        properties:{capa:"vias",id:f.properties.id,ancho:f.properties.f_g,entidad:f.properties.f_e,...origins(f.properties),
          tipo:f.properties.f_t,prestaciones:f.properties.f_p,corredor:f.properties.f_c?f.properties.f_c.split(",").filter(Boolean):[],
          estado:f.properties.f_s,vias:f.properties.f_v,electrificacion:f.properties.f_el,velocidad_max_kmh:f.properties.vmax??null,
          velocidad_fuente:f.properties.vmax_src==="rinf"?"RINF (ERA/Adif)":f.properties.vmax_src==="osm"?"OpenStreetMap (ODbL)":null,
          longitud_m:f.properties.length_m,con_atributos:Boolean(f.properties.attr),fuente:f.properties.hermes?"Hermes":"IGN"}});
  if(res.tren.on){
    const chosen=new Set(res.tren.ids),edgeRoutes=new Map();
    for(const r of C.routes())if(chosen.has(r.id))for(const e of r.edges){if(!edgeRoutes.has(e))edgeRoutes.set(e,[]);edgeRoutes.get(e).push(r.id);}
    for(const [fid,ids] of edgeRoutes){const f=dataset.rail.features[fid];if(f)features.push({type:"Feature",geometry:f.geometry,properties:{capa:"tren",tramo:f.properties.id,rutas:ids,trenes_dia:C.trafficOn(fid)?.total??null}});}
  }
  return {type:"FeatureCollection",metadata:{generado:new Date().toISOString(),estado:res.state,
    vias:{tramos:res.vias.tramos,km_ejes_unicos:Math.round(res.vias.metros/1000),vacio:res.vias.reason},
    tren:{rutas_o_lineas:res.tren.ids,relaciones:res.tren.relations,tramos_fisicos_unicos:res.tren.edges.length,km_fisicos_unicos:Math.round(res.tren.metros/1000),lineas_urbanas:res.tren.lines},
    fuentes:{red:dataset.meta,clasificacion:"preparar_clasificacion_red.py (Manual de ferrocarriles)",nota:"Las líneas urbanas y de Cercanías se citan por ID; su geometría es la del catálogo transit-catalog.json."}},features};
}
$("#export").onclick=()=>{
  if(!ready||!dataset){$("#action-message").textContent="El visor está cargando. Descarga los datos cuando se dibuje el mapa.";return;}
  const out=logicalExport();
  const blob=new Blob([JSON.stringify(out)],{type:"application/geo+json"});
  AtlasExport.deliver([{blob,name:"atlas-ferroviario-consulta.geojson"}]);
  $("#action-message").textContent=number.format(out.metadata.vias.tramos)+" tramos de Vías y "+number.format(out.metadata.tren.tramos_fisicos_unicos)+" tramos de Tren exportados con su consulta.";
};
function exportSnapshot(){
  const view=currentView(),result=AtlasCapas.result(),st=AtlasCapas.getCanonical(),E=AtlasEstado;
  const names={familia:'Familias',marca:'Marcas',nucleo:'Núcleos',red:'Redes',turismo:'Turísticos'};
  const restrictions=['tren','vias'].filter(k=>st[k].on).flatMap(k=>Object.entries(st[k].groups).filter(([,g])=>g.mode==='sel').map(([key,g])=>{
    const def=k==='vias'?E.GRUPOS_VIAS[key]:{name:names[key],items:key==='familia'?E.TREN.familias:key==='marca'?E.TREN.marca:[]};
    return (k==='tren'?'Tren':'Vías')+' · '+(def?.name||key)+': '+(g.values.map(v=>def?.items?.find(i=>i.id===v)?.name||v).join(', ')||'ninguno');
  }));
  const theme=['tren','vias'].filter(k=>st[k].on).map(k=>k==='tren'?'Tren':'Vías').join(' y ')||'Mapa';
  const legend=[...AtlasCapas.legendItems().filter(i=>i.group!=='urban'),...AtlasCapas.transitLegend().map(i=>({...i,name:'Tren · '+i.name})),...(AtlasDemography?.legendItems()||[]),...(window.AtlasCross?.legendItems()||[]),...(AtlasInfrastructure?.legendItems()||[])];
  if(st.vias.on){
    const features=AtlasCapas.filteredFeatures(),has=key=>value=>features.some(f=>f.properties[key]===value);
    const own=st.color==='estado';   // al colorear por estado ya salen arriba, con su color
    if(!own&&has('f_s')('construction'))legend.push({name:'En obras (color de su corredor)',color:'#586278',dash:true});
    if(!own&&has('f_s')('project'))legend.push({name:'En proyecto (color de su corredor)',color:'#586278',pattern:'project'});
    if(AtlasCapas.width?.()!=='traffic'&&has('f_v')('2'))legend.push({name:'Vía doble · trazo grueso',color:'#586278',thick:true});
  }
  if(st.tren.on)legend.push({name:'Parada comercial',color:'#586278',point:true});
  for(const [on,name,color]of [[$('[data-layer="stations"]').checked,'Estación de tren','#1d2638'],[$('#ports-toggle')?.checked,'Puerto de interés general','#0b4f6c'],[$('#airports-toggle')?.checked,'Aeropuerto de interés general','#3d3a8c']])if(on)legend.push({name,color,point:true});
  if(AtlasCapas.width?.()==='traffic')legend.push({name:'Grosor proporcional a trenes por día laborable',color:'#586278',thick:true});
  if($('#population-toggle')?.checked)for(const value of CFG.population.samples)legend.push({name:'Población · '+number.format(value)+' habitantes',color:'#99768f',bubble:true,radius:CFG.radius(value,map.getZoom())});
  return {view,terrain:terrainEnabled,legend:[...new Map(legend.map(i=>[i.name+'|'+i.color+'|'+!!i.dash,i])).values()],query:'Consulta completa: '+theme+(restrictions.length?' · '+restrictions.join(' · '):' · sin filtros'),
    subtitle:new Date().toLocaleDateString('es-ES')+' · '+(map.getPitch()>.01?'3D':'Plano')+' · '+(basemapController.design().name||basemapController.state()),
    metrics:[
      result.vias.on
        &&'Vías: '+number.format(result.vias.tramos)+' tramos · '+number.format(Math.round(result.vias.metros/1000))
          +' km de ejes únicos (no es longitud oficial)',
      result.tren.on
        &&'Tren: '+number.format(result.tren.relations)+' relaciones o líneas'
          +(result.tren.metros>0?' · '+number.format(Math.round(result.tren.metros/1000))+' km del trazado IGN disponible'
            :result.tren.relations?' · longitud no calculada para estas líneas'
            :''),
      window.AtlasCross?.summary()].filter(Boolean).join(' · '),
    warnings:[terrainWarning&&'Relieve incompleto: se exporta la representación visible.',failedMapSources.size&&'Hay capas incompletas: se exporta la representación visible.'].filter(Boolean)};
}
$("#export-map").onclick=()=>{
  if(!ready||!dataset){$("#action-message").textContent="El visor está cargando. Descarga el mapa cuando termine de dibujarse.";return;}
  quitarPrevia();
  return AtlasExport.run({map,dataset,snapshot:exportSnapshot,
    ready:()=>AtlasCapas.bandsReady()&&Object.values(AtlasCapas.result().loads).every(s=>s!=='loading')&&AtlasDemography.ready()&&(window.AtlasCross?.ready()??true)&&AtlasInfrastructure.ready()&&AtlasPopulation.ready()});
};
$("#export-cancel").onclick=()=>AtlasExport.cancel();

for(const checkbox of document.querySelectorAll("[data-layer]")) {
  checkbox.onchange=()=>{
    if(!ready)return;
    const ids=checkbox.dataset.layer==="stations"?["stations","station-badges","station-labels"]:checkbox.dataset.layer==="rail"?["rail","rail-hit","rail-double","rail-electric"]:[checkbox.dataset.layer];
    for(const id of ids)if(map.getLayer(id))map.setLayoutProperty(id,"visibility",checkbox.checked?"visible":"none");
    if(checkbox.dataset.layer==="rail"){const state=window.AtlasCapas.getCanonical();window.AtlasCapas.setState(window.AtlasEstado.setLayer(state,"vias",checkbox.checked));}
    if(checkbox.dataset.layer==="topography"&&checkbox.checked)basemapController?.set("topographic");
    basemapController?.sync();
    applyFilters();
  };
}

/* ── carga ── */
const loadStarted=performance.now();
// La red de datos.json en formato compacto (red.js). index.html adelanta la descarga con un preload de esta misma dirección.
const dataPromise=fetch("red.json").then(r=>{if(!r.ok)throw new Error("No se ha podido cargar red.json ("+r.status+")");return r.json();}).then(AtlasRed.decode);
// Ancho completado (Adif, IGN mixto, red métrica, topología). Si falta, el visor sigue con el ancho del IGN.
const gaugePromise=optional("capas/ancho.json","anchos completados (se ve solo lo que publica el IGN)");
const GAUGE_SOURCE={adif:"según Adif",ign:"IGN (mixto)",net:"inferido: red métrica",topo:"inferido por la red",none:""};
function applyGauge(features,gauge){
  if(!gauge?.groups)return;
  const fix=new Map();
  for(const [key,ids] of Object.entries(gauge.groups)){const [value,src]=key.split("|");if(value==="unknown")continue;for(const id of ids)fix.set("FFCC_TR"+id,[value,src]);}
  for(const f of features){const x=fix.get(f.properties.id);if(x){f.properties.gauge_fix=x[0];f.properties.gauge_src=x[1];}}
}
// Sin este archivo el visor funciona igual, sin los atributos de línea de Adif, y avisa (optional).
const adifPromise=optional("capas/lineas-adif.json","datos de la línea de Adif");
// Eje de Adif de cada tramo (filtro «Eje de Adif» de Vías): se descarga a la vez que la red y se asigna antes de crear la fuente,
// para no reconstruir la capa de vías después (60.000 tramos tardan varios segundos en volver a teselarse).
const ejesPromise=optional("capas/ejes.json","ejes de Adif");
// Velocidad máxima por tramo («Colorear por» y filtro de Vías): mismo motivo que los ejes para tenerla antes de crear la fuente.
const velocidadesPromise=optional("capas/velocidades.json","velocidad máxima");
// Electrificación en la que RINF y OpenStreetMap contradicen o completan al IGN. Sin el archivo, se muestra la del IGN.
const electricPromise=optional("capas/electrificacion.json","electrificación corregida (se ve la del IGN)");
/* Vista previa (previa.json): un dibujo aproximado de las vías mientras llega y se prepara la red. No se puede pulsar, no
   entra en filtros, recuentos ni exportación, y se quita en cuanto la red está dibujada. Solo con la consulta inicial: con
   filtros, otro color o el 3D en el enlace enseñaría algo distinto de lo pedido. Si el fichero falta, no pasa nada. */
const consultaInicial=state=>JSON.stringify(AtlasEstado.serialize(state))===JSON.stringify(AtlasEstado.serialize(AtlasEstado.initial()));
const previaPromise=map&&!pendingHash.m&&consultaInicial(AtlasEstado.migrate(pendingHash).state)?fetch("previa.json").then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null);
let previaFuera=!map;
function quitarPrevia(){
  previaFuera=true;if(!map)return;
  if(map.getLayer("previa"))map.removeLayer("previa");if(map.getSource("previa"))map.removeSource("previa");
}
if(map)map.on("load",async()=>{
  const data=await previaPromise;if(!data||previaFuera||map.getSource("rail"))return;
  map.addSource("previa",{type:"geojson",data,attribution:'Obra derivada IGR-RT · IGN/SCNE · CC BY 4.0'});
  // Más cerca, la simplificación se notaría: desde el zoom 9 no se dibuja.
  map.addLayer({id:"previa",type:"line",source:"previa",maxzoom:9,layout:{"line-join":"round","line-cap":"round"},paint:{
    "line-color":["match",["get","tipo"],...CFG.viasColor.prestaciones.items.flatMap(i=>[i.id,i.color]),"#A0A7B2"],"line-width":["interpolate",["linear"],["zoom"],5,1,9,2],"line-opacity":.9}});
});
// Estaciones que el catálogo de Renfe sitúa en otra provincia o país, o lejos de su sitio. Sin el archivo, se muestra lo que publica Renfe.
const placesPromise=optional("capas/correcciones-estaciones.json","ubicaciones corregidas de estaciones (se ven las de Renfe)");
// Trazados del IGN sin abrir: hacen falta antes de preparar los tramos. Sin el archivo, se ven como antes.
const obrasPromise=optional("capas/en-obras.json","trazados sin abrir (salen como vía existente)");
function applyPlaces(features,fixes){for(const f of features){const x=fixes?.estaciones?.[f.properties.CODIGO];if(x){const {motivo,coordenadas,...values}=x;Object.assign(f.properties,values,{place_fix:motivo});if(coordenadas)f.geometry.coordinates=coordenadas;}}}
let adifLines=null,adifMeta=null,electricMeta=null;
/* Tramos IGN de Adif sin electrificación o ancho: se completan con el valor de su línea cuando es uniforme
   (regla y recuento en tools/visor-atlas-adif.mjs). Se marcan con fill_e / fill_g para decirlo en la ficha. */
function fillFromLine(p,relleno){
  const r=relleno?.[p.id];if(!r)return;
  if("e" in r&&(p.electrified===null||p.electrified===undefined)){p.electrified=r.e===1;p.fill_e=1;}
  if("g" in r&&!(p.nominalgauge>0)){p.nominalgauge=r.g;p.fill_g=1;}
}
/* capas/electrificacion.json (tools/visor/build-electrificacion.mjs): `tramos` cambia el valor y guarda el anterior en
   el_ign; `discrepan` solo anota lo que declara el RINF, para decirlo en la ficha. */
function applyElectric(features,j){
  if(!j||j.red!==features.length)return;
  electricMeta=j.fuentes;AtlasCapas.setElectrificacion(j.cobertura);
  const each=(jumps,fn)=>{let i=0;for(const d of jumps)fn(features[i+=d].properties);};
  for(const v of ["yes","no"]){
    each(j.tramos[v],p=>{p.el_ign=p.fill_e?null:p.electrified??null;p.electrified=v==="yes";p.el_src="rinf";delete p.fill_e;});
    each(j.discrepan[v],p=>{p.el_rinf=v;});
  }
}
if(map)map.on("load",async()=>{
  try {
    dataset=await dataPromise;
    applyGauge(dataset.rail.features,await gaugePromise);
    applyPlaces(dataset.stations.features,await placesPromise);
    const adif=await adifPromise;adifLines=adif?.lineas||null;adifMeta=adif?.meta||null;
    AtlasCapas.setEjes(await sameNetwork(ejesPromise));
    AtlasCapas.setVelocidades(await sameNetwork(velocidadesPromise),dataset.rail.features.length);
    AtlasCapas.setObras(await sameNetwork(obrasPromise),dataset.rail.features.length);
    // Toda España: ningún tramo ni estación se descarta por estar fuera de la península (v3, MAP 09).
    dataset.rail.features.forEach(f=>fillFromLine(f.properties,adif?.relleno));
    applyElectric(dataset.rail.features,await sameNetwork(electricPromise));
    dataset.rail.features.forEach((f,i)=>{AtlasFilters.prepare(f);AtlasCapas.prepareSegment(f,i);});
    map.addSource("land",{type:"geojson",data:dataset.boundary});
    map.addLayer({id:"land",type:"fill",source:"land",paint:{"fill-color":"#f5f7fa"}});
    map.addSource("topography",{type:"raster",tileSize:256,
      tiles:["https://www.ign.es/wms-inspire/mapa-raster?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=mtn_rasterizado&STYLES=&FORMAT=image/png&TRANSPARENT=TRUE&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256"],
      bounds:[-18.6,27,4.7,44.3],attribution:'© <a href="https://www.ign.es/">IGN</a> · CC BY 4.0'});
    map.addLayer({id:"topography",type:"raster",source:"topography",layout:{visibility:"none"},paint:{"raster-saturation":0,"raster-opacity":1}});
    // Portugal y Francia quedan como contexto en el color del mar, con menor protagonismo.
    const rings=dataset.boundary.type==="Polygon"?[dataset.boundary.coordinates]:dataset.boundary.coordinates;
    map.addSource("outside",{type:"geojson",data:{type:"Feature",properties:{},geometry:{type:"Polygon",coordinates:[[[-180,-85],[180,-85],[180,85],[-180,85],[-180,-85]],...rings.map(poly=>poly[0])]}}});
    map.addLayer({id:"outside",type:"fill",source:"outside",paint:{"fill-color":"#FBFBFB"}});
    map.addSource("regions",{type:"geojson",data:dataset.regions,attribution:'Límites © EuroGeographics · Eurostat/GISCO 2021'});
    map.addLayer({id:"region-lines",type:"line",source:"regions",paint:{"line-color":"#b9c5d6","line-width":.7,"line-dasharray":[3,3]}});
    // Sin el manifiesto del IGN no hay relieve: se dice y se apagan sus botones. No se pide a un servidor ajeno.
    const relief=Boolean(window.IGN_TERRAIN_MANIFEST?.tiles?.length);
    if(!relief){
      missing.add("relieve del IGN (sin sombreado ni vista 3D)");
      for(const b of [$("#mode"),$("#explorer")])if(b)b.disabled=true;
      $("#terrain-controls").textContent="No se ha podido cargar el relieve del IGN. El mapa plano sigue disponible.";
    }
    map.addSource("rail",
      {type:"geojson",data:dataset.rail,tolerance:.2,
        attribution:'Obra derivada IGR-RT · IGN/SCNE · CC BY 4.0 · '
          +'Catálogo de líneas y parte del ancho: © Administrador de infraestructuras ferroviarias · '
          +'Atributos de línea: Adif vía <a href="https://atlas.eltercioviejo.com/ficha/ferrocarril/">Atlas Estratégico de España</a> · CC BY 4.0 · '
          +'Velocidad máxima y parte de la electrificación: <a href="https://rinf.era.europa.eu/">RINF (ERA)</a> y © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
    const baseRailColor=["case",["boolean",["feature-state","selected"],false],"#101e36",
      ["match",AtlasFilters.expression("gauge"),...Object.entries(AtlasCartography.styles).flatMap(([key,value])=>[key,value.color]),"#76542C"]];
    // Jerarquía de la red: contorno claro (separa la vía del relieve, la ortofoto y los rellenos),
    // halo de estado (puntero y selección) y trazo. El ancho y el color los fija el tema (capas.js).
    map.addLayer({id:"rail-casing",type:"line",source:"rail",filter:["all"],minzoom:6,layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":"#fbfbfb","line-width":["interpolate",["linear"],["zoom"],6,1.8,9,3.4,12,5.6,16,8],"line-opacity":["interpolate",["linear"],["zoom"],6,0,8,.8]}});
    map.addLayer({id:"rail-state",type:"line",source:"rail",filter:["all"],layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":["case",["boolean",["feature-state","selected"],false],"#101e36","#273a5f"],
      "line-width":["interpolate",["linear"],["zoom"],5,6,12,11,16,15],"line-blur":1.5,
      "line-opacity":["case",["boolean",["feature-state","selected"],false],.3,["boolean",["feature-state","hover"],false],.22,0]}});
    map.addLayer({id:"rail",type:"line",source:"rail",filter:["all"],layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],5,.9,8,1.5,12,2.8,16,4],"line-opacity":.95}});
    // Simbología por escala (el color lo fija el tema en capas.js · applyRailStyle):
    // desde z10 la vía doble son dos trazos paralelos (line-gap-width) y desde z11 la electrificada lleva marcas
    // transversales (guiones muy cortos sobre un trazo ancho), como los postes de la catenaria.
    const DOUBLE_TRACK=["in",["get","filter_tracks"],["literal",["2","4"]]];
    map.addLayer({id:"rail-double",type:"line",source:"rail",minzoom:10,filter:["all",["all"],DOUBLE_TRACK],layout:{"line-join":"round"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],10,.9,13,1.2,16,1.8],"line-gap-width":["interpolate",["linear"],["zoom"],10,1.4,13,2.6,16,4.5],"line-opacity":.95}});
    map.addLayer({id:"rail-electric",type:"line",source:"rail",minzoom:11,filter:["all",["all"],["==",["get","filter_electric"],"yes"]],layout:{visibility:"none"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],11,5.5,14,8,16,11],"line-dasharray":[.16,4.5],"line-opacity":["interpolate",["linear"],["zoom"],11,0,11.6,.85]}});
    // Ancho desconocido: guiones claros sobre el trazo gris (capa aparte: se superpone al trazo, no lo sustituye).
    map.addLayer({id:"rail-unknown",type:"line",source:"rail",minzoom:7,filter:["all",["all"],UNKNOWN_GAUGE],layout:{visibility:"none"},paint:{
      "line-color":"#fbfbfb","line-width":["interpolate",["linear"],["zoom"],7,.7,12,1.4,16,2],"line-dasharray":[1.2,1.8]}});
    // La vista previa, encima del fondo recién añadido y debajo de las vías, hasta que estas se dibujen.
    if(map.getLayer("previa"))map.moveLayer("previa","rail-casing");else quitarPrevia();
    const railDibujada=()=>{if(!previaFuera&&!map.isSourceLoaded("rail"))return;quitarPrevia();map.off("sourcedata",railDibujada);map.off("idle",railDibujada);};
    map.on("sourcedata",railDibujada);map.on("idle",railDibujada);
    map.addLayer({id:"rail-hit",type:"line",source:"rail",filter:["all"],paint:{"line-color":"#273a5f","line-width":10,"line-opacity":0}});
    const placeFeatures=[
      ...regions.filter(([name])=>!["Islas Baleares","Canarias"].includes(name)).map(([name,lat,lng])=>({type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]},properties:{name,kind:"region",rank:6}})),
      ...cities.map(([name,lat,lng,rank])=>({type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]},properties:{name,kind:"city",rank}}))
    ];
    map.addSource("places",{type:"geojson",data:{type:"FeatureCollection",features:placeFeatures}});
    map.addLayer({id:"region-labels",type:"symbol",source:"places",filter:["==",["get","kind"],"region"],minzoom:5,maxzoom:9,
      layout:{"text-field":["upcase",["get","name"]],"text-font":["Noto Sans Regular"],"text-size":11,"text-letter-spacing":.1,"text-padding":12},
      paint:{"text-color":"#6e809a","text-halo-color":"#f5f7fa","text-halo-width":2}});
    map.addLayer({id:"city-labels",type:"symbol",source:"places",filter:["==",["get","kind"],"city"],
      layout:{"text-field":["get","name"],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],5,12,10,14],
        "symbol-sort-key":["get","rank"],"text-variable-anchor":["top","bottom","left","right"],"text-radial-offset":.5,"text-padding":5},
      paint:{"text-color":"#1d2638","text-halo-color":"#fbfbfb","text-halo-width":2}});
    for(const f of dataset.stations.features)f.properties.label=stationLabel(f.properties.DESCRIPCION);
    map.addSource("stations",{type:"geojson",data:dataset.stations,attribution:'Origen de los datos: Renfe Operadora · CC BY 4.0'});
    // Jerarquía de estaciones por trenes en día laborable (capas/estaciones-oferta.json): a escala regional
    // solo las relevantes; al acercarse, todas. Sin dato de oferta, la estación cuenta como poco servida.
    const trains=["coalesce",["get","trains"],0];
    map.addLayer({id:"stations",type:"circle",source:"stations",minzoom:7,filter:[">=",trains,["step",["zoom"],120,8,40,9,8,10,0]],paint:{
      "circle-radius":["interpolate",["linear"],["zoom"],7,2.5,10,4,14,5],"circle-color":"#fbfbfb","circle-stroke-color":"#273a5f","circle-stroke-width":["interpolate",["linear"],["zoom"],7,1.1,10,1.4],
      // Desde el zoom 10 el punto cede el sitio al símbolo de estación y queda invisible como zona de clic.
      "circle-opacity":1,"circle-stroke-opacity":1,
      "circle-pitch-alignment":"viewport","circle-pitch-scale":"viewport"}});
    const badge=document.createElement('canvas');
    badge.width=badge.height=32;
    const badgeContext=badge.getContext('2d');
    badgeContext.fillStyle='#fbfbfb';
    badgeContext.strokeStyle='#b9c5d6';
    badgeContext.lineWidth=1;
    badgeContext.beginPath();
    badgeContext.roundRect(1,1,30,30,5);
    badgeContext.fill();
    badgeContext.stroke();
    map.addImage('station-badge',badgeContext.getImageData(0,0,32,32),
      {stretchX:[[8,24]],stretchY:[[8,24]],content:[5,5,27,27],pixelRatio:2});
    // Rótulos (los filtros con zoom se evalúan en niveles enteros): desde z8 las estaciones con más trenes; las demás entran al acercarse y ceden el sitio
    // por prioridad (symbol-sort-key) en vez de solaparse.
    map.addLayer({id:"station-labels",type:"symbol",source:"stations",minzoom:8,filter:[">=",trains,["step",["zoom"],150,10,40,11,0]],layout:{
      "icon-image":"station-badge","icon-text-fit":"both","icon-text-fit-padding":[3,6,3,6],"text-field":["coalesce",["get","label"],["get","DESCRIPCION"]],"text-font":["Noto Sans Regular"],
      "text-size":["interpolate",["linear"],["zoom"],8,11,12,12.5],"symbol-sort-key":["-",0,trains],"text-max-width":9,
      "text-variable-anchor":["top","bottom","left","right"],"text-radial-offset":["interpolate",["linear"],["zoom"],8,.8,10,1.35],"text-padding":6},
      paint:{"text-color":"#1d2638","text-halo-color":"#fbfbfb","text-halo-width":1.5}});
    map.addSource("station-selected",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
    map.addLayer({id:"station-selected",type:"circle",source:"station-selected",paint:{"circle-radius":["interpolate",["linear"],["zoom"],6,5,10,7,14,8],"circle-color":"rgba(0,0,0,0)",
      "circle-stroke-color":"#101e36","circle-stroke-width":2.5,"circle-pitch-alignment":"viewport"}});
    // Prioridad de selección: paradas del tema > estaciones > líneas del tema > tramo IGN > población.
    const themeHit = point => { const layers=[...AtlasCapas.hitLayers(),"theme-hit","urban-stations"].filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,"visibility")!=="none");
      const box=[[point.x-6,point.y-6],[point.x+6,point.y+6]]; return layers.length && map.queryRenderedFeatures(box,{layers}).length; };
    map.on("click","stations",e=>{ if(window.AtlasCross?.state()?.on||window.AtlasInfrastructure?.hit(e.point)||window.AtlasTransport?.hit(e.point))return; if(map.getLayer("cx-stops")&&map.queryRenderedFeatures(e.point,{layers:["cx-stops"]}).length)return; stationInfo(e.features[0]); });
    // Estaciones con trenes que no están en el catálogo de Renfe (sobre todo Cercanías de ancho ibérico: Sol,
    // Majadahonda, Hernani…): se añaden con las coordenadas de los GTFS (capas/estaciones-oferta.json) para que tengan ficha.
    window.AtlasOffer?.loadStations().then(({F,byCode})=>{
      for(const f of dataset.stations.features){const ficha=byCode.get(String(f.properties.CODIGO));if(ficha)f.properties.trains=ficha[1];}
      const known=new Set(dataset.stations.features.map(f=>String(f.properties.CODIGO))),served=new Set(F.fichas.map(f=>f[0]));
      const extra=F.estaciones.filter(([code,,lon,lat],i)=>served.has(i)&&lon!==null&&!known.has(String(code)))
        .map(([code,name,lon,lat])=>({type:"Feature",geometry:{type:"Point",coordinates:[lon,lat]},properties:{CODIGO:code,DESCRIPCION:name,label:stationLabel(name),gtfs:1,trains:byCode.get(String(code))?.[1]}}));
      if(!extra.length){map.getSource("stations")?.setData(dataset.stations);return;}
      dataset.stations.features.push(...extra);map.getSource("stations")?.setData(dataset.stations);
    }).catch(e=>console.warn(e));
    map.on("click","rail-hit",e=>{
      if(window.AtlasCross?.state()?.on)return;
      if(window.AtlasInfrastructure?.hit(e.point)||window.AtlasTransport?.hit(e.point)||themeHit(e.point) || map.queryRenderedFeatures(e.point,{layers:["stations"]}).length)return;
      // Con Población activa, el círculo tiene prioridad sobre el tramo IGN de fondo.
      if(map.getLayer("population-circles")&&map.getLayoutProperty("population-circles","visibility")!=="none"&&map.queryRenderedFeatures(e.point,{layers:["population-circles"]}).length)return;
      sectionInfo(e.features[0], e.lngLat);
    });
    let hoverId=null;
    const setHover=id=>{if(hoverId===id)return;if(hoverId!==null)map.setFeatureState({source:"rail",id:hoverId},{hover:false});hoverId=id;if(id!==null)map.setFeatureState({source:"rail",id},{hover:true});};
    map.on("mousemove","rail-hit",e=>setHover(e.features[0]?.id??null));
    map.on("mouseleave","rail-hit",()=>setHover(null));
    for(const id of ["rail-hit","stations"]){
      map.on("mouseenter",id,()=>map.getCanvas().style.cursor="pointer");
      map.on("mouseleave",id,()=>map.getCanvas().style.cursor="");
    }
    basemapController=window.AtlasBasemap.create(map,
      {select:$("#basemap-select"),note:$("#basemap-note"),retry:$("#basemap-fallback"),
        onChange:()=>{
          for(const id of failedMapSources)if(basemapController.ignores(id))failedMapSources.delete(id);
          window.AtlasCapas?.applyVias?.();
          updateMapStatus();
          terrainController?.setDesign?.(basemapController.design());
          renderLegend();
          writeHash();
        }});
    // Botón de estilos justo debajo del zoom (mismo rincón, añadido después).
    map.addControl(window.AtlasBasemap.control(basemapController),"top-right");
    ready=true;
    AtlasThemes.init({map,dataset,showInfo,onChange:()=>{renderLegend();writeHash();},onLegend:()=>renderLegend()});
    AtlasCapas.init({map,dataset,showInfo,legacy:AtlasThemes,onChange:()=>applyFilters()});
    $("#urban-stops-toggle")?.addEventListener("change",e=>{for(const id of ["urban-stations","urban-station-labels"])if(map.getLayer(id))map.setLayoutProperty(id,"visibility",e.target.checked?"visible":"none");writeHash();});
    window.AtlasDemography?.init({map,showInfo,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasCross?.init({map,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasInfrastructure?.init({map,showInfo,onChange:()=>{if(!window.AtlasInfrastructure?.state()?.roads){failedMapSources.delete("infrastructure-roads");updateMapStatus();}renderLegend();writeHash();}});
    AtlasPopulation.init({map,showInfo,onChange:()=>{renderLegend();writeHash();}});
    AtlasTransport.init({map,dataset,showInfo,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasRoute?.init({map,dataset,showInfo,onChange:writeHash,openStation:stationInfo});
    window.AtlasSeleccion?.init({map,padding,onChange:renderChips});
    applyFilters();
    map.on("moveend",updateStationCount);
    map.on("idle",updateStationCount);
    terrainController=!relief?null:window.AtlasTerrain?.create(map,{container:$("#terrain-controls"),onToggle:enabled=>{
      terrainEnabled=enabled;$("#mode").setAttribute("aria-pressed",String(enabled));$("#flat").setAttribute("aria-pressed",String(!enabled));syncTerrainLegend();writeHash();
    },onChange:writeHash,onSummary:(text,warning)=>{
      terrainSummary=text;terrainWarning=warning;syncTerrainLegend();
      if(ready&&!statusText.dataset.warning)statusText.textContent=baseStatus();
    },padding,getSelection:()=>dataset.rail.features.find(f=>f.id===selectedId),getFeatures:()=>filtered,getStations:()=>dataset.stations.features,
      // El explorador 3D reutiliza el estilo del mapa: red filtrada con los colores del tema, trazados del tema y selección.
      // Mismo resultado lógico que el 2D: tramos de Vías filtrados con el color elegido y rutas de Tren encima.
      getNetwork:async()=>{const style=window.AtlasCapas?.scene3d?.()||{},overlay=await window.AtlasCapas?.overlay3d?.().catch(()=>[]);const selected=dataset.rail.features.filter(f=>f.id===selectedId);
        return {base:filtered.filter(f=>!f.properties.hermes),baseColor:style.baseColor,overlay:overlay||[],overlayColor:f=>f.properties.color,selected,state:window.AtlasCapas?.getState?.()};},
      getFocus:()=>selectedStation?{station:selectedStation.properties.CODIGO}:null,
      getBasemap:()=>basemapController?.state(),getDesign:()=>basemapController.design()});
    stationLabels=window.AtlasStationLabels.create(map,{open:feature=>{markStation(feature);if(feature.properties.urbanSid)AtlasThemes.stationInfo(feature.properties.urbanSid);else if(feature.properties.sid)AtlasCapas.stationInfo(feature.properties.sid);else stationInfo(feature);}});
    $("#territory-reset").onclick=async()=>{basemapController.resetContext();await basemapController.set('terracotta');if(terrainController)terrainController.resetAll();writeHash();};
    map.on("moveend",writeHash);
    // El aviso de carga sigue hasta que la capa de vías está teselada: en equipos lentos tarda varios segundos más que los
    // datos, y sin aviso el mapa parece vacío y los filtros, sin efecto. Tope de 90 s por si la fuente no informa.
    const hideLoading=()=>{if(loading.hidden)return;loading.hidden=true;map.off("sourcedata",finishLoading);map.off("idle",finishLoading);const attrib=document.querySelector(".maplibregl-ctrl-attrib");attrib?.classList.remove("maplibregl-compact-show");attrib?.removeAttribute("open");};
    const finishLoading=()=>{if(loading.hidden)return;if(map.getSource("rail")&&!map.isSourceLoaded("rail")){loading.textContent="Dibujando las vías…";return;}hideLoading();};
    map.on("sourcedata",finishLoading);map.on("idle",finishLoading);setTimeout(hideLoading,90000);
    updateMapStatus();window.AtlasCapas?.loadCuts?.().catch(()=>updateMapStatus());
    // Restaurar el enlace: v2 con espacios de nombres; v1 (tema, k, st, d y filtros IGN) se migra de forma controlada.
    const hash=pendingHash;pendingHash=null;
    const initialCamera=window.AtlasViewState.camera(hash.c);
    if(initialCamera){map.stop();map.jumpTo({...initialCamera,pitch:0});}
    await AtlasCapas.restore(hash);
    if(hash.p)await AtlasPopulation.restore(hash.p);
    if(hash.tp)await AtlasTransport.restore(hash.tp);
    // Demografía: «dem» en v2; en v1 solo si «d» era su objeto (un «d» de texto era el color de las vías).
    const dem=hash.dem??(hash.d&&typeof hash.d==="object"?hash.d:undefined);
    if(dem)await window.AtlasDemography?.restore(dem);
    if(hash.cross)await window.AtlasCross?.restore(hash.cross);
    if(hash.ix)await window.AtlasInfrastructure?.restore(hash.ix);
    basemapController.restoreTerritory(hash.td);
    await basemapController.set(hash.b??(hash.l?.topography?'topographic':undefined));
    terrainController?.restoreState(window.AtlasViewState.terrain(hash.tv));
    if(hash.m===1||hash.m===true)setTerrain(true);
    if(hash.r)await window.AtlasRoute?.restore(hash.r);
    for(const [id,value] of Object.entries(window.AtlasViewState.layers(hash.l))){
      const input=document.querySelector('[data-layer="'+id+'"]');
      if(input){input.checked=value;input.onchange();}
    }
    // La ficha de ruta puede mover la cámara; el encuadre explícito del enlace tiene prioridad.
    const camera=window.AtlasViewState.camera(hash.c);
    if(camera){map.stop();map.jumpTo({...camera,pitch:terrainEnabled?camera.pitch:0});}
    restoringView=false;writeHash();
    document.querySelector("#map").dataset.readyMs=String(Math.round(performance.now()-loadStarted));
    renderLegend();finishLoading();
  } catch(error) {
    quitarPrevia();console.error(error);loading.textContent="Error al preparar el mapa: "+error.message;
  }
});
dataPromise.catch(error=>{quitarPrevia();loading.textContent=error.message+". Recarga la página para reintentarlo.";});
