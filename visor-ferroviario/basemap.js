/* Un mismo fondo vectorial para los seis diseños, conservando fuentes y capas ferroviarias. */
(function(root){
  'use strict';
  const D=root.AtlasTerritoryDesign||(typeof require==='function'?require('./territory-design.js'):null);
  const IGN=layer=>`https://www.ign.es/wmts/ign-base?layer=${layer}&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}`;
  const attribution='© <a href="https://www.ign.es/">IGN</a> · <a href="https://www.scne.es/">SCNE</a> · CC BY 4.0';
  const MODES={...Object.fromEntries(D.ids.map(id=>[id,{label:D.styles[id].name,style:'styles/positron.json',design:true}])),
    simple:{label:'Simplificado local'},positron:{label:'Positron',style:'styles/positron.json'},
    'ign-gris':{label:'IGN gris',raster:{layer:'IGNBase-gris'}},
    'versatiles-gris':{label:'Graybeard',style:'styles/versatiles-gris.json'},
    'versatiles-color':{label:'Colorful',style:'styles/versatiles-color.json'},
    ign:{label:'IGN color',raster:{layer:'IGNBaseTodo'}},
    pnoa:{label:'Vista aérea PNOA',photo:true,raster:{url:'https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}'}},
    topographic:{label:'Topografía IGN'}};
  const valid=id=>Object.hasOwn(MODES,id)?id:D.defaultStyle;
  const label=id=>MODES[valid(id)].label;
  function create(map,{select,note,retry,onChange=()=>{}}={}){
    let mode=D.defaultStyle,designId=D.defaultStyle,context=D.context(),revision=0,disposed=false;
    const installed={},pending={},sources=new Set(['topography']),failed=new Set(),listeners=new Set();
    const key=id=>D.isStyle(id)?'design':id;
    const N=root.AtlasNight,theme=()=>N?.active()?D.night(D.styles[designId]):D.styles[designId];
    function message(text,warning=false){if(note){note.textContent=text;note.dataset.warning=warning?'1':'0';}if(retry)retry.hidden=!warning;}
    async function install(id){
      const k=key(id),def=MODES[id];if(installed[k]||!def.style&&!def.raster)return;
      if(pending[k])return pending[k];
      pending[k]=(async()=>{
        if(def.raster){
          const source='basemap-'+id;sources.add(source);
          if(!map.getSource(source))map.addSource(source,{type:'raster',tiles:[def.raster.url||IGN(def.raster.layer)],tileSize:256,maxzoom:def.photo?19:20,bounds:[-18.6,27,4.7,44.3],attribution:def.photo?'PNOA Máxima Actualidad y Sentinel-2 · '+attribution:attribution});
          const layer={id:source,type:'raster',source,layout:{visibility:'none'},paint:{'raster-saturation':def.photo?-.25:0,'raster-opacity':1}};
          if(!map.getLayer(source))map.addLayer(layer,'land');installed[k]=[layer];return;
        }
        const response=await fetch(def.style);if(!response.ok)throw new Error('Estilo no disponible');
        const style=await response.json();if(disposed)return;
        for(const [name,source]of Object.entries(style.sources)){sources.add(name);if(!map.getSource(name))map.addSource(name,source);}
        installed[k]=style.layers.map(layer=>({...layer,id:(k==='design'?'design-':k+'-')+layer.id}));
        for(const layer of installed[k])if(!map.getLayer(layer.id))map.addLayer({...layer,layout:{...layer.layout,visibility:'none'}},'land');
      })().catch(error=>{delete pending[k];throw error;});
      return pending[k];
    }
    function sync(){
      N?.apply(map,N.wanted(mode));
      const t=theme(),def=MODES[mode],covers=mode!=='simple',active=key(mode);
      document.documentElement.dataset.basemap=mode;document.documentElement.dataset.mapDesign=designId;
      for(const [id,layers]of Object.entries(installed))for(const layer of layers){
        if(!map.getLayer(layer.id))continue;
        const role=D.role(layer),visible=id===active&&(!role||context[role]);
        map.setLayoutProperty(layer.id,'visibility',visible?'visible':'none');
        if(id==='design'&&active==='design')for(const [property,value]of Object.entries(D.paint(layer,t)))map.setPaintProperty(layer.id,property,value);
      }
      if(map.getLayer('background'))map.setPaintProperty('background','background-color',t.paper);
      if(map.getLayer('land')){map.setPaintProperty('land','fill-color',t.paper);map.setLayoutProperty('land','visibility',covers?'none':'visible');}
      if(map.getLayer('outside'))map.setLayoutProperty('outside','visibility','none');
      if(map.getLayer('topography'))map.setLayoutProperty('topography','visibility',mode==='topographic'?'visible':'none');
      const legacyTopography=document.querySelector('[data-layer="topography"]');if(legacyTopography)legacyTopography.checked=mode==='topographic';
      for(const id of ['region-lines','region-labels','city-labels'])if(map.getLayer(id)){
        map.setLayoutProperty(id,'visibility',!covers&&context[id==='region-lines'?'boundaries':'places']?'visible':'none');
        if(id==='region-lines')map.setPaintProperty(id,'line-color',t.boundary);
        else{map.setPaintProperty(id,'text-color',t.text);map.setPaintProperty(id,'text-halo-color',t.surface);}
      }
      if(select)select.value=mode;
      const raster=!!def.raster||mode==='topographic';
      for(const input of document.querySelectorAll('[data-context]')){input.checked=context[input.dataset.context];input.disabled=raster||mode==='simple'&&!['places','boundaries'].includes(input.dataset.context);}
      const cn=document.querySelector('#territory-context-note');if(cn)cn.textContent=raster?'Este mapa de referencia contiene sus propios elementos. Vuelve a un diseño para ajustarlos por separado.':'Ajusta el fondo sin modificar las capas de Tren, Vías y Estaciones.';
      for(const button of document.querySelectorAll('[data-design]'))button.setAttribute('aria-pressed',String(button.dataset.design===mode));
      const back=document.querySelector('#territory-return-design');if(back){back.hidden=D.isStyle(mode);back.textContent='Volver a '+t.name;}
      for(const listener of listeners)listener(mode);
    }
    const activeSources=()=>new Set(mode==='topographic'?['topography']:(installed[key(mode)]||[]).map(layer=>layer.source).filter(Boolean));
    function settled(){
      const broken=[...activeSources()].some(id=>failed.has(id));
      message(
        broken?'El fondo puede estar incompleto. Comprueba la conexión o usa el fondo local.'
          :MODES[mode].photo
            ?'De cerca, ortofoto PNOA Máxima Actualidad; de lejos (escalas menores de 1:70.000), satélite Sentinel-2. IGN: las imágenes son de fechas distintas según la zona. Ajusta el sombreado adicional desde Relieve.'
          :mode==='topographic'?'Topografía IGN como mapa de referencia, con su rotulación integrada.'
          :D.isStyle(mode)?MODES[mode].label+' · cartografía OpenFreeMap / OpenMapTiles / OpenStreetMap.'
          :'Cartografía de referencia · '+MODES[mode].label,
        broken);
    }
    async function set(value){
      const request=++revision;mode=valid(value);if(D.isStyle(mode))designId=mode;
      try{await install(mode);}catch(error){if(disposed||request!==revision)return;mode='simple';sync();message('No se pudo cargar el diseño. Se muestra el fondo local; puedes volver a intentarlo.',true);onChange(mode);return;}
      if(disposed||request!==revision)return;sync();settled();onChange(mode);
    }
    const error=event=>{if(sources.has(event.sourceId)&&event.error?.name!=='AbortError'){failed.add(event.sourceId);settled();}};
    const recovered=event=>{if(event.isSourceLoaded&&failed.delete(event.sourceId))settled();};
    map.on('error',error);map.on('sourcedata',recovered);
    const change=()=>set(select.value),fallback=()=>set('simple');select?.addEventListener('change',change);retry?.addEventListener('click',fallback);
    const gallery=document.querySelector('#territory-designs');
    if(gallery)for(const id of D.ids){
      const button=document.createElement('button');button.type='button';button.className='territory-design-card';button.dataset.design=id;
      const img=document.createElement('img');img.src='img/basemaps/design-'+id+'.svg';img.alt='';img.width=150;img.height=72;
      const span=document.createElement('span');span.textContent=D.styles[id].name;button.append(img,span);button.onclick=()=>set(id);gallery.append(button);
    }
    const contextHost=document.querySelector('#territory-context-options');
    if(contextHost)for(const [id,name]of Object.entries({places:'Localidades y nombres',roads:'Carreteras',water:'Ríos, lagos y mar',vegetation:'Vegetación y suelo',boundaries:'Límites administrativos'})){
      const row=document.createElement('label');row.className='territory-context-row';
      const input=document.createElement('input');input.type='checkbox';input.setAttribute('role','switch');input.dataset.context=id;input.checked=context[id];
      const span=document.createElement('span');span.textContent=name;row.append(input,span);contextHost.append(row);
      input.onchange=()=>{context[id]=input.checked;sync();onChange(mode);};
    }
    const back=document.querySelector('#territory-return-design');if(back)back.onclick=()=>set(designId);
    const unwatch=N?.watch(()=>{sync();onChange(mode);});
    sync();
    return{set,sync,state:()=>mode,design:()=>({...theme(),id:designId,reference:D.isStyle(mode)?null:mode,photo:!!MODES[mode].photo}),
      designState:()=>({style:designId,context:{...context}}),restoreTerritory:raw=>{const state=D.territory(raw);designId=state.style||D.defaultStyle;context=D.context(state.context);sync();},
      resetContext:()=>{context=D.context();sync();},ignores:id=>sources.has(id)&&!activeSources().has(id),
      onSync:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
      destroy(){disposed=true;revision++;unwatch?.();listeners.clear();select?.removeEventListener('change',change);retry?.removeEventListener('click',fallback);map.off('error',error);map.off('sourcedata',recovered);}};
  }
  function control(controller){
    let container,button,panel,detach,outside;
    const close=(focus=false)=>{panel.hidden=true;button.setAttribute('aria-expanded','false');if(focus)button.focus();};
    return{onAdd(){
      container=document.createElement('div');container.className='maplibregl-ctrl maplibregl-ctrl-group basemap-ctrl';
      button=document.createElement('button');button.type='button';button.className='basemap-ctrl-toggle';button.title='Estilo del mapa';button.setAttribute('aria-label','Estilo del mapa');button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','basemap-ctrl-panel');
      button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m12 3 10 5-10 5L2 8Zm-8 9 8 4 8-4 2 1-10 5-10-5Zm0 5 8 4 8-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
      panel=document.createElement('div');panel.id='basemap-ctrl-panel';panel.className='basemap-ctrl-panel';panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label','Estilo del mapa');
      const title=document.createElement('p');title.className='basemap-ctrl-title';title.textContent='Estilo del mapa';panel.append(title);
      const grid=document.createElement('div');grid.className='basemap-ctrl-grid';
      for(const id of D.ids){const option=document.createElement('button');option.type='button';option.dataset.design=id;
        const img=document.createElement('img');img.src='img/basemaps/design-'+id+'.svg';img.alt='';img.width=88;img.height=60;
        const span=document.createElement('span');span.textContent=D.styles[id].name;option.append(img,span);option.onclick=()=>{controller.set(id);close(true);};grid.append(option);}
      const more=document.createElement('button');more.type='button';more.className='basemap-more';more.textContent='Referencias y contexto';more.onclick=()=>{close();root.AtlasPanel?.show('territorio',{focus:true});};panel.append(grid,more);container.append(button,panel);
      button.onclick=()=>{if(!panel.hidden)return close();panel.hidden=false;button.setAttribute('aria-expanded','true');(grid.querySelector('[aria-pressed="true"]')||grid.firstElementChild).focus();};
      panel.onkeydown=e=>{
        if(e.key==='Escape'){e.stopPropagation();close(true);return;}
        const items=[...panel.querySelectorAll('button')],index=items.indexOf(document.activeElement),
          next={ArrowRight:index+1,ArrowDown:index+3,ArrowLeft:index-1,ArrowUp:index-3,Home:0,End:items.length-1}[e.key];
        if(next!==undefined){e.preventDefault();items[Math.max(0,Math.min(items.length-1,next))].focus();}
      };
      outside=e=>{if(!container.contains(e.target))close();};document.addEventListener('pointerdown',outside);
      const mark=()=>{for(const item of grid.children)item.setAttribute('aria-pressed',String(item.dataset.design===controller.state()));};detach=controller.onSync(mark);mark();return container;
    },onRemove(){detach?.();document.removeEventListener('pointerdown',outside);container?.remove();}};
  }
  const api={create,control,valid,label,modes:Object.keys(MODES)};if(typeof module!=='undefined')module.exports=api;root.AtlasBasemap=api;
})(typeof window==='undefined'?globalThis:window);
