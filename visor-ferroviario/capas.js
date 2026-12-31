/* Capas Tren y Vías del atlas sobre el estado canónico (estado.js). Son independientes y se superponen:
   - Tren: rutas comerciales completas (servicios.json), trenes turísticos (turismo.json) y líneas de Cercanías,
     metros y tranvías (transit-catalog.json, vía themes.js). OR entre familias; los hijos solo restringen su familia.
   - Vías: tramos canónicos (IGN con atributos de datos.json y tramos de Hermes en obras o en proyecto).
     OR dentro de cada grupo y AND entre grupos; «Colorear por» y el grosor no cambian el resultado.
   Cada ruta se guarda como lista de tramos IGN y cada tramo se dibuja una vez por clave de color: los kilómetros
   físicos se cuentan sobre la unión de tramos, no por ruta. */
(function(root){
  'use strict';
  const CFG=root.AtlasConfig,E=root.AtlasEstado,TX=root.AtlasTaxonomia;
  // Marcas de Alta velocidad que el Tren separa (D09: AVE Euromed va dentro de AVE): diccionario único (taxonomia.js).
  const HIJOS_ALTA=['ave','avlo','iryo','ouigo'],BRANDS=()=>HIJOS_ALTA.map(id=>TX.get('marca',id)).filter(Boolean);
  const number=new Intl.NumberFormat('es-ES');
  const $=s=>document.querySelector(s);
  let map,dataset,showInfo,onChange,legacy;
  let S=E.initial();
  const ui={variant:null,station:null,experience:null,corridor:null};
  const data={};
  // Estado de carga por recurso: idle, loading, ok o error (con mensaje y reintento). Un fallo no vacía otras capas.
  const loads={};
  const files={services:'capas/servicios.json',tourism:'capas/turismo.json',corridors:'capas/corredores.geojson',transit:'transit-catalog.json'};
  function load(key){
    const l=loads[key]??={state:'idle'};
    if(l.state==='ok')return Promise.resolve(data[key]);
    if(l.promise)return l.promise;
    l.state='loading';l.error=null;
    l.promise=fetch(files[key]).then(r=>{
      if(!r.ok)throw new Error('No se ha podido cargar '+files[key]+' (HTTP '+r.status+').');
      if((r.headers.get('content-type')||'').includes('text/html'))throw new Error('Respuesta inesperada (HTML) al cargar '+files[key]+'.');
      return r.json().catch(()=>{throw new Error('El archivo '+files[key]+' no es JSON válido.');});
    }).then(async json=>{
      if(key==='services'&&!(Array.isArray(json?.variants)&&json.stations))throw new Error('El archivo de servicios está incompleto.');
      if(dataset&&(key==='services'||key==='tourism'))await checkNetwork(json,files[key]);
      data[key]=json;l.state='ok';l.promise=null;return json;
    }).catch(e=>{l.state='error';l.error=e.message;l.promise=null;throw e;});
    return l.promise;
  }
  /* Varios ficheros señalan los tramos por su posición en datos.json. La huella del orden de IDs que guarda cada uno
     (network o meta.network, tools/rutas/huella-red.mjs) detecta una red distinta: ese fichero no se usa, en vez de
     asignar en silencio sus datos a otros tramos (A19, G05, T-04). */
  let orderHash=null;
  async function checkNetwork(json,file,features=dataset.rail.features){
    const n=json.network||json.meta?.network;if(!n)return;
    const other=()=>new Error(file+' se generó con otra versión de la red: no se usa, para no asignar sus datos a otros tramos.');
    if(n.count!==features.length)throw other();
    if(!root.crypto?.subtle)return;
    orderHash??=root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(features.map(f=>f.properties.id).join('\n')))
      .then(b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''));
    if(await orderHash!==n.order_sha256)throw other();
  }
  const loadState=key=>loads[key]?.state||'idle';
  const rail=fid=>dataset.rail.features[fid];
  const fmtDate=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'—';
  const reduced=()=>CFG.reducedMotion();
  const services=()=>data.services;

  /* ── tramos sin trenes de viajeros, con servicio por carretera (capas/sin-tren.json, tools/visor/build-sin-tren.mjs) ──
     Los horarios publicados siguen trayendo esos trenes: sin este aviso, el mapa, las fichas y el buscador los darían por
     buenos. No quita vías ni horarios. */
  const CUT_COLOR='#1d2638';   // neutro: los ocres y las rayas de color ya son de los corredores en obras
  let cuts=null,cutsPending=null;
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const activeCuts=()=>(cuts||[]).filter(c=>c.desde<=today()&&(!c.hasta||c.hasta>=today()));
  function loadCuts(){
    cutsPending??=fetch('capas/sin-tren.json').then(r=>{if(!r.ok)throw new Error('No se han podido cargar los tramos sin trenes (HTTP '+r.status+').');return r.json();}).then(async j=>{
      // Los índices solo valen con la misma red; los avisos por estación, siempre.
      let same=true;loads.cuts={state:'ok'};
      try{await checkNetwork(j,'capas/sin-tren.json');}catch(e){same=false;loads.cuts={state:'error',error:e.message};console.warn(e.message);}
      return cuts=j.tramos.map(({tramos,...c})=>{let fid=0;return {...c,fids:new Set(same?tramos.map(d=>fid+=d):[])};});
    }).catch(e=>{cutsPending=null;loads.cuts={state:'error',error:e.message};throw e;});
    return cutsPending;
  }
  const cutOnEdge=fid=>activeCuts().find(c=>c.fids.has(fid))||null;
  const cutAtStation=code=>activeCuts().find(c=>new RegExp(c.estaciones).test(String(code)))||null;
  const longDate=s=>new Date(s+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
  /* El mismo aviso en las fichas de tramo, estación y ruta y en el buscador: etiqueta bajo el título y recuadro antes de
     cualquier cifra de trenes. `last` es la frase propia de cada sitio. */
  function cutNotice(c,last='Los horarios publicados siguen contando estos trenes.'){
    const block=extra=>{
      const box=document.createElement('div'),p=document.createElement('p'),h=document.createElement('strong'),a=document.createElement('a');
      p.className='notice-text route-flag route-cut';h.textContent='Sin trenes entre '+c.nombre.replace(/ – /g,', ').replace(/, ([^,]*)$/,' y $1')+'.';
      a.href=c.url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=c.fuente;a.setAttribute('aria-label',c.fuente+' (se abre en otra pestaña)');
      p.append(h,' Renfe presta el servicio por carretera desde el '+longDate(c.desde)+'. '+c.motivo+(last?' '+last:'')+' ',a,' · comprobado el '+longDate(c.comprobado)+'.');
      box.append(p);if(extra)box.append(extra);return box;
    };
    return {chip:{label:'Sin trenes: servicio por carretera',color:CUT_COLOR},block};
  }
  const bySchedule=facts=>(facts||[]).map(f=>({...f,label:f.label+' · según el horario'}));
  function drawCuts(){
    const src=map?.getSource('sin-tren');if(!src)return;
    // Rótulos en puntos separados unos 25 km: los ejes del IGN son demasiado cortos para escribir a lo largo de la línea.
    const labels=[];
    for(const c of activeCuts())for(const f of c.fids){const p=rail(f).geometry.coordinates[0];if(!labels.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.25))labels.push(p);}
    map.getSource('sin-tren-label').setData({type:'FeatureCollection',features:labels.map(p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:p}}))});
    src.setData({type:'FeatureCollection',features:activeCuts().filter(c=>c.fids.size).map(c=>({type:'Feature',properties:{id:c.id},geometry:{type:'MultiLineString',coordinates:[...c.fids].map(f=>rail(f).geometry.coordinates)}}))});
  }
  const cutsShown=()=>activeCuts().length>0&&(S.tren.on||S.vias.on&&railOn());
  function syncCuts(){for(const id of ['sin-tren-base','sin-tren','sin-tren-label'])if(map?.getLayer(id))map.setLayoutProperty(id,'visibility',cutsShown()?'visible':'none');}

  /* ── vigencia: corte y horizonte derivados de los metadatos, no fijos en el producto ── */
  function reference(){
    const m=services()?.meta||{};
    const date=m.reference?.date||m.cutoff;
    const future=m.reference?.future_from||(date?new Date(Date.parse(date+'T12:00:00Z')+31*864e5).toISOString().slice(0,10):null);
    return {date,future};
  }
  function variantStatus(v){
    const val=v.validity,{date,future}=reference();if(!val||!date)return 'unknown';
    if(val.to<date)return 'expired';
    if(future&&val.from>=future)return 'future';
    return 'current';
  }

  /* ── rutas canónicas de Tren ───────────────────────────── */
  function familyOfVariant(v){
    // Marca del diccionario único (bloque tx que escribe tools/visor/anotar-taxonomia.mjs).
    const m=v.tx?.marca;
    if(m==='ave-euromed')return {familia:'alta',hijo:'ave'};               // D09: AVE Euromed dentro de AVE
    if(HIJOS_ALTA.includes(m))return {familia:'alta',hijo:m};
    if(m==='avant'||m==='intercity'||m==='regional')return {familia:m};
    if(m==='cercanias')return {familia:'cercanias',hijo:v.network?'renfe-'+v.network:'unknown'};
    return {familia:'unknown'};
  }
  const transitLines=()=>data.transit?.lines||[];
  // Rodalies R11 y R13–R17: familia Regional según el diccionario común (taxonomia.js), igual que Python y Node.
  // El Trambahía (tren-tranvía, renfe-31-t1) es Cercanías Cádiz según Renfe (renfe.com/…/cercanias-cadiz/tranvia-bahia-cadiz).
  const lineFamily=l=>l.mode==='regional'?'regional':l.mode==='tram-train'?'cercanias':l.mode!=='cercanias'?'urbano':(root.AtlasTaxonomia?.familiaTren?.(String(l.network_id).replace('renfe-',''),l.code)||'cercanias');
  let routeCache=null;
  function routes(){
    if(routeCache)return routeCache;
    const out=[];
    for(const v of services()?.variants||[]){
      if(variantStatus(v)!=='current')continue;
      // Las relaciones de Cercanías métricas se dibujan con su línea (transit-catalog): no se duplica el trazo.
      const f=familyOfVariant(v);out.push({id:v.id,kind:'variant',...f,edges:v.edges,relation:v.relation,draw:f.familia!=='cercanias'});
    }
    for(const e of data.tourism?.experiences||[])if(e.status==='current')out.push({id:'tur:'+e.id,kind:'experience',familia:'turistico',hijo:e.group,edges:e.edges||[],relation:'tur:'+e.id,draw:true});
    for(const l of transitLines())out.push({id:'line:'+l.id,kind:'line',familia:lineFamily(l),hijo:l.network_id,edges:[],relation:'line:'+l.id,draw:true,line:l.id,expired:Boolean(root.AtlasThemes?.calendarExpired(l,data.transit))});
    return routeCache=out;
  }
  const invalidate=()=>{routeCache=null;};
  let lastTren={ids:[],edges:[],metros:0,relations:0};
  function selectTren(){
    lastTren=E.selectTren(routes(),S,fid=>rail(fid)?.properties.attr?rail(fid).properties.length_m:0);
    return lastTren;
  }
  // Universos de los hijos según los datos cargados.
  function childUniverse(child){
    if(child==='marca')return E.TREN.marca.map(m=>({id:m.id,name:m.name}));
    if(child==='turismo')return CFG.tourism.map(t=>({id:t.id,name:t.name}));
    const mode=child==='nucleo'?'cercanias':'urbano';
    const seen=new Map();
    for(const l of transitLines())if(lineFamily(l)===mode&&!seen.has(l.network_id))seen.set(l.network_id,{id:l.network_id,name:(l.network||l.network_id)+(mode==='urbano'?' · '+(l.operator||''):'')});
    return [...seen.values()];
  }

  /* ── capas MapLibre de Tren ────────────────────────────── */
  function ensureLayers(){
    if(map.getSource('cx-lines'))return;
    const empty={type:'FeatureCollection',features:[]};
    map.addSource('cx-lines',{type:'geojson',data:empty,attribution:'Servicios: Renfe Operadora CC BY 4.0 · OUIGO'+(root.AtlasThemes?' · '+root.AtlasThemes.URBAN_CREDIT:'')});
    map.addSource('cx-highlight',{type:'geojson',data:empty});
    map.addSource('cx-stops',{type:'geojson',data:empty});
    map.addSource('vias-extra',{type:'geojson',data:empty,attribution:'Tramos en obras y en proyecto: Hermes, Ministerio de Transportes'});
    const before=map.getLayer('region-labels')?'region-labels':undefined;
    const offset=0;
    const width=['get','w'];
    // Tramos de Vías en obras (discontinuo) y en proyecto (punteado): con el color de su estado al colorear por estado; si no, con el de su corredor (gris si no tiene).
    map.addLayer({id:'vias-extra-construction',type:'line',source:'vias-extra',filter:['==',['get','f_s'],'construction'],paint:{'line-color':'#586278','line-width':['interpolate',['linear'],['zoom'],5,1.2,12,3],'line-dasharray':[4,2]}},before);
    map.addLayer({id:'vias-extra-project',type:'line',source:'vias-extra',filter:['==',['get','f_s'],'project'],layout:{'line-cap':'round'},paint:{'line-color':'#586278','line-width':['interpolate',['linear'],['zoom'],5,1.2,12,3],'line-dasharray':[0.6,2.2]}},before);
    // Tren encima de Vías: halo claro para reconocer la superposición, trazo y núcleo.
    map.addLayer({id:'cx-casing',type:'line',source:'cx-lines',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['get','casing'],'line-width':['+',['get','w'],1.3],'line-offset':offset,'line-opacity':.95}},before);
    map.addLayer({id:'cx-halo',type:'line',source:'cx-highlight',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffd166','line-width':['interpolate',['linear'],['zoom'],5,7,12,14],'line-opacity':.85}},before);
    map.addLayer({id:'cx-line',type:'line',source:'cx-lines',filter:['==',['get','dash'],0],layout:{'line-join':'round'},paint:{'line-color':['get','color'],'line-width':width,'line-offset':offset}},before);
    map.addLayer({id:'cx-line-dash',type:'line',source:'cx-lines',filter:['==',['get','dash'],1],paint:{'line-color':['get','color'],'line-width':width,'line-offset':offset,'line-dasharray':[3,2]}},before);
    // Recorrido elegido: el trazo codifica las PRESTACIONES documentadas del tramo (no el ancho).
    map.addLayer({id:'cx-sel-hs',type:'line',source:'cx-highlight',filter:['==',['get','perf'],'hs'],layout:{'line-cap':'round'},paint:{'line-color':'#1d2638','line-width':3}},before);
    map.addLayer({id:'cx-sel-conv',type:'line',source:'cx-highlight',filter:['==',['get','perf'],'conv'],paint:{'line-color':'#1d2638','line-width':3,'line-dasharray':[2,1.4]}},before);
    map.addLayer({id:'cx-sel-unknown',type:'line',source:'cx-highlight',filter:['==',['get','perf'],'unknown'],layout:{'line-cap':'round'},paint:{'line-color':'#1d2638','line-width':3,'line-dasharray':[0.4,1.6]}},before);
    // Tramos sin trenes: rayas oscuras sobre blanco, encima de Vías y de Tren, con su rótulo (no depende solo del color).
    map.addSource('sin-tren',{type:'geojson',data:empty,tolerance:.2});
    map.addLayer({id:'sin-tren-base',type:'line',source:'sin-tren',layout:{'line-join':'round',visibility:'none'},paint:{'line-color':'#fbfbfb','line-width':['interpolate',['linear'],['zoom'],5,3.4,10,6,14,8]}},before);
    map.addLayer({id:'sin-tren',type:'line',source:'sin-tren',layout:{'line-join':'round',visibility:'none'},paint:{'line-color':CUT_COLOR,'line-width':['interpolate',['linear'],['zoom'],5,2,10,3.4,14,4.6],'line-dasharray':[1.6,1.6]}},before);
    map.addSource('sin-tren-label',{type:'geojson',data:empty});
    map.addLayer({id:'sin-tren-label',type:'symbol',source:'sin-tren-label',minzoom:6.5,
      layout:{visibility:'none','text-field':'Sin trenes · por carretera','text-font':['Noto Sans Regular'],'text-size':12,
        'text-variable-anchor':['left','right','top','bottom'],'text-radial-offset':.9,'text-justify':'auto','text-padding':24},
      paint:{'text-color':CUT_COLOR,'text-halo-color':'#fbfbfb','text-halo-width':2}});
    map.addLayer({id:'cx-hit',type:'line',source:'cx-lines',paint:{'line-color':'#000','line-width':14,'line-opacity':0}},before);
    map.addLayer(
      {id:'cx-codes',type:'symbol',source:'cx-lines',minzoom:11.5,filter:['!=',['get','code'],''],
        layout:{'symbol-placement':'line','symbol-spacing':260,'text-field':['get','code'],'text-font':['Noto Sans Regular'],'text-size':11,
          'text-padding':6},
        paint:{'text-color':'#304639','text-halo-color':'#fffef9','text-halo-width':2}},
      before);
    map.addLayer({id:'vias-extra-hit',type:'line',source:'vias-extra',paint:{'line-color':'#000','line-width':12,'line-opacity':0}},before);
    map.addSource('cx-border',{type:'geojson',data:empty});
    map.addLayer({id:'cx-border',type:'symbol',source:'cx-border',minzoom:6.2,
      layout:{'text-field':['get','label'],'text-font':['Noto Sans Regular'],'text-size':12,'text-anchor':['get','anchor'],
        'text-max-width':12,'text-allow-overlap':true},
      paint:{'text-color':'#273a5f','text-halo-color':'#fbfbfb','text-halo-width':2}});
    map.addLayer({id:'cx-stops',type:'circle',source:'cx-stops',minzoom:6.5,paint:{
      'circle-radius':['interpolate',['linear'],['zoom'],5,['case',['==',['get','sel'],1],4.5,2.6],10,['case',['==',['get','sel'],1],7,4.8]],
      'circle-color':'#fbfbfb','circle-stroke-color':['get','color'],'circle-stroke-width':['case',['==',['get','sel'],1],2.6,1.6],
      'circle-pitch-alignment':'viewport','circle-pitch-scale':'viewport'}});
    map.addLayer({id:'cx-stop-labels',type:'symbol',source:'cx-stops',minzoom:9,layout:{'text-field':['get','label'],'text-font':['Noto Sans Regular'],'text-size':12,
      'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':.7,'text-optional':true,'symbol-sort-key':['-',['get','rank']]},
      paint:{'text-color':'#1d2638','text-halo-color':'#fbfbfb','text-halo-width':1.8}});
    for(const id of ['cx-hit','cx-stops','vias-extra-hit']){
      map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');
      map.on('mouseleave',id,()=>map.getCanvas().style.cursor='');
    }
    map.on('click',onClick);
    let bandTimer;
    scheduleBands=()=>{clearTimeout(bandTimer);if(!bandCount)return;bandTimer=setTimeout(()=>{if(map.isMoving())scheduleBands();else renderBands();},100);};
    map.on('zoomstart',()=>{if(bandCount)hideBands();});
    const revealBands=()=>{
      if(!bandsUpdating||!geometryFresh||map.isZooming())return;
      // Con relieve, MapLibre ajusta la escala sin avisar mientras llega la elevación: se dibujan para la definitiva.
      if(Math.abs(geometryZoom-map.getZoom())>=.002)scheduleBands();else if(map.isSourceLoaded('cx-lines'))showBands();
    };
    map.getSource('cx-lines').on('data',()=>queueMicrotask(revealBands));
    map.on('sourcedata',event=>{if(event.sourceId==='cx-lines'&&event.sourceDataType==='content')revealBands();});map.on('idle',revealBands);map.on('render',()=>{if(bandsUpdating)revealBands();});
    for(const event of ['zoomend','pitchend','rotateend'])map.on(event,scheduleBands);
  }
  function edgeFeature(fid,props){return {type:'Feature',geometry:rail(fid).geometry,properties:{fid,...props}};}
  const perfOf=fid=>{const p=rail(fid)?.properties;return p?.f_p||'unknown';};
  // Clave de color de una ruta de Tren: marca en Alta velocidad, familia en el resto, tipo en turísticos.
  function trenKey(r){return r.familia==='alta'?r.hijo:r.familia==='turistico'?'tur-'+r.hijo:r.familia;}
  function trenStyle(key){
    if(key.startsWith('urban:')){const l=transitLines().find(l=>l.id===key.slice(6));return {name:(l?.network||'Metro / tranvía')+' · '+(l?.code||''),color:l?.color||'#536071',code:l?.code,width:2.6};}
    const brand=BRANDS().find(b=>b.id===key);if(brand)return {color:brand.color,width:3,name:brand.name};
    const t=CFG.trenStyles[key];if(t)return t;
    return {color:'#536071',width:2.4,name:key};
  }
  const keyOrder=()=>[...HIJOS_ALTA,...Object.keys(CFG.trenStyles)];
  let bandCount=0,bandKeys=new Set(),bandRev=0,bandsUpdating=false,bandsError=false,geometryFresh=true,geometryZoom=0,lastBandView='',scheduleBands=()=>{};
  const engine=root.AtlasServiceBands.engine();
  const bandView=()=>[map.getZoom().toFixed(3),map.getPitch().toFixed(1),map.getBearing().toFixed(1)].join('|');
  function bandVisibility(show){
    for(const [id,property,value]of [['cx-casing','line-opacity',.95],['cx-line','line-opacity',1],['cx-line-dash','line-opacity',1],['cx-codes','text-opacity',1]])if(map.getLayer(id))map.setPaintProperty(id,property,show?value:0);
    if(map.getLayer('cx-hit'))map.setFilter('cx-hit',show?null:['==',['get','key'],'__updating__']);
  }
  // Mientras se recalculan no se enseñan las anteriores: serían de otra escala o de otra selección.
  function hideBands(){bandsUpdating=true;geometryFresh=false;bandVisibility(false);drawingNote();}
  function showBands(){bandsUpdating=false;bandVisibility(true);drawingNote();}
  function drawingNote(){
    const p=$('#tren-drawing');if(!p)return;
    const text=bandsError?'No se han podido dibujar las rutas. Apaga y vuelve a encender Tren para reintentarlo.':bandsUpdating&&bandCount?'Dibujando las rutas…':'';
    if(p.textContent!==text)p.textContent=text;p.hidden=!text;
  }
  // Apagada, Tren se quita del mapa en el acto: MapLibre puede seguir procesando un trazado anterior.
  // Sin cx-stop-labels: la mantiene oculta station-labels.js, que dibuja las cartelas.
  function trenVisible(on){for(const id of ['cx-casing','cx-line','cx-line-dash','cx-hit','cx-codes','cx-stops','cx-border'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility',on?'visible':'none');}
  function commitBands(features){
    lastLines=features;geometryZoom=map.getZoom();geometryFresh=true;lastBandView=bandRev+'|'+bandView();
    if(!features.length&&bandsUpdating)showBands();
    map.getSource('cx-lines').setData({type:'FeatureCollection',features});
  }
  const viewNow=()=>({zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()});
  /* Un dibujo cada vez: si llegan más cambios mientras se calcula, solo se hace el último. Un resultado de otra
     selección o de otra escala se descarta; pedir de nuevo lo que ya se está calculando no lo interrumpe. */
  let bandsJob=null,bandsAgain=false,bandsAsked='';
  function renderBands(){
    if(!bandCount)return Promise.resolve();
    if(lastBandView===bandRev+'|'+bandView()){geometryFresh=true;map.triggerRepaint();return Promise.resolve();}
    if(bandsJob){bandsAgain=bandsAsked!==bandRev+'|'+bandView();return bandsJob;}
    return bandsJob=(async()=>{
      do{
        bandsAgain=false;const asked=bandsAsked=bandRev+'|'+bandView();
        try{
          const features=await engine.draw(viewNow());
          if(!bandCount||bandsAgain)continue;
          if(asked===bandRev+'|'+bandView())commitBands(features);else scheduleBands();
        }catch(e){console.error(e);if(!bandsAgain){bandsError=true;commitBands([]);}}
      }while(bandsAgain&&bandCount);
      bandsJob=null;   // en el mismo paso que la última comprobación: un cambio posterior empieza otro dibujo
    })();
  }
  /* Lo que decide el dibujo de Tren. Cambiar el color, el grosor o los filtros de Vías no lo altera, y rehacer las bandas
     (12.000 ejes) es lo más costoso del visor: refresh() solo las rehace si cambia esta firma. Elegir una estación o una
     ruta tampoco las cambia: solo se redibujan las paradas y el recorrido (markSelection). */
  let trenKeyDrawn=null,trenStops=[];
  const trenSignature=()=>JSON.stringify([S.tren,['services','tourism','transit'].map(loadState)]);
  function drawStops(){
    map.getSource('cx-stops').setData({type:'FeatureCollection',features:trenStops.map(s=>({type:'Feature',geometry:{type:'Point',coordinates:s.coordinates},
      properties:{sid:s.sid,label:s.name,color:s.keys.size>1?'#1d2638':s.color,rank:s.rank||s.keys.size,sel:s.sid===ui.station?1:0}}))});
  }
  function markSelection(){drawStops();renderHighlight();}
  function buildTren(){
    trenKeyDrawn=trenSignature();
    const stops=new Map();
    const result=selectTren();
    const chosen=new Set(result.ids);
    const byEdge=new Map(),extLines=new Map();
    const transit=[];
    for(const r of routes()){
      if(!chosen.has(r.id))continue;
      if(r.kind==='line'){transit.push(r.line);continue;}
      if(!r.draw)continue;
      const key=trenKey(r);
      for(const fid of r.edges){if(!rail(fid))continue;if(!byEdge.has(fid))byEdge.set(fid,new Set());byEdge.get(fid).add(key);}
      if(r.kind==='variant'){const v=variantById(r.id);for(const c of v.calls)if(!c.x)addStop(stops,c.s,key);
        // Etapas fuera de España trazadas sobre otra red oficial (SNCF Réseau): misma clave de color, una vez por geometría.
        for(const x of v.legs_ext||[])if(x)extLines.set(x.g+'|'+key,{g:x.g,key});}
      else{const e=data.tourism.experiences.find(x=>'tur:'+x.id===r.id);for(const s of e.stops||[]){const id='t:'+s.name;if(!stops.has(id))stops.set(id,{sid:id,name:s.name,coordinates:s.coordinates,color:trenStyle(key).color,keys:new Set(),rank:0});stops.get(id).keys.add(key);}}
    }
    const external=new Map();
    for(const {g,key}of extLines.values()){
      const id='ext:'+g,c=services().geometries[g];if(!c)continue;
      external.set(id,{type:'LineString',coordinates:c});
      if(!byEdge.has(id))byEdge.set(id,new Set());byEdge.get(id).add(key);
    }
    const entries=[...byEdge].map(([fid,keys])=>[fid,fid,[...keys],external.get(fid)||rail(fid).geometry]);
    const selectedTransit=new Set(transit);
    for(const [i,f]of (data.transit?.geometry?.features||[]).entries()){
      const l=transitLines().find(l=>l.id===f.properties.line_id);if(!l||!selectedTransit.has(l.id))continue;
      const family=lineFamily(l),key=family==='urbano'?'urban:'+l.id:family;
      entries.push(['line#'+i,'line:'+l.id,[key],f.geometry]);
    }
    bandRev++;bandCount=entries.length;bandKeys=new Set(entries.flatMap(e=>e[2]));bandsError=false;trenVisible(S.tren.on);
    if(bandCount){
      hideBands();
      engine.set({entries,order:keyOrder(),styles:Object.fromEntries([...bandKeys].map(k=>{const s=trenStyle(k);return [k,{color:s.color,width:s.width,code:s.code,dash:s.dash}];}))});
      renderBands();
    }else{commitBands([]);showBands();}
    map.getSource('cx-border').setData({type:'FeatureCollection',features:borders(chosen)});
    trenStops=[...stops.values()];
    // Cercanías, metros y tranvías: líneas de los GTFS de cada red (themes.js), con sus paradas.
    lastTransit=transit;
    legacy?.setTransit?.(S.tren.on?transit:[],{bands:true});
    markSelection();
  }
  let lastTransit=[];
  // Continuidad internacional: rótulo en la frontera con las paradas fuera de España que el horario cita.
  function borders(chosen){
    if(!services())return [];
    const fr=new Set(),pt=new Set();
    for(const v of services().variants){if(!chosen.has(v.id))continue;for(const name of v.international||[]){const st=Object.values(services().stations).find(s=>s.name===name);if(!st)continue;(st.coordinates[0]<-6?pt:fr).add(name);}}
    const out=[];
    if(fr.size)out.push({type:'Feature',geometry:{type:'Point',coordinates:[2.87,42.46]},properties:{label:'Frontera · LFP Perthus: trazado de OpenStreetMap (comunitario)',anchor:'left'}});
    if(pt.size)out.push({type:'Feature',geometry:{type:'Point',coordinates:[-8.65,42.05]},properties:{label:'Continúa a Portugal: '+[...pt].join(', '),anchor:'right'}});
    return out;
  }
  // Paradas comerciales: un paso sin subida ni bajada (x) no se dibuja como parada.
  function addStop(stops,sid,key){
    const s=services().stations[sid];if(!s)return;
    if(!stops.has(sid))stops.set(sid,{sid,name:s.name,coordinates:s.coordinates,color:trenStyle(key).color,keys:new Set(),rank:0});
    const stop=stops.get(sid);stop.keys.add(key);stop.rank++;
  }
  const variantById=id=>services()?.variants.find(v=>v.id===id);
  function renderHighlight(){
    const features=[];
    if(ui.variant&&services()){
      const v=variantById(ui.variant);
      if(v){
        if(v.geometry)features.push({type:'Feature',geometry:{type:'LineString',coordinates:services().geometries[v.geometry]},properties:{perf:'unknown'}});
        for(const fid of v.edges)if(rail(fid))features.push(edgeFeature(fid,{perf:perfOf(fid)}));
        for(const x of v.legs_ext||[])if(x&&services().geometries[x.g])features.push({type:'Feature',geometry:{type:'LineString',coordinates:services().geometries[x.g]},properties:{perf:'unknown'}});
      }
    } else if(ui.experience&&data.tourism){
      const e=data.tourism.experiences.find(x=>x.id===ui.experience);
      for(const fid of e?.edges||[])if(rail(fid))features.push(edgeFeature(fid,{perf:perfOf(fid)}));
    }
    map.getSource('cx-highlight')?.setData({type:'FeatureCollection',features});
  }

  /* ── Vías: facetas canónicas por tramo, expresión del mapa y selector ── */
  const GAUGE_CONFIRMED=new Set(['adif','ign']);
  /* Propiedades canónicas de un tramo IGN (se precalculan una vez al cargar datos.json). */
  function prepareSegment(f,i){
    const p=f.properties;
    let g;
    if(p.gauge_fix&&GAUGE_CONFIRMED.has(p.gauge_src))g=p.gauge_fix==='narrow'?'narrow':E.claseAncho({mm:/^\d+$/.test(p.gauge_fix)?Number(p.gauge_fix):null,categoria:p.gauge_fix==='mixed'?'mixed':undefined});
    else if(p.gauge_fix)g='unknown';                    // inferido por topología: se informa en la ficha, no se confirma
    else g=E.claseAncho({mm:p.fill_g?null:p.nominalgauge,categoria:p.gauge_category==='notApplicable'?'mixed':p.gauge_category});
    p.f_g=g;p.f_inf=p.gauge_fix&&!GAUGE_CONFIRMED.has(p.gauge_src)?p.gauge_fix:undefined;
    p.f_e=p.net||'none';
    p.f_t=p.kind||'unknown';
    p.f_p=p.perf==='hs'||p.perf==='conv'?p.perf:'unknown';
    p.f_c=p.cor?','+p.cor+',':'';          // un tramo puede estar en varios corredores: «,levante,sur,»
    p.f_s=p.st||'unknown';
    const tr=p.filter_tracks;p.f_v=/^\d+$/.test(tr)?tr:'unknown';
    const el=p.filter_electric;p.f_el=el==='yes'||el==='no'?el:'unknown';
    p.f_ej=(i!==undefined&&ejes?.lectura[i])||p.f_ej||'unknown';   // eje de Adif: capas/ejes.json (setEjes), por índice del tramo
    p.f_ejd=i!==undefined&&ejes?.metodo[i]===2?1:undefined;         // eje deducido de la línea de Adif más próxima por la red
    const vm=i!==undefined&&velocidades?.byFid.get(i);     // velocidad máxima: capas/velocidades.json (setVelocidades)
    if(vm){p.vmax=vm[0];p.vmax_src=vm[1];}
    p.f_vm=E.claseVelocidad(p.vmax);
    if(sinAbrir.has(i))p.sin_abrir=true;
    return f;
  }
  const NEVER=['==',['get','f_g'],'__ninguno__'];
  const PROP={ancho:'f_g',entidad:'f_e',tipo:'f_t',prestaciones:'f_p',corredor:'f_c',eje:'f_ej',estado:'f_s',vias:'f_v',electrificacion:'f_el',velocidad:'f_vm'};
  function canonical(f){
    const p=f.properties;
    return {id:f.properties.id,ancho:p.f_g,titular:p.f_e==='none'?null:p.f_e,gestor:p.f_e==='none'?null:p.f_e,tipo:p.f_t,prestaciones:p.f_p,
      corredores:p.f_c?p.f_c.split(',').filter(Boolean):[],eje:p.f_ej||'unknown',estado:p.f_s,vias:p.f_v,electrificacion:p.f_el,velocidad:p.f_vm||'unknown',len:p.attr?Number(p.length_m)||0:0,confirmado:!p.f_inf};
  }
  /* Expresión MapLibre equivalente a E.segmentPasses para tramos de valor único (tools/visor/test-vias-expr.mjs lo comprueba). */
  function viasExpression(state=S){
    const clauses=[];
    for(const [k,g] of Object.entries(state.vias.groups)){
      if(g.mode!=='sel')continue;
      if(k==='corredor')clauses.push(g.values.length?['any',...g.values.map(v=>['in',','+v+',',['coalesce',['get','f_c'],'']])]:NEVER);
      else clauses.push(['in',['coalesce',['get',PROP[k]],'unknown'],['literal',g.values]]);
    }
    clauses.push(['==',['coalesce',['get','sin_abrir'],false],false]);   // trazados que el IGN dibuja y aún no están abiertos
    // Capa apagada: expresión siempre falsa (MapLibre rechaza ["==",1,0] como filtro antiguo y conservaría el anterior).
    return state.vias.on?['all',...clauses]:NEVER;
  }
  let segIndex=null;
  function segments(){
    if(segIndex)return segIndex;
    const list=dataset.rail.features.filter((f,i)=>!sinAbrir.has(i)).map(canonical);
    for(const f of extraFeatures())list.push(canonical(f));
    return segIndex=list;
  }
  /* Trazados que el IGN dibuja como vía y no están abiertos (capas/en-obras.json, tools/visor/build-en-obras.mjs): salen de
     la red existente. Unos ya los representa Hermes; los demás se añaden abajo con el mismo trazo de obra. */
  let obras=null;const sinAbrir=new Set();
  function setObras(j,total){
    if(!j||j.red!==total)return;      // los índices solo valen con la misma red
    for(const l of [j.hermes,...j.obras]){let i=0;l.fids=l.tramos.map(d=>i+=d);for(const f of l.fids)sinAbrir.add(f);}
    obras=j.obras;
  }
  // Tramos en obras o en proyecto: los de Hermes (2024) y los de la lista con fuente oficial; el resto sale de Adif.
  let extra=null;
  function extraFeatures(){
    if(extra)return extra;
    if(!data.corridors)return [];
    extra=data.corridors.features.filter(f=>f.properties.status!=='service').map(f=>({type:'Feature',geometry:f.geometry,
      properties:{id:f.properties.id,f_g:'unknown',f_e:'none',f_t:'rail',f_p:'unknown',f_c:','+f.properties.corridor+',',
        cor1:f.properties.corridor,f_s:f.properties.status,f_v:'unknown',f_el:'unknown',f_vm:'unknown',attr:1,
        length_m:(f.properties.km||0)*1000,hermes:1,obra:'hermes',name:f.properties.name,branch:f.properties.branch,
        line_code:f.properties.line_code,status_source:f.properties.status_source,source_url:f.properties.source_url,
        source_date:f.properties.source_date}}));
    for(const o of obras||[])extra.push({type:'Feature',geometry:{type:'MultiLineString',coordinates:o.fids.map(i=>rail(i).geometry.coordinates)},
      properties:{id:o.id,f_g:'unknown',f_e:'none',f_t:'rail',f_p:'unknown',f_c:'',f_s:o.estado,f_v:'unknown',f_el:'unknown',f_vm:'unknown',
        attr:1,length_m:o.km*1000,hermes:1,obra:'ign',name:o.nombre,branch:o.linea,
        status_source:'trazado dibujado por el IGN, sin trenes en ningún horario publicado',source_url:o.url,source_date:o.fecha,
        source_label:o.fuente,checked:o.comprobado}});
    segIndex=null;
    return extra;
  }
  function selectVias(){return E.selectVias(segments(),S);}
  function applyVias(){
    if(!map.getLayer('rail'))return;
    const base=viasExpression();
    for(const id of ['rail','rail-hit','rail-casing','rail-state'])if(map.getLayer(id))map.setFilter(id,base);
    if(map.getLayer('rail-double'))map.setFilter('rail-double',['all',base,['==',['get','f_v'],'2']]);
    if(map.getLayer('rail-electric'))map.setFilter('rail-electric',['all',base,['==',['get','f_el'],'yes']]);
    if(map.getLayer('rail-unknown'))map.setFilter('rail-unknown',['all',base,['in',['get','f_g'],['literal',['unknown','narrow']]]]);
    map.getSource('vias-extra')?.setData({type:'FeatureCollection',features:extraFeatures()});
    for(const id of ['vias-extra-construction','vias-extra-project','vias-extra-hit'])if(map.getLayer(id))map.setFilter(id,['all',base,...(id==='vias-extra-hit'?[]:[['==',['get','f_s'],id.endsWith('construction')?'construction':'project']])]);
    applyRailStyle();
  }
  const colorDim=()=>CFG.viasColor[S.color]||CFG.viasColor.prestaciones;
  function viasColorExpr(){
    const d=colorDim(),pairs=[];for(const it of d.items)pairs.push(it.id,it.color);
    return ['case',['boolean',['feature-state','selected'],false],'#101e36',['match',['coalesce',['get',d.prop],'unknown'],...pairs,'#A0A7B2']];
  }

  /* ── fichas ───────────────────────────────────────────── */
  function variantInfo(v){
    const s=services(),commercial=v.calls.filter(c=>!c.x);
    const flags=c=>c.p?' (solo bajada)':c.d?' (solo subida)':'';
    const km={hs:0,conv:0,unknown:0,ext:0};for(const fid of v.edges){const p=rail(fid)?.properties;if(p)km[p.f_p in km?p.f_p:'unknown']+=p.length_m;}
    for(const x of v.legs_ext||[])if(x)km.ext+=x.km*1000;   // etapas fuera del IGN (SNCF Réseau u OpenStreetMap): cuentan en el recorrido
    const siblings=s.variants.filter(x=>x.relation===v.relation&&variantStatus(x)==='current');
    const fam=familyOfVariant(v),brand=BRANDS().find(b=>b.id===(fam.familia==='alta'?fam.hijo:null));
    const val=v.validity;
    const cut=activeCuts().find(c=>v.calls.some(x=>new RegExp(c.estaciones).test(String(x.s).split(':').at(-1)))),road=cut&&cutNotice(cut);
    const fields={
      'Producto':(v.published_brand||'')+(brand?' · marca '+brand.name+' de '+brand.operator:'')+' · familia '+(E.TREN.familias.find(f=>f.id===fam.familia)?.name||'sin clasificar'),
      ['Paradas comerciales ('+commercial.length+')']:commercial.map((c,i)=>(i+1)+'. '+s.stations[c.s].name+flags(c)).join('\n'),
      ...(v.calls.length>commercial.length&&{'Pasos sin parada comercial':v.calls.filter(c=>c.x).map(c=>s.stations[c.s].name).join(', ')}),
      'Esta variante':siblings.length>1?'Una de '+siblings.length+' variantes con el mismo origen y destino; cada una tiene sus propias paradas.':'Única variante vigente de esta relación.',
      'Vigencia':val?(val.note?val.note+' ':'')+'Del '+fmtDate(val.from)+' al '+fmtDate(val.to)+(v.trips?' · '+number.format(v.trips)+' circulaciones en el calendario publicado':'')+(v.calendar_note?' · '+v.calendar_note:''):'Sin calendario',
      'Recorrido':v.trace==='gtfs'?'Forma publicada en el GTFS del operador.':
        'Trazado inferido sobre la red IGN entre paradas consecutivas (no es dato del operador). Tipo de línea de los tramos: '
          +number.format(Math.round(km.hs/1000))+' km de alta velocidad, '+number.format(Math.round(km.conv/1000))+' km convencionales y '
          +number.format(Math.round(km.unknown/1000))+' km sin determinar. La marca comercial no determina ancho ni prestaciones.'+
        (v.legs_ext?.some(x=>x&&x.src==='sncf-rfn')?' Etapas en Francia sobre la red de SNCF Réseau (edición de 2022): '+v.legs_ext.filter(x=>x&&x.src==='sncf-rfn').reduce((a,x)=>a+x.km,0).toFixed(0)+' km'+(v.legs_ext.some(x=>x?.exceptions)?', con un empalme registrado en Sète':'')+'.':'')+
        (v.legs_ext?.some(x=>x?.comunitario)?' '+v.legs_ext.filter(x=>x?.comunitario).reduce((a,x)=>a+x.km,0).toFixed(0)+' km con geometría COMUNITARIA de OpenStreetMap, donde no hay geometría oficial abierta: sección francesa de LFP Perthus o Portugal.':'')+
        (v.pending_segments
          ?' '+v.pending_segments+' de '+v.segments
            +' etapas sin trazado verificable en ninguna fuente integrada (IGN, SNCF Réseau u OpenStreetMap): no se dibujan y la ruta no se presenta como completa.'
          :'')
          +(v.international?' Paradas fuera de España: '+v.international.join(', ')+'.':''),
      ...(v.madrid_assumed&&{'Estación de Madrid':'El horario oficial solo dice «Madrid»; la estación se asigna por corredor (Atocha o Chamartín) y no está confirmada para esta relación.'}),
      ...(v.notice&&{'Aviso':v.notice.text+' · '+v.notice.source+' (consulta '+fmtDate(v.notice.consulted)+')'}),
      ...(v.verification?.level==='comunitario'&&{'Fuente':'GTFS comunitario, no oficial. '+v.verification.note}),
      ...(v.legs_ext?.some(x=>x?.comunitario)&&{'Geometría comunitaria':'Parte del trazado procede de OpenStreetMap (ODbL), no de un gestor oficial; no acredita titularidad, ancho ni prestaciones.'})
    };
    if(v.numbers?.length)fields['Números de tren ('+v.numbers.length+')']=v.numbers.join(', ');
    if(v.aliases?.length)fields['Denominación anterior']=v.aliases.join(', ');
    const title=s.stations[v.calls[0].s].name+' → '+s.stations[v.calls.at(-1).s].name;
    const total=(km.hs+km.conv+km.unknown+km.ext)/1000;
    const opts={subtitle:v.operator,extra:road?.block(),chips:[{label:v.published_brand||brand?.name||'Ruta',color:trenStyle(trenKey({...fam})).color},...(road?[road.chip]:[])],
       facts:[{value:String(commercial.length),label:'paradas comerciales'},{value:number.format(Math.round(total))+' km',label:'recorrido dibujado'},...(v.trips?[{value:number.format(v.trips),label:'circulaciones'}]:[])]};
    showInfo('Ruta · '+(v.published_brand||'Tren'),title,fields,opts);
    root.AtlasOffer?.forVariant(v).then(o=>{
      if(!o||ui.variant!==v.id||$('#info').hidden)return;
      const {['Paradas comerciales ('+commercial.length+')']:_,...rest}=fields;
      const speed=total>0&&!v.pending_segments&&v.trace!=='gtfs'?Math.round(total/(o.duration/60)):null;
      const scroll=$('#info').scrollTop;
      showInfo('Ruta · '+(v.published_brand||'Tren'),title,rest,{...opts,extra:road?road.block(o.block):o.block,keepFocus:true,facts:[
        {value:number.format(o.trains),label:o.trains===1?'tren con estas paradas':'trenes con estas paradas'},
        {value:root.AtlasOffer.dur(o.duration),label:'duración habitual'},
        speed?{value:speed+' km/h',label:'velocidad comercial'}:{value:String(commercial.length),label:'paradas comerciales'}]});
      $('#info').scrollTop=scroll;
    }).catch(e=>console.warn(e));
  }
  function selectVariant(id){ui.variant=id;ui.experience=null;ui.corridor=null;renderHighlight();const v=variantById(id);variantInfo(v);
    fit(v.calls.map(c=>services().stations[c.s].coordinates));onChange?.();}
  function fit(points){if(!points.length)return;const lons=points.map(p=>p[0]),lats=points.map(p=>p[1]);
    map.fitBounds([[Math.min(...lons),Math.min(...lats)],[Math.max(...lons),Math.max(...lats)]],
      {
        padding:CFG.phoneLandscape()?{top:20,bottom:20,left:20,right:Math.round(Math.min(360,window.innerWidth*.48))}
          :CFG.compact()?{top:40,bottom:Math.round(window.innerHeight*.5),left:24,right:24}
          :{top:60,bottom:60,left:340,right:340},
        maxZoom:11,duration:reduced()?0:700});
  }
  function relationButtons(variants){
    const groups=new Map();
    for(const v of variants){if(!groups.has(v.relation))groups.set(v.relation,[]);groups.get(v.relation).push(v);}
    // Todas las relaciones: el límite es de presentación con desplazamiento, no se pierde ninguna.
    return [...groups.values()].sort((a,b)=>b.length-a.length).map(list=>{
      const v=list[0],label=(v.published_brand||'')+' · '+v.origin+' → '+v.destination+(list.length>1?' ('+list.length+' variantes)':'');
      return {label,action:()=>selectVariant(v.id)};
    });
  }
  function stationInfo(sid){
    if(String(sid).startsWith('t:')){
      const name=sid.slice(2),list=(data.tourism?.experiences||[]).filter(x=>x.status==='current'&&x.stops.some(s=>s.name===name));
      showInfo('Estación · trenes turísticos',name,{'Experiencias con salida o parada aquí':list.map(x=>x.name).join(' · ')},
        {actionsLabel:'Experiencias',actions:list.map(x=>({label:x.name,action:()=>experienceInfo(x)}))});
      return;
    }
    const s=services(),st=s?.stations[sid];if(!st)return;ui.station=sid;
    root.AtlasVisor?.selectStation({type:'Feature',geometry:{type:'Point',coordinates:st.coordinates},properties:{sid,label:st.name}});
    const calling=s.variants.filter(v=>variantStatus(v)==='current'&&v.calls.some(c=>c.s===sid&&!c.x));
    const fams=[...new Set(calling.map(v=>E.TREN.familias.find(f=>f.id===familyOfVariant(v).familia)?.name).filter(Boolean))];
    const relations=new Set(calling.map(v=>v.relation)).size;
    const catalog=dataset.stations.features.find(f=>String(f.properties.CODIGO)===String(st.official_id))?.properties;
    const rank=relations>=60?'Nudo principal de la red':relations>=20?'Estación de primer nivel':relations>=5?'Estación con servicio regular':relations?'Servicio limitado':'Sin servicio integrado';
    const destinations=[...new Set(calling.flatMap(v=>[v.origin,v.destination]))].filter(n=>n&&n!==st.name).length;
    const ops=[...new Set(calling.map(v=>v.operator).filter(Boolean))];
    const fields={
      'Código':st.official_id?st.official_id+' · '+String(sid).split(':')[0]:undefined,
      'Operadores con parada':ops.join(' · ')||undefined,
      'Servicios con parada':fams.join(' · ')||undefined,
      'Importancia en la red':rank+' · '+number.format(relations)+' rutas con parada comercial en el horario vigente',
      'Dirección':catalog?.DIRECION,
      'Ubicación corregida':catalog?.place_fix,
      'Conexiones con otros transportes':root.AtlasVisor?.connections(st.coordinates)
    };
    const cut=cutAtStation(st.official_id)&&cutNotice(cutAtStation(st.official_id)),mark=cut?bySchedule:f=>f;
    const opts={subtitle:catalog?[catalog.POBLACION,catalog.PROVINCIA||(catalog.PAIS!=='ESPAÑA'&&catalog.PAIS)].filter(Boolean).join(' · '):(st.spain===false?'Fuera de España':undefined),
      chips:cut?[cut.chip]:[],extra:cut?.block(),
      facts:mark([{value:number.format(relations),label:'rutas con parada'},{value:number.format(destinations),label:'orígenes y destinos'}]),
      actionsLabel:'Rutas con parada',actions:relationButtons(calling)};
    showInfo('Estación',st.name,fields,opts);
    markSelection();onChange?.();
    root.AtlasOffer?.forStation(sid).then(o=>{
      if(!o||ui.station!==sid||$('#info').hidden||$('#name').textContent!==st.name)return;
      const scroll=$('#info').scrollTop;
      showInfo('Estación',st.name,fields,{...opts,facts:mark(o.facts),extra:cut?cut.block(o.block):o.block,keepFocus:true});
      $('#info').scrollTop=scroll;
    }).catch(e=>console.warn(e));
  }
  function extraInfo(p){
    const own=p.obra==='ign',day=s=>s?new Date(s+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'}):'';
    showInfo(own?'Vías · línea sin abrir':'Vías · corredor '+(E.CORREDOR.find(c=>c.id===p.cor1)?.name||''),own?p.name:p.branch||p.name,{
      'Tramo':own?p.branch:p.name,'Longitud':own?number.format(Math.round(p.length_m/1000))+' km dibujados por el IGN':undefined,'Estado':E.ESTADO.find(x=>x.id===p.f_s)?.name+' · '+(p.status_source||''),'Línea':p.line_code,
      'Fuente':own?p.source_label+', '+day(p.source_date)+' (comprobado el '+day(p.checked)+')':'Hermes · Ministerio de Transportes ('+p.source_date+'). El catálogo de tramos en servicio de Adif no incluye los tramos en obras o en proyecto.',
      'Atributos':'Ancho, titularidad y prestaciones sin determinar en esta fuente.'},{chips:[{label:E.ESTADO.find(x=>x.id===p.f_s)?.name}]});
  }
  function tourismBlock(e,m){
    const box=document.createElement('div');box.className='tour';
    if(e.summary){const p=document.createElement('p');p.className='tour-summary';p.textContent=e.summary;box.append(p);}
    const seen=new Set(),links=[];
    const add=(label,url)=>{if(/^https:\/\//i.test(url)&&!seen.has(url)){seen.add(url);links.push({label,url});}};
    add('Web oficial',e.url);
    for(const id of e.sources||[]){const s=m.sources[id];if(!s)continue;add(/\.pdf$/i.test(s.url)?'Folleto (PDF)':s.title.replace(/^Renfe · |^Fundación de los Ferrocarriles Españoles · /,''),s.url);}
    if(links.length){const nav=document.createElement('div');nav.className='tour-links';
      for(const [i,l] of links.entries()){const a=document.createElement('a');a.href=l.url;a.target='_blank';a.rel='noopener noreferrer';a.className=i===0?'primary':'';a.textContent=l.label;a.setAttribute('aria-label',l.label+' (se abre en otra pestaña)');nav.append(a);}
      box.append(nav);}
    if(e.itinerary?.length){const h=document.createElement('h3');h.className='tour-h';h.textContent=e.group==='multi'?'Día a día':'Programa';
      const ol=document.createElement('ol');ol.className='tour-days';for(const d of e.itinerary){const li=document.createElement('li');li.textContent=d;ol.append(li);}box.append(h,ol);}
    return box.childElementCount?box:undefined;
  }
  function experienceInfo(e){
    ui.experience=e.id;ui.variant=null;ui.corridor=null;renderHighlight();
    const m=data.tourism.meta,group=CFG.tourism.find(t=>t.id===e.group);
    const statusText={current:'Oferta vigente',unconfirmed:'Sin oferta vigente confirmada',historical:'Histórico'}[e.status];
    const fields={...(e.programme&&{'Programa':e.programme}),'Estado':statusText,...(e.calendar&&{'Calendario':e.calendar}),...(e.schedule&&{'Horario':e.schedule}),
      ...(e.price&&{'Precio':e.price+' ('+(e.price_checked||'consultado el '+fmtDate(m.consulted_extra||m.consulted))+')'}),...(e.includes?.length&&{'Incluye':e.includes.join(' · ')}),...(e.train&&{'Tren':e.train}),...(e.capacity&&{'Plazas':e.capacity}),
      ...(e.stops?.length&&{'Estaciones ferroviarias citadas':e.stops.map(s=>s.name).join(' → ')}),...(e.stations_note&&{'Nota sobre las estaciones':e.stations_note}),
      ...(e.bus&&{'Fuera de la vía':e.bus}),...(e.note&&{'Nota':e.note}),
      'Trazado':e.edges?.length?'Vía entre las estaciones citadas, inferida sobre la red IGN. Los traslados en autocar no se dibujan.':'Sin recorrido ferroviario publicado: solo se marca la estación de salida.'};
    const facts=[...(e.days?[{value:e.days,label:'duración'}]:[]),...(e.stops?.length?[{value:String(e.stops.length),label:'estaciones citadas'}]:[])].slice(0,3);
    showInfo('Tren turístico',e.name,fields,{subtitle:e.organizer,chips:[{label:group?.name,color:group?.color},{label:statusText}],facts,extra:tourismBlock(e,m)});
    if(e.stops?.length)fit(e.stops.map(s=>s.coordinates));
    onChange?.();
  }
  async function onClick(e){
    if(root.AtlasCross?.state()?.on)return;
    if(root.AtlasInfrastructure?.hit(e.point)||root.AtlasTransport?.hit(e.point))return;
    const box=[[e.point.x-6,e.point.y-6],[e.point.x+6,e.point.y+6]];
    const stops=map.queryRenderedFeatures(box,{layers:['cx-stops']});
    if(stops.length){
      const sid=stops[0].properties.sid;
      if(sid.startsWith('t:')){const name=sid.slice(2);const list=(data.tourism?.experiences||[]).filter(x=>x.status==='current'&&x.stops.some(s=>s.name===name));
        if(list.length===1)experienceInfo(list[0]);else showInfo('Estación · trenes turísticos',name,{'Experiencias con salida o parada aquí':list.map(x=>x.name).join('\n')},{actionsLabel:'Experiencias',actions:list.map(x=>({label:x.name,action:()=>experienceInfo(x)}))});}
      else{await Promise.all([root.AtlasThemes?.prepareConnections(),root.AtlasTransport?.load()]).catch(()=>{});stationInfo(sid);}
      return;
    }
    if(map.getLayer('stations')&&map.getLayoutProperty('stations','visibility')!=='none'&&map.queryRenderedFeatures(e.point,{layers:['stations']}).length)return;
    const lines=map.queryRenderedFeatures(box,{layers:['cx-hit']});
    if(!lines.length){const x=map.queryRenderedFeatures(box,{layers:['vias-extra-hit']});if(x.length)extraInfo(x[0].properties);return;}
    const hit=lines[0].properties;
    if(hit.key?.startsWith('urban:')){legacy?.lineCard?.({line_id:hit.key.slice(6)});return;}
    let fids=hit.fids;try{if(typeof fids==='string')fids=JSON.parse(fids);}catch{fids=null;}
    fids=Array.isArray(fids)?fids:[hit.fid];
    const fid=hit.fid;
    const chosen=new Set(lastTren.ids);
    const list=routes().filter(r=>chosen.has(r.id)&&r.draw&&(r.edges.some(id=>fids.includes(id))||fids.includes('line:'+r.line)||(typeof fid==='string'&&fid.startsWith('ext:')&&variantById(r.id)?.legs_ext?.some(x=>x&&'ext:'+x.g===fid))));
    if(!list.length)return;
    const lineRoutes=list.filter(r=>r.kind==='line');
    if(list.length===1&&lineRoutes.length){legacy?.lineCard?.({line_id:lineRoutes[0].line});return;}
    const lineActions=lineRoutes.map(r=>{const l=transitLines().find(l=>l.id===r.line);return{label:[l?.network,l?.code,l?.name!==l?.code?l?.name:null].filter(Boolean).join(' · '),action:()=>legacy?.lineCard?.({line_id:r.line})};});
    const exps=list.filter(r=>r.kind==='experience'),vars=list.filter(r=>r.kind==='variant').map(r=>variantById(r.id));
    if(vars.length===1&&!exps.length&&!lineRoutes.length){selectVariant(vars[0].id);return;}
    if(exps.length===1&&!vars.length&&!lineRoutes.length){experienceInfo(data.tourism.experiences.find(x=>'tur:'+x.id===exps[0].id));return;}
    const keys=[...new Set(list.map(r=>trenStyle(trenKey(r)).name))];
    const counts=[vars.length&&number.format(new Set(vars.map(v=>v.relation)).size)+' relaciones, '+number.format(vars.length)+' variantes',lineRoutes.length&&number.format(lineRoutes.length)+' líneas',exps.length&&number.format(exps.length)+' trenes turísticos'].filter(Boolean);
    showInfo('Tramo compartido','Rutas que pasan por aquí',{'Marcas o servicios':keys.join(' · '),'Rutas vigentes':counts.join(' · ')+'. Elige una para ver sus paradas.',
      'Trazado':'Cada ficha indica su fuente y si el trazado es publicado o inferido.'},{actions:[...relationButtons(vars),...lineActions,...exps.map(r=>{const x=data.tourism.experiences.find(y=>'tur:'+y.id===r.id);return {label:'Turístico · '+x.name,action:()=>experienceInfo(x)};})]});
  }

  /* ── panel: grupos con modo explícito ─────────────────── */
  function note(text,cls='muted'){const p=document.createElement('p');p.className=cls;p.textContent=text;return p;}
  function setState(next,{silent}={}){S=next;refresh(silent);}
  /* Grupo de casillas: «Todas» vuelve a Todos (no restringe); «Ninguna» es una selección vacía (cero resultados). */
  function groupControl({layer,group,title,items,counts,parent}){
    const g=S[layer].groups[group]||E.ALL(),universe=items.map(i=>i.id);
    const fs=document.createElement('fieldset');fs.className='group'+(parent?' child':'');fs.dataset.group=layer+':'+group;
    const lg=document.createElement('legend');lg.textContent=title;fs.append(lg);
    const tools=document.createElement('div');tools.className='group-tools';
    const mode=document.createElement('span');mode.className='group-mode';
    const selected=g.mode==='sel'?g.values.filter(v=>universe.includes(v)).length:universe.length;
    mode.textContent=g.mode==='all'?'Todas':selected+' de '+universe.length;
    for(const [label,act] of [['Todas',()=>E.clearGroup(S,layer,group)],['Ninguna',()=>E.setGroup(S,layer,group,E.sel([]))]]){
      const b=document.createElement('button');b.type='button';b.className='link';b.textContent=label;b.setAttribute('aria-label',label+': '+title);
      b.onclick=()=>setState(act());tools.append(b);}
    tools.append(mode);fs.append(tools);
    for(const item of items){
      const row=document.createElement('label'),input=document.createElement('input'),sw=document.createElement('i'),name=document.createElement('span'),count=document.createElement('span');
      row.className='row';input.type='checkbox';input.value=item.id;input.checked=E.matchGroup(g,item.id)&&!(g.mode==='sel'&&!g.values.includes(item.id));
      input.onchange=()=>setState(E.toggleValue(S,layer,group,item.id,universe));
      sw.className='swatch'+(item.dash?' dashed':'');sw.style.setProperty('--c',item.color||'#9aa8bc');
      name.textContent=item.name;count.className='count';count.textContent=counts?.get?.(item.id)!==undefined?number.format(counts.get(item.id)):(counts?.[item.id]??'');
      row.append(input,sw,name,count);fs.append(row);
    }
    if(E.isEmpty(g))fs.append(note('Selección vacía: este grupo no admite ningún valor y la capa devuelve cero resultados.','notice-text'));
    return fs;
  }
  function layerSwitch(layer,label,hint){
    const wrap=document.createElement('div');wrap.className='layer layer-head'+(S[layer].on?' is-on':'');
    const l=document.createElement('label');l.className='layer-main';
    const i=document.createElement('input');i.type='checkbox';i.setAttribute('role','switch');i.checked=S[layer].on;i.dataset.capa=layer;
    i.onchange=()=>setState(E.setLayer(S,layer,i.checked));
    const t=document.createElement('span');t.className='layer-text';const n=document.createElement('span');n.className='layer-name';n.textContent=label;const s=document.createElement('small');s.textContent=hint;t.append(n,s);
    l.append(i,t);wrap.append(l);return wrap;
  }
  function loadNotice(keys,box){
    for(const key of keys){
      const st=loadState(key);
      if(st==='loading'){box.append(note('Cargando '+{services:'horarios',tourism:'trenes turísticos',transit:'líneas urbanas',corridors:'corredores'}[key]+'…','muted status-line'));}
      if(st==='error'){
        const d=document.createElement('div');d.className='notice load-error';d.setAttribute('role','alert');
        d.append(note(loads[key].error+' Lo demás sigue disponible; no significa que no haya oferta.','notice-text'));
        const b=document.createElement('button');b.type='button';b.textContent='Reintentar';b.onclick=()=>{ensureData(true);};d.append(b);box.append(d);
      }
    }
  }
  function renderTren(){
    const box=$('#tren-panel');if(!box)return;box.replaceChildren();
    box.append(layerSwitch('tren','Tren','Rutas comerciales completas entre sus extremos'));
    loadNotice(['services','tourism','transit'],box);
    const drawing=note('','muted status-line');drawing.id='tren-drawing';drawing.setAttribute('role','status');box.append(drawing);drawingNote();
    const counts={};const rel=new Map();
    for(const r of routes()){if(!rel.has(r.familia))rel.set(r.familia,new Set());rel.get(r.familia).add(r.relation);}
    for(const f of E.TREN.familias)counts[f.id]=rel.get(f.id)?number.format(rel.get(f.id).size)+(f.id==='cercanias'||f.id==='urbano'?' líneas y relaciones':' rutas'):'0';
    box.append(groupControl({layer:'tren',group:'familia',title:'Familias',items:E.TREN.familias.map(f=>({...f,color:trenStyle(f.id==='alta'?'ave':f.id==='turistico'?'tur-multi':f.id).color}))
      ,counts}));
    for(const f of E.TREN.familias){
      const child=E.HIJOS[f.id];if(!child)continue;
      const items=childUniverse(child).map(i=>({...i,color:trenStyle(child==='marca'?i.id:child==='turismo'?'tur-'+i.id:f.id).color}));
      if(!items.length)continue;
      const c=new Map();for(const r of routes())if(r.familia===f.id)c.set(r.hijo,(c.get(r.hijo)||0)+1);
      const d=document.createElement('details');d.className='inline child-group';d.dataset.group='tren:'+child+':lista';
      d.open=openLists.get(child)??(E.matchGroup(S.tren.groups.familia,f.id)&&S.tren.groups.familia.mode==='sel');
      const s=document.createElement('summary');s.textContent=f.name+': '+{marca:'marcas',nucleo:'núcleos',red:'redes',turismo:'tipos'}[child];s.onclick=()=>openLists.set(child,!d.open);d.append(s);
      d.append(groupControl({layer:'tren',group:child,title:{marca:'Marcas',nucleo:'Núcleos de Cercanías',red:'Redes de metro y tranvía',turismo:'Tipos de viaje'}[child],items,counts:c,parent:f.id}));
      box.append(d);
    }
    const r=lastTren;
    if(S.tren.on){
      box.append(note(number.format(r.relations)+' relaciones o líneas seleccionadas · '+number.format(Math.round(r.metros/1000))+' km físicos únicos dibujados (sin contar dos veces un tramo compartido).','muted'));
      if(!r.ids.length)box.append(note(r.reason==='empty-group'?'Hay un grupo con la selección vacía: devuelve cero rutas. Usa «Todas» para quitar la restricción.':'Ninguna ruta cumple esta combinación.','muted status-line'));
    }
    const m=services()?.meta;
    if(m&&E.matchGroup(S.tren.groups.familia,'alta')){
      if(m.iryo_note)box.append(note('iryo: '+m.iryo_note));
      if(m.ouigo_note)box.append(note('OUIGO: '+m.ouigo_note));
    }
    if(m?.cutoff)box.append(note('Horario de referencia: '+fmtDate(reference().date)+'. Solo se dibujan variantes vigentes en esa fecha; las que empiezan después del '+fmtDate(reference().future)+' se tratan como futuras.'));
  }
  function renderVias(){
    const box=$('#vias-panel');if(!box)return;box.replaceChildren();
    box.append(layerSwitch('vias','Vías','Tramos de toda España con sus atributos documentados'));
    // Colorear por: presentación independiente del filtro.
    const seg=document.createElement('div');seg.className='segmented dims';seg.setAttribute('role','radiogroup');seg.setAttribute('aria-label','Colorear las vías por');
    for(const id of E.COLOR){const d=CFG.viasColor[id];if(!d)continue;
      const l=document.createElement('label'),i=document.createElement('input');i.type='radio';i.name='vias-color';i.value=id;i.checked=S.color===id;
      i.onchange=()=>setState(E.setColor(S,id));l.append(i,document.createTextNode(' '+d.name));seg.append(l);}
    const h=document.createElement('p');h.className='type-group';h.textContent='Colorear por';box.append(h,seg);
    if(S.color==='velocidad')box.append(note(velocidadNote()));
    const segs=segments(),order=['corredor','eje','estado','ancho','entidad','tipo','prestaciones','velocidad','electrificacion','vias'];
    for(const key of order){
      const def=E.GRUPOS_VIAS[key];
      const counts=E.facetCounts(segs,S,key);
      const palette=CFG.viasColor[{ancho:'ancho',entidad:'entidad',tipo:'tipo',prestaciones:'prestaciones',estado:'estado',velocidad:'velocidad'}[key]]?.items||[];
      const items=def.items.map(i=>({...i,color:palette.find(p=>p.id===i.id)?.color||(key==='corredor'?CFG.corridors.find(c=>c.id===i.id)?.color:undefined),name:i.name+(key==='entidad'&&i.id!=='none'?' · '+E.AMBITO.find(a=>a.id===i.ambito)?.name.replace('Ámbito ',''):'')}));
      const fs=groupControl({layer:'vias',group:key,title:def.name,items,counts});
      if(key==='entidad')fs.append(note('Coincide con el titular o el gestor documentado. «Privada» depende del titular; «Sin dato» no se cuenta como privada.'));
      if(key==='ancho')fs.append(note('Solo una medida confirmada (Adif o IGN) da Métrico, Estándar o Ibérico. El ancho inferido por la topología queda «Sin dato» y se indica en la ficha.'));
      if(key==='corredor')fs.append(note('Gran eje de alta velocidad al que pertenece el tramo, con sus obras y proyectos. Un tramo puede estar en varios. No es el eje de Adif, que agrupa las líneas por su código.'));
      if(key==='prestaciones')fs.append(note('Alta velocidad o convencional según el catálogo de Adif. No es la velocidad del tramo, que va en «Velocidad máxima».'));
      if(key==='velocidad')fs.append(note(velocidadNote()));
      if(key==='electrificacion'&&electrificacion)
        fs.append(note('Dato del IGN, completado con la línea de Adif. En '
          +number.format(Math.round(electrificacion.tramos_yes_km+electrificacion.tramos_no_km))
          +' km se usa el registro europeo RINF, porque OpenStreetMap coincide con él. En otros '
          +number.format(Math.round(electrificacion.discrepan_yes_km+electrificacion.discrepan_no_km))
          +' km el RINF declara otra cosa sin que OpenStreetMap lo confirme: se deja el valor anterior y la ficha del tramo lo dice.'));
      if(key==='eje')
        fs.append(note(ejesState==='ok'
          ?'Agrupa las líneas de Adif por su código. Solo '+number.format(ejes.meta.cobertura.km_adif_directo)+' de '
            +number.format(ejes.meta.cobertura.km_adif_con_eje)
            +' km tienen línea conocida: en el resto, el eje se deduce de la línea más próxima siguiendo la vía, y la ficha lo dice. Las redes que no son de Adif quedan «Sin eje».'
          :ejesState==='error'?'No se han podido cargar los ejes: todos los tramos cuentan como «Sin eje».'
          :'Cargando los ejes de Adif…'));
      if(key==='estado')
        fs.append(note('Describe la infraestructura, no si hoy pasan trenes: eso lo dicen la ficha del tramo y la capa Tren. Vía existente: '
          +'tramo del catálogo de Adif o de una red con horario vigente. En construcción y en proyecto: Hermes 2024 y, si '
          +'no lo recoge, un anuncio oficial que cita la ficha. Los trazados que el IGN dibuja como vía sin estar abiertos '
          +'no cuentan como red existente. Los tramos sin dato no entran al elegir un estado.'));
      box.append(fs);
    }
  }
  /* Los paneles se rehacen enteros en cada cambio: el foco vuelve al mismo control y las listas que la persona ha abierto o
     cerrado se quedan como estaban. Sin esto, con teclado había que empezar de nuevo tras cada casilla. */
  const openLists=new Map();
  const controlKey=n=>[n.closest('[data-group]')?.dataset.group,n.tagName,n.type,n.name,n.dataset.capa,n.matches('input')?n.value:n.tagName==='SUMMARY'?'':n.textContent].join('|');
  function keepFocus(selector,draw){
    const box=$(selector),active=document.activeElement,key=box?.contains(active)?controlKey(active):null;draw();
    if(key!==null&&document.activeElement!==active)[...box.querySelectorAll('input,button,select,summary')].find(n=>controlKey(n)===key)?.focus({preventScroll:true});
  }
  function renderPanels(){keepFocus('#tren-panel',renderTren);keepFocus('#vias-panel',renderVias);}

  /* ── leyenda: nombra el atributo realmente codificado ── */
  function legendItems(){
    const out=[];
    if(S.tren.on){
      const keys=bandKeys;
      for(const k of keyOrder())if(keys.has(k)){const st=trenStyle(k);out.push({name:'Tren · '+st.name,color:st.color,dash:!!st.dash});}
      for(const id of lastTransit){const l=transitLines().find(l=>l.id===id);if(l&&lineFamily(l)==='urbano')out.push({name:'Tren · '+l.network+' · '+l.code,color:l.color||'#727C8B',group:'urban',outline:root.AtlasServiceBands.casing(l.color)==='#657365'});}
    }
    if(S.vias.on){const d=colorDim(),r=lastVias;const present=new Set(r?.present||[]);
      for(const it of d.items)if(!present.size||present.has(it.id))out.push({name:'Vías · '+d.name.toLowerCase()+': '+it.name,color:it.color,...(S.color==='estado'&&{construction:{dash:true},project:{pattern:'project'}}[it.id])});}
    if(cutsShown())out.push({name:'Sin trenes: servicio por carretera',color:CUT_COLOR,dash:true});
    return out;
  }
  function transitLegend(){
    return lastTransit.map(id=>{
      const l=transitLines().find(l=>l.id===id);
      if(!l)return null;
      const key=lineFamily(l)==='urbano'?'urban:'+id:lineFamily(l),st=trenStyle(key);
      return {name:(l.network||'Red')+' · '+l.code,color:st.color,outline:root.AtlasServiceBands.casing(st.color)==='#657365'};
    }).filter(Boolean);
  }
  function legend(container){
    const items=legendItems().filter(item=>item.group!=='urban');
    const h=document.createElement('strong');h.textContent=[S.tren.on&&'Tren',S.vias.on&&'Vías coloreadas por '+colorDim().name.toLowerCase()].filter(Boolean).join(' · ')||'Sin capas ferroviarias';container.append(h);
    const ul=document.createElement('ul'),row=document.createElement('ul');ul.className='legend-cols';row.className='legend-row';
    // el título ya dice «velocidad máxima»
    for(const item of items){
      const li=document.createElement('li'),sw=document.createElement('i');
      sw.className='swatch'+(item.pattern==='project'?' dotted':item.dash?' dashed':'');
      sw.style.setProperty('--c',item.color);
      li.append(sw,document.createTextNode(S.color==='velocidad'&&!S.tren.on?item.name.replace(/^Vías · [^:]+: /,''):item.name));
      ul.append(li);
    }
    if(S.vias.on){
      if(S.color!=='estado')
        for(const [name,cls] of [['En obras (color de su corredor)',' dashed'],['En proyecto (color de su corredor)',' dotted']]){
          const li=document.createElement('li'),sw=document.createElement('i');sw.className='swatch'+cls;
          sw.style.setProperty('--c','#586278');li.append(sw,document.createTextNode(name));row.append(li);}
      if(S.grosor!=='traffic')
        for(const [name,cls] of [['Vía doble (trazo grueso)',' thick'],['Electrificada (marcas al acercar)',' ticks']]){
          const li=document.createElement('li'),sw=document.createElement('i');sw.className='swatch'+cls;
          sw.style.setProperty('--c','#586278');li.append(sw,document.createTextNode(name));row.append(li);}
    }
    if(S.tren.on){const li=document.createElement('li'),sw=document.createElement('i');sw.className='stop-key';li.append(sw,document.createTextNode('Parada comercial'));row.append(li);}
    if(ui.variant||ui.experience)
      for(const [name,cls] of [['Recorrido elegido · alta velocidad documentada',''],
        ['Recorrido elegido · convencional documentada',' dashed'],['Recorrido elegido · prestaciones sin determinar',' dotted']]){
        const li=document.createElement('li'),sw=document.createElement('i');sw.className='swatch'+cls;
        sw.style.setProperty('--c','#1d2638');li.append(sw,document.createTextNode(name));row.append(li);}
    container.append(ul);if(row.childElementCount)container.append(row);return true;
  }

  /* ── trazo: color por la clasificación elegida y grosor por vías o por tráfico ── */
  const DOUBLE=['==',['get','f_v'],'2'];
  const TRAINS=['coalesce',['feature-state','trains'],0];
  const FLOW_STOPS=[[5,.2,.22],[9,.45,.3],[13,1,.4],[16,2,.5]];
  const FLOW_WIDTH=['interpolate',['linear'],['zoom'],...FLOW_STOPS.flatMap(([z,a,b])=>[z,['case',['>',TRAINS,0],['+',a,['*',b,['sqrt',TRAINS]]],a*.8]])];
  let traffic=null,trafficPending=null;
  const railOn=()=>document.querySelector('[data-layer="rail"]')?.checked!==false;
  function applyRailStyle(){
    syncCuts();   // también al apagar Vías desde el panel, que solo pasa por aquí
    if(!map?.getLayer('rail'))return;
    const flow=S.grosor==='traffic'&&Boolean(traffic),color=viasColorExpr(),opacity=.9;
    const width=['interpolate',['linear'],['zoom'],5,['case',DOUBLE,1.3,.8],12,['case',DOUBLE,3.6,2.2],16,['case',DOUBLE,5,3]];
    map.setPaintProperty('rail','line-color',color);
    map.setPaintProperty('rail','line-width',flow?FLOW_WIDTH:width);
    map.setPaintProperty('rail','line-opacity',flow?['case',['>',TRAINS,0],opacity,.35]:['step',['zoom'],opacity,10,['case',DOUBLE,0,opacity]]);
    for(const [id,show] of [['rail-double',!flow],['rail-electric',!flow]])if(map.getLayer(id)){
      map.setPaintProperty(id,'line-color',color);map.setLayoutProperty(id,'visibility',show&&railOn()&&S.vias.on?'visible':'none');}
    if(map.getLayer('rail-unknown'))map.setLayoutProperty('rail-unknown','visibility',S.color==='ancho'&&S.vias.on&&railOn()?'visible':'none');
    for(const id of ['vias-extra-construction','vias-extra-project'])
      if(map.getLayer(id))
        map.setPaintProperty(id,'line-color',
          S.color==='estado'?colorDim().items.find(i=>i.id===(id.endsWith('project')?'project':'construction')).color
            :['match',['get','cor1'],...CFG.corridors.flatMap(c=>[c.id,c.color]),'#586278']);
  }
  async function loadTraffic(){
    if(traffic)return traffic;
    trafficPending||=(async()=>{
      const r=await fetch('capas/trafico-tramos.json');if(!r.ok)throw new Error('No se pudo cargar el tráfico por tramo (HTTP '+r.status+').');
      const json=await r.json(),byFid=new Map();await checkNetwork(json,'capas/trafico-tramos.json');
      for(const [fid,total,...families] of json.tramos){byFid.set(fid,{total,families});map.setFeatureState({source:'rail',id:fid},{trains:total});}
      traffic={...json,byFid};return traffic;
    })().catch(e=>{trafficPending=null;throw e;});
    return trafficPending;
  }
  async function setWidth(mode,{silent}={}){
    S=E.setGrosor(S,mode==='traffic'?'traffic':'tracks');
    for(const b of document.querySelectorAll('[data-rail-width]'))b.setAttribute('aria-pressed',String(b.dataset.railWidth===S.grosor));
    const n=document.querySelector('#rail-width-note');
    if(S.grosor==='traffic'){
      if(n){n.hidden=false;n.textContent='Cargando trenes por tramo…';}
      try{await loadTraffic();}catch(e){if(n){n.textContent=e.message+' Se mantiene el grosor por vías.';}S=E.setGrosor(S,'tracks');applyRailStyle();return;}
      if(n){
        const c=traffic.cobertura;
        n.textContent=`Trenes de viajeros en un día laborable, en los dos sentidos (horario del ${traffic.referencia?.laborable?new Date(traffic.referencia.laborable+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'semana tipo'}). `
          +`Incluye el ${Math.round(c.trazados/c.trenes*100)} % de los trenes con GTFS público de Renfe, iryo y OUIGO; sin `
          +`mercancías.`;
      }
    }else if(n)n.hidden=true;
    applyRailStyle();if(!silent)onChange?.();
  }
  function trafficLegend(container){
    if(S.grosor!=='traffic'||!traffic)return;
    const z=Math.max(5,Math.min(16,map.getZoom())),stops=FLOW_STOPS;
    let i=0;while(i<stops.length-2&&z>stops[i+1][0])i++;
    const [z0,a0,b0]=stops[i],[z1,a1,b1]=stops[i+1],f=(z-z0)/(z1-z0),px=t=>(a0+(a1-a0)*f)+(b0+(b1-b0)*f)*Math.sqrt(t);
    const box=document.createElement('div');box.className='legend-flow';
    const h=document.createElement('p');h.textContent='Grosor: trenes de viajeros/día laborable';box.append(h);
    const ul=document.createElement('ul');
    for(const t of [10,100,500,1000]){const li=document.createElement('li'),bar=document.createElement('i');bar.style.setProperty('--w',Math.max(1,px(t)).toFixed(1)+'px');li.append(bar,document.createTextNode(new Intl.NumberFormat('es-ES',{useGrouping:'always'}).format(t)));ul.append(li);}
    box.append(ul);container.append(box);
  }
  const trafficOn=fid=>traffic?.byFid.get(fid)||null;
  /* Trenes de un tramo para las fichas: la MISMA cifra que el grosor «por trenes al día» (trafico-tramos.json), para que
     mapa y ficha no den dos números distintos en el mismo punto. Carga el archivo si aún no está. */
  async function trafficFor(fid){
    const t=await loadTraffic(),row=t.byFid.get(fid);if(!row)return null;
    const by=t.columnas.slice(2).map((name,i)=>[name,row.families[i]]).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
    const day=t.referencia?.laborable?new Date(t.referencia.laborable+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}):'día laborable tipo';
    return {trains:row.total,by,label:day,
      scope:'trenes de viajeros con horario público (Renfe, Cercanías, iryo y OUIGO), los dos sentidos, '+day+'; cada relación se asigna a un recorrido representativo, así que es una estimación por tramo'};
  }
  function servicesOnEdge(fid){
    const s=services();if(!s)return [];
    const out=new Set();
    for(const v of s.variants){if(variantStatus(v)!=='current'||!v.edges.includes(fid))continue;out.add(v.published_brand||v.operator);}
    return [...out];
  }
  function corridorsForLine(code){const ids=new Set(dataset.rail.features.filter(f=>f.properties.line===code&&f.properties.cor).flatMap(f=>f.properties.cor.split(',')));return E.CORREDOR.filter(c=>ids.has(c.id)).map(c=>c.name);}

  /* ── API ──────────────────────────────────────────────── */
  let lastVias=null;
  async function ensureData(retry){
    const wanted=['corridors'];
    if(S.tren.on)wanted.push('services','tourism','transit');
    if(retry)for(const k of wanted)if(loadState(k)==='error')loads[k].state='idle';
    const pending=wanted.filter(k=>loadState(k)!=='ok');
    if(!pending.length)return;
    renderPanels();
    await Promise.allSettled(pending.map(k=>k==='transit'?legacy?.loadTransit?.().then(j=>{data.transit=j;(loads.transit??={}).state='ok';return j;}).catch(e=>{loads.transit={state:'error',error:e.message||'No se ha podido cargar el catálogo de líneas urbanas.'};throw e;}):load(k)));
    invalidate();extra=extra&&data.corridors?extra:null;segIndex=null;
    refresh();
  }
  function refresh(silent){
    if(!map?.getSource('cx-lines'))return;
    if(S.tren.on&&['services','tourism','transit'].some(k=>loadState(k)==='idle'))ensureData();
    if(!data.corridors&&loadState('corridors')==='idle')ensureData();
    const v=selectVias();
    lastVias={...v,present:presentClasses(v)};
    applyVias();if(trenKeyDrawn!==trenSignature())buildTren();renderPanels();
    if(!silent)onChange?.();
  }
  function presentClasses(v){
    const d=colorDim(),key={f_g:'ancho',f_e:'titular',f_t:'tipo',f_p:'prestaciones',f_s:'estado',f_vm:'velocidad'}[d.prop];
    const ids=new Set(v.ids),out=new Set();
    for(const s of segments())if(ids.has(s.id))out.add(key==='titular'?(s.titular||'none'):s[key]);
    return [...out];
  }
  /* Eje de lectura de cada tramo (capas/ejes.json, tools/visor/build-ejes.mjs; listas alineadas con dataset.rail.features).
     Se carga en segundo plano: hasta entonces todo tramo cuenta como «Sin eje» y el filtro lo indica. */
  let ejesState='loading',ejes=null;
  // atlas.js la llama con capas/ejes.json antes de preparar los tramos (null si no se ha podido descargar).
  /* Velocidad máxima de cada tramo (capas/velocidades.json, tools/visor/build-velocidades.mjs): por fuente y velocidad,
     índices de tramo en saltos. Se asigna antes de preparar los tramos, como los ejes. */
  let velocidades=null;
  function setVelocidades(j,size){
    if(!j||j.red!==size){velocidades=null;return;}
    const byFid=new Map();
    for(const [src,groups] of Object.entries(j.tramos))for(const [v,jumps] of Object.entries(groups)){let fid=0;for(const s of jumps){fid+=s;byFid.set(fid,[Number(v),src]);}}
    velocidades={...j,byFid};
  }
  function velocidadNote(){
    if(!velocidades)return 'No se han podido cargar las velocidades: todos los tramos cuentan como «Sin dato».';
    const c=velocidades.cobertura;
    return 'Velocidad máxima de la vía, no la del tren ni la media del viaje, y sin limitaciones temporales. '+number.format(c.rinf_km)+' km salen del registro europeo RINF, declarados por Adif para cada sección entre estaciones'+
      (c.osm_km?'; '+number.format(c.osm_km)+' km, de OpenStreetMap (comunitario), donde Adif no publica el dato o la red no es suya. La ficha del tramo dice cuál es.'
        :'. En gris, «Sin dato»: Adif aún no lo publica (por ejemplo, en buena parte de Madrid–Barcelona y Madrid–València), la red no es suya o la sección no se ha podido situar en el mapa. No significa que sea lenta.');
  }
  // Cobertura de capas/electrificacion.json, para la nota del filtro (atlas.js aplica los valores).
  let electrificacion=null;
  const setElectrificacion=c=>{electrificacion=c;};
  const velocidadFecha=()=>velocidades?.fuentes?.rinf?.consultado;
  function setEjes(e){ejes=e;ejesState=e?'ok':'error';}
  function init(options){
    ({map,dataset,showInfo,onChange,legacy}=options);
    root.AtlasBandsForTest=()=>({updating:bandsUpdating,fresh:geometryFresh,zoom:geometryZoom,current:map.getZoom(),moving:map.isMoving(),source:map.isSourceLoaded('cx-lines')});
    dataset.rail.features.forEach((f,i)=>{if(f.properties.f_g===undefined)prepareSegment(f,i);});
    ensureLayers();
    loadCuts().then(()=>{drawCuts();syncCuts();onChange?.();}).catch(e=>console.warn(e));
    for(const b of document.querySelectorAll('[data-rail-width]'))b.onclick=()=>setWidth(b.dataset.railWidth);
  }
  const getState=()=>E.serialize(S);
  const getCanonical=()=>E.clone(S);
  async function restore(raw){
    const {state,notes}=E.migrate(raw);S=state;
    if(notes.length)root.AtlasVisor?.toast(notes.join(' '));
    if(S.grosor==='traffic')await setWidth('traffic',{silent:true});
    refresh(true);
    await ensureData();   // corredores siempre; horarios y líneas si Tren está encendida
    if(raw?.sel?.v&&variantById(raw.sel.v))selectVariant(raw.sel.v);
    if(raw?.sel?.x&&data.tourism){const e=data.tourism.experiences.find(x=>x.id===raw.sel.x);if(e)experienceInfo(e);}
    await bandsJob;
    return notes;
  }
  const selection=()=>({...(ui.variant&&{v:ui.variant}),...(ui.experience&&{x:ui.experience})});
  /* Resultado lógico de la consulta (exportación, 3D, Activas y pruebas): IDs y métricas del mismo selector. */
  function result(){
    if(!dataset)return {state:E.serialize(S),vias:{on:S.vias.on,ids:[],tramos:0,metros:0,reason:'loading',empty:[]},tren:{on:S.tren.on,ids:[],relations:0,edges:[],metros:0,lines:[],reason:'loading',empty:[]},loads:{}};
    const v=lastVias||selectVias();
    return {state:E.serialize(S),vias:{on:S.vias.on,ids:v.ids,tramos:v.metrics.tramos,metros:v.metrics.metros,reason:v.reason,empty:v.empty},
      tren:{on:S.tren.on,ids:lastTren.ids,relations:lastTren.relations,edges:lastTren.edges,metros:lastTren.metros,lines:lastTransit,reason:lastTren.reason,empty:lastTren.empty},
      loads:Object.fromEntries(Object.entries(loads).map(([k,v])=>[k,v.state]))};
  }
  let lastLines=[];
  function scene3d(){
    const d=colorDim(),colors=new Map(d.items.map(i=>[i.id,i.color]));
    const ids=new Set(lastVias?.ids||[]);
    return {baseColor:f=>colors.get(String(f.properties[d.prop]??'unknown'))||'#A0A7B2',overlay:lastLines,filter:f=>ids.has(f.properties.id)};
  }
  function clearSelection(){ui.variant=null;ui.experience=null;ui.corridor=null;ui.station=null;if(map.getSource('cx-lines'))markSelection();onChange?.();}
  function hasStation(code){const s=services();if(!s||!code)return null;for(const ns of ['renfe-national','renfe-commuter','fgc','sfm','tenerife']){const id=ns+':'+code;if(s.stations[id])return id;}return null;}
  async function loadServices(){return load('services');}
  const filteredFeatures=()=>{const ids=new Set(lastVias?.ids||[]);return [...dataset.rail.features,...extraFeatures()].filter(f=>ids.has(f.properties.id));};
  root.AtlasCapas={init,scene3d,hasStation,loadServices,legend,legendItems,transitLegend,getState,getCanonical,restore,result,selection,clearSelection,bandsReady:()=>!S.tren.on||!bandCount||!bandsUpdating,
    // Trazado de Tren con toda su geometría, para la escena 3D: en el mapa van sin los puntos que no se distinguen a su escala.
    overlay3d:()=>bandCount?engine.draw({...viewNow(),detail:true}):Promise.resolve([]),
    setState:(next,o)=>setState(next,o),setWidth,loadCuts,cutOnEdge,cutAtStation,cutNotice,bySchedule,syncCuts,trafficOn,trafficFor,velocidadFecha,setElectrificacion,trafficLegend,width:()=>S.grosor,stationInfo,servicesOnEdge,corridorsForLine,railStyle:applyRailStyle,
    filteredFeatures,viasExpression,applyVias:()=>applyVias(),variant:id=>variantById(id),select:id=>selectVariant(id),prepareSegment,canonical,checkNetwork,setEjes,setVelocidades,setObras,retry:()=>ensureData(true),loadState,routes,variantStatus,familyOfVariant,
    hitLayers:()=>['cx-stops','cx-hit','vias-extra-hit'].filter(id=>map?.getLayer(id)),current:()=>[S.tren.on&&'tren',S.vias.on&&'vias'].filter(Boolean).join('+')||'none'};
})(window);
