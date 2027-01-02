/* Creación del mapa, avisos de lo que no ha cargado y mandos de cámara. */
import {estado, $, bounds, CFG, failedMapSources, loading, motion, number, padding, setTerrain, statusText} from "./atlas-estado.mjs?v=bfe2bb6f";

try {
  estado.map = new maplibregl.Map({
    container:"map", bounds, fitBoundsOptions:{padding:padding()},
    maxBounds:CFG.maxBounds, minZoom:3, maxZoom:17, attributionControl:false,
    style:{version:8,glyphs:"fonts/{fontstack}/{range}.pbf",sources:{},
      layers:[{id:"background",type:"background",paint:{"background-color":window.AtlasNight?.wanted(estado.pendingHash?.b)?"#14181d":"#FBFBFB"}}]}
  });
} catch(error) {
  loading.textContent = "El navegador no ha podido iniciar WebGL. Abre este atlas en Chrome, Edge o Firefox con aceleración gráfica.";
  console.error(error);
}
if(estado.map) {
  // MapLibre ignora el primer aviso de tamaño: si la cabecera cambia la altura entre la creación del mapa y ese aviso (carga
  // muy rápida, sobre todo en móvil), el lienzo se quedaría con la anterior. Los siguientes ya los atiende él.
  new ResizeObserver((_,observer)=>{observer.disconnect();estado.map.resize();}).observe(estado.map.getContainer());
  estado.map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),"top-right");
  estado.map.addControl(new maplibregl.ScaleControl({unit:"metric"}),"bottom-left");
  estado.map.addControl(new maplibregl.AttributionControl({compact:true}),"bottom-right");
  estado.map.getCanvas().addEventListener("webglcontextlost",()=>{failedMapSources.add("webgl");updateMapStatus();statusText.textContent="Se ha interrumpido el renderizado del mapa. Esperando recuperación gráfica…";});
  estado.map.getCanvas().addEventListener("webglcontextrestored",()=>{failedMapSources.delete("webgl");updateMapStatus();});
  const coordinate = new Intl.NumberFormat("es-ES",{minimumFractionDigits:4,maximumFractionDigits:4});
  estado.map.on("mousemove",event=>{
    const {lat,lng}=event.lngLat;
    $("#coordinates").textContent=coordinate.format(Math.abs(lat))+"° "+(lat>=0?"N":"S")+" · "+coordinate.format(Math.abs(lng))+"° "+(lng>=0?"E":"O");
  });
  // El controlador del terreno comunica sus fallos en el panel de relieve.
  estado.map.on("error",event=>{
    const message=String(event.error?.message||"");
    if(event.error?.name==="AbortError"||/abort/i.test(message))return;
    if(["ign-terrain","ign-shading","terrain"].includes(event.sourceId))return;
    if(estado.basemapController?.ignores(event.sourceId))return;
    console.error(event.error);
    failedMapSources.add(event.sourceId||"unknown");
    updateMapStatus();
  });
  estado.map.on("sourcedata",event=>{
    // Idle also fires after failed requests: only content from the failed source
    // can clear its warning. Metadata or success from another source cannot.
    if(event.sourceDataType!=="content"||!event.isSourceLoaded)return;
    if(failedMapSources.delete(event.sourceId))updateMapStatus();
  });
}
// Archivos de datos que no han llegado: el visor sigue, pero lo dice con lo que cambia. Sin aviso, un trazado sin abrir pasaría por vía existente.
export const missing=new Set();
export const optional=(file,effect)=>Object.assign(fetch(file).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).catch(e=>{console.warn(file,e);missing.add(effect);return null;}),{file,effect});
// Los que señalan tramos por su posición solo valen con la red con la que se hicieron: si no es esta, cuentan como no cargados.
export async function sameNetwork(pending){
  const json=await pending;if(!json)return null;
  try{await AtlasCapas.checkNetwork(json,pending.file,estado.dataset.rail.features);return json;}
  catch(e){console.warn(e.message);missing.add(pending.effect);return null;}
}
const missingData=()=>[...missing,...(window.AtlasCapas?.loadState?.("cuts")==="error"?["cortes de vía (no se avisa de los tramos sin trenes)"]:[])];
export const baseStatus=()=>estado.dataset&&missingData().length?"Datos sin cargar: "+missingData().join("; ")+". Recarga la página.":mapStatus();
const mapStatus=()=>
  failedMapSources.size?"Una capa del mapa no ha podido cargarse. Las demás capas siguen disponibles."
    :estado.terrainWarning?"Relieve incompleto: parte del terreno no ha cargado. La red sigue disponible en Plano."
    :estado.dataset
      ?number.format(estado.dataset.rail.features.length)+" tramos IGN de toda España · "
        +(estado.dataset.meta?.retrieved?"IGN consultado el "+estado.dataset.meta.retrieved.split("-").reverse().join("-"):"")
        +(window.AtlasCapas?.loadState?.("services")==="error"?" · horarios no disponibles: reintenta en Tren":"")
    :"Cargando datos…";

export function updateMapStatus(){
  if(failedMapSources.size||estado.dataset&&missingData().length)statusText.dataset.warning="1";
  else delete statusText.dataset.warning;
  statusText.textContent=baseStatus();
}
$("#mode").onclick=()=>setTerrain(true);
export function toast(text){const t=$("#toast");if(!t)return;t.textContent=text;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.hidden=true;},4200);}
if($("#explorer"))$("#explorer").onclick=()=>{
  if(!estado.ready||!estado.terrainController)return;
  const opened=estado.terrainController.openExplorer({center:estado.map.getCenter().toArray(),station:estado.selectedStation});
  if(opened&&!opened.inside)toast("El explorador 3D cubre seis paisajes de montaña. Se abre el más cercano: "+opened.name+".");
};
$("#flat").onclick=()=>setTerrain(false);
$("#home").onclick=()=>estado.map?.fitBounds(bounds,{padding:padding(),bearing:0,pitch:estado.terrainEnabled?55:0,duration:motion(900)});
// Encuadres de la península, Baleares, Canarias y las rutas a Francia (la cobertura no se limita a la península).
$("#view-jump")?.addEventListener("change",function(){const v=CFG.views[this.value];if(v&&estado.map)estado.map.fitBounds(v.bounds,{padding:padding(),bearing:0,duration:motion(900)});this.value="";});
$("#toggle-panel").onclick=function(){
  const panel=$("#tools");
  panel.hidden=!panel.hidden;
  this.setAttribute("aria-expanded",String(!panel.hidden));
};
if(CFG.compact())$("#toggle-panel").click();
// Móvil: los filtros son una hoja inferior; el mapa reserva su altura y se centra en la parte visible.
// El mapa se crea sin margen (last=0): animarlo a 0 al arrancar descolocaba la vista si a la vez cambiaba de tamaño.
{
  const panel=$("#tools");let last=0;
  const fit=()=>{if(!estado.map)return;const h=CFG.compact()&&!panel.hidden?Math.round(panel.getBoundingClientRect().height):0;
    if(h===last)return;last=h;estado.map.easeTo({padding:{top:0,left:0,right:0,bottom:h},duration:motion(250)});};
  new MutationObserver(fit).observe(panel,{attributes:true,attributeFilter:["hidden"]});
  if(window.ResizeObserver)new ResizeObserver(fit).observe(panel);
}
