/* Oferta de trenes para las fichas del visor. Dos fuentes, cada una para lo que puede responder:
   - Estaciones y zonas (forStation, forStationCode, forArea, nearest): capas/estaciones-oferta.json, que regenera cada
     lunes tools/build-rutas.mjs con todos los trenes de viajeros con horario público (Renfe AV/LD/MD y Cercanías de
     ancho ibérico y métrico, OUIGO e iryo). Es el mismo universo y el mismo día de referencia que Cabina.
   - Rutas y tramos (forVariant, forEdge): capas/horarios.json + capas/servicios.json, los trenes con recorrido
     sobre la red IGN (Renfe AV/LD/MD y Cercanías de ancho métrico). OUIGO (su horario oficial no trae el recorrido),
     iryo y las Cercanías de ancho ibérico no lo tienen, así que no salen en el horario de una ruta ni en forEdge.
     Las fichas de tramo no usan forEdge: dan la cifra de trafico-tramos.json (AtlasCapas.trafficFor), la del grosor del mapa. */
(function(root){
  'use strict';
  const nf=new Intl.NumberFormat('es-ES');
  const pad=n=>String(n).padStart(2,'0');
  const hm=m=>pad(Math.floor(m/60)%24)+':'+pad(m%60);
  const decode=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
  const SCOPE='Todos los trenes de viajeros con horario público: Renfe (alta velocidad, larga y media distancia y Cercanías de ancho ibérico y métrico), OUIGO e iryo (de un GTFS comunitario, no oficial).';
  let ready=null,stationsReady=null;

  /* ── estaciones: capas/estaciones-oferta.json ──
     fichas: [estación, laborable, sábado, domingo, primer tren en el que se puede subir, último que pasa, trenes por hora,
     [[servicio, trenes]], [[estación de destino, trenes]] (los 8 más servidos), destinos directos]; estaciones: [código, nombre, lon, lat]. */
  function loadStations(){
    stationsReady??=fetch('capas/estaciones-oferta.json').then(r=>{if(!r.ok)throw new Error('estaciones-oferta');return r.json();})
      .then(F=>({F,byCode:new Map(F.fichas.map(f=>[String(F.estaciones[f[0]][0]),f]))})).catch(e=>{stationsReady=null;throw e;});
    return stationsReady;
  }
  /* Día tipo de las cifras de oferta, como en Cabina: el miércoles de la primera semana completa sin festivos nacionales con
     horarios de todas las fuentes. `rotulo` va junto a la cifra; `motivo` explica en las notas por qué es ese día. */
  function diaTipo(ref){
    if(!ref?.laborable)return {largo:'día laborable tipo',rotulo:'un día laborable tipo',motivo:''};
    const day=(iso,o)=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',o),holidays=(ref.festivos||[]).length>0;
    const monday=new Date(ref.domingo+'T12:00:00');monday.setDate(monday.getDate()-6);
    const from=monday.toLocaleDateString('es-ES',{day:'numeric',month:'long'}),to=day(ref.domingo,{day:'numeric',month:'long'}),largo=day(ref.laborable,{weekday:'long',day:'numeric',month:'long'});
    const old=new Date(ref.domingo+'T23:59:59')<new Date();
    return {largo,rotulo:day(ref.laborable,{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,'')+(holidays?' · laborable':' · día tipo'),
      motivo:'Día '+(holidays?'de referencia':'tipo')+': '+largo+', el miércoles de la primera semana completa '+(holidays?'':'sin festivos nacionales ')+'con horarios de todas las fuentes (del '+from+' al '+to+(holidays?'; esa semana tiene festivos nacionales':'')
        +'). Se actualiza cada lunes'+(old?'; esa semana ya ha pasado y los datos no se han renovado':'')+'.'};
  }
  const refNote=F=>' '+diaTipo(F.referencia).motivo;

  function load(){
    ready??=Promise.all([root.AtlasCapas.loadServices(),fetch('capas/horarios.json').then(r=>{if(!r.ok)throw new Error('horarios');return r.json();})])
      .then(([S,h])=>build(S,h)).catch(e=>{ready=null;throw e;});
    return ready;
  }
  function build(S,h){
    const [y,m,d]=h.meta.start.split('-').map(Number);
    const bits=h.days.map(decode),start=Date.UTC(y,m-1,d);
    const gid=sid=>'c:'+(S.stations[sid]?.official_id||sid);
    const byId=new Map(S.variants.map(v=>[v.id,v]));
    // Recorridos: [variante (o pseudovariante OUIGO), trenes [t0, patrón, calendario, número]]
    const runsList=[];
    for(const [vid,trips] of Object.entries(h.trips)){const v=byId.get(vid);if(v)runsList.push({v,trips});}
    (h.ouigo||[]).forEach(([sids,t0,p,cal],n)=>runsList.push({v:{id:'ouigo-pdf:'+n,operator:'OUIGO España',brand:'ouigo',published_brand:'OUIGO',pdf:true,calls:sids.map(s=>({s})),edges:null},trips:[[t0,p,cal,null]]}));
    const byGroup=new Map();
    for(const r of runsList)r.v.calls.forEach((c,i)=>{const g=gid(c.s);if(!byGroup.has(g))byGroup.set(g,[]);byGroup.get(g).push({r,i});});
    return {S,h,bits,start,gid,byId,runsList,byGroup};
  }
  const dayIndex=(D,iso)=>Math.round((Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))-D.start)/864e5);
  const runs=(D,cal,k)=>k>=0&&k<D.bits[cal].length*8&&((D.bits[cal][k>>3]>>(k&7))&1)===1;
  const at=(prof,t0,i,n)=>({arr:i?t0+prof[2*i-2]:null,dep:i<n-1?t0+(i?prof[2*i-1]:0):null});

  /* Cobertura de cada fuente: último día con al menos el 10 % de su máximo diario de trenes (así no cuentan viajes
     sueltos aislados al final del fichero). Los GTFS se publican con vigencias cortas: Cercanías de ancho métrico,
     AV/LD/MD y OUIGO acaban en fechas distintas. Se calcula una vez por carga. */
  function coverage(D){
    if(D.coverage)return D.coverage;
    const end=Date.UTC(+D.h.meta.end.slice(0,4),+D.h.meta.end.slice(5,7)-1,+D.h.meta.end.slice(8,10)),days=Math.round((end-D.start)/864e5)+1;
    const byCal={national:new Map(),commuter:new Map(),ouigo:new Map()};
    for(const r of D.runsList){const src=r.v.pdf?'ouigo':r.v.source==='renfe-commuter'?'commuter':'national';
      for(const [,,cal] of r.trips)byCal[src].set(cal,(byCal[src].get(cal)||0)+1);}
    const out={};
    for(const [src,m] of Object.entries(byCal)){
      const daily=[];for(let k=0;k<days;k++){let n=0;for(const [cal,c] of m)if(runs(D,cal,k))n+=c;daily.push(n);}
      const max=Math.max(0,...daily);let last=-1;daily.forEach((n,k)=>{if(max&&n>=max*.1)last=k;});
      if(last>=0)out[src]=new Date(D.start+last*864e5).toISOString().slice(0,10);
    }
    out.all=Object.values(out).sort()[0]||D.h.meta.end;   // último día con todas las fuentes publicadas
    return D.coverage=out;
  }
  /* Días de referencia: miércoles, sábado y domingo de la semana actual. Si esa semana ya no tiene horarios publicados
     de todas las fuentes, la última semana completa (lunes a domingo) que sí los tiene; `clamped` lo indica.
     `today` (ISO) solo para pruebas. */
  function refDays(D,today){
    const iso=x=>x.toISOString().slice(0,10),utc=s=>new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)));
    let base=today?utc(today):new Date();base=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),base.getUTCDate()));
    const first=new Date(D.start),until=coverage(D).all,lastDay=utc(until);
    if(base<first)base=first;
    let mon=new Date(+base-((base.getUTCDay()+6)%7)*864e5),clamped=false;
    if(+mon+6*864e5>+lastDay){   // la semana se sale de la cobertura: retrocede a la última semana completa cubierta
      const sun=new Date(+lastDay-(lastDay.getUTCDay()%7)*864e5);
      mon=new Date(+sun-6*864e5);clamped=true;
    }
    const day=n=>{const x=new Date(+mon+n*864e5);return x<first?new Date(+x+7*864e5):x;};
    return {weekday:iso(day(2)),saturday:iso(day(5)),sunday:iso(day(6)),clamped,until};
  }
  // Frase para las notas cuando la semana de referencia no es la actual.
  const clampNote=days=>days.clamped?' Los horarios publicados de todas las fuentes llegan hasta el '+label(days.until)+': se muestra la última semana completa con datos, no la actual.':'';
  const dayNote=(days,iso)=>(iso!==days.weekday?'Esta ruta no circula ese miércoles: se muestra el fin de semana.':days.clamped?'':'Se muestra el miércoles de esta semana o, si aún no tiene horarios, el de la primera publicada.')+clampNote(days);
  const label=iso=>{const s=new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});return s;};

  /* Estación (grupo de paradas con el mismo código oficial): trenes con parada en un día. */
  function stationDay(D,sid,iso){
    const g=D.gid(sid),k=dayIndex(D,iso);
    const hours=new Array(24).fill(0),ops=new Map(),dests=new Map();
    let trains=0,first=null,last=null;
    // Cada «tren» es {arr, dep, op, destinos}. OUIGO viene por trayectos origen-destino y un mismo tren aparece en
    // varios: se unen los que comparten hora de llegada o de salida en esta estación (componentes conexas).
    const list=[],ouigo=[];
    for(const {r,i} of D.byGroup.get(g)||[]){
      const v=r.v,n=v.calls.length;
      for(const [t0,p,cal] of r.trips){
        if(!runs(D,cal,k))continue;
        const t=at(D.h.patterns[p],t0,i,n),to=new Set();
        if(t.dep!==null&&!v.calls[i].p)for(let j=i+1;j<n;j++){if(v.calls[j].d)continue;const name=D.S.stations[v.calls[j].s]?.name;if(name&&D.gid(v.calls[j].s)!==g)to.add(name);}
        const op=v.tx?.op==='ouigo'?'OUIGO':v.operator==='Renfe Viajeros'?'Renfe':v.operator;
        // Rumbo hacia la parada anterior (llegada) y la siguiente (salida): dos OUIGO de sentido contrario pueden coincidir
        // aquí a la misma hora (Albacete, 18:45/18:48) y no son el mismo tren. Misma regla que tools/build-rutas.mjs.
        const xy=c=>D.S.stations[c?.s]?.coordinates,here=xy(v.calls[i]);
        const bear=(a,b)=>a&&b?Math.atan2(b[1]-a[1],(b[0]-a[0])*Math.cos(a[1]*Math.PI/180)):null;
        (v.pdf?ouigo:list).push({arr:t.arr,dep:t.dep,op,to,board:t.dep!==null&&!v.calls[i].p,bArr:i?bear(xy(v.calls[i-1]),here):null,bDep:i<n-1?bear(here,xy(v.calls[i+1])):null});
      }
    }
    const parent=ouigo.map((_,n)=>n),find=n=>parent[n]===n?n:(parent[n]=find(parent[n]));
    const same=(p,q)=>p===null||q===null||Math.abs(Math.atan2(Math.sin(p-q),Math.cos(p-q)))<Math.PI/2,groups=new Map();
    ouigo.forEach((x,n)=>{if(x.arr!==null)(groups.get('a'+x.arr)??groups.set('a'+x.arr,[]).get('a'+x.arr)).push([n,x.bArr]);
      if(x.dep!==null)(groups.get('d'+x.dep)??groups.set('d'+x.dep,[]).get('d'+x.dep)).push([n,x.bDep]);});
    for(const g of groups.values())for(let a=0;a<g.length;a++)for(let b=a+1;b<g.length;b++)if(same(g[a][1],g[b][1]))parent[find(g[a][0])]=find(g[b][0]);
    const merged=new Map();
    ouigo.forEach((x,n)=>{const r=find(n),m=merged.get(r)||{arr:null,dep:null,op:x.op,to:new Set(),board:false};
      if(x.arr!==null)m.arr=x.arr;if(x.dep!==null)m.dep=x.dep;x.to.forEach(d=>m.to.add(d));m.board||=x.board;merged.set(r,m);});
    for(const t of [...list,...merged.values()]){
      const when=t.dep??t.arr;
      trains++;hours[Math.floor(when/60)%24]++;ops.set(t.op,(ops.get(t.op)||0)+1);
      if(t.board)first=first===null?t.dep:Math.min(first,t.dep);
      for(const d of t.to)dests.set(d,(dests.get(d)||0)+1);
      last=last===null?when:Math.max(last,when);
    }
    return {iso,trains,first,last,hours,ops:[...ops].sort((a,b)=>b[1]-a[1]),dests:[...dests].sort((a,b)=>b[1]-a[1])};
  }
  /* Ruta (variante): salidas del origen y tiempos de un tren tipo. */
  function variantDay(D,vid,iso){
    const k=dayIndex(D,iso),trips=(D.h.trips[vid]||[]).filter(([,,cal])=>runs(D,cal,k)).sort((a,b)=>a[0]-b[0]);
    return {iso,trips:trips.map(([t0,p,,num])=>({t0,prof:D.h.patterns[p],num}))};
  }
  /* Tramo IGN: trenes de las variantes que lo usan, por producto. */
  function edgeDay(D,fid,iso){
    const k=dayIndex(D,iso),by=new Map();let trains=0;
    for(const r of D.runsList){
      if(!r.v.edges?.includes(fid))continue;
      const n=r.trips.filter(([,,cal])=>runs(D,cal,k)).length;if(!n)continue;
      trains+=n;const name=r.v.published_brand||r.v.operator;by.set(name,(by.get(name)||0)+n);
    }
    return {iso,trains,by:[...by].sort((a,b)=>b[1]-a[1])};
  }

  /* ── piezas de la ficha ── */
  const SVGNS='http://www.w3.org/2000/svg';
  function svg(name,attrs={}){const e=document.createElementNS(SVGNS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  // Trenes por hora (0-23 h) en barras; texto equivalente para lectores de pantalla.
  function hourChart(hours){
    const W=280,H=78,L=2,B=16,bw=(W-L*2)/24,max=Math.max(1,...hours);
    const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,class:'of-hours',role:'img'});
    const peak=hours.indexOf(max);
    s.setAttribute('aria-label','Trenes por hora: máximo de '+max+' entre las '+peak+' y las '+(peak+1)+' h');
    hours.forEach((n,h)=>{const bh=n?Math.max(2,(H-B-4)*n/max):0;
      const r=svg('rect',{x:(L+h*bw+1).toFixed(1),y:(H-B-bh).toFixed(1),width:(bw-2).toFixed(1),height:bh.toFixed(1),class:h===peak?'of-bar peak':'of-bar'});
      const t=svg('title');t.textContent=h+'–'+(h+1)+' h: '+n+(n===1?' tren':' trenes');r.append(t);s.append(r);});
    for(const h of [0,6,12,18,23]){const t=svg('text',{x:(L+h*bw+bw/2).toFixed(1),y:H-3,'text-anchor':'middle',class:'of-tick'});t.textContent=h+'h';s.append(t);}
    s.append(svg('line',{x1:L,x2:W-L,y1:H-B+.5,y2:H-B+.5,class:'of-axis'}));
    return s;
  }
  function section(title){const box=el('section','offer');box.append(el('h3',null,title));return box;}
  function note(text){return el('p','muted offer-note',text);}

  /* API para las fichas. Cada función devuelve {facts, sentence, block} o null si no hay datos. */
  // Ficha de una estación por su código oficial (el de Renfe y Adif): sirve también para las que no tienen rutas en el atlas.
  async function forStation(sid){
    const [S,E]=await Promise.all([root.AtlasCapas.loadServices(),loadStations()]);
    return stationBlock(E,String(S.stations[sid]?.official_id??''));
  }
  async function forStationCode(code){return stationBlock(await loadStations(),String(code));}
  function stationBlock(E,code){
    const f=E.byCode.get(code);if(!f)return null;
    const F=E.F,R=F.referencia,[,lab,sab,dom,first,last,hours,serv,top,ndest]=f,name=i=>F.estaciones[i][1];
    const box=section('Trenes que paran aquí');
    const sentence=lab?nf.format(lab)+(lab===1?' tren para':' trenes paran')+' aquí el '+label(R.laborable)+(first!==null?'; el primero sale a las '+hm(first)+' y el último pasa a las '+hm(last)+'.':'.')
      :'Sin trenes el '+label(R.laborable)+'; '+nf.format(sab)+' el sábado y '+nf.format(dom)+' el domingo.';
    box.append(el('p','offer-lead',sentence));
    if(lab){box.append(el('p','offer-sub','Trenes por hora, '+label(R.laborable)));box.append(hourChart(hours));}
    const dl=el('dl','offer-list');
    const row=(k,v)=>{if(!v)return;dl.append(el('dt',null,k),el('dd',null,v));};
    row('Fin de semana',nf.format(sab)+' el sábado · '+nf.format(dom)+' el domingo');
    if(serv.length>1)row('Por servicio',serv.map(([o,n])=>o+' '+Math.round(n/lab*100)+' %').join(' · '));
    else if(serv.length)row('Servicio',serv[0][0]);
    if(top.length)row('Destinos directos más servidos',top.slice(0,6).map(([d,n])=>name(d)+' ('+n+')').join(' · ')+(ndest>6?' · y '+nf.format(ndest-6)+' más':''));
    box.append(dl,note(SCOPE+' Un tren cuenta una vez aunque pare y siga; los que pasan sin parar no cuentan.'+refNote(F)));
    return {sentence,block:box,facts:[{value:nf.format(lab),label:'trenes el '+diaTipo(R).rotulo},
      ...(first!==null?[{value:hm(first)+'–'+hm(last),label:'primero y último ese día'}]:[]),
      {value:nf.format(ndest),label:'destinos directos'}]};
  }
  async function forVariant(v){
    const D=await load(),days=refDays(D);
    let day=variantDay(D,v.id,days.weekday);
    if(!day.trips.length)day=[days.saturday,days.sunday].map(x=>variantDay(D,v.id,x)).find(x=>x.trips.length)||day;
    if(!day.trips.length)return null;
    const box=section('Horario');
    const deps=day.trips.map(t=>hm(t.t0));
    const dur=day.trips.map(t=>t.prof.at(-1)).sort((a,b)=>a-b),mid=dur[Math.floor(dur.length/2)];
    box.append(el('p','offer-lead',
      nf.format(day.trips.length)+(day.trips.length===1?' tren hace':' trenes hacen')+' exactamente estas paradas el '+label(day.iso)
        +'. Salidas: '+deps.join(', ')+'.'
        +(v.variant_count>1?' Hay más trenes entre el mismo origen y destino con otras paradas: elígelos en la ficha de una estación.'
          :'')));
    // Tren tipo: el primero del día, con hora en cada parada.
    const t=day.trips[0],n=v.calls.length,ol=el('ol','offer-stops');
    v.calls.forEach((c,i)=>{const x=at(t.prof,t.t0,i,n),time=x.dep??x.arr;const li=el('li');
      li.append(el('span','of-time',hm(time)),el('span',null,D.S.stations[c.s]?.name||''));ol.append(li);});
    const d=el('details','offer-detail');d.append(el('summary',null,'Paradas y horas del tren '+(t.num?t.num+' ':'')+'de las '+hm(t.t0)),ol);
    box.append(d,note('Horario del GTFS oficial de '+(v.operator||'el operador')+'. '+dayNote(days,day.iso)));
    return {block:box,duration:mid,trains:day.trips.length,iso:day.iso};
  }
  async function forEdge(fid){
    const D=await load(),days=refDays(D),wd=edgeDay(D,fid,days.weekday);
    return wd.trains?{trains:wd.trains,by:wd.by,label:label(days.weekday)}:null;
  }
  /* ── cercanía: estaciones con servicio en un radio y tramos IGN junto a un punto ── */
  function metres(a,b){const k=Math.cos((a[1]+b[1])/2*Math.PI/180);return Math.hypot((a[0]-b[0])*k,a[1]-b[1])*111320;}
  function groups(D){
    if(D.groups)return D.groups;
    const out=new Map();
    for(const [sid,st] of Object.entries(D.S.stations)){
      const g=D.gid(sid);if(!D.byGroup.has(g))continue;
      const x=out.get(g);
      if(!x||sid.startsWith('renfe-national:'))out.set(g,{key:g,sid,name:st.name,coords:st.coordinates});
    }
    return D.groups=[...out.values()];
  }
  // Estaciones con al menos un tren el día laborable de referencia, a menos de `radius` metros.
  async function near(coord,radius){
    const {F}=await loadStations();
    const list=F.fichas.filter(f=>f[1]).map(f=>{const [code,name,lon,lat]=F.estaciones[f[0]];
        return {code,name,coords:[lon,lat],day:{trains:f[1],first:f[4],last:f[5],dests:f[9]}};})
      .filter(g=>g.coords[0]!==null).map(g=>({...g,m:metres(coord,g.coords)})).filter(g=>g.m<=radius).sort((a,b)=>a.m-b.m);
    return {list,label:label(F.referencia.laborable),F};
  }
  async function forArea(coord,radius,place){
    const {list,label:day,F}=await near(coord,radius);
    const box=section('Tren');
    if(!list.length){box.append(el('p','offer-lead','Ninguna estación con trenes a menos de '+nf.format(radius/1000)+' km de '+place+'.'),note(SCOPE+refNote(F)));return {block:box,facts:[]};}
    const stops=list.reduce((a,g)=>a+g.day.trains,0),best=list.reduce((a,g)=>g.day.dests>a.day.dests?g:a);
    box.append(el('p','offer-lead',
      nf.format(list.length)+(list.length===1?' estación':' estaciones')+' con servicio a menos de '+nf.format(radius/1000)+' km de '+place
        +': '+nf.format(stops)+' paradas de tren el '+day+'. La mejor conectada, '+best.name+', tiene '+nf.format(best.day.dests)
        +' destinos sin transbordo.'));
    const dl=el('dl','offer-list');
    for(const g of list.slice(0,6)){dl.append(el('dt',null,g.name+' · a '+(g.m<1000?nf.format(Math.round(g.m/10)*10)+' m':nf.format(Math.round(g.m/100)/10)+' km')),el('dd',null,nf.format(g.day.trains)+' trenes'+(g.day.first!==null?' · '+hm(g.day.first)+'–'+hm(g.day.last):'')));}
    box.append(dl,note(SCOPE+' Distancias en línea recta. Un tren que para en dos estaciones de la zona cuenta dos paradas.'+refNote(F)));
    return {block:box,facts:[{value:nf.format(list.length),label:list.length===1?'estación con trenes':'estaciones con trenes'},{value:nf.format(stops),label:'paradas de tren el '+diaTipo(F.referencia).rotulo}]};
  }
  // Estación con servicio más cercana (puertos y aeropuertos).
  async function nearest(coord,radius){const {list,label:day,F}=await near(coord,radius);return list[0]?{...list[0],label:day,motivo:diaTipo(F.referencia).motivo}:null;}
  // Tramo IGN de ancho estándar más próximo a un punto (≤ 150 m, la misma regla que la capa de corredores).
  function nearestEdge(features,coord,max=150,filter=()=>true){
    let best=null,bm=max;
    features.forEach((f,fid)=>{
      if(!filter(f.properties))return;
      for(const c of f.geometry.coordinates){if(Math.abs(c[0]-coord[0])>0.01||Math.abs(c[1]-coord[1])>0.01)continue;const m=metres(c,coord);if(m<bm){bm=m;best=fid;}}
    });
    return best;
  }
  const dur=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+pad(r)+' min':''):r+' min';};
  // `core`: reglas de conteo sobre los horarios integrados (rutas y tramos).
  root.AtlasOffer={diaTipo,load,loadStations,forStation,forStationCode,forVariant,forEdge,forArea,nearest,nearestEdge,SCOPE,hm,dur,
    core:{refDays,coverage,clampNote,dayNote,label,dayIndex,runs,at,stationDay,groups,metres}};
})(window);
