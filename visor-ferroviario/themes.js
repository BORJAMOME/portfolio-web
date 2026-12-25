/* Temas heredados: corredores TEN-T (Hermes) y Cercanías/redes urbanas (GTFS), con las estaciones de
   Metro de Madrid y Metro Ligero (CRTM). Solo España peninsular. */
(function(root){
 'use strict';
 let managedBands=false;
 const catalog={};let current='gauge',selected=[];let context;let revision=0;let legendItems=[];let optionInputs=[];
 const number=new Intl.NumberFormat('es-ES');
 const definitions={
  corridors:{file:'tramos-ten-t.geojson',name:'Corredores TEN-T · Hermes 2024'},
  transit:{file:'transit-catalog.json',name:'Redes urbanas'}
 };
 const tent={'ten-t-atlantico':{name:'Atlántico',color:'#0072B2'},'ten-t-mediterraneo':{name:'Mediterráneo',color:'#AA4499'}};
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
  if(mode==='corridors')return Object.entries(tent).map(([id,t])=>({id,name:'TEN-T '+t.name,color:t.color}));
  // Redes urbanas: sin las líneas de Renfe, que se dibujan en «Servicios» desde cercanias.json.
  return (catalog.transit?.lines||[]).filter(l=>l.operator!=='Renfe'&&data.features.some(f=>f.properties.line_id===l.id)).map(l=>({id:l.id,name:[l.network||l.network_id,l.code,l.name!==l.code?l.name:null].filter(Boolean).join(' · '),color:l.color||'#727C8B'}));
 }
 function matches(f){if(!selected.length)return false;const p=f.properties;return current==='corridors'?(p.corridor_ids||[]).some(id=>selected.includes(id)):selected.includes(p.line_id);}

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
  root.AtlasSelectStation?.({...f,properties:{...f.properties,urbanSid:sid,label:f.properties.name}});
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
   'Trazado':l.trace==='inferred-osm'?'El GTFS no publica la forma de la línea: trazado inferido entre paradas sobre las vías de OpenStreetMap (comunitario, ODbL; no es dato del operador).':l.trace==='inferred-ign'?'El GTFS no publica la forma de la línea: trazado inferido entre paradas sobre la red IGN (no es dato del operador).':undefined,
   'Horario':expired?'El calendario del GTFS oficial que usa esta capa'+(src?.valid_to?' terminó el '+longDay(src.valid_to):' está caducado')+': la línea se muestra como ruta habitual, sin programación vigente acreditada.'+(src?.calendar_note?' '+src.calendar_note:''):l.calendar_note,
   'Fuente':src?(src.label||l.source_id)+(src.valid_to?' · calendario '+(expired?'vencido el ':'hasta el ')+longDay(src.valid_to):'')+(src.retrieved?' · descargado el '+longDay(src.retrieved):''):undefined,
   'Atribución y licencia':credit(src)
  },{subtitle:l.operator,
     chips:[{label:lineLabel(l),color:l.color||'#536071'},{label:modeName[l.mode]||l.mode},...(expired?[{label:'Calendario vencido'}]:[])],
     facts:info?[{value:String(info.stations),label:'estaciones'},...(info.municipalities?[{value:String(info.municipalities.length),label:info.municipalities.length===1?'municipio':'municipios'}]:[]),{value:String(transfers.length),label:'correspondencias'}]:undefined});
 }
 function tentCard(p,at){
  const ids=p.corridor_ids||[];
  const title=(p.name||(p.origin&&p.destination&&p.origin+' – '+p.destination)||'Tramo ferroviario').replace(/\s*<-->\s*/g,' – ');
  const km=p.pk_start!=null&&p.pk_end!=null?Math.abs(p.pk_end-p.pk_start):null;
  const facts=[...(km?[{value:number.format(Math.round(km*10)/10)+' km',label:'según los PK'}]:[]),{value:String(ids.length),label:ids.length===1?'corredor europeo':'corredores europeos'}];
  const fields={
   'Origen y destino':p.origin&&p.destination?p.origin+' – '+p.destination:undefined,
   'Tipo de infraestructura':p.rail_type,
   'Tráfico':p.activity,
   'Estado de explotación':p.status,
   'Titular':p.owner,
   'Línea':p.line_code,
   'Puntos kilométricos':p.pk_start!=null&&p.pk_end!=null?'PK '+number.format(p.pk_start)+' – '+number.format(p.pk_end):undefined
  };
  const opts={subtitle:ids.map(id=>'Corredor '+tent[id]?.name).join(' · '),chips:[...ids.map(id=>({label:tent[id]?.name,color:tent[id]?.color})),...(p.status?[{label:p.status}]:[])],facts};
  context.showInfo('Corredor TEN-T',title,fields,opts);
  // Trenes al día por el tramo IGN más próximo al punto pulsado (≤ 150 m): la misma cifra que el grosor del mapa.
  const D=context.dataset;if(!at||!D||!root.AtlasOffer||!root.AtlasCapas?.trafficFor)return;
  const fid=root.AtlasOffer.nearestEdge(D.rail.features,at,150);if(fid===null)return;
  root.AtlasCapas.trafficFor(fid).then(x=>{
   if(!x||document.querySelector('#info').hidden||document.querySelector('#name').textContent!==title)return;
   context.showInfo('Corredor TEN-T',title,{'Trenes de viajeros por aquí':x.by.map(([n,c])=>n+' '+number.format(c)).join(' · ')+' ('+x.scope+'; sin mercancías).',...fields},
    {...opts,keepFocus:true,facts:[{value:number.format(x.trains),label:'trenes de viajeros al día'},...facts].slice(0,3)});
  }).catch(e=>console.warn(e));
 }

 const statusFilter={service:['==',['get','status'],'En servicio'],construction:['==',['get','status'],'En construcción'],project:['==',['get','status'],'Planificado']};
 function ensureLayers(map){
  if(map.getLayer('theme'))return;
  const before=map.getLayer('cx-halo')?'cx-halo':'stations';
  // line-dasharray no admite expresiones de datos en MapLibre 5.6: una capa por estado.
  map.addLayer({id:'theme',type:'line',source:'theme',filter:['!',['in',['get','status'],['literal',['En construcción','Planificado']]]],paint:{'line-width':['interpolate',['linear'],['zoom'],5,1.5,10,3,15,5],'line-color':'#0072B2'}},before);
  map.addLayer({id:'theme-construction',type:'line',source:'theme',filter:statusFilter.construction,paint:{'line-width':['interpolate',['linear'],['zoom'],5,1.5,10,3,15,5],'line-color':'#0072B2','line-dasharray':[4,2]}},before);
  map.addLayer({id:'theme-project',type:'line',source:'theme',filter:statusFilter.project,layout:{'line-cap':'round'},paint:{'line-width':['interpolate',['linear'],['zoom'],5,1.5,10,3,15,5],'line-color':'#0072B2','line-dasharray':[0.6,2.2]}},before);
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
   // MapLibre devuelve los arrays de propiedades como texto.
   if(typeof p.corridor_ids==='string')try{p.corridor_ids=JSON.parse(p.corridor_ids);}catch{p.corridor_ids=[];}
   if(current==='transit')lineCard(p);else tentCard(p,[event.lngLat.lng,event.lngLat.lat]);
  });
 }
 function show(){
  const {map,onMetrics,onLegend}=context;const data=catalog[current]?.geometry||catalog[current];if(!data?.features)return;
  const features=data.features.filter(f=>pen(f)&&matches(f));const collection={type:'FeatureCollection',features};
  if(map.getSource('theme'))map.getSource('theme').setData(collection);else map.addSource('theme',{type:'geojson',data:collection,attribution:'Hermes · Ministerio de Transportes | Renfe | '+URBAN_CREDIT});
  ensureLayers(map);
  const color=current==='corridors'?(selected.length===1?tent[selected[0]].color:['case',['in','ten-t-atlantico',['get','corridor_ids']],'#0072B2','#AA4499']):['coalesce',['get','color'],'#727C8B'];
  for(const id of ['theme','theme-construction','theme-project']){map.setLayoutProperty(id,'visibility',managedBands&&current==='transit'?'none':'visible');map.setPaintProperty(id,'line-color',color);}
  map.setLayoutProperty('theme-hit','visibility',managedBands&&current==='transit'?'none':'visible');
  map.getSource('urban-stations').setData({type:'FeatureCollection',features:stationFeatures()});
  for(const id of ['urban-stations','urban-station-labels'])map.setLayoutProperty(id,'visibility',current==='transit'?'visible':'none');
  onMetrics?.(features,current);legendItems=options(current,data).filter(o=>selected.includes(o.id));onLegend?.(legendItems);
  themeNote(current==='corridors'?'Continuo en servicio, discontinuo en construcción, punteado planificado.':'Acércate a la ciudad para ver las paradas de metro y metro ligero.');
 }
 function hide(){const map=context.map;for(const id of ['theme','theme-construction','theme-project','theme-hit','urban-stations','urban-station-labels'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility','none');}
 async function change(mode,{silent=false}={}){
  const token=++revision;current=mode;selected=[];optionInputs=[];hide();
  const box=document.querySelector('#theme-options');box.replaceChildren();
  if(mode==='gauge'){legendItems=[];document.querySelector('#theme-note').textContent='';return;}
  try{
   document.querySelector('#theme-note').textContent='Cargando catálogo…';
   if(!catalog[mode]){const response=await fetch(definitions[mode].file);if(!response.ok)throw new Error('Catálogo no disponible');catalog[mode]=await response.json();}
   if(mode==='transit'&&!urbanData)urbanData=await loadUrban().catch(()=>null);
   if(token!==revision)return;
   const data=catalog[mode].geometry||catalog[mode];
   selected=options(mode,data).map(item=>item.id);
   for(const item of options(mode,data)){const row=document.createElement('label'),input=document.createElement('input'),sw=document.createElement('i');row.className='row';input.type='checkbox';input.value=item.id;input.checked=true;optionInputs.push(input);
    input.onchange=()=>{selected=input.checked?[...selected,item.id]:selected.filter(x=>x!==item.id);show();context.onChange?.();};
    sw.className='swatch';sw.style.setProperty('--c',item.color);row.append(input,sw,document.createTextNode(item.name));box.append(row);}
   show();if(!silent)context.onChange?.();
  }catch(error){if(token===revision)document.querySelector('#theme-note').textContent=error.message+'. Reintenta más tarde.';}
 }
 // Missing legacy selection means all (old URLs); an explicit [] means none.
 function restore(raw,{silent=false}={}){
  const data=catalog[current]?.geometry||catalog[current];
  if(!data||!['corridors','transit'].includes(current))return;
  const allowed=options(current,data).map(item=>item.id);
  const requested=Array.isArray(raw)?new Set(raw.slice(0,5000).filter(id=>typeof id==='string')):null;
  selected=requested?allowed.filter(id=>requested.has(id)):allowed;
  for(const input of optionInputs)input.checked=selected.includes(input.value);
  show();if(!silent)context.onChange?.();
 }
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
 root.AtlasThemes={URBAN_CREDIT,init,calendarExpired,change,setTransit,loadTransit,nearLines,urbanStations:()=>urbanData?.stations.features||[],state:()=>selected.slice(),restore,legend:()=>legendItems,current:()=>current,refresh:()=>{if(current!=='gauge')show();},nearbyStations,prepareConnections,stationInfo,lineCard,tentCard};
})(window);
