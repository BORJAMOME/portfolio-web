/* Análisis de la oferta: lo que comparten los mapas de la carrera (-carrera.js) y de los rodeos (-rutas.js), en AN.geo.
   - trazado: recorrido ordenado de una ruta (capas/analisis-recorridos.json, tools/analisis/recorridos.mjs);
   - mapa gris de estilo Datawrapper: las teselas y el estilo Positron del visor (styles/positron.json), repintados en grises, con los
     núcleos urbanos marcados y el relieve sombreado de terrain-ign/;
   - altitudes: la del terreno en cada punto del recorrido, leída de las mismas teselas de relieve. */
(function(){
  'use strict';
  const {el,ciudad}=window.AN,MD=window.AN_MODELO;
  const natural=n=>ciudad(n).replace(/^(.+), (El|La|Los|Las|L'|Els|Les|O|A|Os|As)$/,(_,a,b)=>b+(b.endsWith("'")?'':' ')+a);

  /* Trazado de una ruta: puntos [lon, lat], km acumulados (ajustados a los km oficiales) y municipios que cruza. */
  function trazado(R,i,total){
    const r=R.rutas[i];if(!r)return null;const g=[],mun=[];let base=0;
    for(const k of r.t){const n=Math.abs(k)-1,t=R.tramos[n],s=[];let x=0,y=0;for(let j=0;j<t.length;j+=2){x+=t[j];y+=t[j+1];s.push([x/1e4,y/1e4]);}
      const T=R.terminos[n],L=R.km[n];if(k<0){s.reverse();for(let j=T.length-1;j>=0;j--)mun.push([base+L-(T[j+1]?T[j+1][0]:L),R.municipios[T[j][1]]]);}else for(const [a,m] of T)mun.push([base+a,R.municipios[m]]);
      g.push(...(g.length?s.slice(1):s));base+=L;}
    const km=[0];for(let j=1;j<g.length;j++)km.push(km[j-1]+MD.metros([0,...g[j-1]],[0,...g[j]])/1000);
    const f=total/km.at(-1),fm=total/base,en=k=>{let a=0,b=g.length-1;const q=Math.max(0,Math.min(km[b],k/f));while(b-a>1){const c=a+b>>1;km[c]<=q?a=c:b=c;}const u=(q-km[a])/((km[b]-km[a])||1);return [g[a][0]+(g[b][0]-g[a][0])*u,g[a][1]+(g[b][1]-g[a][1])*u];};
    return {g,en,p:r.p,num:r.tren,donde:k=>{let n=mun[0]?.[1]||'';for(const [a,m] of mun){if(a*fm>k+.01)break;n=m;}return natural(n);}};
  }
  const limites=g=>g.reduce((b,[x,y])=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)],[1e9,1e9,-1e9,-1e9]);
  /* Llama a f una vez, cuando la sección está cerca de verse. */
  function cercaDe(nodo,f){const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){o.disconnect();f();}},{rootMargin:'900px'});o.observe(nodo);}

  const FOTO='https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0'
    +'&Format=image/jpeg&TileMatrix={z}&TileCol={x}&TileRow={y}';
  const RELIEVE={type:'raster-dem',tiles:[new URL('terrain-ign/',location.href).href+'{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,minzoom:0,maxzoom:8,bounds:[-9.6,35.9,4.4,43.9]};
  let libre=null;
  const maplibre=()=>libre||(libre=new Promise((ok,ko)=>{
    const l=el('link');l.rel='stylesheet';l.href='vendor/maplibre-gl.css?v=ab1e70d59e';const s=el('script');s.src='vendor/maplibre-gl.js?v=a9c9e2aa36';s.onload=()=>ok(window.maplibregl);
    s.onerror=()=>{libre=null;ko(Error('maplibre'));};document.head.append(l,s);}));

  /* Positron en grises. Cada regla: a qué capas se aplica y qué cambia. */
  const GRIS=[[/background/,{'background-color':'#ececec'}],[/water$/,{'fill-color':'#c6cbcf'}],[/waterway/,{'line-color':'#c0c6ca'}],[/park/,{'fill-color':'#e3e5e2'}],[/wood/,{'fill-color':'#dcdfdb'}],
    [/residential/,{'fill-color':'#bdbdbd','fill-opacity':.85}],[/building/,{'fill-color':'#a9a9a9','fill-outline-color':'#999'}],[/boundary/,{'line-color':'#8f8f8f'}],
    [/(motorway|major).*(casing|subtle)/,{'line-color':'#c4c4c4'}],[/(motorway|major).*inner/,{'line-color':'#fff'}],[/highway_(minor|path)/,{'line-color':'#dadada'}]];
  async function estiloGris(){
    const r=await fetch('styles/positron.json');if(!r.ok)throw Error('positron');const S=await r.json(),fuente=Object.keys(S.sources)[0],capas=[];
    for(const c of S.layers){
      if(/highway_name|water_name|country|suburb|place_other|pier|aeroway/.test(c.id))continue;const l=structuredClone(c);delete l.layout?.visibility;
      for(const [re,p] of GRIS)if(re.test(l.id))l.paint={...l.paint,...p};
      if(l.type==='symbol'){const k=/village/.test(l.id)?0:/town/.test(l.id)?1:/state/.test(l.id)?3:2;for(const x of Object.keys(l.layout))if(x.startsWith('icon'))delete l.layout[x];l.maxzoom=k===3?8:18;if(!k)l.minzoom=10;
        Object.assign(l.layout,{'text-transform':k===3?'uppercase':'none','text-size':k===2?['interpolate',['linear'],['zoom'],6,13,12,19]:k===1?['interpolate',['linear'],['zoom'],7,11,12,14]:11});
        if(k<3)Object.assign(l.layout,{'text-anchor':'top','text-offset':[0,.35],'text-justify':'center'});
        l.layout['text-field']=['coalesce',['get','name:latin'],['get','name']];
        l.paint={'text-color':['#4a4a4a','#2b2b2b','#111','#7d7d7d'][k],'text-halo-color':'#fff','text-halo-width':1.4};}
      capas.push(l);}
    // El tren y un punto en cada ciudad, como en los mapas de localización de la prensa.
    const sim=capas.findIndex(l=>l.type==='symbol');
    capas.splice(sim,0,{id:'basemap-sombra',type:'hillshade',source:'sombra',paint:{'hillshade-exaggeration':.42,'hillshade-shadow-color':'#5c5c5c','hillshade-highlight-color':'#fff','hillshade-accent-color':'#8a8a8a'}},
      {id:'basemap-tren',type:'line',source:fuente,'source-layer':'transportation',minzoom:8,filter:['==',['get','class'],'rail'],paint:{'line-color':'#9a9a9a','line-width':1}},
      {id:'basemap-puntos',type:'circle',source:fuente,'source-layer':'place',maxzoom:11,filter:['match',['get','class'],['city','town'],true,false],
        paint:{'circle-radius':['match',['get','class'],'city',3,2],'circle-color':'#111','circle-stroke-color':'#fff','circle-stroke-width':1}});
    return {fuentes:{...S.sources,sombra:RELIEVE},capas};
  }
  const AVISOS={'CooperativeGesturesHandler.WindowsHelpText':'Usa Ctrl + rueda para acercar','CooperativeGesturesHandler.MacHelpText':'Usa ⌘ + rueda para acercar','CooperativeGesturesHandler.MobileHelpText':'Usa dos dedos para mover el mapa',
    'AttributionControl.ToggleAttribution':'Ver las fuentes del mapa'};
  /* Mapa gris con las capas que se le pasen, por encima del fondo y por debajo de los nombres. Devuelve el mapa ya cargado. */
  async function mapaGris(caja,{fuentes={},abajo=[],medio=[],...op}){
    const [ml,G]=await Promise.all([maplibre(),estiloGris()]),sim=G.capas.findIndex(l=>l.type==='symbol');
    const map=new ml.Map({container:caja,attributionControl:false,cooperativeGestures:true,locale:AVISOS,maxZoom:15,minZoom:4,...op,
      style:{version:8,glyphs:new URL('fonts/',location.href).href+'{fontstack}/{range}.pbf',sources:{...G.fuentes,...fuentes},layers:[...G.capas.slice(0,sim),...abajo,...medio,...G.capas.slice(sim)]}});
    map.addControl(new ml.AttributionControl({compact:false}),'bottom-right');map.addControl(new ml.ScaleControl({maxWidth:110}),'bottom-left');
    map.on('error',()=>{});await new Promise(ok=>map.on('style.load',ok));
    // El mapa no repite el nombre de una ciudad que ya lleva el rótulo de su estación.
    const lugares=G.capas.filter(l=>l['source-layer']==='place'),sinRepetir=est=>{const t=est.join('|'),esta=k=>['all',['has',k],['in',['get',k],t]];
      for(const l of lugares)map.setFilter(l.id,['all',...(l.filter?[l.filter]:[]),['!',['any',esta('name'),esta('name:es')]]]);};
    return {map,ml,fondo:G.capas,sinRepetir};
  }

  /* Altitud del terreno (m) en n + 1 puntos repartidos por el recorrido. Teselas de zoom 8: un dato cada 450 m, más o menos. */
  const teselas=new Map(),Z=8,LADO=256*2**Z;
  function tesela(x,y){const k=x+'/'+y;if(!teselas.has(k))teselas.set(k,fetch(`terrain-ign/${Z}/${k}.png`).then(async r=>{if(!r.ok)return null;
    const b=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'}),c=el('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(b,0,0);return g.getImageData(0,0,256,256).data;}).catch(()=>null));return teselas.get(k);}
  async function altitudes(z,total,n=300){
    const out=[];
    for(let i=0;i<=n;i++){const [lon,lat]=z.en(total*i/n),s=Math.sin(lat*Math.PI/180),px=Math.floor((lon+180)/360*LADO),py=Math.floor((.5-Math.log((1+s)/(1-s))/(4*Math.PI))*LADO),d=await tesela(px>>8,py>>8),j=4*((py&255)*256+(px&255));
      out.push(d?Math.max(0,d[j]*256+d[j+1]+d[j+2]/256-32768):null);}
    return out.map((v,i)=>{const w=out.slice(Math.max(0,i-1),i+2).filter(x=>x!==null);return w.length?w.reduce((a,b)=>a+b,0)/w.length:null;});
  }
  window.AN.geo={natural,trazado,limites,cercaDe,FOTO,RELIEVE,maplibre,mapaGris,altitudes};
})();
