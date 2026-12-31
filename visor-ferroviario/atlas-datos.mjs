/* Descarga y preparación de los datos, y vista previa de la red. */
import {estado, CFG, consultaInicial} from "./atlas-estado.mjs?v=b9f8663f";
import {optional} from "./atlas-mapa.mjs?v=96fce74f";

/* ── carga ── */
export const loadStarted=performance.now();
// La red de datos.json en formato compacto (red.js). index.html adelanta la descarga con un preload de esta misma dirección.
export const dataPromise=fetch("red.json").then(r=>{if(!r.ok)throw new Error("No se ha podido cargar red.json ("+r.status+")");return r.json();}).then(AtlasRed.decode);
// Ancho completado (Adif, IGN mixto, red métrica, topología). Si falta, el visor sigue con el ancho del IGN.
export const gaugePromise=optional("capas/ancho.json","anchos completados (se ve solo lo que publica el IGN)");
export function applyGauge(features,gauge){
  if(!gauge?.groups)return;
  const fix=new Map();
  for(const [key,ids] of Object.entries(gauge.groups)){const [value,src]=key.split("|");if(value==="unknown")continue;for(const id of ids)fix.set("FFCC_TR"+id,[value,src]);}
  for(const f of features){const x=fix.get(f.properties.id);if(x){f.properties.gauge_fix=x[0];f.properties.gauge_src=x[1];}}
}
// Sin este archivo el visor funciona igual, sin los atributos de línea de Adif, y avisa (optional).
export const adifPromise=optional("capas/lineas-adif.json","datos de la línea de Adif");
// Eje de Adif de cada tramo (filtro «Eje de Adif» de Vías): se descarga a la vez que la red y se asigna antes de crear la fuente,
// para no reconstruir la capa de vías después (60.000 tramos tardan varios segundos en volver a teselarse).
export const ejesPromise=optional("capas/ejes.json","ejes de Adif");
// Velocidad máxima por tramo («Colorear por» y filtro de Vías): mismo motivo que los ejes para tenerla antes de crear la fuente.
export const velocidadesPromise=optional("capas/velocidades.json","velocidad máxima");
// Electrificación en la que RINF y OpenStreetMap contradicen o completan al IGN. Sin el archivo, se muestra la del IGN.
export const electricPromise=optional("capas/electrificacion.json","electrificación corregida (se ve la del IGN)");
const previaPromise=estado.map&&!estado.pendingHash.m&&consultaInicial(AtlasEstado.migrate(estado.pendingHash).state)?fetch("previa.json").then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null);
estado.previaFuera=!estado.map;
if(estado.map)estado.map.on("load",async()=>{
  const data=await previaPromise;if(!data||estado.previaFuera||estado.map.getSource("rail"))return;
  estado.map.addSource("previa",{type:"geojson",data,attribution:'Obra derivada IGR-RT · IGN/SCNE · CC BY 4.0'});
  // Más cerca, la simplificación se notaría: desde el zoom 9 no se dibuja.
  estado.map.addLayer({id:"previa",type:"line",source:"previa",maxzoom:9,layout:{"line-join":"round","line-cap":"round"},paint:{
    "line-color":["match",["get","tipo"],...CFG.viasColor.prestaciones.items.flatMap(i=>[i.id,i.color]),"#A0A7B2"],"line-width":["interpolate",["linear"],["zoom"],5,1,9,2],"line-opacity":.9}});
});
// Estaciones que el catálogo de Renfe sitúa en otra provincia o país, o lejos de su sitio. Sin el archivo, se muestra lo que publica Renfe.
export const placesPromise=optional("capas/correcciones-estaciones.json","ubicaciones corregidas de estaciones (se ven las de Renfe)");
// Trazados del IGN sin abrir: hacen falta antes de preparar los tramos. Sin el archivo, se ven como antes.
export const obrasPromise=optional("capas/en-obras.json","trazados sin abrir (salen como vía existente)");
export function applyPlaces(features,fixes){for(const f of features){const x=fixes?.estaciones?.[f.properties.CODIGO];if(x){const {motivo,coordenadas,...values}=x;Object.assign(f.properties,values,{place_fix:motivo});if(coordenadas)f.geometry.coordinates=coordenadas;}}}
/* Tramos IGN de Adif sin electrificación o ancho: se completan con el valor de su línea cuando es uniforme
   (regla y recuento en tools/visor-atlas-adif.mjs). Se marcan con fill_e / fill_g para decirlo en la ficha. */
export function fillFromLine(p,relleno){
  const r=relleno?.[p.id];if(!r)return;
  if("e" in r&&(p.electrified===null||p.electrified===undefined)){p.electrified=r.e===1;p.fill_e=1;}
  if("g" in r&&!(p.nominalgauge>0)){p.nominalgauge=r.g;p.fill_g=1;}
}
/* capas/electrificacion.json (tools/visor/build-electrificacion.mjs): `tramos` cambia el valor y guarda el anterior en
   el_ign; `discrepan` solo anota lo que declara el RINF, para decirlo en la ficha. */
export function applyElectric(features,j){
  if(!j||j.red!==features.length)return;
  estado.electricMeta=j.fuentes;AtlasCapas.setElectrificacion(j.cobertura);
  const each=(jumps,fn)=>{let i=0;for(const d of jumps)fn(features[i+=d].properties);};
  for(const v of ["yes","no"]){
    each(j.tramos[v],p=>{p.el_ign=p.fill_e?null:p.electrified??null;p.electrified=v==="yes";p.el_src="rinf";delete p.fill_e;});
    each(j.discrepan[v],p=>{p.el_rinf=v;});
  }
}
