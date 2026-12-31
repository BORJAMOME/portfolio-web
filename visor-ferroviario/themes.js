/* Redes urbanas (GTFS), con las estaciones de
   Metro de Madrid y Metro Ligero (CRTM). Solo España peninsular. */
(function(root){
 'use strict';
 let managedBands=false;
 const catalog={};let current='gauge',selected=[];let context;let legendItems=[];
 const number=new Intl.NumberFormat('es-ES');
 const definitions={
  transit:{file:'transit-catalog.json',name:'Redes urbanas'}
 };
 // Crédito de las redes urbanas en la atribución del mapa: todas las fuentes de transit-catalog.json (lo comprueba test-fiabilidad.mjs).
 const URBAN_CREDIT='Redes urbanas: <a href="https://www.crtm.es/">Powered by CRTM</a> · <a href="https://www.transportes.gob.es/">Powered by MITRAMS</a> · <a href="https://www.tram.cat/">Powered by TRAM Barcelona</a> · FGC, Euskotren, Metro Bilbao (Open Data Euskadi) y Consorcio de Transportes de Mallorca, CC BY 4.0 · Metropolitano de Tenerife, CC BY · FGV · Metro de Málaga · TMB';
 const modeName={metro:'Metro','metro-ligero':'Metro Ligero',cercanias:'Cercanías','tram-train':'Tren-tranvía',tram:'Tranvía',regional:'Regional'};
 // Sin recorte peninsular: las líneas y paradas insulares o fronterizas se conservan (v3, MAP 09).
 const pen=()=>true;
 const themeNote=text=>{const el=document.querySelector('#theme-note');if(el)el.textContent=text;};
 // Vigencia del GTFS de una línea, comparada con el día de hoy: el estado guardado en el catálogo es el del día en que se descargó.
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 const longDay=s=>new Date(s+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
 function calendarExpired(l,data){const to=(data||catalog.transit)?.sources?.[l.source_id]?.valid_to;return to?to<today():l.status==='calendar-expired';}
 const lineById=id=>catalog.transit?.lines.find(l=>l.id===id);
 const lineLabel=l=>l.mode==='metro'?'L'+l.code:l.code;
 function options(mode,data){
  // Redes urbanas: sin las líneas de Renfe, que se dibujan en «Servicios» desde cercanias.json.
  return (catalog.transit?.lines||[]).filter(l=>l.operator!=='Renfe'&&data.features.some(f=>f.properties.line_id===l.id)).map(l=>({id:l.id,name:[l.network||l.network_id,l.code,l.name!==l.code?l.name:null].filter(Boolean).join(' · '),color:l.color||'#727C8B'}));
 }
 function matches(f){if(!selected.length)return false;const p=f.properties;return selected.includes(p.line_id);}

 /* ── estaciones urbanas (Metro de Madrid y Metro Ligero, CRTM) ── */
 let urban,urbanData=null;
 function loadUrban(){
  urban??=fetch('capas/urbano.json').then(r=>{if(!r.ok)throw new Error('Estaciones urbanas no disponibles');return r.json();}).catch(e=>{urban=undefined;throw e;});
  return urban;
 }
 function metres(a,b){const k=Math.cos((a[1]+b[1])/2*Math.PI/180);return Math.hypot((a[0]-b[0])*k,a[1]-b[1])*111320;}
 function nearbyStations(coordinates,radius){
  if(!urbanData||!catalog.transit)return [];
  const out=[];
  for(const f of urbanData.stations.features){
   const m=metres(coordinates,f.geometry.coordinates);if(m>radius)continue;
   out.push({name:f.properties.name,network:f.properties.network,metres:m,lines:f.properties.lines.map(lineById).filter(Boolean).map(lineLabel)});
  }
  return out.sort((a,b)=>a.metres-b.metres).slice(0,4);
 }
 const lineInfo=id=>urbanData?.line_info?.[id];
 function stationFeatures(){
  if(!urbanData||current!=='transit')return [];
  return urbanData.stations.features.filter(f=>f.properties.lines.some(id=>selected.includes(id))).map(f=>{
   const lines=f.properties.lines,first=lineById(lines[0]);
   return {type:'Feature',geometry:f.geometry,properties:{sid:f.properties.sid,urbanSid:f.properties.sid,name:f.properties.name,color:lines.length>1?'#1d2638':first?.color||'#1d2638',multi:lines.length>1?1:0}};
  });
 }
 function stationInfo(sid){
  const f=urbanData.stations.features.find(x=>x.properties.sid===sid);if(!f)return;
  root.AtlasVisor?.selectStation({...f,properties:{...f.properties,urbanSid:sid,label:f.properties.name}});
  const p=f.properties,lines=p.lines.map(lineById).filter(Boolean);
  const renfe=context.dataset?root.AtlasLineIdentity?.nearestStation(f.geometry.coordinates,context.dataset.stations.features):null;
  const others=nearbyStations(f.geometry.coordinates,250).filter(s=>s.name!==p.name);
  const links=[
   ...(renfe&&renfe.metres<=400?['Renfe: '+renfe.name+' a '+number.format(Math.round(renfe.metres/10)*10)+' m']:[]),
   ...others.map(s=>s.network+': '+s.name+' ('+s.lines.join(', ')+')'),
   ...(root.AtlasTransport?.near?.(f.geometry.coordinates,3000)||[]).map(x=>x.kind+': '+x.name)
  ];
  context.showInfo('Estación · '+p.network,p.name,{
   'Líneas':lines.map(l=>'Línea '+l.code+((lineInfo(l.id)?.terminals||[]).length===2?' · '+lineInfo(l.id).terminals.join(' – '):'')).join('\n'),
   'Correspondencia':lines.length>1?'Sí, entre '+lines.map(lineLabel).join(', '):undefined,
   'Conexiones con otros transportes':links.join('\n')||undefined,
   'Dirección':p.address||undefined,
   'Zona tarifaria':p.zone||undefined,
   'Accesibilidad':p.accessible||undefined
  },{subtitle:[...new Set(lines.map(l=>l.operator))].join(' · '),chips:lines.map(l=>({label:lineLabel(l),color:l.color||'#536071'})),
     facts:[{value:String(lines.length),label:lines.length===1?'línea':'líneas'},{value:String(links.length),label:links.length===1?'conexión con otros modos':'conexiones con otros modos'}]});
 }
 // Titular y licencia de cada fuente (transit-catalog.json), con enlace: lo piden el CRTM, el MITRAMS, TRAM y las licencias CC BY.
 function credit(s){
  if(!s?.attribution)return undefined;
  const box=document.createElement('span'),a=(text,href)=>{const l=document.createElement('a');l.textContent=text;l.href=href;l.target='_blank';l.rel='noopener';return l;};
  box.append(a(s.attribution,s.attribution_url),' · ',s.license?a(s.license,s.license_url):s.license_note);
  if(s.license&&s.license_note)box.append(' ('+s.license_note+')');
  return box;
 }
 function lineCard(p){
  const l=lineById(p.line_id)||p,info=lineInfo(p.line_id);
  const stations=info?urbanData.stations.features.filter(f=>f.properties.lines.includes(p.line_id)):[];
  const transfers=stations.filter(f=>f.properties.lines.length>1).map(f=>f.properties.name+' ('+f.properties.lines.filter(x=>x!==p.line_id).map(lineById).filter(Boolean).map(lineLabel).join(', ')+')');
  const urbanLine=l.mode==='metro'||l.mode==='metro-ligero',src=catalog.transit?.sources?.[l.source_id],expired=calendarExpired(l);
  context.showInfo((modeName[l.mode]||'Línea urbana')+' · '+l.network,urbanLine?'Línea '+l.code:l.code,{
   'Recorrido':info?(info.circular?'Línea circular con cabecera en '+info.terminals[0]:info.terminals.join(' – ')):undefined,
   'Municipios que atraviesa':info?.municipalities?.join(', '),
   'Correspondencias con otras líneas':transfers.length?transfers.slice(0,10).join('\n')+(transfers.length>10?'\n…y '+(transfers.length-10)+' más':''):undefined,
   'Operador':l.operator,
   'Red':urbanLine?undefined:(modeName[l.mode]||'Cercanías')+' · '+l.network,
   'Trazado':l.trace==='inferred-osm'
     ?'El GTFS no publica la forma de la línea: trazado inferido entre paradas sobre las vías de OpenStreetMap (comunitario, ODbL; no es dato del operador).'
     :l.trace==='inferred-ign'
       ?'El GTFS no publica la forma de la línea: trazado inferido entre paradas sobre la red IGN (no es dato del operador).'
     :undefined,
   'Horario':expired?'El calendario del GTFS oficial que usa esta capa'+(src?.valid_to?' terminó el '+longDay(src.valid_to):' está caducado')+': la línea se muestra como ruta habitual, sin programación vigente acreditada.'+(src?.calendar_note?' '+src.calendar_note:''):l.calendar_note,
   'Fuente':src?(src.label||l.source_id)+(src.valid_to?' · calendario '+(expired?'vencido el ':'hasta el ')+longDay(src.valid_to):'')+(src.retrieved?' · descargado el '+longDay(src.retrieved):''):undefined,
   'Atribución y licencia':credit(src)
  },{subtitle:l.operator,
     chips:[{label:lineLabel(l),color:l.color||'#536071'},{label:modeName[l.mode]||l.mode},...(expired?[{label:'Calendario vencido'}]:[])],
     facts:info?[{value:String(info.stations),label:'estaciones'},...(info.municipalities?[{value:String(info.municipalities.length),label:info.municipalities.length===1?'municipio':'municipios'}]:[]),{value:String(transfers.length),label:'correspondencias'}]:undefined});
 }
 function ensureLayers(map){
  if(map.getLayer('theme'))return;
  const before=map.getLayer('cx-halo')?'cx-halo':'stations';
  map.addLayer({id:'theme',type:'line',source:'theme',paint:{'line-width':['interpolate',['linear'],['zoom'],5,1.5,10,3,15,5],'line-color':'#0072B2'}},before);
  map.addLayer({id:'theme-hit',type:'line',source:'theme',paint:{'line-width':12,'line-opacity':0}},before);
  // Estaciones urbanas encima de todas las líneas: aparecen al acercarse a la ciudad.
  map.addSource('urban-stations',{type:'geojson',data:{type:'FeatureCollection',features:[]},attribution:URBAN_CREDIT});
  map.addLayer({id:'urban-stations',type:'circle',source:'urban-stations',minzoom:10,paint:{
   'circle-radius':['interpolate',['linear'],['zoom'],10,['case',['==',['get','multi'],1],3.2,2.4],14,['case',['==',['get','multi'],1],7,5.5]],
   'circle-color':'#fbfbfb','circle-stroke-color':['get','color'],'circle-stroke-width':['interpolate',['linear'],['zoom'],10,1.4,14,2.4],
   'circle-pitch-alignment':'viewport','circle-pitch-scale':'viewport'}});
  map.addLayer({id:'urban-station-labels',type:'symbol',source:'urban-stations',minzoom:12.5,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':12,
   'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':.7,'text-optional':true,'symbol-sort-key':['-',['get','multi']]},
   paint:{'text-color':'#1d2638','text-halo-color':'#fbfbfb','text-halo-width':1.8}});
  for(const id of ['theme-hit','urban-stations']){map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',id,()=>map.getCanvas().style.cursor='');}
  // Prioridad: puerto o aeropuerto > estación Renfe (su ficha ya cita el metro cercano) > estación urbana.
  map.on('click','urban-stations',event=>{
   if(root.AtlasCross?.state()?.on)return;
   if(root.AtlasInfrastructure?.hit(event.point)||root.AtlasTransport?.hit(event.point))return;
   if(map.getLayer('stations')&&map.getLayoutProperty('stations','visibility')!=='none'&&map.queryRenderedFeatures(event.point,{layers:['stations']}).length)return;
   stationInfo(event.features[0].properties.sid);
  });
  map.on('click','theme-hit',event=>{
   if(root.AtlasCross?.state()?.on)return;
   if(root.AtlasInfrastructure?.hit(event.point)||root.AtlasTransport?.hit(event.point))return;
   if(map.queryRenderedFeatures(event.point,{layers:['stations','urban-stations'].filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none')}).length)return;
   const p=event.features[0].properties;
   lineCard(p);
  });
 }
 function show(){
  const {map,onMetrics,onLegend}=context;const data=catalog[current]?.geometry||catalog[current];if(!data?.features)return;
  const features=data.features.filter(f=>pen(f)&&matches(f));const collection={type:'FeatureCollection',features};
  if(map.getSource('theme'))map.getSource('theme').setData(collection);else map.addSource('theme',{type:'geojson',data:collection,attribution:'Hermes · Ministerio de Transportes | Renfe | '+URBAN_CREDIT});
  ensureLayers(map);
  map.setLayoutProperty('theme','visibility',managedBands&&current==='transit'?'none':'visible');
  map.setPaintProperty('theme','line-color',['coalesce',['get','color'],'#727C8B']);
  map.setLayoutProperty('theme-hit','visibility',managedBands&&current==='transit'?'none':'visible');
  map.getSource('urban-stations').setData({type:'FeatureCollection',features:stationFeatures()});
  for(const id of ['urban-stations','urban-station-labels'])map.setLayoutProperty(id,'visibility',current==='transit'?'visible':'none');
  onMetrics?.(features,current);legendItems=options(current,data).filter(o=>selected.includes(o.id));onLegend?.(legendItems);
  themeNote('Acércate a la ciudad para ver las paradas de metro y metro ligero.');
 }
 function hide(){const map=context.map;for(const id of ['theme','theme-hit','urban-stations','urban-station-labels'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility','none');}
 // Las fichas de estación Renfe usan las estaciones urbanas para las conexiones.
 async function prepareConnections(){
  try{
   if(!catalog.transit){const response=await fetch(definitions.transit.file);if(response.ok)catalog.transit=await response.json();}
   if(!urbanData)urbanData=await loadUrban();
  }catch{}
 }
 /* Tren (capas.js) pide las líneas de Cercanías, metro y tranvía seleccionadas en el estado canónico.
    Una lista vacía oculta las líneas sin tocar el resto de capas. */
 async function loadTransit(){
  if(!catalog.transit){const response=await fetch(definitions.transit.file);if(!response.ok)throw new Error('No se ha podido cargar el catálogo de líneas urbanas (HTTP '+response.status+').');catalog.transit=await response.json();}
  if(!urbanData)urbanData=await loadUrban().catch(()=>null);
  return catalog.transit;
 }
 function setTransit(ids,{bands=false}={}){
  managedBands=bands;
  if(!context?.map)return;
  if(!ids?.length){selected=[];if(current==='transit')hide();current='gauge';legendItems=[];return;}
  if(!catalog.transit)return;
  current='transit';selected=ids.slice();show();
 }
 /* Líneas del catálogo cuyo trazado pasa a menos de r metros de un punto (método registrado: proximidad al trazado
    publicado en el GTFS; no sustituye la lista de paradas del operador). */
 function nearLines(c,r=150){
  const geo=catalog.transit?.geometry?.features||[],seen=new Map();
  for(const f of geo){const g=f.geometry,pts=g.type==='MultiLineString'?g.coordinates.flat():g.coordinates;
   if(pts.some(p=>metres(p,c)<=r)){const l=lineById(f.properties.line_id);if(l)seen.set(l.id,l);}}
  return [...seen.values()];
 }
 function init(config){context=config;}
 root.AtlasThemes={URBAN_CREDIT,init,calendarExpired,setTransit,loadTransit,nearLines,urbanStations:()=>urbanData?.stations.features||[],
   state:()=>selected.slice(),legend:()=>legendItems,current:()=>current,refresh:()=>{if(current!=='gauge')show();},nearbyStations,
   prepareConnections,stationInfo,lineCard};
})(window);
