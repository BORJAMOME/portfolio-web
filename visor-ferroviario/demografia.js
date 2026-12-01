/* Demografía oficial, independiente del tema ferroviario. Un coropleta a la vez. */
(function(root){
  'use strict';
  const $=s=>document.querySelector(s),n=new Intl.NumberFormat('es-ES'),dec=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
  // Gama Atlas propia; YlGnBu, YlOrRd y BuPu: ColorBrewer, Cynthia Brewer / D3.
  const palettes={
    atlas:{name:'Atlas multicolor',colors:['#f6efdb','#f2d9a1','#eab070','#d47a58','#9d5262','#5a355b']},
    ylgnbu:{name:'Amarillo, verde y azul',colors:['#ffffcc','#c7e9b4','#7fcdbb','#41b6c4','#2c7fb8','#253494']},
    ylorrd:{name:'Amarillo, naranja y rojo',colors:['#ffffb2','#fed976','#feb24c','#fd8d3c','#f03b20','#bd0026']},
    bupu:{name:'Azul y ciruela',colors:['#edf8fb','#bfd3e6','#9ebcda','#8c96c6','#8856a7','#810f7c']}
  };
  for(const [id,name,ink]of [['terracotta','Terracota','#a64c30'],['amber','Naranja ámbar','#b96813'],['ink','Azul tinta','#305d7e'],['graphite','Grafito','#465351'],['green','Verde salvia','#376a57'],['plum','Ciruela','#785474']]){
    const rgb=ink.slice(1).match(/../g).map(v=>parseInt(v,16));
    palettes[id]={name,colors:[.05,.18,.34,.52,.73,1].map(t=>'#'+rgb.map((v,i)=>Math.round([255,250,244][i]*(1-t)+v*t).toString(16).padStart(2,'0')).join(''))};
  }
  const boundary='#768274',missing='#deded7';
  const validPalette=value=>typeof value==='string'&&Object.hasOwn(palettes,value);
  const defaults=()=>({municipalities:false,density:false,provinces:false,communities:false,opacity:70,palette:'atlas'});
  const colors=()=>palettes[state.palette].colors;
  const definitions={density:{title:'Densidad municipal · 2026',unit:'hab./km²',stops:[10,100,500,2000,10000]},
    provinces:{title:'Población provincial · oct. 2026',unit:'habitantes',stops:[100000,300000,500000,1000000,2000000]},
    communities:{title:'Población autonómica · oct. 2026',unit:'habitantes',stops:[500000,1000000,2000000,5000000,8000000]}};
  let map,showInfo,onChange,data,promise,revision=0,selection=null;
  let state=defaults();
  const kinds=['municipalities','density','provinces','communities'];
  const active=()=>Object.keys(definitions).find(k=>state[k]);
  function load(){return promise??=fetch('capas/demografia.json').then(r=>{if(!r.ok)throw Error('No se ha podido cargar la demografía. Vuelve a activar la capa para reintentar.');return r.json();}).then(d=>data=d).catch(e=>{promise=null;throw e;});}
  function expression(key){
    const d=definitions[key],field=key==='density'?'density':'population',ramp=colors();
    const value=['number',['get',field],-1];
    return ['case',['all',['==',['typeof',['get',field]],'number'],['>=',value,0]],['step',value,ramp[0],...d.stops.flatMap((v,i)=>[v,ramp[i+1]])],missing];
  }
  function ensure(){
    if(map.getSource('demo-municipalities'))return;
    const before=map.getStyle().layers.find(l=>/^(rail(?:-|$)|theme(?:-|$)|cx-|population-)/.test(l.id))?.id;
    for(const kind of ['municipalities','provinces','communities'])map.addSource('demo-'+kind,{type:'geojson',data:data[kind],promoteId:'id',attribution:'Demografía: INE, Censo 2026 y ECP 1/10/2026 (provisional) · Límites: INE 2025 / IGN'});
    for(const key of Object.keys(definitions))map.addLayer({id:'demo-'+key,type:'fill',source:'demo-'+(key==='density'?'municipalities':key),layout:{visibility:'none'},paint:{'fill-color':expression(key),'fill-opacity':state.opacity/100}},before);
    map.addLayer({id:'demo-municipal-hit',type:'fill',source:'demo-municipalities',layout:{visibility:'none'},paint:{'fill-opacity':0}},before);
    map.addLayer({id:'demo-boundaries',type:'line',source:'demo-municipalities',layout:{visibility:'none'},paint:{'line-color':boundary,'line-opacity':.3,'line-width':['interpolate',['linear'],['zoom'],5,.2,10,.75]}},before);
    map.addLayer({id:'demo-outline',type:'line',source:'demo-provinces',layout:{visibility:'none'},paint:{'line-color':boundary,'line-opacity':.5,'line-width':.7}},before);
    map.addLayer({id:'demo-community-outline',type:'line',source:'demo-communities',layout:{visibility:'none'},paint:{'line-color':boundary,'line-opacity':.5,'line-width':.9}},before);
    for(const kind of ['municipalities','provinces','communities'])map.addLayer({id:'demo-selection-'+kind,type:'line',source:'demo-'+kind,filter:['==',['get','id'],''],layout:{visibility:'none'},paint:{'line-color':colors()[5],'line-width':2}},before);
    map.on('click',e=>{
      if(root.AtlasCross?.state()?.on||!kinds.some(k=>state[k])||root.AtlasInfrastructure?.hit(e.point))return;
      const priority=['stations','transport-icons','cx-stops','cx-hit','theme-hit','rail-hit','population-circles'].filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none');
      if(priority.length&&map.queryRenderedFeatures([[e.point.x-4,e.point.y-4],[e.point.x+4,e.point.y+4]],{layers:priority}).length)return;
      const key=active(),id=key?'demo-'+key:'demo-municipal-hit';
      const f=map.queryRenderedFeatures(e.point,{layers:[id]})[0];if(f)info(f.properties,key||'municipalities');
    });
  }
  function info(p,key){
    const municipal=['density','municipalities'].includes(key);
    selection={kind:municipal?'municipalities':key,id:String(p.id)};refreshSelection();
    showInfo(municipal?'Municipio':key==='provinces'?'Provincia':'Comunidad autónoma',p.name,{
      'Provincia':p.province||undefined,'Comunidad autónoma':p.community||undefined,
      'Fecha del dato':municipal?'1 de enero de 2026 · Censo anual INE':'1 de octubre de 2026 · ECP INE · provisional',
      'Superficie':dec.format(p.area)+' km²',
      'Densidad':municipal?dec.format(p.density)+' hab./km² · cálculo sobre superficie INE':undefined,
      'Código INE':p.id
    },{subtitle:municipal?'Censo anual 2026':'ECP octubre de 2026 · provisional',facts:[{value:n.format(p.population),label:'habitantes'},...(municipal?[{value:dec.format(p.density),label:'hab./km²'}]:[])]});
  }
  function refreshSelection(){
    if(!data||!map)return;
    const key=active(),visibleKind=key==='density'?'municipalities':key||'municipalities';
    for(const kind of ['municipalities','provinces','communities']){
      const id='demo-selection-'+kind,on=selection?.kind===kind&&kind===visibleKind&&kinds.some(k=>state[k]);
      map.setLayoutProperty(id,'visibility',on?'visible':'none');
      map.setFilter(id,['==',['get','id'],on?selection.id:'']);map.setPaintProperty(id,'line-color',colors()[5]);
    }
  }
  function ranges(key){const d=definitions[key];return d.stops.map((v,i)=>i===0?'< '+n.format(v):n.format(d.stops[i-1])+'–< '+n.format(v)).concat('≥ '+n.format(d.stops.at(-1)));}
  function scaleLegend(key,inline=false){
    const d=definitions[key],box=document.createElement('div');box.className=inline?'':'demo-legend';
    const h=document.createElement('strong');h.textContent=d?.title||'Municipios · 2026';box.append(h);
    const unit=document.createElement('small');unit.textContent=d?d.unit+' · '+(key==='density'?'Censo INE':'ECP INE, provisional')+' · '+palettes[state.palette].name+' · '+state.opacity+' %':'Límites municipales · Censo INE';box.append(unit);
    const ul=document.createElement('ul');ul.className='legend-cols';
    for(const item of legendItems()){
      const li=document.createElement('li'),sw=document.createElement('i');sw.className='demo-swatch'+(item.fill?'':' is-line');
      if(item.fill){sw.style.background=item.color;sw.style.opacity=item.opacity;}else sw.style.borderTopColor=item.color;
      li.append(sw,document.createTextNode(item.label));ul.append(li);
    }
    box.append(ul);return box;
  }
  function refresh(){
    for(const k of kinds)$('#demo-'+k+'-toggle').checked=state[k];
    $('#demo-opacity').value=state.opacity;$('#demo-opacity-value').textContent=state.opacity+' %';
    const key=active(),ramp=colors();$('#demo-style-options').hidden=!key;$('#demo-palette').value=state.palette;
    $('#demo-style-options').style.setProperty('--demo-ink',ramp[5]);
    $('#demo-ramp').replaceChildren(...ramp.map(color=>{const sw=document.createElement('span');sw.style.background=color;sw.style.opacity=state.opacity/100;return sw;}));
    $('#demo-ramp-low').textContent=key==='density'?'Menor densidad':'Menos habitantes';$('#demo-ramp-high').textContent=key==='density'?'Mayor densidad':'Más habitantes';
    const inline=key?scaleLegend(key,true):null;$('#demo-inline-legend').replaceChildren(...(inline?[...inline.childNodes]:[]));
    if(data&&map){ensure();for(const k of Object.keys(definitions)){map.setLayoutProperty('demo-'+k,'visibility',state[k]?'visible':'none');map.setPaintProperty('demo-'+k,'fill-opacity',state.opacity/100);map.setPaintProperty('demo-'+k,'fill-color',expression(k));}
      map.setLayoutProperty('demo-municipal-hit','visibility',state.municipalities?'visible':'none');
      map.setLayoutProperty('demo-boundaries','visibility',state.municipalities||state.density?'visible':'none');
      map.setPaintProperty('demo-boundaries','line-opacity',state.municipalities ? .55 : .3);
      map.setLayoutProperty('demo-outline','visibility',state.provinces?'visible':'none');
      map.setLayoutProperty('demo-community-outline','visibility',state.communities?'visible':'none');
      refreshSelection();}
    onChange?.();
  }
  async function set(key,value){
    if(!kinds.includes(key))return;
    const rev=++revision;state[key]=Boolean(value);
    if(value&&key!=='municipalities')root.AtlasCross?.deactivate();
    selection=null;
    if(value&&key!=='municipalities')for(const k of Object.keys(definitions))if(k!==key)state[k]=false;
    refresh();
    if(value&&!data){$('#demo-status').textContent='Cargando cartografía demográfica…';try{await load();}catch(e){if(rev!==revision){refresh();return;}state[key]=false;$('#demo-status').textContent=e.message;refresh();return;}}
    // Una carga anterior puede terminar tras apagar otra capa: se aplica siempre el estado vigente.
    $('#demo-status').textContent=kinds.some(k=>state[k])?'Pulsa un territorio para consultar sus habitantes. Las vías conservan prioridad al pulsar.':'';refresh();
  }
  function legendItems(){const key=active(),d=definitions[key],labels=d?ranges(key):[];const items=d?colors().map((color,i)=>({color,fill:true,opacity:state.opacity/100,label:labels[i],name:d.title+' · '+palettes[state.palette].name+' · '+labels[i]+' '+d.unit})):[];if(d)items.push({color:missing,fill:true,opacity:state.opacity/100,label:'Sin dato',name:d.title+' · Sin dato'});if(state.municipalities)items.push({color:boundary,fill:false,label:'Límites municipales',name:'Límites municipales · INE 2025 · población 2026'});return items;}
  function legend(){const key=active();return key||state.municipalities?scaleLegend(key):null;}
  root.AtlasDemography={
    async prepare(){await load();ensure();return data;},
    hideFills(){for(const key of Object.keys(definitions))state[key]=false;refresh();},
    ready:()=>!kinds.some(k=>state[k])||Boolean(data),
    init(options){({map,showInfo,onChange}=options);for(const k of kinds)$('#demo-'+k+'-toggle').onchange=e=>set(k,e.target.checked);
      $('#demo-palette').onchange=e=>{state.palette=validPalette(e.target.value)?e.target.value:'atlas';refresh();};
      $('#close')?.addEventListener('click',()=>{selection=null;refreshSelection();});
      $('#demo-opacity').oninput=e=>{state.opacity=Number(e.target.value);refresh();};refresh();},
    state:()=>kinds.some(k=>state[k])?{...state}:undefined,
    async restore(s){revision++;selection=null;state=defaults();if(s&&typeof s==='object'&&!Array.isArray(s)){state.opacity=Number.isFinite(s.opacity)?Math.max(15,Math.min(85,s.opacity)):70;state.palette=validPalette(s.palette)?s.palette:'atlas';state.municipalities=s.municipalities===true;const key=Object.keys(definitions).find(k=>s[k]===true);if(key)state[key]=true;}
      refresh();if(kinds.some(k=>state[k])){try{await load();$('#demo-status').textContent='Pulsa un territorio para consultar sus habitantes.';}catch(e){for(const k of kinds)state[k]=false;$('#demo-status').textContent=e.message;}}refresh();},legend,legendItems
  };
})(window);
