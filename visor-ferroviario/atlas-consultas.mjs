/* Consultas guardadas, compartir y exportación. */
import {estado, $, CFG, currentView, failedMapSources, number, persistHash, quitarPrevia, readHash, setTerrain, writeHash} from "./atlas-estado.mjs?v=eb6beb3d";
import {renderLegend} from "./atlas-filtros.mjs?v=e1fd781c";

/* ── consultas y exportación ── */
function renderSaved() {
  const select=$("#saved-query");
  select.replaceChildren(new Option("Recuperar consulta…",""));
  estado.savedQueries.forEach((q,i)=>select.append(new Option(q.name,String(i))));
}
renderSaved();
$("#save-query").onclick=()=>{
  const name=$("#query-name").value.trim();
  if(!name){$("#action-message").textContent="Escribe un nombre para guardar la consulta.";return;}
  estado.savedQueries=estado.savedQueries.filter(q=>q.name!==name);
  persistHash();
  estado.savedQueries.push({name,view:readHash()});
  try{localStorage.setItem("ferro_atlas_queries",JSON.stringify(estado.savedQueries));renderSaved();$("#action-message").textContent="Consulta guardada en este navegador.";}
  catch{$("#action-message").textContent="El navegador no permite guardar consultas.";}
};
$("#saved-query").onchange=async function(){
  if(this.value===""||!estado.ready||estado.restoringView)return;
  const query=estado.savedQueries[Number(this.value)];if(!query)return;
  // Consultas antiguas (sin vista completa): se migran sus capas y filtros con la misma regla que los enlaces v1.
  if(!query.view){
    await AtlasCapas.restore({...(query.capas||{}),...(query.filters||{})});
    if(query.population)await AtlasPopulation.restore(query.population);
    return;
  }
  estado.restoringView=true;this.disabled=true;
  try{
    const view=query.view;
    const initialCamera=window.AtlasViewState.camera(view.c);
    if(initialCamera){estado.map.stop();estado.map.jumpTo({...initialCamera,pitch:estado.terrainEnabled?initialCamera.pitch:0});}
    await AtlasCapas.restore(view);
    await AtlasPopulation.restore(view.p||{on:false});
    await AtlasTransport.restore(view.tp||'');
    await window.AtlasDemography?.restore(view.dem??(view.d&&typeof view.d==="object"?view.d:undefined));
    await window.AtlasCross?.restore(view.cross);
    await window.AtlasInfrastructure?.restore(view.ix);
    if(view.r)await window.AtlasRoute?.restore(view.r);else window.AtlasRoute?.reset();
    estado.basemapController.restoreTerritory(view.td);
    await estado.basemapController.set(view.b??(view.l?.topography?'topographic':undefined));
    estado.terrainController?.restoreState({...window.AtlasTerritoryDesign.defaults(view.b),exaggeration:1,profiles:{},...window.AtlasViewState.terrain(view.tv)});
    setTerrain(view.m===1||view.m===true);
    for(const [id,value] of Object.entries(window.AtlasViewState.layers(view.l))){
      const input=document.querySelector('[data-layer="'+id+'"]');
      if(input){input.checked=value;input.onchange();}
    }
    const camera=window.AtlasViewState.camera(view.c);
    if(camera){estado.map.stop();estado.map.jumpTo({...camera,pitch:estado.terrainEnabled?camera.pitch:0});}
    $("#action-message").textContent="Consulta restaurada con su encuadre, fondo y capas.";
  }catch(error){$("#action-message").textContent="No se pudo restaurar toda la consulta: "+error.message;}
  finally{estado.restoringView=false;this.disabled=false;writeHash();renderLegend();}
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
export function logicalExport(){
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
    for(const [fid,ids] of edgeRoutes){const f=estado.dataset.rail.features[fid];if(f)features.push({type:"Feature",geometry:f.geometry,properties:{capa:"tren",tramo:f.properties.id,rutas:ids,trenes_dia:C.trafficOn(fid)?.total??null}});}
  }
  return {type:"FeatureCollection",metadata:{generado:new Date().toISOString(),estado:res.state,
    vias:{tramos:res.vias.tramos,km_ejes_unicos:Math.round(res.vias.metros/1000),vacio:res.vias.reason},
    tren:{rutas_o_lineas:res.tren.ids,relaciones:res.tren.relations,tramos_fisicos_unicos:res.tren.edges.length,km_fisicos_unicos:Math.round(res.tren.metros/1000),lineas_urbanas:res.tren.lines},
    fuentes:{red:estado.dataset.meta,clasificacion:"preparar_clasificacion_red.py (Manual de ferrocarriles)",nota:"Las líneas urbanas y de Cercanías se citan por ID; su geometría es la del catálogo transit-catalog.json."}},features};
}
$("#export").onclick=()=>{
  if(!estado.ready||!estado.dataset){$("#action-message").textContent="El visor está cargando. Descarga los datos cuando se dibuje el mapa.";return;}
  const out=logicalExport();
  const blob=new Blob([JSON.stringify(out)],{type:"application/geo+json"});
  AtlasExport.deliver([{blob,name:"atlas-ferroviario-consulta.geojson"}]);
  $("#action-message").textContent=number.format(out.metadata.vias.tramos)+" tramos de Vías y "+number.format(out.metadata.tren.tramos_fisicos_unicos)+" tramos de Tren exportados con su consulta.";
};
export function exportSnapshot(){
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
  if($('#population-toggle')?.checked)for(const value of CFG.population.samples)legend.push({name:'Población · '+number.format(value)+' habitantes',color:'#99768f',bubble:true,radius:CFG.radius(value,estado.map.getZoom())});
  return {view,terrain:estado.terrainEnabled,legend:[...new Map(legend.map(i=>[i.name+'|'+i.color+'|'+!!i.dash,i])).values()],query:'Consulta completa: '+theme+(restrictions.length?' · '+restrictions.join(' · '):' · sin filtros'),
    subtitle:new Date().toLocaleDateString('es-ES')+' · '+(estado.map.getPitch()>.01?'3D':'Plano')+' · '+(estado.basemapController.design().name||estado.basemapController.state()),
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
    warnings:[estado.terrainWarning&&'Relieve incompleto: se exporta la representación visible.',failedMapSources.size&&'Hay capas incompletas: se exporta la representación visible.'].filter(Boolean)};
}
$("#export-map").onclick=()=>{
  if(!estado.ready||!estado.dataset){$("#action-message").textContent="El visor está cargando. Descarga el mapa cuando termine de dibujarse.";return;}
  quitarPrevia();
  return AtlasExport.run({map:estado.map,dataset:estado.dataset,snapshot:exportSnapshot,
    ready:()=>AtlasCapas.bandsReady()&&Object.values(AtlasCapas.result().loads).every(s=>s!=='loading')&&AtlasDemography.ready()&&(window.AtlasCross?.ready()??true)&&AtlasInfrastructure.ready()&&AtlasPopulation.ready()});
};
$("#export-cancel").onclick=()=>AtlasExport.cancel();
