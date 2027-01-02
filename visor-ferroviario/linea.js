/* Ficha de una línea de Adif: trazado, punto kilométrico (PK), estaciones y bandas de ancho, velocidad, electrificación y servicio.
   capas/lineas.json (tools/visor/build-lineas.mjs) solo dice por dónde va cada línea, sus PK y qué tramos del mapa la forman. El
   ancho, la velocidad, la electrificación y los cortes se leen de esos mismos tramos: la ficha y el mapa no pueden decir cosas distintas.
   Primero, la lógica (sin página, la comprueba tools/visor/test-linea.mjs); después, la ficha. */
(function(root){
  'use strict';
  const STEP=50;   // metros por unidad en la lista de tramos
  const metres=(a,b)=>{const k=Math.cos((a[1]+b[1])/2*Math.PI/180);return Math.hypot((a[0]-b[0])*k,a[1]-b[1])*111320;};

  /* {n nombre, xy trazados sin saltos (1e-5 grados, en diferencias), s secciones [metros, PK inicial, PK final], e tramos [salto, unidades, salto de id]…} */
  function decode(code,j){
    const parts=j.xy.map(d=>{let x=0,y=0;const out=[];for(let i=0;i<d.length;i+=2)out.push([(x+=d[i])/1e5,(y+=d[i+1])/1e5]);return out;});
    const length=parts.reduce((t,p)=>t+p.slice(1).reduce((s,c,i)=>s+metres(p[i],c),0),0);
    let at=0;const sections=j.s.map(([m,a,b])=>({from:at,to:at+=m,pk:a===undefined||a===null?null:[a,b]}));
    sections.at(-1).to=length;
    // Dónde deja de ser seguido el punto kilométrico.
    const jumps=j.p||[];
    let unit=0,fid=0;const edges=[];
    for(let i=0;i<j.e.length;i+=3){unit+=j.e[i];fid+=j.e[i+2];edges.push([fid,unit*STEP,Math.min(length,(unit+j.e[i+1])*STEP)]);}
    return {code,name:j.n,axis:j.x,codes:j.d||[],loose:/AJENOS AL CUADRO/.test(j.n),parts,length,sections,jumps,edges};
  }
  function pointAt(line,d){
    for(const p of line.parts)for(let i=1;i<p.length;i++){const m=metres(p[i-1],p[i]);if(d<=m){const t=m?d/m:0;return [p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t];}d-=m;}
    return line.parts.at(-1).at(-1);
  }
  // Punto de la línea más cercano a una coordenada: {m metros de distancia, d metros desde el principio}.
  function nearest(line,c){
    const k=Math.cos(c[1]*Math.PI/180);let best={m:Infinity,d:0},at=0;
    for(const p of line.parts)for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],x=(c[0]-a[0])*k,y=c[1]-a[1],dx=(b[0]-a[0])*k,dy=b[1]-a[1],l=dx*dx+dy*dy,u=l?Math.max(0,Math.min(1,(x*dx+y*dy)/l)):0;
      const m=Math.hypot(x-u*dx,y-u*dy)*111320,len=metres(a,b);if(m<best.m)best={m,d:at+u*len};at+=len;
    }
    return best;
  }
  /* Estaciones de la línea, en orden: las que quedan a 150 m o menos del trazado y las que Adif da como extremo de una de sus
     secciones, aunque su coordenada esté algo más lejos (hasta 1 km: la de una estación grande es la del edificio). */
  function stationsOn(line,features){
    const own=new Set(line.codes),out=[];
    for(const f of features){const c=f.geometry.coordinates,n=nearest(line,c);if(n.m<=(own.has(String(f.properties.CODIGO))?1000:150))out.push({feature:f,d:n.d});}
    return out.sort((a,b)=>a.d-b.d);
  }
  // PK aproximado: proporcional dentro de su sección. null si los PK de la sección no cuadran con su longitud.
  function pkAt(line,d){
    const s=line.sections.find(x=>d<=x.to)||line.sections.at(-1);
    return s.pk&&s.to>s.from?s.pk[0]+(s.pk[1]-s.pk[0])*Math.max(0,Math.min(1,(d-s.from)/(s.to-s.from))):null;
  }
  /* Valores de un atributo a lo largo de la línea: [{from,to,value}], sin huecos. value(fid) da el valor de un tramo o null.
     Si dos vías del mismo sitio dicen cosas distintas, el valor es null: no se elige una. */
  function band(line,value){
    const cuts=[...new Set([0,line.length,...line.edges.flatMap(e=>[e[1],e[2]])])].filter(d=>d<=line.length).sort((a,b)=>a-b),out=[];
    const starts=[...line.edges].sort((a,b)=>a[1]-b[1]);let next=0,open=[];
    for(let i=1;i<cuts.length;i++){
      const from=cuts[i-1],to=cuts[i];
      while(next<starts.length&&starts[next][1]<=from)open.push(starts[next++]);
      open=open.filter(e=>e[2]>from);
      const known=new Set(open.map(e=>value(e[0])).filter(v=>v!==null&&v!==undefined)),v=known.size===1?[...known][0]:null;
      if(out.length&&out.at(-1).value===v)out.at(-1).to=to;else out.push({from,to,value:v});
    }
    return out;
  }
  const totals=segments=>{const m=new Map();for(const s of segments)m.set(s.value,(m.get(s.value)||0)+s.to-s.from);return m;};
  const valueAt=(segments,d)=>(segments.find(s=>d<=s.to)||segments.at(-1)).value;

  const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9ñ]+/g,' ').trim();
  const index=data=>Object.entries(data.lineas).map(([code,l])=>({code,name:l.n,search:' '+norm(l.n)}));
  // «02200», «200» (código sin el eje) o palabras del nombre, en cualquier orden.
  function search(list,query){
    const q=norm(query).replace(/^linea /,''),words=q.split(' ');
    if(q.length<2)return [];
    if(/^\d+$/.test(q)){const rank=l=>l.code===q?0:l.code.slice(2)===q?1:l.code.startsWith(q)?2:l.code.slice(2).startsWith(q)?3:9;
      return list.map(l=>[rank(l),l]).filter(x=>x[0]<9).sort((a,b)=>a[0]-b[0]||a[1].code.localeCompare(b[1].code)).map(x=>x[1]);}
    return list.filter(l=>words.every(w=>l.search.includes(' '+w))).sort((a,b)=>a.search.length-b.search.length);
  }
  const core={STEP,metres,decode,pointAt,nearest,stationsOn,pkAt,band,totals,valueAt,norm,index,search};
  if(typeof module!=='undefined'){module.exports=core;return;}

  /* ── ficha ── */
  const nf=new Intl.NumberFormat('es-ES'),nf1=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1}),pct=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0});
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const km=m=>(m<100000?nf1:nf).format(m<100000?m/1000:Math.round(m/1000))+' km';
  let env=null,data=null,pending=null,list=null,current=null,revision=0,failed=false;
  function load(){
    pending??=fetch('capas/lineas.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(async j=>{
      await root.AtlasCapas.checkNetwork(j,'capas/lineas.json');   // señala tramos por su posición
      data=j;list=index(j);return j;
    }).catch(e=>{pending=null;failed=true;throw e;});
    return pending;
  }
  // Lo que dice el buscador si no encuentra nada: sin las líneas cargadas no se puede afirmar que no haya ninguna.
  const emptyText=()=>list?'Sin coincidencias en las estaciones ni en las líneas.':'Sin coincidencias en las estaciones. '+(failed&&!pending?'Las líneas no se han podido cargar.':'Cargando las líneas…');
  const label=code=>'Línea '+code;
  // Para el buscador: vacío hasta que se han cargado las líneas.
  const suggest=q=>list?search(list,q).slice(0,3).map(l=>({key:'l:'+l.code,line:l.code,name:label(l.code),place:env.label(l.name)})):[];

  /* Las cuatro bandas. `value` lee el tramo del mapa; `item` da el nombre, el texto corto de la banda y su color. */
  function bandsOf(line,cutsOk){
    const P=fid=>env.dataset.rail.features[fid].properties,CFG=root.AtlasConfig,none={name:'Sin dato',short:'Sin dato',color:'#A0A7B2'};
    const gauge=CFG.viasColor.ancho.items,speed=CFG.viasColor.velocidad.items,known=v=>v&&v!=='unknown'?v:null;
    const defs=[
      {id:'ancho',label:'Ancho de vía',value:f=>known(P(f).f_g),item:v=>{const i=gauge.find(x=>x.id===v);return {name:i.name,short:i.name.split(' · ').pop(),color:i.color};}},
      {id:'velocidad',label:'Velocidad máxima de la vía (km/h)',value:f=>P(f).vmax||null,item:v=>({name:nf.format(v)+' km/h',short:String(v),color:speed.find(x=>x.id===root.AtlasEstado.claseVelocidad(v)).color})},
      {id:'electrificacion',label:'Electrificación',value:f=>known(P(f).f_el),item:v=>v==='yes'?{name:'Electrificada',short:'Sí',color:'#00707A'}:{name:'Sin electrificar',short:'No',color:'#8A5A00'}},
      {id:'servicio',label:'Cortes de servicio',value:f=>root.AtlasCapas.cutOnEdge(f)?.nombre||'normal',item:v=>v==='normal'?{name:'Sin corte señalado',short:'Sin corte',color:'#DAD7CD'}:{name:'Sin trenes: servicio por carretera',short:'Sin trenes',color:'#9C2F2F'}}
    ].filter(b=>b.id!=='servicio'||cutsOk);
    return defs.map(b=>{const segments=band(line,b.value);return {...b,item:v=>v===null?none:b.item(v),segments,totals:totals(segments)};}).filter(b=>b.id!=='servicio'||cutNames(b).length);
  }
  const cutNames=b=>[...b.totals.keys()].filter(v=>v!==null&&v!=='normal');
  // «km 12,3», y el PK si no es la misma cifra.
  function place(line,d){const pk=pkAt(line,d);return 'km '+nf1.format(d/1000)+(pk===null?'':' · PK '+nf1.format(pk));}
  const share=(b,total)=>[...b.totals].sort((x,y)=>(x[0]===null)-(y[0]===null)||y[1]-x[1]).map(([v,m])=>b.item(v).name+': '+(m>total*.9995?'toda la línea':km(m))).join('\n');
  function speedText(b,total){
    const v=[...b.totals.keys()].filter(x=>x!==null).sort((x,y)=>x-y),none=b.totals.get(null)||0;
    if(!v.length)return 'Sin dato en las fuentes consultadas';
    return (v.length>1?'De '+nf.format(v[0])+' a '+nf.format(v.at(-1)):nf.format(v[0]))+' km/h'+(none>total*.005?' · con dato en '+km(total-none)+' de '+km(total):'');
  }
  function segmentTable(line,bands){
    const box=el('details','info-how line-segments');box.append(el('summary',null,'Las bandas, en texto'));
    for(const b of bands){
      const ol=el('ol');for(const s of b.segments)ol.append(el('li',null,'Del '+place(line,s.from)+' al '+place(line,s.to)+': '+b.item(s.value).name));
      box.append(el('h4',null,b.label),ol);
    }
    return box;
  }
  function stationList(stations){
    const box=el('details','info-how line-stations');box.append(el('summary',null,'Ver las estaciones, en orden'));
    const ul=el('ul','info-actions');
    for(const s of stations){const li=el('li'),b=el('button',null,env.label(s.feature.properties.DESCRIPCION)+' · km '+nf1.format(s.d/1000));b.type='button';
      b.onclick=()=>{env.map.flyTo({center:s.feature.geometry.coordinates,zoom:12,duration:root.AtlasConfig.reducedMotion()?0:1200});env.openStation(s.feature);};li.append(b);ul.append(li);}
    box.append(ul);return box;
  }
  function pkText(line){
    const bad=line.sections.filter(s=>!s.pk).length,out=[];
    if(line.jumps.length)out.push('No es seguido: '+line.jumps.map(([d,a,b])=>'en el km '+nf1.format(d/1000)+' pasa de '+nf1.format(a)+' a '+nf1.format(b)).join('; ')+'.');
    if(bad)out.push('No se da en '+(bad===1?'una sección':bad+' secciones')+': el que publica Adif no cuadra con la longitud de la vía.');
    return out.join(' ')||undefined;
  }
  function card(line,cutsOk,allStations){
    const total=line.length,bands=bandsOf(line,cutsOk),B=id=>bands.find(b=>b.id===id),stations=stationsOn(line,env.dataset.stations.features),box=el('div','line-card');
    const main=[...B('ancho').totals].filter(x=>x[0]!==null).sort((x,y)=>y[1]-x[1])[0],yes=B('electrificacion').totals.get('yes')||0,noData=B('electrificacion').totals.get(null)||0;
    // Solo los cortes que salen en la banda: un tramo que roza la línea en un cruce no la corta.
    const S=B('servicio'),names=S?cutNames(S):[],cuts=names.map(n=>line.edges.map(e=>root.AtlasCapas.cutOnEdge(e[0])).find(c=>c?.nombre===n));
    for(const c of cuts)box.append(root.AtlasCapas.cutNotice(c).block());
    if(line.loose)box.append(el('p','notice-text','Adif reúne en este código vías sueltas de sitios distintos. No forman un recorrido, así que no hay perfil.'));
    else if(line.parts.length>1)box.append(el('p','notice-text','El trazado que publica Adif tiene '+(line.parts.length===2?'un salto':line.parts.length-1+' saltos')+' sin vía: el perfil se corta ahí y esos metros no se cuentan.'));
    const slot=el('div','profile-slot');if(!line.loose)box.append(slot);
    box.append(segmentTable(line,bands));if(stations.length)box.append(stationList(stations));
    const adif=env.adif(line.code),name=env.label(line.name);
    env.showInfo('Línea de Adif',label(line.code),{
      'Ancho de vía':share(B('ancho'),total),
      'Velocidad máxima de la vía':speedText(B('velocidad'),total),
      'Electrificación':share(B('electrificacion'),total),
      'Cortes de servicio':!cutsOk?'No se han podido cargar.':cuts.length?km(names.reduce((n,x)=>n+S.totals.get(x),0))+' sin trenes de viajeros':'Ninguno en la lista de tramos sin trenes del visor',
      'Estaciones junto al trazado':(stations.length?nf.format(stations.length):'Ninguna')+(allStations?'':' en el catálogo de Renfe. Faltan las que solo figuran en los horarios: no se han podido cargar.'),
      'Punto kilométrico':pkText(line),
      'Estado en el catálogo de Adif':'En servicio',
      'Eje en el catálogo':line.axis,
      'Velocidad de diseño de la línea':adif['Velocidad de diseño de la línea'],
      'Uso de la línea':adif['Uso de la línea']
    },{route:true,subtitle:name,extra:box,
      facts:[{value:km(total),label:'de trazado'},...(main?[{value:B('ancho').item(main[0]).short,label:'ancho de vía'+(main[1]>total*.995?'':' en el '+pct.format(100*main[1]/total)+' %')}]:[]),
        ...(noData<total*.5?[{value:(yes>0&&yes<total*.01?'< 1':pct.format(100*yes/total))+' %',label:'electrificada'+(noData>total*.01?' · '+km(noData)+' sin dato':'')}]:[])],
      sources:{
        'Línea, trazado, puntos kilométricos y estado':'Catálogo de tramos en servicio de Adif ('+data.fuente.fecha.split('-').reverse().join('-')+'). Las secciones van en el orden de sus códigos. El punto kilométrico es aproximado: proporcional entre los dos extremos de cada sección.',
        'Ancho, velocidad, electrificación y cortes':'Los mismos datos que cada tramo del mapa: pulsa un tramo para ver su fuente. Donde dos vías del mismo sitio no coinciden, se dice «Sin dato».',
        'Estaciones':'Las que están a 150 m o menos del trazado y las que Adif da como extremo de una sección. Que estén junto a la vía no quiere decir que paren trenes de esta línea.',
        ...(Object.values(adif).some(Boolean)&&{'Velocidad de diseño y uso':'Atlas Estratégico de España, que transcribe datos de Adif (CC BY 4.0).'})
      }});
    return {slot,bands,stations};
  }
  async function open(code){
    const mine=++revision;root.AtlasRoute.cancel();
    try{await load();}catch(e){console.warn(e);if(mine===revision)env.toast('No se han podido cargar las líneas. Vuelve a intentarlo.');return;}
    if(mine!==revision)return;
    if(!Object.hasOwn(data.lineas,code)){env.toast('La línea '+code+' no está en el catálogo de Adif.');return;}
    const cutsOk=await root.AtlasCapas.loadCuts().then(()=>root.AtlasCapas.cutsReady(),()=>false);
    const allStations=await root.AtlasOffer.loadStations().then(()=>true,()=>false);   // añade al mapa las estaciones que no trae el catálogo de Renfe (Sitges, Sol…)
    if(mine!==revision)return;
    const line=decode(code,data.lineas[code]),{slot,bands,stations}=card(line,cutsOk,allStations),ink='#1d2638',pt=(s,role)=>({type:'Feature',geometry:{type:'Point',coordinates:s.feature.geometry.coordinates},properties:{role,name:env.label(s.feature.properties.DESCRIPCION),color:ink}});
    root.AtlasRoute.paint([...line.parts.map(c=>({type:'Feature',geometry:{type:'LineString',coordinates:c},properties:{kind:'ride',color:ink}})),
      ...stations.map((s,i)=>pt(s,line.loose?'stop':i===0?'origin':i===stations.length-1?'dest':'stop'))],line.parts.flat());
    current=code;env.onChange?.();
    if(!line.loose)drawProfile(line,slot,bands,stations);   // sin esperarlo: un enlace sigue restaurando lo demás
  }
  async function drawProfile(line,slot,bands,stations){
    const marks=stations.map((s,i)=>({name:env.label(s.feature.properties.DESCRIPCION),c:pointAt(line,s.d),major:i===0||i===stations.length-1}));
    try{
      const block=await root.AtlasProfile.forRoute(env.map,line.parts.map(coords=>({coords,gap:false})),marks,{title:'Perfil del terreno y de la vía',bands,place:d=>place(line,d),isCurrent:()=>slot.isConnected});
      if(slot.isConnected){if(block)slot.replaceWith(block);else slot.append(el('p','muted','No hay relieve para dibujar el perfil de esta línea.'));}
    }catch(e){console.warn(e);}
  }
  root.AtlasLine={...core,init(o){env=o;},load,suggest,emptyText,open,restore:v=>open(String(v).slice(2)),state:()=>current?'l:'+current:undefined,forget(){revision++;current=null;}};
})(typeof window==='undefined'?globalThis:window);
