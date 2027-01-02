/* Buscador de estaciones y rutas (barra superior del atlas).
   Una sola estación: centra el mapa y abre su ficha. Origen y destino: calcula la mejor ruta con los
   servicios vigentes de capas/servicios.json (Renfe AV/LD, Media Distancia, Cercanías métricas y OUIGO).
   Con horario publicado: opciones por fecha, llegada y comodidad, con márgenes de conexión identificados.
   Sin horario aplicable: duración estimada por distancia y tipo de vía, indicada expresamente en la ficha. */
(function(root){
  'use strict';
  const CFG=root.AtlasConfig||{};
  const CUTOFF='2026-11-16', FUTURE_FROM='2026-12-17';
  // Velocidad comercial media (km/h) por tipo de servicio: [vía de alta velocidad, vía convencional].
  // Velocidad máxima y media por marca (diccionario único); Intercity con serie 04xxx (antiguo Alvia) va más rápido.
  const SPEED={ave:[215,110],avlo:[215,110],ouigo:[215,110],iryo:[215,110],'ave-euromed':[170,115],avant:[165,100],alvia:[180,95],intercity:[160,90],regional:[140,75],cercanias:[45,45]};
  const isMetric=v=>v.tx?.marca==='cercanias';
  const DWELL=2, TRANSFER=20, BIAS=8, WALK_RADIUS=450, CITY_RADIUS=8000, ACCESS_RADIUS=1500, DETOUR=1.18, GAP_TOLERANCE=.05;

  /* ── núcleo: grafo de paradas y cálculo (sin DOM) ──────────── */
  function metres(a,b){const k=Math.cos((a[1]+b[1])/2*Math.PI/180);return Math.hypot((a[0]-b[0])*k,a[1]-b[1])*111320;}
  const current=v=>v.tx?.vig?v.tx.vig==='vigente':v.validity&&!(v.validity.to<CUTOFF)&&!(v.validity.from>=FUTURE_FROM);
  const speedOf=v=>SPEED[v.tx?.marca==='intercity'&&(v.aliases||[]).some(a=>a.startsWith('Alvia'))?'alvia':v.tx?.marca]||[120,80];
  const gid=(sid,st)=>'c:'+(st?.official_id||sid);
  function minutes(v,km,hsKm){const [vh,vc]=speedOf(v);return (hsKm/vh+(km-hsKm)/vc)*60;}

  function build(services,rail,catalog){
    const groups=new Map(),stationGroup={};
    for(const [sid,st] of Object.entries(services.stations)){
      const key=gid(sid,st);stationGroup[sid]=key;
      if(!groups.has(key))groups.set(key,{key,name:st.name,coords:st.coordinates,sids:[],calls:0,spain:st.spain!==false,code:st.official_id});
      const g=groups.get(key);g.sids.push(sid);
      if(sid.startsWith('renfe-national:')){g.name=st.name;g.coords=st.coordinates;}
    }
    const pairs=new Map(),adj=new Map();
    const link=(a,e)=>{if(!adj.has(a))adj.set(a,[]);adj.get(a).push(e);};
    for(const v of services.variants){
      if(!current(v)||v.calls.length<2)continue;
      // Parte del recorrido por vía de ancho estándar (alta velocidad), según los tramos IGN de la variante.
      let hs=0,all=0;
      for(const fid of v.edges||[]){const p=rail?.[fid]?.properties;if(!p)continue;all+=p.length_m||0;if(p.nominalgauge===1435)hs+=p.length_m||0;}
      const ratio=all?hs/all:0;
      const cum=[0],dwell=isMetric(v)?0:DWELL;
      for(let i=1;i<v.calls.length;i++){
        const a=services.stations[v.calls[i-1].s].coordinates,b=services.stations[v.calls[i].s].coordinates;
        const km=metres(a,b)/1000*DETOUR;
        cum.push(cum[i-1]+minutes(v,km,km*ratio)+(i>1?dwell:0));
      }
      for(const c of v.calls)groups.get(stationGroup[c.s]).calls++;
      for(let i=0;i<v.calls.length-1;i++){
        if(v.calls[i].p)continue;                       // solo bajada: no se puede subir
        const a=stationGroup[v.calls[i].s];
        for(let j=i+1;j<v.calls.length;j++){
          if(v.calls[j].d)continue;                     // solo subida: no se puede bajar
          const b=stationGroup[v.calls[j].s];if(a===b)continue;
          const key=a+'>'+b,cost=cum[j]-cum[i];
          let pair=pairs.get(key);
          if(!pair){pair={a,b,cost,variants:[]};pairs.set(key,pair);link(a,{type:'ride',pair});}
          if(cost<pair.cost)pair.cost=cost;
          pair.variants.push({v,i,j,cost});
        }
      }
    }
    // Transbordos entre estaciones con servicio: a pie si están a menos de 450 m (Atocha AV y Cercanías);
    // en transporte urbano si están en la misma localidad del catálogo Renfe y a menos de 8 km (Chamartín y Atocha).
    const town=new Map((catalog||[]).map(f=>[String(f.properties.CODIGO),String(f.properties.POBLACION||'').trim().toUpperCase()]));
    const served=[...groups.values()].filter(g=>g.calls);
    for(const g of served)g.town=town.get(String(g.code))||null;
    for(let x=0;x<served.length;x++)for(let y=x+1;y<served.length;y++){
      const A=served[x],B=served[y],m=metres(A.coords,B.coords);
      const type=m<=WALK_RADIUS?'walk':m<=CITY_RADIUS&&A.town&&A.town===B.town?'city':null;
      if(!type)continue;
      link(A.key,{type,a:A.key,b:B.key,m});link(B.key,{type,a:B.key,b:A.key,m});
    }
    return {groups,pairs,adj,stationGroup,services,rail};
  }
  const walkMin=m=>m*1.3/75;
  const cityMin=m=>12+m/1000/18*60;      // espera y trayecto urbano puerta a puerta (≈ 18 km/h)
  const linkMin=e=>e.type==='city'?cityMin(e.m):walkMin(e.m);

  function heap(){const a=[];return {push(x){a.push(x);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p][0]<=a[i][0])break;[a[p],a[i]]=[a[i],a[p]];i=p;}},
    pop(){const top=a[0],last=a.pop();if(a.length){a[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<a.length&&a[l][0]<a[m][0])m=l;if(r<a.length&&a[r][0]<a[m][0])m=r;if(m===i)break;[a[m],a[i]]=[a[i],a[m]];i=m;}}return top;},get size(){return a.length;}};}

  // sources/targets: [{key, walk:metros hasta la estación}]
  function search(graph,sources,targets){
    const dist=new Map(),prev=new Map(),h=heap();
    const goal=new Map(targets.map(t=>[t.key,t.walk||0]));
    for(const s of sources){const c=walkMin(s.walk||0);if(!(dist.get(s.key)<=c)){dist.set(s.key,c);prev.set(s.key,null);h.push([c,s.key]);}}
    let best=null;
    while(h.size){
      const [d,k]=h.pop();if(d>dist.get(k))continue;
      if(best&&d>=best.cost)break;
      if(goal.has(k)){const total=d+walkMin(goal.get(k));if(!best||total<best.cost)best={cost:total,key:k};}
      for(const e of graph.adj.get(k)||[]){
        const to=e.type==='ride'?e.pair.b:e.b,cost=d+(e.type==='ride'?e.pair.cost+TRANSFER+BIAS:linkMin(e)+3);
        if(!(dist.get(to)<=cost)){dist.set(to,cost);prev.set(to,{edge:e,from:k});h.push([cost,to]);}
      }
    }
    if(!best)return null;
    const steps=[];let k=best.key;
    while(prev.get(k)){const p=prev.get(k);steps.unshift(p.edge);k=p.from;}
    return {steps,start:k,end:best.key};
  }

  /* Trazado de un tramo: camino más corto dentro de los tramos IGN de la variante, parada a parada. */
  const nodeKey=c=>Math.round(c[0]*1e5)+','+Math.round(c[1]*1e5);
  function subgraph(edgeIds,rail){
    const nodes=new Map(),adj=new Map();
    const add=(k,c)=>{if(!nodes.has(k)){nodes.set(k,c);adj.set(k,[]);}};
    for(const fid of edgeIds){
      const f=rail[fid];if(!f)continue;const cs=f.geometry.coordinates;const a=nodeKey(cs[0]),b=nodeKey(cs.at(-1));
      add(a,cs[0]);add(b,cs.at(-1));const len=f.properties.length_m||0;
      adj.get(a).push({to:b,fid,len,fwd:true});adj.get(b).push({to:a,fid,len,fwd:false});
    }
    // Los tramos de una variante no siempre se tocan en sus extremos (cruces a media línea, huecos del IGN):
    // se unen los componentes sueltos por su par de nodos más próximo si distan menos de 3 km.
    const parent=new Map([...nodes.keys()].map(k=>[k,k]));
    const find=k=>{while(parent.get(k)!==k){parent.set(k,parent.get(parent.get(k)));k=parent.get(k);}return k;};
    for(const [k,list] of adj)for(const e of list)parent.set(find(k),find(e.to));
    const comps=new Map();for(const k of nodes.keys()){const r=find(k);if(!comps.has(r))comps.set(r,[]);comps.get(r).push(k);}
    const groups=[...comps.values()];
    // Basta con mirar los extremos sueltos (grado 1) de un lado contra todos los nodos del otro.
    const loose=groups.map(list=>list.filter(k=>adj.get(k).length===1));
    for(let x=0;x<groups.length;x++)for(let y=x+1;y<groups.length;y++){
      let best=null,bm=3000;
      const scan=(from,to)=>{for(const a of from){const pa=nodes.get(a);for(const b of to){const m=metres(pa,nodes.get(b));if(m<bm){bm=m;best=[a,b];}}}};
      scan(loose[x],groups[y]);scan(loose[y],groups[x]);
      if(best){adj.get(best[0]).push({to:best[1],fid:null,len:bm,fwd:true});adj.get(best[1]).push({to:best[0],fid:null,len:bm,fwd:true});}
    }
    return {nodes,adj};
  }
  function nearestNode(g,c){let best=null,bm=Infinity;for(const [k,p] of g.nodes){const m=metres(c,p);if(m<bm){bm=m;best=k;}}return bm<4000?best:null;}
  function shortest(g,from,to){
    if(from===to)return [];
    const dist=new Map([[from,0]]),prev=new Map(),h=heap();h.push([0,from]);
    while(h.size){const [d,k]=h.pop();if(k===to)break;if(d>dist.get(k))continue;
      for(const e of g.adj.get(k)){const c=d+e.len;if(!(dist.get(e.to)<=c)){dist.set(e.to,c);prev.set(e.to,{e,from:k});h.push([c,e.to]);}}}
    if(!prev.has(to))return null;
    const out=[];let k=to;while(k!==from){const p=prev.get(k);out.unshift(p.e);k=p.from;}return out;
  }
  function legTrace(graph,v,i,j){
    const S=graph.services,rail=graph.rail,coords=[];let km=0,hsKm=0,exact=true,gapKm=0,detourKm=0;
    const stop=n=>S.stations[v.calls[n].s].coordinates;
    if(v.geometry&&S.geometries?.[v.geometry]){
      const line=S.geometries[v.geometry],near=c=>{let b=0,bm=Infinity;line.forEach((p,n)=>{const m=metres(c,p);if(m<bm){bm=m;b=n;}});return b;};
      let a=near(stop(i)),b=near(stop(j));const part=a<=b?line.slice(a,b+1):line.slice(b,a+1).reverse();
      for(let n=1;n<part.length;n++)km+=metres(part[n-1],part[n])/1000;
      return {coords:part,km,hsKm:0,exact:true,gapKm:0,detourKm:0};
    }
    const g=v.edges?.length?subgraph(v.edges,rail):null;
    for(let n=i;n<j;n++){
      const a=g&&nearestNode(g,stop(n)),b=g&&nearestNode(g,stop(n+1));
      const path=a&&b?shortest(g,a,b):null;
      if(!path){exact=false;const seg=metres(stop(n),stop(n+1))/1000*DETOUR;km+=seg;detourKm+=seg;if(!coords.length)coords.push(stop(n));coords.push(stop(n+1));continue;}
      if(!coords.length)coords.push(g.nodes.get(a));
      for(const e of path){
        if(e.fid===null){coords.push(g.nodes.get(e.to));km+=e.len/1000;gapKm+=e.len/1000;continue;}   // hueco entre tramos: recta
        const cs=rail[e.fid].geometry.coordinates,seq=e.fwd?cs:[...cs].reverse();
        for(let m=1;m<seq.length;m++)coords.push(seq[m]);
        km+=e.len/1000;if(rail[e.fid].properties.nominalgauge===1435)hsKm+=e.len/1000;
      }
    }
    // Un hueco de menos de 50 m es la holgura con que se tocan los ejes del IGN; uno mayor es una recta que no sigue la vía.
    if(gapKm>GAP_TOLERANCE)exact=false;
    return {coords,km,hsKm,exact,gapKm,detourKm};
  }

  // Producto y color de una variante (misma lógica que las fichas de ruta).
  // Marca del diccionario único (taxonomia.js) a partir del bloque tx de la variante.
  function product(v){
    const raw=v.published_brand||'',marca=root.AtlasTaxonomia?.marca,m=marca?.find(x=>x.id===v.tx?.marca)||marca?.find(x=>x.name===raw);   // OUIGO sale de su PDF, sin bloque tx
    if(m?.id==='cercanias')return {name:'Cercanías '+raw,color:m.color};
    return {name:m?.name||raw||'Tren',color:m?.color||'#273a5f'};
  }

  function plan(graph,origin,destination){
    const ends=e=>e.key&&graph.groups.get(e.key)?.calls?[{key:e.key,walk:0}]:
      [...graph.groups.values()].filter(g=>g.calls).map(g=>({key:g.key,walk:metres(e.coords,g.coords)})).filter(x=>x.walk<=ACCESS_RADIUS).sort((a,b)=>a.walk-b.walk).slice(0,4);
    const src=ends(origin),dst=ends(destination);
    if(!src.length)return {error:'origin'};
    if(!dst.length)return {error:'destination'};
    const found=search(graph,src,dst);
    if(!found)return {error:'none'};
    const S=graph.services,legs=[];
    const startWalk=src.find(s=>s.key===found.start)?.walk||0,endWalk=dst.find(s=>s.key===found.end)?.walk||0;
    if(startWalk>30)legs.push({type:'walk',m:startWalk,from:origin.name,to:graph.groups.get(found.start).name,coords:[origin.coords,graph.groups.get(found.start).coords]});
    for(const e of found.steps){
      if(e.type!=='ride'){const a=graph.groups.get(e.a),b=graph.groups.get(e.b);legs.push({type:e.type,m:e.m,town:a.town,from:a.name,to:b.name,coords:[a.coords,b.coords]});continue;}
      const options=[...e.pair.variants].sort((x,y)=>x.cost-y.cost),best=options[0],v=best.v;
      const trace=legTrace(graph,v,best.i,best.j);
      const p=product(v);
      const alts=[...new Set(options.map(o=>product(o.v).name))].filter(n=>n!==p.name);
      const relations=new Set(options.map(o=>o.v.relation)).size;
      const stops=v.calls.slice(best.i+1,best.j).map(c=>S.stations[c.s].name);
      const dwell=isMetric(v)?0:DWELL*stops.length;
      legs.push({type:'ride',variant:v,i:best.i,j:best.j,product:p,alternatives:alts,relations,
        from:S.stations[v.calls[best.i].s].name,to:S.stations[v.calls[best.j].s].name,
        fromCoords:S.stations[v.calls[best.i].s].coordinates,toCoords:S.stations[v.calls[best.j].s].coordinates,
        direction:v.destination,stops,km:trace.km,hsKm:trace.hsKm,exact:trace.exact,gapKm:trace.gapKm,detourKm:trace.detourKm,coords:trace.coords,
        minutes:minutes(v,trace.km,trace.hsKm)+dwell});
    }
    if(endWalk>30)legs.push({type:'walk',m:endWalk,from:graph.groups.get(found.end).name,to:destination.name,coords:[graph.groups.get(found.end).coords,destination.coords]});
    const rides=legs.filter(l=>l.type==='ride');
    for(const l of legs)if(l.type!=='ride')l.minutes=linkMin(l);
    const transfers=Math.max(0,rides.length-1);
    const total=legs.reduce((a,l)=>a+l.minutes,0)+transfers*TRANSFER;
    return {legs,rides,transfers,minutes:total,km:rides.reduce((a,l)=>a+l.km,0),hsKm:rides.reduce((a,l)=>a+l.hsKm,0),exact:rides.every(l=>l.exact)};
  }
  /* ── horarios reales: capas/horarios.json y búsqueda por conexiones (Connection Scan) ──
     Cada tren se descompone en conexiones parada a parada de un día concreto; se recorren por hora de
     salida, conservando alternativas por llegada, salida y número de cambios. Los transbordos usan
     transfers.txt; sin dato publicado se aplica un margen estimado, identificado en la ficha. */
  const MIN_CHANGE=10,CHANGE_PENALTY=15,KEEP_DAYS=3;
  const decode=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
  function timetable(h){
    const [y,m,d]=h.meta.start.split('-').map(Number);
    const byTo=new Map(),byFrom=new Map();
    for(const r of h.transfers||[]){
      const to=r.to||'*',from=r.from||'*';
      if(!byTo.has(to))byTo.set(to,[]);byTo.get(to).push(r);
      if(!byFrom.has(from))byFrom.set(from,[]);byFrom.get(from).push(r);
    }
    return {h,bits:h.days.map(decode),start:Date.UTC(y,m-1,d),cache:new Map(),byTo,byFrom};
  }
  const dayIndex=(tt,iso)=>Math.round((Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1,+iso.slice(8,10))-tt.start)/864e5);
  const runs=(tt,cal,k)=>k>=0&&tt.bits[cal]&&k<tt.bits[cal].length*8&&((tt.bits[cal][k>>3]>>(k&7))&1)===1;
  function inRange(tt,iso){return iso>=tt.h.meta.start&&iso<=tt.h.meta.end;}
  function connections(graph,tt,iso){
    if(tt.cache.has(iso))return tt.cache.get(iso);
    const k=dayIndex(tt,iso),out=[];
    graph.byId??=new Map(graph.services.variants.map(v=>[v.id,v]));
    for(const [vid,trips] of Object.entries(tt.h.trips)){
      const v=graph.byId.get(vid);if(!v)continue;
      if(tt.h.calls?.[vid]&&JSON.stringify(tt.h.calls[vid])!==JSON.stringify(v.calls.map(c=>[c.s,c.p?1:0,c.d?1:0])))continue;
      const g=v.calls.map(c=>graph.stationGroup[c.s]);
      for(const [t0,p,cal,num,id,route] of trips){
        // También el día de servicio anterior y el siguiente: conexiones que cruzan medianoche.
        for(const shift of [0,-1440,1440]){
          if(!runs(tt,cal,k+shift/1440))continue;
          const prof=tt.h.patterns[p],trip={v,t0:t0+shift,prof,num,id:id||vid+':'+t0+':'+p,route,
            key:(id||vid+':'+t0+':'+p)+':'+shift};
          for(let i=0;i<v.calls.length-1;i++){
            const dep=trip.t0+(i?prof[2*i-1]:0),arr=trip.t0+prof[2*i];
            if(dep<0||!Number.isFinite(dep)||!Number.isFinite(arr)||arr<dep||!g[i]||!g[i+1])continue;
            out.push({from:g[i],to:g[i+1],dep,arr,trip,i,board:!v.calls[i].p,alight:!v.calls[i+1].d});
          }
        }
      }
    }
    // OUIGO: trayectos origen-destino del PDF oficial, cada uno como un tren propio con su calendario.
    for(const tr of ouigoTrips(graph,tt)){
      for(const shift of [0,-1440,1440]){
      if(!runs(tt,tr.cal,k+shift/1440))continue;
      const v=tr.v,prof=tr.prof,trip={v,t0:tr.t0+shift,prof,num:null,id:v.id,key:v.id+':'+shift};
      for(let i=0;i<v.calls.length-1;i++)
        if(trip.t0+(i?prof[2*i-1]:0)>=0)out.push({from:graph.stationGroup[v.calls[i].s],to:graph.stationGroup[v.calls[i+1].s],dep:trip.t0+(i?prof[2*i-1]:0),arr:trip.t0+prof[2*i],trip,i,board:true,alight:true});
      }
    }
    out.sort((a,b)=>a.dep-b.dep||a.arr-b.arr);
    tt.cache.set(iso,out);
    if(tt.cache.size>KEEP_DAYS)tt.cache.delete(tt.cache.keys().next().value);
    return out;
  }
  function ouigoTrips(graph,tt){
    if(tt.ouigo)return tt.ouigo;
    const S=graph.services;
    // Trazado: los tramos IGN de la variante OUIGO del atlas con las mismas paradas (o, si no hay, la más corta que
    // las recorra en orden). Con la unión de todas las variantes, el camino más corto entre dos paradas podía meterse
    // por vías de otra relación y dar un rodeo (Madrid–Zaragoza–Barcelona salía 644 km en vez de 620). La unión queda
    // solo como último recurso.
    const ouigo=S.variants.filter(v=>v.tx?.marca==='ouigo'&&v.edges?.length);
    const union=[...new Set(ouigo.flatMap(v=>v.edges))];
    const seq=v=>v.calls.map(c=>graph.stationGroup[c.s]);
    const covers=(big,small)=>{let k=0;for(const x of big)if(x===small[k])k++;return k===small.length;};
    // Los tramos no tienen sentido de marcha: vale la variante del sentido contrario.
    const edgesFor=sids=>{
      const want=sids.map(s=>graph.stationGroup[s]),back=[...want].reverse(),key=want.join('>'),rkey=back.join('>');
      const exact=ouigo.find(v=>{const k=seq(v).join('>');return k===key||k===rkey;});
      if(exact)return exact.edges;
      const wider=ouigo.filter(v=>covers(seq(v),want)||covers(seq(v),back)).sort((a,b)=>a.edges.length-b.edges.length)[0];
      return wider?wider.edges:union;
    };
    tt.ouigo=(tt.h.ouigo||[]).map(([sids,t0,p,cal,assumed],n)=>({t0,cal,prof:tt.h.patterns[p],
      v:{id:'ouigo-pdf:'+n,operator:'OUIGO España',brand:'ouigo',published_brand:'OUIGO',categories:['highspeed'],
        calls:sids.map(s=>({s})),destination:S.stations[sids.at(-1)]?.name,edges:edgesFor(sids),madrid_assumed:Boolean(assumed),pdf:true}}))
      .filter(x=>x.v.calls.every(c=>graph.stationGroup[c.s]));
    return tt.ouigo;
  }
  function ancestors(tt,sid){const out=[];while(sid&&!out.includes(sid)){out.push(sid);sid=tt.h.parents?.[sid];}return out;}
  function connectionRule(tt,label,c){
    if(!label.lastTrip)return {minutes:0,estimated:false};
    const only=label.onlyRule;
    if(only&&(only.toTrip&&only.toTrip!==c.trip.id||only.toRoute&&only.toRoute!==c.trip.route))return null;
    const from=ancestors(tt,label.lastStop),to=ancestors(tt,c.trip.v.calls[c.i].s),rules=[];
    for(const sid of [...to,'*'])for(const r of tt.byTo.get(sid)||[]){
      if(r.from&&!from.includes(r.from))continue;
      if(r.fromTrip&&r.fromTrip!==label.lastTrip.id||r.toTrip&&r.toTrip!==c.trip.id||
         r.fromRoute&&r.fromRoute!==label.lastTrip.route||r.toRoute&&r.toRoute!==c.trip.route)continue;
      const score=100*(Boolean(r.fromTrip)+Boolean(r.toTrip))+10*(Boolean(r.fromRoute)+Boolean(r.toRoute))+
        (r.from===label.lastStop?1:0)+(r.to===c.trip.v.calls[c.i].s?1:0);
      rules.push({r,score});
    }
    const best=Math.max(-1,...rules.map(x=>x.score)),selected=rules.filter(x=>x.score===best).map(x=>x.r);
    if(selected.some(r=>r.type===3))return null;
    const exact=selected.filter(r=>Number.isFinite(r.minutes)),timed=selected.some(r=>r.type===1);
    const published=exact.length?Math.max(...exact.map(r=>r.minutes)):timed?0:null;
    const moved=label.arr-label.lastArrival;
    const required=published===null?Math.max(MIN_CHANGE,moved+3):Math.max(moved,published);
    return {minutes:required,estimated:published===null||moved>published,
      source:selected[0]?.source||null,published:published!==null};
  }
  function scan(graph,tt,conns,src,dst,t0){
    const labels=new Map(),boarded=new Map(),candidates=new Map(),goal=new Map(dst.map(d=>[d.key,walkMin(d.walk||0)]));
    const sensitive=new Set();
    for(const r of tt.h.transfers||[])if(r.fromTrip||r.fromRoute)sensitive.add(r.from||'*');
    const context=x=>{
      const strict=sensitive.has('*')||ancestors(tt,x.lastStop).some(s=>sensitive.has(s));
      return (x.lastStop||'origin')+'|'+(strict?x.lastTrip?.key||'':'')+'|'+(x.onlyRule?JSON.stringify(x.onlyRule):'');
    };
    const dominates=(a,b)=>a.arr<=b.arr&&a.n<=b.n&&a.first>=b.first;
    const put=x=>{
      if(goal.has(x.group)&&x.n){const arr=x.arr+goal.get(x.group),key=arr+'|'+x.n+'|'+x.first;
        candidates.set(key,{label:x,arrival:arr,score:arr-t0+(x.n-1)*CHANGE_PENALTY});}
      if(!labels.has(x.group))labels.set(x.group,new Map());
      const buckets=labels.get(x.group),key=context(x),old=buckets.get(key)||[];
      if(old.some(y=>dominates(y,x)))return false;
      buckets.set(key,[...old.filter(y=>!dominates(x,y)),x]);return true;
    };
    const publish=x=>{
      if(!put(x))return;
      const links=[...(graph.adj.get(x.group)||[]).filter(e=>e.type!=='ride')];
      // Las conexiones entre paradas publicadas también se admiten aunque no las proponga la proximidad.
      for(const sid of ancestors(tt,x.lastStop))for(const r of tt.byFrom.get(sid)||[]){
        if(r.fromTrip&&r.fromTrip!==x.lastTrip?.id||r.fromRoute&&r.fromRoute!==x.lastTrip?.route)continue;
        const to=graph.stationGroup[r.to];
        if(to&&to!==x.group&&!links.some(e=>e.b===to)&&r.type!==3){
          const A=graph.groups.get(x.group),B=graph.groups.get(to);
          links.push({type:'walk',b:to,m:metres(A.coords,B.coords),publishedMinutes:r.minutes,onlyRule:r});
        }
      }
      for(const e of links){
        const duration=Number.isFinite(e.publishedMinutes)?e.publishedMinutes:linkMin(e),arr=x.arr+duration;
        // Antes del primer tren, el mismo margen de 3 min que tras el paseo inicial.
        put({...x,group:e.b,arr:arr+(x.n?0:3),prev:x,onlyRule:e.onlyRule,step:{type:e.type,from:x.group,to:e.b,m:e.m,dep:x.arr,arr}});
      }
    };
    // publish (no put): también desde el origen se puede cambiar de estación antes del primer tren.
    for(const s of src)publish({group:s.key,arr:t0+walkMin(s.walk||0)+((s.walk||0)>30?3:0),n:0,first:Infinity,start:s.key,prev:null,step:null});
    for(const c of conns){
      if(c.dep<t0)continue;
      if(c.dep>t0+1440)break;
      let on=boarded.get(c.trip);
      if(!on){on=new Map();boarded.set(c.trip,on);}
      if(c.board)for(const bucket of labels.get(c.from)?.values()||[])for(const x of bucket){
        if(x.arr>c.dep||x.lastTrip?.key===c.trip.key)continue;
        const rule=connectionRule(tt,x,c);
        if(!rule||x.lastTrip&&x.lastArrival+rule.minutes>c.dep)continue;
        const n=x.n+1,first=x.n?x.first:c.dep,prior=on.get(n);
        if(!prior||first>prior.first)on.set(n,{board:c,prev:x,n,first,rule});
      }
      if(!c.alight)continue;
      for(const o of on.values())publish({group:c.to,arr:c.arr,n:o.n,first:o.first,start:o.prev.start,
        lastTrip:c.trip,lastStop:c.trip.v.calls[c.i+1].s,lastArrival:c.arr,prev:o.prev,
        step:{type:'ride',board:o.board,exit:c,connection:o.prev.n?o.rule:null}});
    }
    const sorted=[...candidates.values()].sort((a,b)=>a.score-b.score||a.label.n-b.label.n||
      (a.arrival-a.label.first)-(b.arrival-b.label.first)||a.arrival-b.arrival);
    const selected=[];
    for(const candidate of sorted){
      const x=candidate.label;
      if(selected.some(y=>y.label.first>=x.first&&y.arrival<=candidate.arrival&&y.label.n<=x.n))continue;
      selected.push(candidate);
    }
    return selected.map(({label,arrival,score})=>{
      const steps=[];for(let x=label;x?.step;x=x.prev)steps.unshift(x.step);
      return {steps,start:label.start,end:label.group,arrival,score};
    });
  }
  function ends(graph,e){
    return e.key&&graph.groups.get(e.key)?.calls?[{key:e.key,walk:0}]:
      [...graph.groups.values()].filter(g=>g.calls).map(g=>({key:g.key,walk:metres(e.coords,g.coords)})).filter(x=>x.walk<=ACCESS_RADIUS).sort((a,b)=>a.walk-b.walk).slice(0,4);
  }
  // Llegada desde la hora solicitada + 15 minutos de penalización por cambio de tren.
  // La penalización ordena las opciones; nunca se añade a las horas o duración mostradas.
  function planTimed(graph,tt,origin,destination,iso,t0,count=4){
    const src=ends(graph,origin),dst=ends(graph,destination);
    if(!src.length)return {error:'origin'};
    if(!dst.length)return {error:'destination'};
    if(!inRange(tt,iso))return {error:'range'};
    const found=scan(graph,tt,connections(graph,tt,iso),src,dst,t0).slice(0,count).map(r=>journey(graph,r,src,dst,origin,destination));
    return found.length?{options:found}:{error:'none'};
  }
  const tripTime=(trip,i,kind)=>trip.t0+(i===0?0:kind==='arr'?trip.prof[2*i-2]:(trip.prof[2*i-1]??trip.prof[2*i-2]));
  function journey(graph,r,src,dst,origin,destination){
    const S=graph.services,legs=[];
    const startWalk=src.find(s=>s.key===r.start)?.walk||0,endWalk=dst.find(s=>s.key===r.end)?.walk||0;
    const g=k=>graph.groups.get(k);
    for(const s of r.steps){
      if(s.type!=='ride'){legs.push({type:s.type,m:s.m,town:g(s.from).town,from:g(s.from).name,to:g(s.to).name,coords:[g(s.from).coords,g(s.to).coords],dep:s.dep,arr:s.arr,minutes:s.arr-s.dep});continue;}
      const v=s.board.trip.v,i=s.board.i,j=s.exit.i+1,trip=s.board.trip;
      const trace=legTrace(graph,v,i,j),p=product(v);
      const pair=graph.pairs.get(graph.stationGroup[v.calls[i].s]+'>'+graph.stationGroup[v.calls[j].s]);
      const alts=pair?[...new Set(pair.variants.map(o=>product(o.v).name))].filter(n=>n!==p.name):[];
      const stops=[];for(let k=i+1;k<j;k++)stops.push({name:S.stations[v.calls[k].s].name,time:tripTime(trip,k,'arr'),coords:S.stations[v.calls[k].s].coordinates});
      legs.push({type:'ride',variant:v,i,j,product:p,alternatives:alts,number:trip.num,connection:s.connection,
        from:S.stations[v.calls[i].s].name,to:S.stations[v.calls[j].s].name,
        fromCoords:S.stations[v.calls[i].s].coordinates,toCoords:S.stations[v.calls[j].s].coordinates,
        direction:v.destination,stops,km:trace.km,hsKm:trace.hsKm,exact:trace.exact,gapKm:trace.gapKm,detourKm:trace.detourKm,coords:trace.coords,
        dep:s.board.dep,arr:s.exit.arr,minutes:s.exit.arr-s.board.dep});
    }
    const firstRide=legs.find(l=>l.type==='ride');
    // Los enlaces previos al primer tren se retrasan para llegar 3 min antes de su salida, sin esperas de más y en minutos enteros.
    for(let k=legs.indexOf(firstRide)-1,t=firstRide.dep-3;k>=0;k--){legs[k].arr=t;t-=legs[k].minutes=Math.ceil(legs[k].minutes);legs[k].dep=t;}
    if(startWalk>30){const w=Math.ceil(walkMin(startWalk)),next=legs[0]===firstRide?firstRide.dep-3:legs[0].dep;legs.unshift({type:'walk',m:startWalk,from:origin.name,to:g(r.start).name,coords:[origin.coords,g(r.start).coords],dep:next-w,arr:next,minutes:w});}
    if(endWalk>30){const last=legs.at(-1),w=Math.ceil(walkMin(endWalk));legs.push({type:'walk',m:endWalk,from:g(r.end).name,to:destination.name,coords:[g(r.end).coords,destination.coords],dep:last.arr,arr:last.arr+w,minutes:w});}
    const rides=legs.filter(l=>l.type==='ride');
    const dep=legs[0].dep,arr=legs.at(-1).arr;
    return {timed:true,legs,rides,transfers:Math.max(0,rides.length-1),dep,arr,minutes:arr-dep,recommendationScore:r.score,
      km:rides.reduce((a,l)=>a+l.km,0),hsKm:rides.reduce((a,l)=>a+l.hsKm,0),exact:rides.every(l=>l.exact)};
  }
  // Un único tren no hace directo el recorrido completo si exige otro desplazamiento.
  function connectionText(route){
    const rides=route.rides?.length??route.legs.filter(l=>l.type==='ride').length;
    const city=route.legs.some(l=>l.type==='city'),walk=route.legs.some(l=>l.type==='walk');
    const links=[...(city?['enlace urbano estimado']:[]),...(walk?['tramo a pie']:[])];
    const transfers=Math.max(0,rides-1);
    return {
      trains:rides+(rides===1?' tren':' trenes')+(links.length?' + '+links.join(' + '):''),
      connection:transfers?transfers+(transfers===1?' transbordo de tren':' transbordos de tren')+(links.length?' · '+links.join(' · '):'')
        :links.length?links.join(' · '):'directo'
    };
  }
  /* Hora del día de servicio en HH:MM; los trenes que pasan de medianoche se marcan con «+1». Se redondea antes de separar
     horas y minutos: los tramos a pie dan minutos con decimales y 599,6 es 10:00, no 09:60. */
  const two=n=>String(n).padStart(2,'0');
  const hmInput=t=>{const m=((Math.round(t)%1440)+1440)%1440;return two(Math.floor(m/60))+':'+two(m%60);};
  const hm=t=>hmInput(t)+(Math.round(t)>=1440?' (+1)':'');

  /* Operadores cuyo horario publicado no llega al día pedido, con la regla de cobertura de oferta.js (último día con al
     menos el 10 % del máximo diario de trenes: los viajes sueltos del final del fichero no cuentan). Solo las fuentes con
     paradas en el origen o el destino, para no avisar de una red que no interviene en el viaje. */
  const SOURCE_NAME={national:'Renfe (alta velocidad, larga y media distancia)',commuter:'Renfe (Cercanías de ancho métrico)',ouigo:'OUIGO'};
  const sourceOf=v=>v.pdf||v.tx?.marca==='ouigo'?'ouigo':v.source==='renfe-commuter'?'commuter':'national';
  function lastDays(graph,tt){
    if(tt.lastDays)return tt.lastDays;
    const runsList=[];
    graph.byId??=new Map(graph.services.variants.map(v=>[v.id,v]));
    for(const [vid,trips] of Object.entries(tt.h.trips)){const v=graph.byId.get(vid);if(v)runsList.push({v,trips});}
    for(const [,t0,p,cal] of tt.h.ouigo||[])runsList.push({v:{pdf:true},trips:[[t0,p,cal,null]]});
    return tt.lastDays=root.AtlasOffer.core.coverage({h:tt.h,start:tt.start,bits:tt.bits,runsList});
  }
  function unpublished(graph,tt,origin,destination,iso){
    const keys=new Set([...ends(graph,origin),...ends(graph,destination)].map(e=>e.key)),used=new Set();
    for(const v of graph.services.variants)if(v.calls.some(c=>keys.has(graph.stationGroup[c.s])))used.add(sourceOf(v));
    const last=lastDays(graph,tt);
    return ['national','commuter','ouigo'].filter(k=>used.has(k)&&last[k]&&iso>last[k]).map(k=>({source:k,name:SOURCE_NAME[k],until:last[k]}));
  }
  /* Tramos sin trenes ese día en los que Renfe presta el servicio por carretera (capas/sin-tren.json): un tren está afectado
     si, entre la subida y la bajada, para en alguna estación del tramo cerrado (tools/visor/build-sin-tren.mjs · afectada). */
  function roadCuts(leg,cuts,iso){
    if(leg.type!=='ride'||!leg.variant.calls)return [];
    const codes=leg.variant.calls.slice(leg.i,leg.j+1).map(c=>String(c.s).split(':').at(-1));
    return (cuts||[]).filter(c=>c.desde<=iso&&(!c.hasta||c.hasta>=iso)).filter(c=>{const re=new RegExp(c.estaciones);return codes.some(k=>re.test(k));});
  }
  // De dónde salen los kilómetros que no están medidos sobre la vía: huecos unidos en recta y tramos sin trazado.
  const gaps=r=>({gapKm:r.rides.reduce((a,l)=>a+(l.gapKm>GAP_TOLERANCE?l.gapKm:0),0),detourKm:r.rides.reduce((a,l)=>a+(l.detourKm||0),0)});
  root.AtlasRouteCore={build,plan,planTimed,timetable,metres,TRANSFER,connectionText,legTrace,hm,hmInput,unpublished,roadCuts,gaps};
  if(typeof document==='undefined')return;

  /* ── interfaz: barra de búsqueda, sugerencias, ficha y trazo ─ */
  const $=s=>document.querySelector(s);
  const number=new Intl.NumberFormat('es-ES');
  const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9ñ]+/g,' ').trim();
  // El catálogo Renfe viene en mayúsculas: «JEREZ DE LA FRONTERA» → «Jerez de la Frontera».
  const SMALL=new Set(['de','del','la','las','los','el','y','i','en']);
  const title=s=>String(s||'').toLowerCase().replace(/(^|[\s\-\/(.'])(\p{L}+)/gu,(m,a,w,at)=>a+(at&&SMALL.has(w)?w:w[0].toUpperCase()+w.slice(1)));
  let map,dataset,showInfo,onChange,openStation,graph=null,index=[],routeOn=false,runRevision=0;
  const sel={origin:null,destination:null,date:null,time:null,pinned:false};
  const fields={origin:null,destination:null};
  let active=null,options=[],cursor=-1;

  function buildIndex(){
    const out=[],byCode=new Map();
    if(graph){
      for(const g of graph.groups.values()){
        if(!g.spain||!g.calls)continue;   // toda España: islas incluidas (v3, MAP 09)
        const e={key:g.key,name:g.name,coords:g.coords,served:true,weight:g.calls,code:g.code};
        out.push(e);byCode.set(String(g.code),e);
      }
    }
    for(const f of dataset?.stations.features||[]){
      const p=f.properties,known=byCode.get(String(p.CODIGO));
      const place=[title(p.POBLACION),title(p.PROVINCIA||(p.PAIS!=='ESPAÑA'&&p.PAIS)||'')].filter(Boolean).join(' · ');
      if(known){known.place=place;known.feature=f;known.search=norm(known.name+' '+p.POBLACION+' '+p.CODIGO);continue;}
      // Un registro del catálogo sin servicio pegado a una estación con servicio es la misma estación: no se repite.
      const c=f.geometry.coordinates;
      if(graph&&out.some(e=>e.served&&metres(e.coords,c)<300))continue;
      out.push({key:'k:'+p.CODIGO,name:title(p.DESCRIPCION),coords:f.geometry.coordinates.slice(0,2),served:false,weight:0,place,feature:f,code:p.CODIGO,search:norm(p.DESCRIPCION+' '+p.POBLACION+' '+p.CODIGO)});
    }
    // Paradas de metro, tranvía y ferrocarriles de otros operadores (FGC, ETS, FGV, SFM, Tenerife…): se buscan y abren su ficha.
    for(const f of root.AtlasThemes?.urbanStations?.()||[]){
      const p=f.properties;
      out.push({key:'u:'+p.sid,name:p.name,coords:f.geometry.coordinates,served:false,urban:true,weight:p.lines.length,place:[p.municipio,p.network].filter(Boolean).join(' · '),code:p.code,
        feature:{type:'Feature',geometry:f.geometry,properties:{CODIGO:p.code,DESCRIPCION:p.name,urbanSid:p.sid}},search:norm(p.name+' '+p.network+' '+(p.municipio||'')+' '+(p.code||''))});
    }
    for(const e of out){e.search??=norm(e.name+' '+(e.place||''));e.nname=norm(e.name);}
    index=out;
  }
  // Estaciones y, en Origen, hasta tres líneas de Adif: primero si se escribe un código o «línea…»; si no, detrás.
  function suggest(q,role){
    const lines=role==='origin'?root.AtlasLine?.suggest(q)||[]:[],stations=suggestStations(q);
    return /^(linea( |$)|\d+$)/.test(norm(q))?[...lines,...stations]:[...stations,...lines];
  }
  function suggestStations(q){
    const query=norm(q);if(query.length<2)return [];
    const words=query.split(' ');
    const scored=[];
    for(const e of index){
      if(!words.every(w=>e.search.includes(w)))continue;
      let s=e.nname.startsWith(query)?0:(' '+e.nname).includes(' '+query)?1:e.nname.includes(query)?2:3;
      scored.push([s,-Math.log1p(e.weight)*.35+s+(e.served?0:1.5),e]);
    }
    return scored.sort((a,b)=>a[1]-b[1]).slice(0,8).map(x=>x[2]);
  }
  function highlight(el,text,q){
    const n=norm(text),query=norm(q),at=query?n.indexOf(query):-1;
    // La normalización conserva la longitud salvo en signos: solo se resalta si cuadra con el original.
    if(at<0||norm(text.slice(at,at+query.length))!==query){el.textContent=text;return;}
    const b=document.createElement('b');b.textContent=text.slice(at,at+query.length);
    el.append(text.slice(0,at),b,text.slice(at+query.length));
  }
  const list=()=>$('#rb-list');
  function closeList(){const ul=list();ul.hidden=true;ul.replaceChildren();options=[];cursor=-1;
    for(const k of ['origin','destination']){fields[k].setAttribute('aria-expanded','false');fields[k].removeAttribute('aria-activedescendant');}}
  function renderList(role){
    const ul=list(),input=fields[role];ul.replaceChildren();active=role;
    ul.dataset.for=role;
    if(!dataset){const li=document.createElement('li');li.className='rb-empty';li.textContent='Preparando el catálogo de estaciones…';ul.append(li);ul.hidden=false;return;}
    options=suggest(input.value,role);cursor=options.length?0:-1;
    if(!options.length){
      if(norm(input.value).length<2){closeList();return;}
      const li=document.createElement('li');li.className='rb-empty';li.textContent=role==='origin'&&root.AtlasLine?.emptyText()||'Sin coincidencias en las estaciones.';ul.append(li);
    }
    options.forEach((e,n)=>{
      const li=document.createElement('li'),ic=document.createElement('i'),txt=document.createElement('span'),name=document.createElement('span'),meta=document.createElement('small');
      li.id='rb-opt-'+n;li.setAttribute('role','option');li.className='rb-option'+(e.line?' line':e.served?'':' unserved');
      ic.className='rb-ico';ic.setAttribute('aria-hidden','true');
      name.className='rb-name';highlight(name,e.name,input.value);
      meta.textContent=[e.place,e.line||e.served||e.urban||!graph?null:'sin servicio integrado'].filter(Boolean).join(' · ')||'Estación';
      txt.append(name,meta);li.append(ic,txt);
      li.addEventListener('pointerdown',ev=>{ev.preventDefault();choose(role,e);});
      ul.append(li);
    });
    ul.hidden=false;input.setAttribute('aria-expanded','true');mark();
  }
  function mark(){
    [...list().querySelectorAll('[role=option]')].forEach((li,n)=>{li.setAttribute('aria-selected',String(n===cursor));if(n===cursor)li.scrollIntoView({block:'nearest'});});
    const input=fields[active];if(!input)return;
    if(cursor>=0)input.setAttribute('aria-activedescendant','rb-opt-'+cursor);else input.removeAttribute('aria-activedescendant');
  }
  function syncBar(){
    const bar=$('#route-bar');
    bar.classList.toggle('has-value',Boolean(fields.origin.value||fields.destination.value));
    for(const k of ['origin','destination'])bar.querySelector('[data-clear="'+k+'"]').hidden=!fields[k].value;
    $('#rb-go').disabled=!(sel.origin||fields.origin.value.trim());
    const h=bar.getBoundingClientRect().height;document.querySelector('main')?.style.setProperty('--rb-h',Math.round(h)+'px');
  }
  function openLine(role,code){sel[role]=null;fields[role].value='';closeList();syncBar();root.AtlasLine.open(code);}
  function choose(role,entry){
    if(entry.line)return openLine(role,entry.line);
    sel[role]=entry;fields[role].value=entry.name;closeList();syncBar();
    if(sel.origin&&sel.destination)run();
    else focusStation(entry);
  }
  async function focusStation(entry){
    const revision=runRevision;
    map.flyTo({center:entry.coords,zoom:12,duration:CFG.reducedMotion()?0:1200});
    if(entry.feature)return openStation(entry.feature);
    await Promise.all([root.AtlasCapas.loadServices(),root.AtlasThemes?.prepareConnections(),root.AtlasTransport?.load()]).catch(()=>{});
    if(revision!==runRevision)return;
    const sid=graph?.groups.get(entry.key)?.sids.find(s=>s.startsWith('renfe-national:'))||graph?.groups.get(entry.key)?.sids[0];
    if(sid)root.AtlasCapas.stationInfo(sid);
  }
  let graphRequest=null;
  function ensureGraph(){
    graphRequest??=root.AtlasCapas.loadServices().then(services=>{
      graph=build(services,dataset.rail.features,dataset.stations.features);buildIndex();
      // Las sugerencias abiertas se rehacen con las estaciones que tienen servicio.
      if(active&&!list().hidden&&document.activeElement===fields[active])renderList(active);
      return graph;
    }).catch(e=>{graphRequest=null;throw e;});
    return graphRequest;
  }
  const fmtMin=m=>{m=Math.max(5,Math.round(m/5)*5);const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+r+' min':''):r+' min';};
  const fmtKm=k=>number.format(Math.round(k))+' km';
  const fmtM=m=>m<1000?number.format(Math.round(m/10)*10)+' m':number.format(Math.round(m/100)/10)+' km';

  /* ── horarios: carga, día y hora de salida ── */
  let tt=null,ttRequest=null,shown=null;
  function ensureTimetable(){
    ttRequest??=Promise.all([
      fetch('capas/horarios.json').then(r=>{if(!r.ok)throw new Error('horarios');return r.json();}),
      fetch('capas/actualizacion-horarios.json').then(r=>r.ok?r.json():null).catch(()=>null)
    ]).then(([h,update])=>{
      if(!h.meta?.start||!h.meta?.end||!Array.isArray(h.days)||!Array.isArray(h.patterns)||!h.trips)throw new Error('Horario incompleto');
      tt=timetable(h);tt.update=update;return tt;
    }).catch(e=>{ttRequest=null;throw e;});
    return ttRequest;
  }
  const pad2=n=>String(n).padStart(2,'0');
  const isoOf=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
  const dateEs=iso=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
  const nextIso=iso=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+1);return isoOf(d);};
  const dayLabel=iso=>{const s=new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});const today=new Date(),rel=iso===isoOf(today)?'Hoy, ':iso===nextIso(isoOf(today))?'Mañana, ':'';return rel?rel+s:s[0].toUpperCase()+s.slice(1);};
  const dayShort=iso=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,'');
  const fmtDur=m=>{m=Math.round(m);const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+pad2(r)+' min':''):r+' min';};
  function defaultWhen(){
    const now=new Date();sel.date??=isoOf(now);
    sel.time??=Math.ceil((now.getHours()*60+now.getMinutes())/5)*5;
  }

  async function run(){
    const revision=++runRevision,origin=sel.origin,destination=sel.destination;
    const go=$('#rb-go');go.classList.remove('busy');go.removeAttribute('aria-busy');
    closeList();
    if(!sel.origin||!sel.destination)return;
    if(sel.origin.key===sel.destination.key){toast('El origen y el destino son la misma estación.');return;}
    go.classList.add('busy');go.setAttribute('aria-busy','true');
    const current=()=>revision===runRevision&&sel.origin===origin&&sel.destination===destination;
    const finish=()=>{if(revision===runRevision){go.classList.remove('busy');go.removeAttribute('aria-busy');}};
    try{await ensureGraph();}catch(e){if(current())toast('No se han podido cargar los servicios. Reintenta en unos segundos.');finish();return;}
    if(!current()){finish();return;}
    try{await ensureTimetable();}catch{/* sin horarios: queda la estimación */}
    const cuts=await Promise.resolve(root.AtlasCapas.loadCuts?.()).catch(()=>null);
    if(!current()){finish();return;}
    await new Promise(r=>setTimeout(r,0));
    if(!current()){finish();return;}
    defaultWhen();
    let result=null,note=null;
    if(tt){
      result=planTimed(graph,tt,sel.origin,sel.destination,sel.date,sel.time);
      // Sin trenes desde esa hora: primeras salidas del día siguiente.
      if(result.error==='none'&&!sel.pinned){
        const next=planTimed(graph,tt,sel.origin,sel.destination,nextIso(sel.date),0);
        if(next.options){note='No quedan trenes con horario ese día a partir de las '+hmInput(sel.time)+': primeras salidas del día siguiente.';sel.date=nextIso(sel.date);sel.time=0;result=next;}
      }
    }
    go.classList.remove('busy');go.removeAttribute('aria-busy');
    if(result?.error==='origin'||result?.error==='destination'){clearMap();showError(result.error);onChange?.();return;}
    const missing=tt?unpublished(graph,tt,sel.origin,sel.destination,sel.date):[],flags={missing,cuts};
    if(result?.options){shown={timed:true,options:result.options,idx:0,note,...flags};render();onChange?.();return;}
    // Respaldo: ruta estimada (fuera del calendario, sin trenes con hora o solo OUIGO).
    const est=plan(graph,sel.origin,sel.destination);
    if(est.error){clearMap();showError(est.error);onChange?.();return;}
    const why=!tt?'No se han podido cargar los horarios.':result?.error==='range'?'El día elegido queda fuera del calendario publicado ('+tt.h.meta.start.split('-').reverse().join('/')+' a '+tt.h.meta.end.split('-').reverse().join('/')+').'
      :'No hay combinación con trenes de horario integrado a partir de esa hora.';
    shown={timed:false,est,note:why+' Se muestra la ruta estimada, sin horas.',...flags};render();onChange?.();
  }
  function render(keep){
    const r=shown.timed?shown.options[shown.idx]:shown.est;
    card(r,keep);draw(r,keep);
  }
  function showError(kind){
    const o=sel.origin.name,d=sel.destination.name;
    const text={origin:o+' no tiene parada de los servicios integrados y no hay ninguna estación con servicio a menos de 1,5 km.',
      destination:d+' no tiene parada de los servicios integrados y no hay ninguna estación con servicio a menos de 1,5 km.',
      none:'No hay combinación posible con los servicios integrados: Renfe (alta velocidad, larga y media distancia), Cercanías de ancho métrico y OUIGO. Faltan las Cercanías de ancho ibérico, iryo y las redes autonómicas.'}[kind];
    shown=null;
    showInfo('Ruta en tren',o+' → '+d,{'Sin ruta':text},{subtitle:'No se ha encontrado conexión',route:true});
  }
  function toast(text){const t=$('#toast');if(!t)return;t.textContent=text;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.hidden=true;},4200);}
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};

  // Día y hora de salida + lista de opciones (solo con horarios).
  function whenControls(box){
    const form=el('div','rt-when');
    const day=el('label','rt-field'),dl=el('span',null,'Día'),di=el('input');
    di.type='date';di.value=sel.date;if(tt){di.min=tt.h.meta.start;di.max=tt.h.meta.end;}
    di.addEventListener('change',()=>{if(!di.value)return;sel.date=di.value;sel.pinned=true;run().then(()=>sel.pinned=false);});
    day.append(dl,di);
    const time=el('label','rt-field'),tl=el('span',null,'Salir desde'),ti=el('input');
    ti.type='time';ti.step=300;ti.value=hmInput(sel.time);
    ti.addEventListener('change',()=>{if(!ti.value)return;const [h,m]=ti.value.split(':').map(Number);sel.time=h*60+m;sel.pinned=true;run().then(()=>sel.pinned=false);});
    time.append(tl,ti);
    form.append(day,time);box.append(form);
  }
  const cutsOf=r=>[...new Set(r.rides.flatMap(l=>roadCuts(l,shown?.cuts,sel.date)))];
  /* Avisos que cambian el viaje, antes que ningún dato: tramos sin trenes y horarios aún sin publicar. */
  function warnings(box,r){
    for(const c of cutsOf(r))box.append(root.AtlasCapas.cutNotice(c,r.timed?'Las horas son las que Renfe publica para el tren: confírmalas antes de viajar.':'').block());
    if(shown.cuts===null)box.append(el('p','notice-text route-flag','No se ha podido comprobar si hay tramos sin trenes por obras. Consulta los avisos de Renfe antes de viajar.'));
    for(const m of shown.missing||[])box.append(el('p','notice-text route-flag route-missing',m.name+' aún no ha publicado los horarios de ese día: llegan hasta el '+dateEs(m.until)+'. '+(r.timed?'Solo aparecen los trenes que ya tienen hora, así que ninguna opción se marca como recomendada.':'')));
  }
  function optionList(box){
    const wrap=el('div','rt-options');wrap.setAttribute('role','group');wrap.setAttribute('aria-label','Opciones de salida');
    shown.options.forEach((o,n)=>{
      const b=el('button','rt-option');b.type='button';b.setAttribute('aria-pressed',String(n===shown.idx));b.dataset.idx=n;
      const times=el('span','rt-times',hm(o.dep)+' → '+hm(o.arr));
      const road=cutsOf(o).length,label=road?'Por carretera · ':n===0&&!shown.missing?.length?'Recomendada · ':'';
      const meta=el('span','rt-meta',label+fmtDur(o.minutes)+' · '+connectionText(o).connection+' · '+(o.exact?'':'≈ ')+fmtKm(o.km));
      const prods=el('span','rt-prods');
      for(const p of [...new Map(o.rides.map(l=>[l.product.name,l.product])).values()]){const c=el('i','rt-dot');root.AtlasConfig.muestra(c,p.color);c.title=p.name;prods.append(c,document.createTextNode(p.name+' '));}
      b.append(times,meta,prods);
      b.addEventListener('click',()=>{if(shown.idx===n)return;shown.idx=n;render(true);onChange?.();});
      wrap.append(b);
    });
    box.append(wrap);
  }

  /* Distancia por vía: la suma de los km en tren del itinerario elegido (sin tramos a pie ni cambios de estación por la
     ciudad), medida sobre el trazado IGN que recorre cada tren. Es el dato para calcular viajeros-km, así que va arriba
     y se puede copiar como número (coma decimal, para pegarlo en Excel o Power BI con configuración española). */
  const km1=k=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1}).format(k);
  function distanceBlock(r){
    const sec=el('section','rt-distance');sec.setAttribute('aria-labelledby','rt-distance-label');
    const label=el('h3','rt-distance-label','Distancia por vía férrea');label.id='rt-distance-label';
    const row=el('div','rt-distance-row');
    const value=el('p','rt-distance-value');
    value.append(el('strong',null,(r.exact?'':'≈ ')+km1(r.km)),el('span',null,' km'));
    const copy=el('button','rt-copy','Copiar');copy.type='button';
    copy.setAttribute('aria-label','Copiar la distancia: '+km1(r.km)+' kilómetros');
    copy.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(km1(r.km));copy.textContent='Copiado';}
      catch{copy.textContent='No se ha podido copiar';}
      clearTimeout(copy.timer);copy.timer=setTimeout(()=>{copy.textContent='Copiar';},1800);
    });
    row.append(value,copy);
    const pct=r.km?Math.round(r.hsKm/r.km*100):0;
    const parts=r.rides.map(l=>l.product.name+' '+l.from+' → '+l.to+': '+(l.exact?'':'≈ ')+km1(l.km)+' km');
    const detail=r.rides.length>1
      ?'Suma de '+r.rides.length+' tramos en tren. '+parts.join(' · ')+'.'
      :parts[0]+'.';
    const meta=el('p','rt-distance-meta',detail+(pct?' '+pct+' % por vía de alta velocidad.':' Todo por vía convencional.')+
      (r.legs.some(l=>l.type!=='ride')?' No cuenta los cambios de estación ni los tramos a pie.':''));
    const {gapKm,detourKm}=gaps(r),why=[...(gapKm?[fmtM(gapKm*1000)+' de huecos entre tramos del IGN, unidos en línea recta']:[]),...(detourKm?[fmtKm(detourKm)+' sin trazado verificable, en línea recta con un 18 % de rodeo']:[])];
    const how=el('p','rt-distance-how',(r.exact
      ?'Medida sobre el trazado de la red ferroviaria del IGN que recorre el tren de esta opción.'
      :'Medida sobre el trazado del IGN, salvo '+why.join(' y ')+': tómala como orientativa.')+
      ' Otra opción u otro producto (por ejemplo, convencional en vez de alta velocidad) puede dar otra distancia.');
    sec.append(label,row,meta,how);
    return sec;
  }

  function card(r,keep){
    const timed=Boolean(r.timed);
    const box=el('div','route-card');
    warnings(box,r);
    box.append(distanceBlock(r));
    if(shown?.note){const n=el('p','notice-text route-flag',shown.note);box.append(n);}
    if(tt?.update?.fallback?.length){
      const sources=tt.update.fallback.map(id=>{const s=tt.update.sources[id];return (s?.title||id)+' (última descarga válida: '+(s?.downloaded?.slice(0,10)||'fecha no disponible')+')';});
      box.append(el('p','notice-text route-flag','La última actualización no pudo completarse. Se conservan los horarios anteriores de '+sources.join('; ')+'. Comprueba su vigencia antes de viajar.'));
    }
    if(timed||tt){whenControls(box);}
    if(timed&&shown.options.length>1)optionList(box);
    const ol=el('ol','itinerary');
    const stop=(cls,name,note)=>{const li=el('li','it-stop '+cls),n=el('i','it-node');n.setAttribute('aria-hidden','true');
      const t=el('div');t.append(el('strong',null,name),el('small',null,note));li.append(n,t);ol.append(li);};
    const first=r.legs[0],last=r.legs.at(-1);
    stop('origin',first.from,timed?'Salida '+hm(first.dep):'Salida');
    r.legs.forEach((l,n)=>{
      const li=el('li');
      if(l.type!=='ride'){
        li.className='it-walk';
        const s=el('small',null,l.type==='city'?'Cambio de estación'+(l.town?' en '+title(l.town):'')+' · '+fmtKm(l.m/1000)+' en transporte urbano (Cercanías, metro o autobús) · ≈ '+fmtMin(l.minutes)
          :'A pie hasta '+l.to+' · '+fmtM(l.m)+' · ≈ '+fmtMin(l.minutes));
        li.append(el('i'),s);ol.append(li);
      } else {
        li.className='it-leg';root.AtlasConfig.muestra(li,l.product.color);
        const rail=el('i','it-rail');rail.setAttribute('aria-hidden','true');
        const body=el('div'),head=el('p','it-head');
        head.append(el('span','it-chip',l.product.name),el('span',null,(l.number?'Tren '+l.number+' · ':'')+'dirección '+l.direction));
        const meta=el('small',null,[l.stops.length?l.stops.length+(l.stops.length===1?' parada intermedia':' paradas intermedias'):'Sin paradas intermedias',
          (l.exact?'':'≈ ')+fmtKm(l.km),timed?fmtDur(l.minutes):'≈ '+fmtMin(l.minutes)].join(' · '));
        body.append(head,meta);
        for(const c of roadCuts(l,shown.cuts,sel.date))body.append(el('small','it-road','Por carretera en el tramo '+c.nombre+'.'));
        if(l.variant.madrid_assumed)body.append(el('small',null,'Estación de Madrid asignada por corredor: el horario de OUIGO solo dice «Madrid».'));
        if(l.alternatives.length){body.append(el('small','it-alt','Otros servicios para este tramo en tren: '+l.alternatives.join(', ')));}
        if(l.stops.length){const d=el('details','it-stops'),ul=el('ol');d.append(el('summary',null,'Ver paradas'));
          for(const s of l.stops)ul.append(el('li',null,(s.time!==undefined?hm(s.time)+' · ':'')+(s.name||s)));d.append(ul);body.append(d);}
        li.append(rail,body);ol.append(li);
      }
      const next=r.legs[n+1];if(!next)return;
      const rodeBefore=r.legs.slice(0,n+1).some(x=>x.type==='ride');
      const nextRide=r.legs.slice(n+1).find(x=>x.type==='ride');
      let note;
      if(timed){
        if(l.type==='ride'&&next.type==='ride')note='Llega '+hm(l.arr)+' · sale '+hm(next.dep)+' (espera '+fmtDur(next.dep-l.arr)+')';
        else if(l.type==='ride')note='Llega '+hm(l.arr)+' · cambio de estación';
        else note=nextRide?'Sale '+hm(nextRide.dep):'';
      } else note=l.type==='ride'?(next.type==='ride'?'Transbordo · margen de '+TRANSFER+' min':'Bajada y cambio de estación'):rodeBefore?'Transbordo · margen de '+TRANSFER+' min':'Subida al tren';
      if(timed&&nextRide?.connection){const c=nextRide.connection;
        note+=' · mínimo de conexión '+(c.estimated?'estimado':'publicado')+': '+fmtDur(c.minutes);}
      stop('transfer',l.to,note);
    });
    stop('dest',last.to,timed?'Llegada '+hm(last.arr):'Llegada');
    const slot=el('div','profile-slot');
    box.append(slot,ol);
    profileFor(r,slot);
    box.append(el('p','muted route-note',timed
      ?'Trenes de la fecha que has elegido en el buscador (hoy, si no la cambias); las fichas de estación cuentan un día tipo, así que sus cifras pueden no coincidir. Las opciones se ordenan por hora de llegada y número de cambios. Horas de los GTFS oficiales de Renfe ('
        +Object.values(tt.h.meta.sources).join('; ')
        +'). Se aplican los tiempos y restricciones de conexión publicados; cuando faltan, el margen se indica como estimado. Los cambios de estación por la ciudad son estimados. '
        +
        (r.exact?'Kilómetros sobre el trazado inferido en la red IGN.':'Parte de los kilómetros se aproxima en línea recta.')
          +' OUIGO: horario del PDF oficial 2026-2027 (válido hasta el 14-06-2027), por trayecto y con sus días. No incluye iryo, Cercanías de ancho ibérico ni redes autonómicas. Consulta el horario del operador antes de viajar.'
      :'Mejor combinación con los servicios vigentes integrados en el atlas: Renfe (alta velocidad, larga y media distancia), Cercanías de ancho métrico y OUIGO. '+
        'La duración es una estimación por distancia y tipo de vía, con '+TRANSFER+' min de margen por transbordo. '+
        (r.exact?'Los kilómetros se miden sobre el trazado inferido en la red IGN.':'Parte de los kilómetros se aproxima en línea recta.')+' No incluye Cercanías de ancho ibérico, iryo ni redes autonómicas.'));
    const operators=[...new Set(r.rides.map(l=>l.variant.operator))];
    const summary=connectionText(r);
    // Los km también en el subtítulo: en móvil apaisado la hoja es baja y el bloque de distancia queda bajo el pliegue.
    const subtitle=(timed?dayLabel(sel.date)+' · ':'')+(cutsOf(r).length?'Por carretera en todo o parte del viaje · '+summary.trains.replace(/^(\d+) tren(es)?/,(m,n)=>n+(n==='1'?' trayecto':' trayectos')):summary.trains)+' · '+(r.exact?'':'≈ ')+fmtKm(r.km)+' por vía · '+operators.join(' y ');
    const nextDay=t=>Math.round(t)>=1440?' el '+dayShort(nextIso(sel.date)):'';   // qué día es el «(+1)»
    const facts=timed
      ?[{value:hm(r.dep),label:'salida'+nextDay(r.dep)},{value:hm(r.arr),label:'llegada'+nextDay(r.arr)},{value:fmtDur(r.minutes),label:summary.connection}]
      :[{value:'≈ '+fmtMin(r.minutes),label:'duración estimada'},{value:String(r.transfers),label:r.transfers===1?'transbordo de tren':'transbordos de tren'}];
    const info=$('#info'),scroll=keep?info.scrollTop:0;
    showInfo('Ruta en tren',sel.origin.name+' → '+sel.destination.name,{},{subtitle,
      chips:timed?[]:[...new Map(r.rides.map(l=>[l.product.name,l.product])).values()].map(p=>({label:p.name,color:p.color})),
      facts,extra:box,route:true,keepFocus:keep});
    if(keep){info.scrollTop=scroll;info.querySelector('.rt-option[aria-pressed="true"]')?.focus({preventScroll:true});}
  }

  /* ── perfil de elevación (perfil.js): tramos en tren; los cambios de estación cuentan distancia sin dibujarse ── */
  function profileFor(r,slot){
    if(!window.AtlasProfile)return;
    const S=graph.services;
    const parts=r.legs.map(l=>({coords:l.coords,gap:l.type!=='ride'}));
    const marks=[];
    const first=r.legs[0],last=r.legs.at(-1);
    marks.push({name:first.from,c:first.type==='ride'?first.fromCoords:first.coords[0],major:true});
    r.rides.forEach((l,k)=>{
      if(k>0)marks.push({name:l.from,c:l.fromCoords,major:true});
      for(const s of l.stops){const name=s.name||s,c=s.coords||S.stations[l.variant.calls.find(x=>S.stations[x.s].name===name)?.s]?.coordinates;if(c)marks.push({name,c,major:false});}
      if(k<r.rides.length-1)marks.push({name:l.to,c:l.toCoords,major:true});
    });
    marks.push({name:last.to,c:last.type==='ride'?last.toCoords:last.coords.at(-1),major:true});
    AtlasProfile.forRoute(map,parts,marks,{title:'Perfil del recorrido',isCurrent:()=>slot.isConnected}).then(block=>{
      if(block&&slot.isConnected)slot.replaceWith(block);
    }).catch(error=>console.warn(error));
  }

  /* ── trazo en el mapa ── */
  function ensureLayers(){
    if(map.getSource('route'))return;
    map.addSource('route',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    // Velo: con una ruta activa, el resto del mapa queda en segundo plano.
    map.addSource('route-veil',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[-30,20],[30,20],[30,60],[-30,60],[-30,20]]]}}});
    map.addLayer({id:'route-veil',type:'fill',source:'route-veil',layout:{visibility:'none'},paint:{'fill-color':'#f5f7fa','fill-opacity':.62}});
    map.addLayer({id:'route-casing',type:'line',source:'route',filter:['==',['get','kind'],'ride'],layout:{'line-cap':'round','line-join':'round'},
      paint:{'line-color':'#fbfbfb','line-width':['interpolate',['linear'],['zoom'],5,7,10,11,14,15],'line-opacity':.95}});
    map.addLayer({id:'route-line',type:'line',source:'route',filter:['==',['get','kind'],'ride'],layout:{'line-cap':'round','line-join':'round'},
      paint:{'line-color':['get','color'],'line-width':['interpolate',['linear'],['zoom'],5,3.6,10,6,14,9]}});
    map.addLayer({id:'route-walk',type:'line',source:'route',filter:['in',['get','kind'],['literal',['walk','city']]],layout:{'line-cap':'round'},
      paint:{'line-color':'#1d2638','line-width':3,'line-dasharray':[.2,1.8]}});
    map.addLayer({id:'route-stops',type:'circle',source:'route',filter:['==',['geometry-type'],'Point'],paint:{
      // Origen: anillo; destino: punto lleno (como en la barra y en el itinerario); transbordo: anillo menor.
      'circle-radius':['interpolate',['linear'],['zoom'],5,['match',['get','role'],'stop',2.2,'transfer',5.5,6.5],10,['match',['get','role'],'stop',4,'transfer',6.5,8]],
      'circle-color':['match',['get','role'],'dest','#1d2638','#fbfbfb'],
      'circle-stroke-color':['match',['get','role'],'stop',['get','color'],'dest','#fbfbfb','#1d2638'],
      'circle-stroke-width':['match',['get','role'],'stop',1.6,3],'circle-pitch-alignment':'viewport','circle-pitch-scale':'viewport'}});
    map.addLayer({id:'route-labels',type:'symbol',source:'route',filter:['all',['==',['geometry-type'],'Point'],['!=',['get','role'],'stop']],layout:{
      'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':13,'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':1.1,'text-padding':2,'text-allow-overlap':false},
      paint:{'text-color':'#1d2638','text-halo-color':'#fbfbfb','text-halo-width':2.2}});
  }
  function draw(r){
    root.AtlasLine?.forget();
    const features=[];
    for(const l of r.legs)features.push({type:'Feature',geometry:{type:'LineString',coordinates:l.coords},properties:{kind:l.type,color:l.product?.color||'#1d2638'}});
    const S=graph.services;
    for(const l of r.rides)for(const s of l.stops){
      const name=s.name||s,c=s.coords||S.stations[l.variant.calls.find(x=>S.stations[x.s].name===name)?.s]?.coordinates;
      if(c)features.push(pt(c,'stop',name,l.product.color));
    }
    const first=r.legs[0],last=r.legs.at(-1),seen=new Set();
    features.push(pt(first.type==='ride'?first.fromCoords:first.coords[0],'origin',first.from));
    // Transbordos: bajada de cada tren y subida al siguiente (en un cambio de estación son dos puntos).
    r.rides.forEach((l,k)=>{
      if(k>0&&!seen.has(l.from)){seen.add(l.from);features.push(pt(l.fromCoords,'transfer',l.from));}
      if(k<r.rides.length-1&&!seen.has(l.to)){seen.add(l.to);features.push(pt(l.toCoords,'transfer',l.to));}
    });
    features.push(pt(last.type==='ride'?last.toCoords:last.coords.at(-1),'dest',last.to));
    paint(features,r.legs.flatMap(l=>l.coords));
  }
  // Trazo y encuadre de una ruta o de una línea entera (linea.js).
  function paint(features,all){
    ensureLayers();
    map.getSource('route').setData({type:'FeatureCollection',features});
    map.setLayoutProperty('route-veil','visibility','visible');
    routeOn=true;
    const lons=all.map(p=>p[0]),lats=all.map(p=>p[1]);
    const barra=Math.round($('#route-bar').getBoundingClientRect().height);
    const pad=CFG.phoneLandscape()?{top:barra+20,bottom:16,left:16,right:Math.round($('#info').hidden?Math.min(360,window.innerWidth*.48):window.innerWidth-$('#info').getBoundingClientRect().left+16)}:
      CFG.compact()?{top:barra+24,bottom:Math.round($('#info').hidden?window.innerHeight*.5:Math.min($('#info').getBoundingClientRect().height,$('#map').clientHeight*.52)+28),left:24,right:24}:
      {top:110,bottom:Math.max(60,($('#legend')?.offsetHeight||0)+70),left:($('#rail')?.parentElement===$('#tools')?0:84)+($('#tools').hidden?60:356),right:400};
    // En pantallas estrechas, a zoom bajo, los límites del mapa impiden desplazar la ruta por encima de la ficha:
    // se amplían mientras la ruta está en pantalla y se recuperan al cerrarla.
    if(CFG.compact()){savedBounds??=map.getMaxBounds();map.setMaxBounds([[-40,10],[35,65]]);}
    map.fitBounds([[Math.min(...lons),Math.min(...lats)],[Math.max(...lons),Math.max(...lats)]],{padding:pad,maxZoom:12,duration:CFG.reducedMotion()?0:900});
  }
  let savedBounds=null;
  const pt=(c,role,name,color)=>({type:'Feature',geometry:{type:'Point',coordinates:c},properties:{role,name,color:color||'#1d2638'}});
  // Una búsqueda de ruta que aún no ha terminado deja de contar.
  function cancel(){runRevision++;const go=$('#rb-go');go?.classList.remove('busy');go?.removeAttribute('aria-busy');}
  function clearMap(){
    cancel();
    window.AtlasProfile?.clear();root.AtlasLine?.forget();
    if(!routeOn)return;routeOn=false;
    map?.getSource('route')?.setData({type:'FeatureCollection',features:[]});
    if(map?.getLayer('route-veil'))map.setLayoutProperty('route-veil','visibility','none');
    if(savedBounds){map.setMaxBounds(savedBounds);savedBounds=null;}
    onChange?.();
  }
  function reset(){
    // Invalida trabajo pendiente antes de tocar campos o cerrar una ficha.
    clearMap();shown=null;active=null;
    Object.assign(sel,{origin:null,destination:null,date:null,time:null,pinned:false});
    if(fields.origin&&fields.destination){
      fields.origin.value='';fields.destination.value='';closeList();syncBar();
    }
    const info=$('#info');
    if(info?.dataset.route)$('#close')?.click();
  }

  /* ── teclado y eventos de la barra ── */
  function wire(role){
    const input=fields[role];
    input.addEventListener('focus',()=>{ensureGraph().catch(()=>{});
      if(role==='origin')root.AtlasLine?.load().catch(e=>console.warn(e)).then(()=>{if(active===role&&!list().hidden&&document.activeElement===input)renderList(role);});
      if(input.value&&!sel[role])renderList(role);});
    input.addEventListener('input',()=>{sel[role]=null;syncBar();renderList(role);});
    input.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==input&&active===role)closeList();},120));
    input.addEventListener('keydown',ev=>{
      const open=!list().hidden&&active===role&&options.length;
      if(ev.key==='ArrowDown'){ev.preventDefault();if(!open)renderList(role);else{cursor=(cursor+1)%options.length;mark();}}
      else if(ev.key==='ArrowUp'&&open){ev.preventDefault();cursor=(cursor-1+options.length)%options.length;mark();}
      else if(ev.key==='Enter'){
        ev.preventDefault();
        if(open&&cursor>=0){choose(role,options[cursor]);if(role==='origin'&&sel.origin&&!sel.destination&&!CFG.compact())fields.destination.focus();}
        else if(sel.origin&&sel.destination)run();
      }
      else if(ev.key==='Escape'&&open){ev.preventDefault();ev.stopPropagation();closeList();}
      else if(ev.key==='Tab'&&open&&cursor>=0&&input.value&&!sel[role]&&!options[cursor].line){sel[role]=options[cursor];input.value=options[cursor].name;closeList();syncBar();}
    });
  }
  function init(o){
    ({map,dataset,showInfo,onChange,openStation}=o);
    fields.origin=$('#rb-origin');fields.destination=$('#rb-destination');
    if(!fields.origin)return;
    buildIndex();root.AtlasThemes?.prepareConnections?.().then(()=>buildIndex());
    wire('origin');wire('destination');
    $('#route-bar').addEventListener('submit',ev=>{
      ev.preventDefault();
      for(const role of ['origin','destination'])if(!sel[role]&&fields[role].value.trim()){const s=suggest(fields[role].value,sel.destination||fields.destination.value.trim()?null:role)[0];if(s?.line)return openLine(role,s.line);if(s){sel[role]=s;fields[role].value=s.name;}}
      syncBar();
      if(sel.origin&&sel.destination)run();else if(sel.origin)focusStation(sel.origin);else if(sel.destination)focusStation(sel.destination);
    });
    $('#rb-swap').addEventListener('click',()=>{
      [sel.origin,sel.destination]=[sel.destination,sel.origin];
      [fields.origin.value,fields.destination.value]=[fields.destination.value,fields.origin.value];
      syncBar();if(sel.origin&&sel.destination)run();
    });
    for(const b of document.querySelectorAll('#route-bar [data-clear]'))b.addEventListener('click',()=>{
      const role=b.dataset.clear;sel[role]=null;fields[role].value='';closeList();syncBar();
      if(routeOn&&!root.AtlasLine?.state()){clearMap();if(!$('#info').hidden&&$('#info').dataset.route)$('#close').click();}
      fields[role].focus();onChange?.();
    });
    if('ResizeObserver' in root)new ResizeObserver(syncBar).observe($('#route-bar'));
    syncBar();
  }
  function state(){const line=root.AtlasLine?.state();if(line)return line;if(!(sel.origin&&sel.destination&&routeOn))return undefined;return sel.origin.key+'>'+sel.destination.key+(shown?.timed?'@'+sel.date+'T'+hmInput(sel.time):'');}
  // Enlace desde el catálogo de estaciones del inicio: «e:código~nombre~lon~lat». Se busca por código; si no casa,
  // por la estación con servicio más cercana a menos de 400 m y, por último, por el nombre exacto.
  async function restoreStation(value){
    const [code,name,lon,lat]=value.slice(2).split('~'),c=[Number(lon),Number(lat)];
    try{await ensureGraph();}catch{}
    const ok=Number.isFinite(c[0])&&Number.isFinite(c[1]),near=ok?index.filter(e=>metres(e.coords,c)<400).sort((a,b)=>(b.served-a.served)||metres(a.coords,c)-metres(b.coords,c))[0]:null;
    const entry=(code&&index.find(e=>String(e.code)===code))||near||index.find(e=>e.nname===norm(name||''));
    if(!entry){if(ok)map.flyTo({center:c,zoom:12,duration:0});return;}
    sel.origin=entry;sel.destination=null;fields.origin.value=entry.name;syncBar();
    await focusStation(entry);
  }
  async function restore(value){
    if(typeof value==='string'&&value.startsWith('l:'))return root.AtlasLine.restore(value);
    if(typeof value==='string'&&value.startsWith('e:'))return restoreStation(value);
    if(typeof value!=='string'||!value.includes('>'))return;
    const revision=runRevision;
    try{await ensureGraph();}catch{return;}
    if(revision!==runRevision)return;
    const [pair,when]=value.split('@'),[a,b]=pair.split('>'),find=k=>index.find(e=>e.key===k);
    const m=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(when||'');
    if(m){sel.date=m[1];sel.time=+m[2]*60+ +m[3];sel.pinned=true;}
    const o=find(a),d=find(b);if(!o||!d)return;
    sel.origin=o;sel.destination=d;fields.origin.value=o.name;fields.destination.value=d.name;syncBar();
    await run();sel.pinned=false;
  }
  root.AtlasRoute={init,paint,cancel,clearMap,reset,state,restore,active:()=>routeOn};
})(typeof window!=='undefined'?window:globalThis);
