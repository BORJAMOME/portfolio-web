/* Entrada del visor: carga, capas y arranque. Lo que usan otros scripts y las pruebas sale por window.AtlasVisor. */
import {
  estado, $, failedMapSources, loading, padding, persistHash, quitarPrevia, renderChips, setTerrain, statusText,
  UNKNOWN_GAUGE, writeHash
} from "./atlas-estado.mjs?v=b9f8663f";
import {baseStatus, missing, sameNetwork, toast, updateMapStatus} from "./atlas-mapa.mjs?v=96fce74f";
import {adifLineFields, connections, loadLineCatalog, markStation, sectionInfo, showInfo, stationInfo, stationLabel} from "./atlas-fichas.mjs?v=684cfd7c";
import {applyFilters, renderLegend, syncTerrainLegend, updateStationCount} from "./atlas-filtros.mjs?v=c73f1e5c";
import {exportSnapshot, logicalExport} from "./atlas-consultas.mjs?v=52315d58";
import {
  adifPromise, applyElectric, applyGauge, applyPlaces, dataPromise, ejesPromise, electricPromise, fillFromLine,
  gaugePromise, loadStarted, obrasPromise, placesPromise, velocidadesPromise
} from "./atlas-datos.mjs?v=21f8865d";

window.AtlasVisor=Object.freeze({
  // Lo que usan capas.js, panel.js y themes.js
  toast, connections, selectStation:markStation,
  renderLegend(){if(estado.dataset)renderLegend();},
  // Lo que leen las pruebas de tools/visor/
  get map(){return estado.map;}, get dataset(){return estado.dataset;}, get adifLines(){return estado.adifLines;},
  get basemapController(){return estado.basemapController;}, get terrainController(){return estado.terrainController;},
  stationInfo, sectionInfo, loadLineCatalog, adifLineFields, logicalExport, exportSnapshot, persistHash,
  terrainNetwork(){
    const st=window.AtlasCapas.scene3d();
    return {base:estado.filtered.filter(f=>!f.properties.hermes).length,overlay:st.overlay.length,vias:window.AtlasCapas.result().vias.ids.length};
  }
});
if(estado.map)estado.map.on("load",async()=>{
  try {
    estado.dataset=await dataPromise;
    applyGauge(estado.dataset.rail.features,await gaugePromise);
    applyPlaces(estado.dataset.stations.features,await placesPromise);
    const adif=await adifPromise;estado.adifLines=adif?.lineas||null;estado.adifMeta=adif?.meta||null;
    AtlasCapas.setEjes(await sameNetwork(ejesPromise));
    AtlasCapas.setVelocidades(await sameNetwork(velocidadesPromise),estado.dataset.rail.features.length);
    AtlasCapas.setObras(await sameNetwork(obrasPromise),estado.dataset.rail.features.length);
    // Toda España: ningún tramo ni estación se descarta por estar fuera de la península (v3, MAP 09).
    estado.dataset.rail.features.forEach(f=>fillFromLine(f.properties,adif?.relleno));
    applyElectric(estado.dataset.rail.features,await sameNetwork(electricPromise));
    estado.dataset.rail.features.forEach((f,i)=>{AtlasFilters.prepare(f);AtlasCapas.prepareSegment(f,i);});
    estado.map.addSource("land",{type:"geojson",data:estado.dataset.boundary});
    estado.map.addLayer({id:"land",type:"fill",source:"land",paint:{"fill-color":"#f5f7fa"}});
    estado.map.addSource("topography",{type:"raster",tileSize:256,
      tiles:["https://www.ign.es/wms-inspire/mapa-raster?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=mtn_rasterizado&STYLES=&FORMAT=image/png&TRANSPARENT=TRUE&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256"],
      bounds:[-18.6,27,4.7,44.3],attribution:'© <a href="https://www.ign.es/">IGN</a> · CC BY 4.0'});
    estado.map.addLayer({id:"topography",type:"raster",source:"topography",layout:{visibility:"none"},paint:{"raster-saturation":0,"raster-opacity":1}});
    // Portugal y Francia quedan como contexto en el color del mar, con menor protagonismo.
    const rings=estado.dataset.boundary.type==="Polygon"?[estado.dataset.boundary.coordinates]:estado.dataset.boundary.coordinates;
    estado.map.addSource("outside",{type:"geojson",data:{type:"Feature",properties:{},geometry:{type:"Polygon",coordinates:[[[-180,-85],[180,-85],[180,85],[-180,85],[-180,-85]],...rings.map(poly=>poly[0])]}}});
    estado.map.addLayer({id:"outside",type:"fill",source:"outside",paint:{"fill-color":"#FBFBFB"}});
    estado.map.addSource("regions",{type:"geojson",data:estado.dataset.regions,attribution:'Límites © EuroGeographics · Eurostat/GISCO 2021'});
    estado.map.addLayer({id:"region-lines",type:"line",source:"regions",paint:{"line-color":"#b9c5d6","line-width":.7,"line-dasharray":[3,3]}});
    // Sin el manifiesto del IGN no hay relieve: se dice y se apagan sus botones. No se pide a un servidor ajeno.
    const relief=Boolean(window.IGN_TERRAIN_MANIFEST?.tiles?.length);
    if(!relief){
      missing.add("relieve del IGN (sin sombreado ni vista 3D)");
      for(const b of [$("#mode"),$("#explorer")])if(b)b.disabled=true;
      $("#terrain-controls").textContent="No se ha podido cargar el relieve del IGN. El mapa plano sigue disponible.";
    }
    estado.map.addSource("rail",
      {type:"geojson",data:estado.dataset.rail,tolerance:.2,
        attribution:'Obra derivada IGR-RT · IGN/SCNE · CC BY 4.0 · '
          +'Catálogo de líneas y parte del ancho: © Administrador de infraestructuras ferroviarias · '
          +'Atributos de línea: Adif vía <a href="https://atlas.eltercioviejo.com/ficha/ferrocarril/">Atlas Estratégico de España</a> · CC BY 4.0 · '
          +'Velocidad máxima y parte de la electrificación: <a href="https://rinf.era.europa.eu/">RINF (ERA)</a> y © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
    const baseRailColor=["case",["boolean",["feature-state","selected"],false],"#101e36",
      ["match",AtlasFilters.expression("gauge"),...Object.entries(AtlasCartography.styles).flatMap(([key,value])=>[key,value.color]),"#76542C"]];
    // Jerarquía de la red: contorno claro (separa la vía del relieve, la ortofoto y los rellenos),
    // halo de estado (puntero y selección) y trazo. El ancho y el color los fija el tema (capas.js).
    estado.map.addLayer({id:"rail-casing",type:"line",source:"rail",filter:["all"],minzoom:6,layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":"#fbfbfb","line-width":["interpolate",["linear"],["zoom"],6,1.8,9,3.4,12,5.6,16,8],"line-opacity":["interpolate",["linear"],["zoom"],6,0,8,.8]}});
    estado.map.addLayer({id:"rail-state",type:"line",source:"rail",filter:["all"],layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":["case",["boolean",["feature-state","selected"],false],"#101e36","#273a5f"],
      "line-width":["interpolate",["linear"],["zoom"],5,6,12,11,16,15],"line-blur":1.5,
      "line-opacity":["case",["boolean",["feature-state","selected"],false],.3,["boolean",["feature-state","hover"],false],.22,0]}});
    estado.map.addLayer({id:"rail",type:"line",source:"rail",filter:["all"],layout:{"line-join":"round","line-cap":"round"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],5,.9,8,1.5,12,2.8,16,4],"line-opacity":.95}});
    // Simbología por escala (el color lo fija el tema en capas.js · applyRailStyle):
    // desde z10 la vía doble son dos trazos paralelos (line-gap-width) y desde z11 la electrificada lleva marcas
    // transversales (guiones muy cortos sobre un trazo ancho), como los postes de la catenaria.
    const DOUBLE_TRACK=["in",["get","filter_tracks"],["literal",["2","4"]]];
    estado.map.addLayer({id:"rail-double",type:"line",source:"rail",minzoom:10,filter:["all",["all"],DOUBLE_TRACK],layout:{"line-join":"round"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],10,.9,13,1.2,16,1.8],"line-gap-width":["interpolate",["linear"],["zoom"],10,1.4,13,2.6,16,4.5],"line-opacity":.95}});
    estado.map.addLayer({id:"rail-electric",type:"line",source:"rail",minzoom:11,filter:["all",["all"],["==",["get","filter_electric"],"yes"]],layout:{visibility:"none"},paint:{
      "line-color":baseRailColor,"line-width":["interpolate",["linear"],["zoom"],11,5.5,14,8,16,11],"line-dasharray":[.16,4.5],"line-opacity":["interpolate",["linear"],["zoom"],11,0,11.6,.85]}});
    // Ancho desconocido: guiones claros sobre el trazo gris (capa aparte: se superpone al trazo, no lo sustituye).
    estado.map.addLayer({id:"rail-unknown",type:"line",source:"rail",minzoom:7,filter:["all",["all"],UNKNOWN_GAUGE],layout:{visibility:"none"},paint:{
      "line-color":"#fbfbfb","line-width":["interpolate",["linear"],["zoom"],7,.7,12,1.4,16,2],"line-dasharray":[1.2,1.8]}});
    // La vista previa, encima del fondo recién añadido y debajo de las vías, hasta que estas se dibujen.
    if(estado.map.getLayer("previa"))estado.map.moveLayer("previa","rail-casing");else quitarPrevia();
    const railDibujada=()=>{if(!estado.previaFuera&&!estado.map.isSourceLoaded("rail"))return;quitarPrevia();estado.map.off("sourcedata",railDibujada);estado.map.off("idle",railDibujada);};
    estado.map.on("sourcedata",railDibujada);estado.map.on("idle",railDibujada);
    estado.map.addLayer({id:"rail-hit",type:"line",source:"rail",filter:["all"],paint:{"line-color":"#273a5f","line-width":10,"line-opacity":0}});
    const placeFeatures=[
      ...regions.filter(([name])=>!["Islas Baleares","Canarias"].includes(name)).map(([name,lat,lng])=>({type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]},properties:{name,kind:"region",rank:6}})),
      ...cities.map(([name,lat,lng,rank])=>({type:"Feature",geometry:{type:"Point",coordinates:[lng,lat]},properties:{name,kind:"city",rank}}))
    ];
    estado.map.addSource("places",{type:"geojson",data:{type:"FeatureCollection",features:placeFeatures}});
    estado.map.addLayer({id:"region-labels",type:"symbol",source:"places",filter:["==",["get","kind"],"region"],minzoom:5,maxzoom:9,
      layout:{"text-field":["upcase",["get","name"]],"text-font":["Noto Sans Regular"],"text-size":11,"text-letter-spacing":.1,"text-padding":12},
      paint:{"text-color":"#6e809a","text-halo-color":"#f5f7fa","text-halo-width":2}});
    estado.map.addLayer({id:"city-labels",type:"symbol",source:"places",filter:["==",["get","kind"],"city"],
      layout:{"text-field":["get","name"],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],5,12,10,14],
        "symbol-sort-key":["get","rank"],"text-variable-anchor":["top","bottom","left","right"],"text-radial-offset":.5,"text-padding":5},
      paint:{"text-color":"#1d2638","text-halo-color":"#fbfbfb","text-halo-width":2}});
    for(const f of estado.dataset.stations.features)f.properties.label=stationLabel(f.properties.DESCRIPCION);
    estado.map.addSource("stations",{type:"geojson",data:estado.dataset.stations,attribution:'Origen de los datos: Renfe Operadora · CC BY 4.0'});
    // Jerarquía de estaciones por trenes en día laborable (capas/estaciones-oferta.json): a escala regional
    // solo las relevantes; al acercarse, todas. Sin dato de oferta, la estación cuenta como poco servida.
    const trains=["coalesce",["get","trains"],0];
    estado.map.addLayer({id:"stations",type:"circle",source:"stations",minzoom:7,filter:[">=",trains,["step",["zoom"],120,8,40,9,8,10,0]],paint:{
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
    estado.map.addImage('station-badge',badgeContext.getImageData(0,0,32,32),
      {stretchX:[[8,24]],stretchY:[[8,24]],content:[5,5,27,27],pixelRatio:2});
    // Rótulos (los filtros con zoom se evalúan en niveles enteros): desde z8 las estaciones con más trenes; las demás entran al acercarse y ceden el sitio
    // por prioridad (symbol-sort-key) en vez de solaparse.
    estado.map.addLayer({id:"station-labels",type:"symbol",source:"stations",minzoom:8,filter:[">=",trains,["step",["zoom"],150,10,40,11,0]],layout:{
      "icon-image":"station-badge","icon-text-fit":"both","icon-text-fit-padding":[3,6,3,6],"text-field":["coalesce",["get","label"],["get","DESCRIPCION"]],"text-font":["Noto Sans Regular"],
      "text-size":["interpolate",["linear"],["zoom"],8,11,12,12.5],"symbol-sort-key":["-",0,trains],"text-max-width":9,
      "text-variable-anchor":["top","bottom","left","right"],"text-radial-offset":["interpolate",["linear"],["zoom"],8,.8,10,1.35],"text-padding":6},
      paint:{"text-color":"#1d2638","text-halo-color":"#fbfbfb","text-halo-width":1.5}});
    estado.map.addSource("station-selected",{type:"geojson",data:{type:"FeatureCollection",features:[]}});
    estado.map.addLayer({id:"station-selected",type:"circle",source:"station-selected",paint:{"circle-radius":["interpolate",["linear"],["zoom"],6,5,10,7,14,8],"circle-color":"rgba(0,0,0,0)",
      "circle-stroke-color":"#101e36","circle-stroke-width":2.5,"circle-pitch-alignment":"viewport"}});
    // Prioridad de selección: paradas del tema > estaciones > líneas del tema > tramo IGN > población.
    const themeHit = point => { const layers=[...AtlasCapas.hitLayers(),"theme-hit","urban-stations"].filter(id=>estado.map.getLayer(id)&&estado.map.getLayoutProperty(id,"visibility")!=="none");
      const box=[[point.x-6,point.y-6],[point.x+6,point.y+6]]; return layers.length && estado.map.queryRenderedFeatures(box,{layers}).length; };
    estado.map.on("click","stations",e=>{
      if(window.AtlasCross?.state()?.on||window.AtlasInfrastructure?.hit(e.point)||window.AtlasTransport?.hit(e.point))return;
      if(estado.map.getLayer("cx-stops")&&estado.map.queryRenderedFeatures(e.point,{layers:["cx-stops"]}).length)return;
      stationInfo(e.features[0]);
    });
    // Estaciones con trenes que no están en el catálogo de Renfe (sobre todo Cercanías de ancho ibérico: Sol,
    // Majadahonda, Hernani…): se añaden con las coordenadas de los GTFS (capas/estaciones-oferta.json) para que tengan ficha.
    window.AtlasOffer?.loadStations().then(({F,byCode})=>{
      for(const f of estado.dataset.stations.features){const ficha=byCode.get(String(f.properties.CODIGO));if(ficha)f.properties.trains=ficha[1];}
      const known=new Set(estado.dataset.stations.features.map(f=>String(f.properties.CODIGO))),served=new Set(F.fichas.map(f=>f[0]));
      const extra=F.estaciones.filter(([code,,lon,lat],i)=>served.has(i)&&lon!==null&&!known.has(String(code)))
        .map(([code,name,lon,lat])=>({type:"Feature",geometry:{type:"Point",coordinates:[lon,lat]},properties:{CODIGO:code,DESCRIPCION:name,label:stationLabel(name),gtfs:1,trains:byCode.get(String(code))?.[1]}}));
      if(!extra.length){estado.map.getSource("stations")?.setData(estado.dataset.stations);return;}
      estado.dataset.stations.features.push(...extra);estado.map.getSource("stations")?.setData(estado.dataset.stations);
    }).catch(e=>console.warn(e));
    estado.map.on("click","rail-hit",e=>{
      if(window.AtlasCross?.state()?.on)return;
      if(window.AtlasInfrastructure?.hit(e.point)||window.AtlasTransport?.hit(e.point)||themeHit(e.point) || estado.map.queryRenderedFeatures(e.point,{layers:["stations"]}).length)return;
      // Con Población activa, el círculo tiene prioridad sobre el tramo IGN de fondo.
      if(estado.map.getLayer("population-circles")&&estado.map.getLayoutProperty("population-circles","visibility")!=="none"&&estado.map.queryRenderedFeatures(e.point,{layers:["population-circles"]}).length)return;
      sectionInfo(e.features[0], e.lngLat);
    });
    let hoverId=null;
    const setHover=id=>{if(hoverId===id)return;if(hoverId!==null)estado.map.setFeatureState({source:"rail",id:hoverId},{hover:false});hoverId=id;if(id!==null)estado.map.setFeatureState({source:"rail",id},{hover:true});};
    estado.map.on("mousemove","rail-hit",e=>setHover(e.features[0]?.id??null));
    estado.map.on("mouseleave","rail-hit",()=>setHover(null));
    for(const id of ["rail-hit","stations"]){
      estado.map.on("mouseenter",id,()=>estado.map.getCanvas().style.cursor="pointer");
      estado.map.on("mouseleave",id,()=>estado.map.getCanvas().style.cursor="");
    }
    estado.basemapController=window.AtlasBasemap.create(estado.map,
      {select:$("#basemap-select"),note:$("#basemap-note"),retry:$("#basemap-fallback"),
        onChange:()=>{
          for(const id of failedMapSources)if(estado.basemapController.ignores(id))failedMapSources.delete(id);
          window.AtlasCapas?.applyVias?.();
          updateMapStatus();
          estado.terrainController?.setDesign?.(estado.basemapController.design());
          renderLegend();
          writeHash();
        }});
    // Botón de estilos justo debajo del zoom (mismo rincón, añadido después).
    estado.map.addControl(window.AtlasBasemap.control(estado.basemapController),"top-right");
    estado.ready=true;
    AtlasThemes.init({map:estado.map,dataset:estado.dataset,showInfo,onChange:()=>{renderLegend();writeHash();},onLegend:()=>renderLegend()});
    AtlasCapas.init({map:estado.map,dataset:estado.dataset,showInfo,legacy:AtlasThemes,onChange:()=>applyFilters()});
    $("#urban-stops-toggle")?.addEventListener("change",e=>{for(const id of ["urban-stations","urban-station-labels"])if(estado.map.getLayer(id))estado.map.setLayoutProperty(id,"visibility",e.target.checked?"visible":"none");writeHash();});
    window.AtlasDemography?.init({map:estado.map,showInfo,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasCross?.init({map:estado.map,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasInfrastructure?.init({map:estado.map,showInfo,onChange:()=>{if(!window.AtlasInfrastructure?.state()?.roads){failedMapSources.delete("infrastructure-roads");updateMapStatus();}renderLegend();writeHash();}});
    AtlasPopulation.init({map:estado.map,showInfo,onChange:()=>{renderLegend();writeHash();}});
    AtlasTransport.init({map:estado.map,dataset:estado.dataset,showInfo,onChange:()=>{renderLegend();writeHash();}});
    window.AtlasLine?.init({map:estado.map,dataset:estado.dataset,showInfo,onChange:writeHash,openStation:stationInfo,toast,label:stationLabel,adif:code=>adifLineFields(estado.adifLines?.[code])});
    window.AtlasRoute?.init({map:estado.map,dataset:estado.dataset,showInfo,onChange:writeHash,openStation:stationInfo});
    window.AtlasSeleccion?.init({map:estado.map,padding,onChange:renderChips});
    applyFilters();
    estado.map.on("moveend",updateStationCount);
    estado.map.on("idle",updateStationCount);
    estado.terrainController=!relief?null:window.AtlasTerrain?.create(estado.map,{container:$("#terrain-controls"),onToggle:enabled=>{
      estado.terrainEnabled=enabled;$("#mode").setAttribute("aria-pressed",String(enabled));$("#flat").setAttribute("aria-pressed",String(!enabled));syncTerrainLegend();writeHash();
    },onChange:writeHash,onSummary:(text,warning)=>{
      estado.terrainSummary=text;estado.terrainWarning=warning;syncTerrainLegend();
      if(estado.ready&&!statusText.dataset.warning)statusText.textContent=baseStatus();
    },padding,getSelection:()=>estado.dataset.rail.features.find(f=>f.id===estado.selectedId),getFeatures:()=>estado.filtered,getStations:()=>estado.dataset.stations.features,
      // El explorador 3D reutiliza el estilo del mapa: red filtrada con los colores del tema, trazados del tema y selección.
      // Mismo resultado lógico que el 2D: tramos de Vías filtrados con el color elegido y rutas de Tren encima.
      getNetwork:async()=>{const style=window.AtlasCapas?.scene3d?.()||{},overlay=await window.AtlasCapas?.overlay3d?.().catch(()=>[]);const selected=estado.dataset.rail.features.filter(f=>f.id===estado.selectedId);
        return {base:estado.filtered.filter(f=>!f.properties.hermes),baseColor:style.baseColor,overlay:overlay||[],overlayColor:f=>f.properties.color,selected,state:window.AtlasCapas?.getState?.()};},
      getFocus:()=>estado.selectedStation?{station:estado.selectedStation.properties.CODIGO}:null,
      getBasemap:()=>estado.basemapController?.state(),getDesign:()=>estado.basemapController.design()});
    estado.stationLabels=window.AtlasStationLabels.create(estado.map,{open:feature=>{markStation(feature);if(feature.properties.urbanSid)AtlasThemes.stationInfo(feature.properties.urbanSid);else if(feature.properties.sid)AtlasCapas.stationInfo(feature.properties.sid);else stationInfo(feature);}});
    $("#territory-reset").onclick=async()=>{estado.basemapController.resetContext();await estado.basemapController.set('terracotta');if(estado.terrainController)estado.terrainController.resetAll();writeHash();};
    estado.map.on("moveend",writeHash);
    // El aviso de carga sigue hasta que la capa de vías está teselada: en equipos lentos tarda varios segundos más que los
    // datos, y sin aviso el mapa parece vacío y los filtros, sin efecto. Tope de 90 s por si la fuente no informa.
    const hideLoading=()=>{if(loading.hidden)return;loading.hidden=true;estado.map.off("sourcedata",finishLoading);estado.map.off("idle",finishLoading);
      const attrib=document.querySelector(".maplibregl-ctrl-attrib");attrib?.classList.remove("maplibregl-compact-show");attrib?.removeAttribute("open");};
    const finishLoading=()=>{if(loading.hidden)return;if(estado.map.getSource("rail")&&!estado.map.isSourceLoaded("rail")){loading.textContent="Dibujando las vías…";return;}hideLoading();};
    estado.map.on("sourcedata",finishLoading);estado.map.on("idle",finishLoading);setTimeout(hideLoading,90000);
    updateMapStatus();window.AtlasCapas?.loadCuts?.().catch(()=>updateMapStatus());
    // Restaurar el enlace: v2 con espacios de nombres; v1 (tema, k, st, d y filtros IGN) se migra de forma controlada.
    const hash=estado.pendingHash;estado.pendingHash=null;
    const initialCamera=window.AtlasViewState.camera(hash.c);
    if(initialCamera){estado.map.stop();estado.map.jumpTo({...initialCamera,pitch:0});}
    await AtlasCapas.restore(hash);
    if(hash.p)await AtlasPopulation.restore(hash.p);
    if(hash.tp)await AtlasTransport.restore(hash.tp);
    // Demografía: «dem» en v2; en v1 solo si «d» era su objeto (un «d» de texto era el color de las vías).
    const dem=hash.dem??(hash.d&&typeof hash.d==="object"?hash.d:undefined);
    if(dem)await window.AtlasDemography?.restore(dem);
    if(hash.cross)await window.AtlasCross?.restore(hash.cross);
    if(hash.ix)await window.AtlasInfrastructure?.restore(hash.ix);
    estado.basemapController.restoreTerritory(hash.td);
    await estado.basemapController.set(hash.b??(hash.l?.topography?'topographic':undefined));
    estado.terrainController?.restoreState(window.AtlasViewState.terrain(hash.tv));
    if(hash.m===1||hash.m===true)setTerrain(true);
    if(hash.r)await window.AtlasRoute?.restore(hash.r);
    for(const [id,value] of Object.entries(window.AtlasViewState.layers(hash.l))){
      const input=document.querySelector('[data-layer="'+id+'"]');
      if(input){input.checked=value;input.onchange();}
    }
    // La ficha de ruta puede mover la cámara; el encuadre explícito del enlace tiene prioridad.
    const camera=window.AtlasViewState.camera(hash.c);
    if(camera){estado.map.stop();estado.map.jumpTo({...camera,pitch:estado.terrainEnabled?camera.pitch:0});}
    estado.restoringView=false;writeHash();
    document.querySelector("#map").dataset.readyMs=String(Math.round(performance.now()-loadStarted));
    renderLegend();finishLoading();
  } catch(error) {
    quitarPrevia();console.error(error);loading.textContent="Error al preparar el mapa: "+error.message;
  }
});
dataPromise.catch(error=>{quitarPrevia();loading.textContent=error.message+". Recarga la página para reintentarlo.";});
