/* Cabina · Rutas · Análisis territorial. Cinco lecturas de la red sobre un mapa vectorial (MapLibre local, sin teselas externas).
   Los valores se calculan sobre patrones de paradas del GTFS (capas/rutas-actividad.json), no sobre la unión de estaciones de cada
   fila. Todo lo que se ve en el mapa está también en la tabla de debajo. Datos y librería se piden al acercarse al bloque. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const nf1 = new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
  const number = n => nf1.format(n), pct = (a,b) => b ? number(100*a/b)+'\u00a0%' : '—';
  const node = (tag, text, cls) => {const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
  const normal = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const plural = (n,one,many) => number(n)+' '+(n===1?one:many);
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

  /* ── geometría ── */
  const polygons = g => g.type==='Polygon'?[g.coordinates]:g.coordinates;
  const outer = g => polygons(g).flatMap(p=>p[0]);
  const distance = (a,b) => {const r=Math.PI/180,lat=(b[1]-a[1])*r,lon=(b[0]-a[0])*r,h=Math.sin(lat/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin(lon/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(h)));};
  function inside(point,geometry){return polygons(geometry).some(poly=>{
    const ringInside=ring=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
    return ringInside(poly[0])&&!poly.slice(1).some(ringInside);
  });}
  function centroid(geometry){
    let best=null,weight=-1;
    for(const poly of polygons(geometry)){
      const ring=poly[0];
      let a=0,x=0,y=0;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const cross=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1];
        a+=cross;
        x+=(ring[j][0]+ring[i][0])*cross;
        y+=(ring[j][1]+ring[i][1])*cross;
      }
      if(Math.abs(a)>weight&&a){best=[x/(3*a),y/(3*a)];weight=Math.abs(a);}
    }
    if(best&&inside(best,geometry))return best;return polygons(geometry)[0][0][0];
  }
  function boundsOf(points){let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const [x,y] of points){if(x<a)a=x;if(y<b)b=y;if(x>c)c=x;if(y>d)d=y;}return [a,b,c,d];}
  // Para elegir la más próxima basta la distancia en plano local; la cifra final es geodésica.
  function nearestStation(xy,indices){const k=Math.cos(xy[1]*Math.PI/180)**2;let best=null,min=Infinity;for(const i of indices){const c=ST[i].c,dx=c[0]-xy[0],dy=c[1]-xy[1],d=dx*dx*k+dy*dy;if(d<min){min=d;best=i;}}return {index:best,distance:best===null?null:distance(xy,ST[best].c)};}

  /* ── territorio ── */
  const peninsular = s => s.c&&s.c[0]>-10&&s.ca!=='Fuera de España';
  const allowed = f => !['Canarias','Ceuta','Melilla','Illes Balears'].includes(f.properties.community||f.properties.name);
  const PR_ALIAS={'Araba/Álava':'Álava','Coruña, A':'A Coruña','Rioja, La':'La Rioja','Castellón/Castelló':'Castellón',
    'Castelló/Castellón':'Castellón','Valencia/Valéncia':'Valencia','València/Valencia':'Valencia','Alacant/Alicante':'Alicante',
    'Balears, Illes':'Illes Balears','Palmas, Las':'Las Palmas'};
  const provinceLabel = s => PR_ALIAS[s]||s, provinceName = s => normal(provinceLabel(s));
  // El INE pospone el artículo («Coruña, A»): se devuelve a su sitio para leerlo y buscarlo.
  const naturalName = s => {const m=/^(.+), (el|la|els|les|los|las|l'|es|sa|ses|a|o|as|os)(\/.*)?$/i.exec(s);if(!m)return s;const n=m[2]+(m[2].endsWith("'")?'':' ')+m[1]+(m[3]||'');return n[0].toUpperCase()+n.slice(1);};
  let ST=[],activity,demographics,municipalities=[],provinces=[],gazetteer=[];
  const stationsOf=new Map(),townOf=new Map(),muniById=new Map(),provById=new Map(),stationProv=new Map();

  /* ── colores: una sola gama por cantidad; categorías solo en Cobertura ── */
  const LIGHT={sea:'#e9ecef',land:'#f8f7f2',border:'#8d9196',town:'#b9bcc0',net:'#a9adb3',ink:'#26251e',halo:'#ffffff',sel:'#c2410c',ramp:['#bcd3e6','#86afd2','#4b86b8','#1f5c92','#0a2f57'],flow:['#b3a88f','#dc9c22','#e07b26','#c8412f','#8c1d4f','#45063f'],dot:'#1f5c92',link:'#0f766e',
    served:'#1f5c92',inactive:'#8a4f9e',near:'#a3c8e2',far:'#eadfc8',veryfar:'#d3a26c',na:'#d9dadb'};
  const DARK={sea:'#15171a',land:'#24272b',border:'#777d85',town:'#454a51',net:'#5d636b',ink:'#f1f0ea',halo:'#15171a',sel:'#fb923c',ramp:['#2b4a67','#3d6f9b','#5b98ca','#93c2e8','#d8ecfb'],flow:['#575349','#8a4b2a','#c9562f','#ee8a35','#f8c45a','#fff3c4'],dot:'#7db7e6',link:'#5fd0c0',
    served:'#6aaee0',inactive:'#c08ad4',near:'#2f5674',far:'#4b4233',veryfar:'#94693c',na:'#3a3d41'};
  const dark = () => {const t=document.documentElement.getAttribute('data-theme');return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches;};
  let C=LIGHT;

  /* ── estado ── */
  const PAGE=10, cell=(key,label,numeric=false)=>({key,label,numeric});
  let map=null,mapReady=false,ready=false,loading=false;
  let items=[],byKey=new Map(),columns=[],tableRows=[],pageStart=0,order={key:'value',dir:-1},currentMode='',selectedKey=null;
  let thresholds=[],groups=[],legendSizes=null,context=null,lastZone='',scaleK=1,flow=null,flowLabels=[],flowNote='';
  const FLOW=[10,30,60,120,250],flowWidth=(min,k)=>['+',min,['*',['get','v'],k]];   // grosor: un mínimo visible más lo proporcional a los trenes
  const mode=()=>document.querySelector('[name=rh-mode]:checked').value, day=()=>+document.querySelector('[name=rh-day]:checked').value;
  const bandOf=v=>Math.min(4,thresholds.filter(t=>v>t).length);
  const radius=v=>.8+scaleK*Math.sqrt(v),zoomFactor=z=>z<=5?1:z>=11?2.6:1+1.6*(z-5)/6;   // área ∝ valor; crece al acercar
  const methods={
    routes:'Trenes de viajeros programados en cada tramo el día elegido, en los dos sentidos. Media y larga distancia: recorrido inferido sobre la red IGN. Cercanías: trenes que recorren cada intervalo entre estaciones, paren o no en ellas.',
    frequency:'Trenes programados con parada en cada estación el día elegido. Cada tren cuenta una vez por estación.',
    connectivity:'Estaciones distintas a las que se llega sin transbordo desde cada estación el día elegido.',
    coverage:'Municipios con estación y servicio, y distancia en línea recta desde el centro del resto hasta la estación con servicio más próxima.',
    potential:'Paradas programadas por cada 10.000 habitantes de la provincia. Es oferta, no demanda.'
  };

  /* ── tabla de datos ── */
  function filterTable(){
    const q=normal($('rh-search').value);tableRows=items.filter(item=>!q||normal(columns.map(c=>item[c.key]).join(' ')).includes(q));
    tableRows.sort((a,b)=>{const x=a[order.key],y=b[order.key];if(x===null)return y===null?0:1;if(y===null)return -1;return (typeof x==='number'?x-y:String(x??'').localeCompare(String(y??''),'es'))*order.dir||(b.population||0)-(a.population||0);});
    pageStart=0;renderTable();
  }
  function renderTable(head=true){
    if(head){
      const tr=node('tr');
      for(const c of columns){
        const th=node('th',null,c.numeric?'n':'');
        th.scope='col';
        const b=node('button',c.label);
        b.type='button';
        b.onclick=()=>{order={key:c.key,dir:order.key===c.key?-order.dir:c.numeric?-1:1};filterTable();};
        th.append(b);
        if(order.key===c.key)th.setAttribute('aria-sort',order.dir<0?'descending':'ascending');
        tr.append(th);
      }
      $('rh-thead').replaceChildren(tr);
    }
    const fragment=document.createDocumentFragment();
    for(const item of tableRows.slice(pageStart,pageStart+PAGE)){
      const tr=node('tr');tr.dataset.key=item.key;if(item.key===selectedKey)tr.className='rh-selected';
      for(const c of columns){const td=node('td');if(c.numeric)td.className='n';
        if(c.key==='label'){const b=node('button',item.label);b.type='button';b.onclick=()=>{select(item,true);$('rh-stage').scrollIntoView({block:'start',behavior:still()?'auto':'smooth'});};td.append(b);}
        else td.textContent=item[c.key]===null?'Sin dato':c.numeric?number(item[c.key]):String(item[c.key]??'—');
        tr.append(td);}
      fragment.append(tr);
    }
    if(!tableRows.length){const tr=node('tr'),td=node('td','No hay resultados con estos filtros.');td.colSpan=columns.length;tr.append(td);fragment.append(tr);}
    $('rh-tbody').replaceChildren(fragment);
    $('rh-table-count').textContent=(tableRows.length?number(pageStart+1)+'–'+number(Math.min(pageStart+PAGE,tableRows.length)):'0')+' de '+number(tableRows.length);
    $('rh-more').disabled=pageStart+PAGE>=tableRows.length;$('rh-prev').disabled=pageStart===0;
  }

  /* ── KPI, titular y leyenda ── */
  function kpis(list){$('rh-kpis').replaceChildren(...list.map(([label,value,sub])=>{const box=node('div');box.append(node('span',label),node('strong',value));if(sub)box.append(node('small',sub));return box;}));}
  const headline=t=>{$('rh-headline').textContent=t;};
  const swatch=(color,label,cls='')=>{const li=node('li'),i=node('i',null,'rh-swatch '+cls);i.style.background=color;li.append(i,node('span',label));return li;};
  function sizeLegend(color){   // círculos con el mismo tamaño que tienen ahora en el mapa
    const ns='http://www.w3.org/2000/svg',make=(t,a,text)=>{const n=document.createElementNS(ns,t);for(const k in a)n.setAttribute(k,a[k]);if(text)n.textContent=text;return n;};
    const f=zoomFactor(map?map.getZoom():5),rs=legendSizes.map(v=>Math.min(60,radius(v)*f)),R=Math.max(...rs),svg=make('svg',{'aria-hidden':'true'});let y=-Infinity;
    legendSizes.forEach((v,i)=>{const top=2*R+4-2*rs[i];y=Math.max(8,top,y+16);
      svg.append(make('circle',{cx:R+2,cy:2*R+4-rs[i],r:rs[i],fill:color,'fill-opacity':.18,stroke:color}),make('text',{x:2*R+18,y:y+4,class:'rh-leg-t'},number(v)));});
    const h=Math.max(2*R+8,y+10);svg.setAttribute('width','240');svg.setAttribute('height',h);svg.setAttribute('viewBox','0 0 240 '+h);return svg;
  }
  function legend(){
    const m=mode(),box=$('rh-legend'),ul=node('ul');box.replaceChildren();
    if(m==='coverage'){const r=+$('rh-radius').value;
      for(const [k,l] of [['served','Con estación y servicio'],['inactive','Con estación, sin servicio en la selección'],['near','Sin estación, a '+r+' km o menos'],['far','Entre '+r+' y '+3*r+' km'],['veryfar','A más de '+3*r+' km']])ul.append(swatch(C[k],l));box.append(ul);
    }else if(m==='routes'){box.append(node('p','Trenes al día, en los dos sentidos'));
      C.flow.forEach((c,i)=>ul.append(swatch(c,i===0?'Hasta '+FLOW[0]:i===5?'Más de '+FLOW[4]:(FLOW[i-1]+1)+'–'+FLOW[i],'is-line f'+i)));box.append(ul,node('p','Las cifras del mapa son los trenes al día del tramo más cargado de cada zona. '+flowNote,'rh-hint'));
    }else if(m==='potential'){box.append(node('p','Paradas al día por 10.000 hab.'));
      C.ramp.forEach((c,i)=>ul.append(swatch(c,i===0?'Hasta '+thresholds[0]:i===4?'Más de '+thresholds[3]:thresholds[i-1]+'–'+thresholds[i])));box.append(ul);
    }else if(legendSizes?.length){box.append(node('p',m==='frequency'?'Trenes al día por estación':'Destinos sin transbordo'),sizeLegend(m==='frequency'?C.dot:C.link),node('p','Pulsa una estación para ver '+(m==='frequency'?'sus rutas.':'hasta dónde llega.'),'rh-hint'));}
  }

  /* ── cálculo de cada lectura ── */
  function townItem(f){
    const r=+$('rh-radius').value,{calls,routeSets,active}=context,p=f.properties,ids=stationsOf.get(p.id)||[],served=ids.filter(i=>calls.has(i)),near=served.length?null:nearestStation(f.center,active),value=served.length?0:near.distance;
    const color=served.length?'served':ids.length?'inactive':value===null?'na':value<=r?'near':value<=3*r?'far':'veryfar';
    const status={served:'Con estación y servicio',inactive:'Estación sin servicio en la selección',na:'Sin servicio en la selección',near:'A '+r+' km o menos',far:'Entre '+r+' y '+3*r+' km',veryfar:'A más de '+3*r+' km'}[color];
    return {key:'m'+p.id,kind:'town',id:p.id,label:p.name,province:provinceLabel(p.province),community:p.community,population:p.population,
      density:p.density,area:p.area,date:p.date,coordinates:f.center,feature:f,value,stationIds:ids,stationCount:ids.length,
      servedCount:served.length,trains:served.reduce((s,i)=>s+calls.get(i),0),status,color,
      nearest:served.length?ST[served.reduce((a,b)=>calls.get(b)>calls.get(a)?b:a)].n:near.index===null?'—':ST[near.index].n,routeIds:[...new Set(served.flatMap(i=>[...routeSets.get(i)]))]};
  }
  function provinceItem(f){
    const {calls,routeSets,active}=context,p=f.properties,ids=active.filter(i=>stationProv.get(i)===p.id),trains=ids.reduce((s,i)=>s+calls.get(i),0);
    return {key:'p'+p.id,kind:'province',id:p.id,label:provinceLabel(p.name),community:f.community,coordinates:f.center,feature:f,
      value:trains*10000/p.population,trains,stationIds:ids,stationCount:ids.length,population:p.population,area:p.area,
      density:p.population/p.area,date:p.date+(p.provisional?' (provisional)':''),
      routeIds:[...new Set(ids.flatMap(i=>[...routeSets.get(i)]))]};
  }
  const highest=()=>items.reduce((a,b)=>!a||b.value>a.value?b:a,null);
  const modesCompute={
    coverage(inScope){
      columns=[cell('label','Municipio'),cell('province','Provincia'),cell('community','Comunidad'),cell('population','Habitantes',true),
        cell('status','Situación'),cell('stationCount','Estaciones',true),cell('servedCount','Con servicio',true),
        cell('trains','Paradas al día',true),cell('value','Distancia (km)',true),cell('nearest','Estación más próxima')];
      items=municipalities.filter(f=>inScope(f.properties)).map(townItem);
      const has=items.filter(i=>i.stationCount),served=items.filter(i=>i.servedCount),far=items.filter(i=>i.color==='far'||i.color==='veryfar'),pop=l=>l.reduce((s,i)=>s+(i.population||0),0),total=pop(items);
      kpis([['Municipios con estación',number(has.length),pct(has.length,items.length)+' de los municipios'],
        ['Municipios con estación y servicio',number(served.length),pct(pop(served),total)+' de la población'],
        ['Estaciones en estos municipios',number(has.reduce((s,i)=>s+i.stationCount,0))],
        ['Municipios sin estación próxima',number(far.length),pct(pop(far),total)+' de la población']]);
      headline(context.active.length?'El tren para en el '+pct(served.length,items.length)+' de los municipios, donde vive el '+pct(pop(served),total)+' de la población':'Ninguna estación con servicio con estos filtros');
    },
    stations(conn){
      const {active,routeSets,calls,dest,operators}=context;
      columns=[cell('label','Estación'),cell('town','Municipio'),cell('province','Provincia'),
        cell('value',conn?'Destinos directos':'Trenes al día',true),
        ...(conn?[cell('trains','Trenes al día',true)]:[cell('destinations','Destinos directos',true)]),cell('routeCount','Rutas',true),
        cell('operators','Operadores')];
      items=active.map(i=>{
        const ids=[...routeSets.get(i)],n=dest.get(i)?.size||0;
        return {key:'s'+i,kind:'station',index:i,label:ST[i].n,town:muniById.get(townOf.get(i))?.properties.name||'—',
          province:provinceLabel(ST[i].pr||'—'),coordinates:ST[i].c,value:conn?n:calls.get(i),trains:calls.get(i),destinations:n,
          routeIds:ids,routeCount:ids.length,operators:operators(ids)};
      });
      const t=highest(),max=t?.value||1,sorted=items.map(i=>i.value).sort((a,b)=>b-a),sum=sorted.reduce((a,b)=>a+b,0),median=sorted.length?sorted[Math.floor(sorted.length/2)]:0;scaleK=22/Math.sqrt(max);
      const nice=v=>{const p=10**Math.floor(Math.log10(Math.max(1,v)));return Math.max(1,Math.round(v/p)*p);};legendSizes=t?[...new Set([nice(max),nice(max/4),nice(max/25)])]:null;
      const small=k=>items.filter(i=>i.value<=k).length;
      if(conn){kpis([['Estaciones con servicio',number(items.length)],['Mejor conectada',t?number(t.value):'—',t&&t.label+' · destinos directos'],['Estación mediana',number(median),'destinos directos'],['Con 5 destinos o menos',number(small(5)),pct(small(5),items.length)+' de las estaciones']]);
        headline(t?'Desde '+t.label+' se llega a '+number(t.value)+' estaciones sin cambiar de tren; desde la estación mediana, a '+number(median):'Ninguna estación con estos filtros');
      }else{const share=sorted.slice(0,Math.ceil(sorted.length/10)).reduce((a,b)=>a+b,0);
        kpis([['Estaciones con servicio',number(items.length)],['Con más trenes',t?number(t.value):'—',t&&t.label+' · al día'],['Estación mediana',number(median),'trenes al día'],['Con 4 trenes o menos',number(small(4)),pct(small(4),items.length)+' de las estaciones']]);
        headline(t?'El 10\u00a0% de las estaciones, las de más trenes, reúne el '+pct(share,sum)+' de las paradas':'Ninguna estación con estos filtros');}
    },
    frequency(){this.stations(false);}, connectivity(){this.stations(true);},
    // Trenes por tramo. Media y larga distancia: cada tren hace el recorrido completo de su ruta. Cercanías: los trenes que
    // recorren cada intervalo entre estaciones, ya contados en rutas-tramos.json (muchos solo hacen parte de la línea).
    routes(){
      const {rows,day:d,operators,routeById}=context,segments=new Map(),G=activity.traces.geometries,length=xy=>xy.slice(1).reduce((n,p,i)=>n+distance(xy[i],p),0);let unmapped=0,missing=0;
      const add=(key,xy,r,n,cer)=>{let s=segments.get(key);if(!s)segments.set(key,s={key,line:xy,coordinates:xy[Math.floor(xy.length/2)],v:0,cer:0,routes:new Set()});s.v+=n;if(cer)s.cer+=n;s.routes.add(r.id);};
      for(const r of rows){const n=r.dias[d];if(!n||r.fam==='Cercanías')continue;
        const ids=activity.traces.routes[r.id]?.filter(id=>id.startsWith('ign:'))||[],all=ids.length?ids:(flow.parciales[r.id]||[]).map(k=>'ign:'+k);if(!all.length){unmapped++;missing+=n;}
        for(const id of all){const xy=G[id]||flow.ejes[id.slice(4)];if(xy)add(id,xy,r,n,false);}}
      const legs=flow.lineas.map(L=>{const r=routeById.get(L.id);return r?.dias[d]?{r,load:L.trenes.map(t=>t[d])}:null;});
      for(const [k,...on] of flow.tramos)for(const [li,leg] of on){const n=legs[li]?.load[leg];if(n)add('ign:'+k,G['ign:'+k]||flow.ejes[k],legs[li].r,n,true);}
      flow.sueltos.forEach(([li,leg,xy],i)=>{const n=legs[li]?.load[leg];if(n)add('gtfs:'+i,xy,legs[li].r,n,true);});
      thresholds=FLOW;columns=[cell('label','Tramo'),cell('value','Trenes al día',true),cell('cer','De Cercanías',true),cell('ld','De media y larga distancia',true),cell('routeCount','Rutas',true),cell('operators','Operadores'),cell('length','Longitud (km)',true)];
      const all=ST.map((s,i)=>peninsular(s)?i:-1).filter(i=>i>=0),near=new Map(),grouped=new Map(),areas=new Map();let km=0,low=0,high=0,work=0;
      for(const s of segments.values()){
        const xy=s.coordinates,grid=Math.round(xy[0]*100)+':'+Math.round(xy[1]*100);if(!near.has(grid))near.set(grid,nearestStation(xy,all).index);
        const ref=near.get(grid),len=s.km=length(s.line);km+=len;work+=len*s.v;if(s.v<=FLOW[0])low+=len;if(s.v>100)high+=len;
        if(!grouped.has(s.v))grouped.set(s.v,[]);grouped.get(s.v).push(s);
        // Fila de la tabla: vías junto a la misma estación con los mismos trenes y las mismas rutas.
        const ids=[...s.routes],key=ref+'|'+s.v+'|'+ids.join('|');
        if(!areas.has(key))
          areas.set(key,
            {key:'area'+areas.size,kind:'track',label:ref===null?'Tramo':'Entorno de '+ST[ref].n,value:s.v,cer:s.cer,ld:s.v-s.cer,
              operators:operators(ids),routeIds:ids,routeCount:ids.length,lines:[],length:0,coordinates:xy});
        const area=areas.get(key);area.lines.push(s.line);area.length+=len;s.item=area;
      }
      items=[...areas.values()];groups=[...grouped.values()];
      // La mitad de los trenes-km, en los tramos más cargados: ¿qué parte de la red es?
      const ranked=[...segments.values()].sort((a,b)=>b.v-a.v);let half=0,sum=0;for(const s of ranked){if(sum>=work/2)break;sum+=s.km*s.v;half+=s.km;}
      // Cifras sobre el mapa: el tramo más cargado de cada zona de 55 km, sin repetir una parecida a menos de 220 km.
      const zones=[];flowLabels=[];for(const s of ranked){if(s.v<=FLOW[0])break;if(zones.some(z=>distance(z.coordinates,s.coordinates)<55))continue;
        zones.push(s);if(!flowLabels.some(l=>l.v<s.v*1.12&&distance(l.coordinates,s.coordinates)<220))flowLabels.push(s);}
      const t=highest();
      kpis([['Tramo con más trenes',t?number(t.value):'—',t&&'al día · '+t.label],
        ['La mitad del tráfico',work?pct(half,km):'—','de la red con trenes'],
        ['Con más de 100 trenes al día',pct(high,km),number(Math.round(high))+' km de vía'],
        ['Con 10 trenes o menos',pct(low,km),number(Math.round(low))+' km de vía']]);
      headline(work?'La mitad del tráfico pasa por el '+pct(half,km)+' de la red; en el '+pct(low,km)+' no pasan más de 10 trenes al día':'Ningún tren con estos filtros');
      flowNote=missing?'No '+(missing===1?'se dibuja 1 tren':'se dibujan '+number(missing)+' trenes')+' de '+plural(unmapped,'ruta','rutas')+' sin recorrido conocido.':'';
    },
    potential(){
      const {filters}=context;
      thresholds=[5,15,30,60];
      columns=[cell('label','Provincia'),cell('community','Comunidad'),cell('value','Paradas por 10.000 hab.',true),
        cell('trains','Paradas al día',true),cell('stationCount','Estaciones con servicio',true),cell('population','Habitantes',true),
        cell('date','Fecha de población')];
      items=provinces.filter(f=>(!filters.pr||provinceName(f.properties.name)===provinceName(filters.pr))&&(!filters.ca||f.community===filters.ca)).map(provinceItem);
      const t=highest(),low=items.reduce((a,b)=>!a||b.value<a.value?b:a,null),trains=items.reduce((s,i)=>s+i.trains,0),people=items.reduce((s,i)=>s+i.population,0);
      kpis([['Provincias',number(items.length)],['Mayor oferta',t?number(t.value):'—',t?.label],['Menor oferta',low?number(low.value):'—',low?.label],['Media del ámbito',people?number(trains*10000/people):'—','paradas por 10.000 hab.']]);
      headline(!t?.value?'Ninguna parada con estos filtros':t===low?t.label+': '+number(t.value)+' paradas al día por 10.000 habitantes':t.label+' tiene la mayor oferta por habitante; '+low.label+', la menor');
    }
  };
  function compute(){
    const {rows,filters}=window.RutasHeatmapSelection,d=day(),calls=new Map(),routeSets=new Map(),dest=new Map();
    for(const r of rows){const a=activity.rutas[r.id];if(!a)continue;
      for(const [i,counts] of a.calls)if(counts[d]&&peninsular(ST[i])){calls.set(i,(calls.get(i)||0)+counts[d]);if(!routeSets.has(i))routeSets.set(i,new Set());routeSets.get(i).add(r.id);}
      for(const [o,t,mask] of a.links)if(mask&(1<<d)){if(!dest.has(o))dest.set(o,new Set());dest.get(o).add(t);}}
    const routeById=new Map(rows.map(r=>[r.id,r]));
    context={rows,filters,day:d,calls,routeSets,dest,active:[...calls.keys()],routeById,operators:ids=>[...new Set(ids.map(id=>routeById.get(id)?.op).filter(Boolean))].join(', ')};
    items=[];groups=[];legendSizes=null;
    modesCompute[mode()](p=>(!filters.ca||p.community===filters.ca)&&(!filters.pr||provinceName(p.province)===provinceName(filters.pr)));
    byKey=new Map(items.map(i=>[i.key,i]));
  }

  /* ── ficha de la selección ── */
  const stationItem=i=>{const ids=[...(context.routeSets.get(i)||[])];return byKey.get('s'+i)||{key:'s'+i,kind:'station',index:i,label:ST[i].n,town:muniById.get(townOf.get(i))?.properties.name,province:provinceLabel(ST[i].pr||'—'),coordinates:ST[i].c,routeIds:ids,operators:context.operators(ids)};};
  const zoneItem=(kind,id)=>byKey.get((kind==='town'?'m':'p')+id)||(kind==='town'?townItem(muniById.get(id)):provinceItem(provById.get(id)));
  function select(item,focus=false){
    if(!item){selectedKey=null;$('rh-inspector').hidden=true;paintSelection(null);renderTable(false);return;}
    const {calls,routeById,dest}=context;selectedKey=item.key;
    const at=tableRows.indexOf(byKey.get(item.key));if(at>=0)pageStart=Math.floor(at/PAGE)*PAGE;
    const box=$('rh-detail'),dl=node('dl'),fact=(k,v)=>{if(v)dl.append(node('dt',k),node('dd',v));};
    const kind={town:'Municipio · '+item.province+' · '+item.community,province:'Provincia · '+item.community,station:'Estación'+(item.town?' · '+item.town+' ('+item.province+')':''),track:'Tramo de vía'}[item.kind];
    if(item.kind==='town'||item.kind==='province'){
      const town=item.kind==='town';
      fact('Habitantes',number(item.population));fact('Densidad',number(item.density)+' hab./km²');fact('Superficie',number(item.area)+' km²');
      fact('Estaciones con servicio',number(town?item.servedCount:item.stationCount)+(town&&item.stationCount>item.servedCount?' de '+number(item.stationCount):''));
      if(item.trains)fact('Paradas de tren al día',number(item.trains));if(!town)fact('Por 10.000 habitantes',number(item.value));
      if(town&&!item.servedCount&&item.value!==null)fact('Estación más próxima',item.nearest+', a '+number(item.value)+' km');
    }else if(item.kind==='station'){fact('Trenes al día',number(calls.get(item.index)||0));fact('Destinos sin transbordo',number(dest.get(item.index)?.size||0));fact('Operadores',item.operators);}
    else{fact('Trenes al día',number(item.value));if(item.cer&&item.ld){fact('De Cercanías',number(item.cer));fact('De media y larga distancia',number(item.ld));}fact('Rutas que pasan',number(item.routeCount));fact('Longitud',number(item.length)+' km');fact('Operadores',item.operators);}
    box.replaceChildren(node('p',kind,'rh-kind'),node('h4',item.label),dl);
    const list=(title,nodes,open)=>{if(!nodes.length)return;const de=node('details'),ul=node('ul');de.open=!!open;de.append(node('summary',title+' ('+number(nodes.length)+')'));for(const n of nodes){const li=node('li');li.append(n);ul.append(li);}de.append(ul);box.append(de);};
    const stationBtn=(i,extra)=>{const b=node('button',ST[i].n);b.type='button';if(extra)b.append(node('span',extra));b.onclick=()=>select(stationItem(i),true);return b;};
    if(item.stationIds)list('Estaciones',[...item.stationIds].sort((a,b)=>(calls.get(b)||0)-(calls.get(a)||0)).map(i=>stationBtn(i,plural(calls.get(i)||0,'tren','trenes'))),item.kind==='town');
    if(item.kind==='station')list('Destinos directos',[...(dest.get(item.index)||[])].sort((a,b)=>ST[a].n.localeCompare(ST[b].n,'es')).map(i=>stationBtn(i)));
    list('Rutas',(item.routeIds||[]).map(id=>routeById.get(id)).filter(Boolean).sort((a,b)=>b.sem-a.sem).map(r=>{const a=node('a',r._title);a.append(node('span',r.marca));a.href='#tabla';a.onclick=e=>{e.preventDefault();window.RutasTabla?.show(r.id);};return a;}));
    $('rh-inspector').hidden=false;$('rh-inspector').scrollTop=0;paintSelection(item);renderTable(false);if(focus)focusItem(item);
  }

  /* ── mapa ── */
  const HOME=[[-9.35,35.95],[3.35,43.85]],FC=features=>({type:'FeatureCollection',features}),feat=(geometry,properties={})=>({type:'Feature',properties,geometry}),pt=(c,p)=>feat({type:'Point',coordinates:c},p);
  const pad=()=>{const w=$('rh-stage').clientWidth;return w<900?{top:64,bottom:16,left:12,right:12}:{top:24,bottom:24,left:310,right:w>1250?330:60};};
  function fit(b,maxZoom=11){map?.fitBounds(b,{padding:pad(),maxZoom,duration:still()?0:700});}
  function focusItem(item){
    if(!map)return;const ends=mode()==='connectivity'&&item.kind==='station'?[...(context.dest.get(item.index)||[])].map(i=>ST[i].c).filter(Boolean):[];
    if(item.feature)fit(boundsOf(outer(item.feature.geometry)));else if(item.lines)fit(boundsOf(item.lines.flat()),12);else if(ends.length)fit(boundsOf([item.coordinates,...ends]),10);
    else{const d=.06;fit([[item.coordinates[0]-d,item.coordinates[1]-d],[item.coordinates[0]+d,item.coordinates[1]+d]],11.5);}
  }
  function paintSelection(item){
    if(!mapReady)return;const out=[],m=mode(),reach=m==='connectivity'&&item?.kind==='station';
    if(item?.feature)out.push(feat(item.feature.geometry,{t:'zone'}));
    if(item?.lines)out.push(feat({type:'MultiLineString',coordinates:item.lines},{t:'track'}));
    if(item?.kind==='station')out.push(pt(item.coordinates,{t:'pt'}));
    if(reach)for(const i of context.dest.get(item.index)||[]){const c=ST[i].c;if(c)out.push(feat({type:'LineString',coordinates:[item.coordinates,c]},{t:'link'}),pt(c,{t:'end'}));}
    map.getSource('sel').setData(FC(out));
    map.setPaintProperty('stations','circle-opacity',reach?.04:m==='coverage'?1:.72);map.setPaintProperty('stations','circle-stroke-opacity',reach?0:1);
  }
  // Nombres de municipio por tamaño: más nombres cuanto más cerca.
  const townPop=['step',['zoom'],['>=',['get','population'],90000],7.4,['>=',['get','population'],35000],8,['>=',['get','population'],10000],9,['>=',['get','population'],2500],10,true];
  const zoomed=(a,za,b,zb)=>['interpolate',['linear'],['zoom'],za,a,zb,b],byBand=v=>['match',['get','b'],0,v[0],1,v[1],2,v[2],3,v[3],v[4]],neg=k=>['-',0,['get',k]],is=t=>['==',['get','t'],t];
  function buildLayers(){
    const src=(id,data,extra={})=>map.addSource(id,{type:'geojson',data,...extra});
    src('land',FC(demographics.communities.features.filter(allowed)));src('prov',FC(provinces.map(f=>feat(f.geometry,{id:f.properties.id}))),{promoteId:'id'});
    src('muni',FC(municipalities.map(f=>feat(f.geometry,{id:f.properties.id}))),{promoteId:'id',tolerance:.3});
    src('net',FC([feat({type:'MultiLineString',coordinates:Object.values(activity.traces.geometries)})]));
    src('tracks',FC([]),{tolerance:0});   // sin simplificar: a escala de país se perdían los ejes de pocos metros
    for(const id of ['flow-pt','stations','sel','prov-pt'])src(id,FC([]));
    src('muni-pt',FC(municipalities.map(f=>pt(f.center,{n:f.properties.name,population:f.properties.population||0}))));
    const L=(id,type,source,o={})=>map.addLayer({id,type,...(source?{source}:{}),...o}),text=(field,size,extra={})=>({'text-font':['Noto Sans Regular'],'text-field':field,'text-size':size,...extra}),halo={'text-halo-width':1.6};
    L('sea','background');L('land','fill','land');L('muni','fill','muni');L('prov','fill','prov');
    L('muni-line','line','muni',{paint:{'line-width':['interpolate',['linear'],['zoom'],5,.2,8,.6,12,1.2]}});
    L('prov-line','line','prov',{paint:{'line-width':zoomed(.7,5,1.8,9)}});
    L('net','line','net',{paint:{'line-width':zoomed(.6,5,1.6,10)}});
    L('muni-hover','line','muni',{paint:{'line-width':2.4,'line-opacity':['case',['boolean',['feature-state','hover'],false],1,0]}});
    const flowLine={'line-cap':'round','line-join':'round','line-sort-key':['get','v']};
    L('tracks-case','line','tracks',{layout:flowLine,filter:['>',['get','v'],FLOW[1]],paint:{'line-width':zoomed(['+',1.6,flowWidth(.9,.02)],5,['+',3,flowWidth(2,.045)],11)}});
    L('tracks','line','tracks',{layout:flowLine,paint:{'line-width':zoomed(flowWidth(.9,.02),5,flowWidth(2,.045),11)}});
    L('tracks-hit','line','tracks',{paint:{'line-width':14,'line-opacity':0}});
    L('sel-zone','line','sel',{filter:is('zone'),paint:{'line-width':3}});
    L('sel-track','line','sel',{filter:is('track'),layout:{'line-cap':'round'},paint:{'line-width':8}});
    L('sel-link','line','sel',{filter:is('link'),paint:{'line-width':1,'line-opacity':.45}});
    L('stations','circle','stations',{layout:{'circle-sort-key':neg('v')},paint:{'circle-radius':zoomed(['get','r'],5,['*',['get','r'],2.6],11),'circle-stroke-width':1}});
    L('sel-end','circle','sel',{filter:is('end'),paint:{'circle-radius':zoomed(2.6,5,5,10),'circle-stroke-width':.8}});
    L('sel-pt','circle','sel',{filter:is('pt'),paint:{'circle-radius':7,'circle-stroke-width':3}});
    L('t-muni','symbol','muni-pt',{minzoom:7,filter:townPop,layout:text(['get','n'],zoomed(11.5,5,14,11),{'symbol-sort-key':neg('population'),'text-padding':4}),paint:halo});
    L('t-prov','symbol','prov-pt',{maxzoom:8.4,layout:text(['get','n'],zoomed(11.5,5,17,8),{'text-letter-spacing':.04,'text-max-width':7}),paint:halo});
    L('t-flow','symbol','flow-pt',{layout:text(['get','n'],zoomed(12.5,5,15,9),{'symbol-sort-key':neg('v'),'text-variable-anchor':['left','right','top','bottom'],'text-radial-offset':.7,'text-padding':3}),paint:{'text-halo-width':2}});
    L('t-st','symbol','stations',{layout:text(['get','n'],12,{'text-offset':[0,1],'text-anchor':'top','symbol-sort-key':neg('v')}),paint:halo});
  }
  function theme(){
    C=dark()?DARK:LIGHT;if(!ready)return;if(!mapReady)return legend();
    const P=(l,k,v)=>map.setPaintProperty(l,k,v),m=mode(),cov=m==='coverage',pot=m==='potential';
    P('sea','background-color',C.sea);P('land','fill-color',C.land);
    P('muni','fill-color',['match',['coalesce',['feature-state','c'],'out'],'served',C.served,'inactive',C.inactive,'near',C.near,'far',C.far,'veryfar',C.veryfar,'na',C.na,C.na]);P('muni','fill-opacity',cov?1:0);
    P('prov','fill-color',['match',['coalesce',['feature-state','b'],-1],0,C.ramp[0],1,C.ramp[1],2,C.ramp[2],3,C.ramp[3],4,C.ramp[4],C.land]);P('prov','fill-opacity',pot?1:0);
    P('muni-line','line-color',cov?C.halo:C.town);P('muni-line','line-opacity',cov?.6:zoomed(0,6,.9,7.5));P('muni-hover','line-color',C.ink);
    P('prov-line','line-color',pot?C.halo:C.border);P('prov-line','line-opacity',.85);
    P('net','line-color',cov?C.ink:C.net);P('net','line-opacity',m==='routes'?0:cov?.4:pot?0:.9);P('tracks','line-color',['step',['get','v'],C.flow[0],...FLOW.flatMap((t,i)=>[t+1,C.flow[i+1]])]);P('tracks-case','line-color',C.land);
    P('sel-zone','line-color',C.sel);P('sel-track','line-color',C.link);P('sel-link','line-color',C.link);P('sel-end','circle-color',C.link);P('sel-end','circle-stroke-color',C.halo);P('sel-pt','circle-color',C.halo);P('sel-pt','circle-stroke-color',C.sel);
    const dot=m==='connectivity'?C.link:C.dot;P('stations','circle-color',cov?C.ink:dot);P('stations','circle-stroke-color',C.halo);P('stations','circle-stroke-width',.7);
    P('t-prov','text-opacity',m==='routes'?.6:1);for(const l of ['t-muni','t-prov','t-flow','t-st']){P(l,'text-color',C.ink);P(l,'text-halo-color',C.halo);}
    layers();legend();
  }
  function layers(){
    if(!mapReady)return;const m=mode(),pr=$('rh-l-pr').checked,mu=$('rh-l-mu').checked,V=(l,on)=>map.setLayoutProperty(l,'visibility',on?'visible':'none'),pts=m!=='routes'&&m!=='potential';
    V('prov-line',pr||m==='potential');V('t-prov',pr);V('muni-line',mu||m==='coverage');V('t-muni',mu&&m!=='potential');V('t-st',$('rh-l-st').checked&&pts);
    map.setLayoutProperty('t-prov','text-allow-overlap',m==='potential');$('rh-l-mu').disabled=m==='potential';$('rh-l-st').disabled=!pts;
    V('tracks',m==='routes');V('tracks-case',m==='routes');V('t-flow',m==='routes');V('tracks-hit',m==='routes');V('stations',pts);
  }
  function paint(){
    if(!mapReady)return;const m=mode();
    if(m==='coverage'){map.removeFeatureState({source:'muni'});for(const i of items)map.setFeatureState({source:'muni',id:i.id},{c:i.color});}
    if(m==='potential'){map.removeFeatureState({source:'prov'});for(const i of items)map.setFeatureState({source:'prov',id:i.id},{b:bandOf(i.value)});}
    map.getSource('prov-pt').setData(FC(provinces.map(f=>{const it=m==='potential'&&byKey.get('p'+f.properties.id);return pt(f.center,{n:provinceLabel(f.properties.name)+(it?'\n'+number(it.value):'')});})));
    if(m==='routes'){map.getSource('flow-pt').setData(FC(flowLabels.map(s=>pt(s.coordinates,{v:s.v,n:number(s.v)}))));map.getSource('tracks').setData(FC(groups.map((g,i)=>feat({type:'MultiLineString',coordinates:g.map(s=>s.line)},{g:i,v:g[0].v}))));}
    else if(m!=='potential')map.getSource('stations').setData(FC((m==='coverage'?context.active.map(i=>({index:i,value:1})):items).map(i=>pt(ST[i.index].c,{i:i.index,n:ST[i.index].n,v:i.value,r:m==='coverage'?1.5:radius(i.value)}))));
    paintSelection(null);theme();
    // Al filtrar por comunidad o provincia, el mapa va a esa zona; al quitar el filtro, vuelve a España.
    const {ca,pr}=context.filters,zone=pr||ca||'';
    if(zone!==lastZone){lastZone=zone;const fs=zone?provinces.filter(f=>pr?provinceName(f.properties.name)===provinceName(pr):f.community===ca):[];fit(fs.length?boundsOf(fs.flatMap(f=>outer(f.geometry))):HOME);}
  }

  /* ── interacción: estación > tramo > municipio (o provincia) ── */
  function hit(point){
    const m=mode(),near=[[point.x-4,point.y-4],[point.x+4,point.y+4]];
    const s=map.getLayoutProperty('stations','visibility')==='none'?[]:map.queryRenderedFeatures(near,{layers:['stations']});
    if(s.length)return {t:'station',i:s.reduce((a,b)=>b.properties.r<a.properties.r?b:a).properties.i};
    if(m==='routes'){const g=map.queryRenderedFeatures(point,{layers:['tracks-hit']})[0];if(g)return {t:'track',g:g.properties.g};}
    const town=m!=='potential'&&$('rh-l-mu').checked,z=map.queryRenderedFeatures(point,{layers:[town?'muni':'prov']})[0];return z?{t:town?'town':'province',id:z.properties.id}:null;
  }
  function trackAt(g,ll){let best=null,min=Infinity;const k=Math.cos(ll.lat*Math.PI/180);for(const s of groups[g])for(const c of s.line){const d=((c[0]-ll.lng)*k)**2+(c[1]-ll.lat)**2;if(d<min){min=d;best=s;}}return best.item;}
  let hovered=null;
  function hover(id){if(hovered===id)return;if(hovered)map.setFeatureState({source:'muni',id:hovered},{hover:false});hovered=id;if(id)map.setFeatureState({source:'muni',id},{hover:true});}
  function tip(e){
    const h=hit(e.point),box=$('rh-tip');map.getCanvas().style.cursor=h?'pointer':'';hover(h?.t==='town'?h.id:null);if(!h){box.hidden=true;return;}
    const lines=[];let title;
    if(h.t==='station'){const i=h.i,t=muniById.get(townOf.get(i))?.properties;title=ST[i].n;lines.push(t?t.name+' · '+provinceLabel(t.province):'',plural(context.calls.get(i)||0,'tren al día','trenes al día')+' · '+plural(context.dest.get(i)?.size||0,'destino directo','destinos directos'));}
    else if(h.t==='track'){
      const it=trackAt(h.g,e.lngLat);
      title=plural(it.value,'tren al día','trenes al día');
      lines.push(it.label,
        it.cer&&it.ld?number(it.cer)+' de Cercanías · '+number(it.ld)+' de media y larga distancia'
          :it.cer?'Todos de Cercanías'
          :'Todos de media y larga distancia',
        plural(it.routeCount,'ruta','rutas')+' · '+it.operators);
    }
    else{const it=zoneItem(h.t,h.id);title=it.label;lines.push(h.t==='town'?it.province+' · '+it.community:it.community,number(it.population)+' habitantes');
      if(h.t==='province')lines.push(number(it.value)+' paradas al día por 10.000 hab.');
      else lines.push(it.servedCount?plural(it.servedCount,'estación','estaciones')+' · '+plural(it.trains,'parada','paradas')+' al día':it.stationCount?it.status:it.value===null?'':it.nearest+', a '+number(it.value)+' km');}
    box.replaceChildren(node('b',title),...lines.filter(Boolean).map(t=>node('span',t)));box.hidden=false;
    const flip=e.point.x>$('rh-stage').clientWidth-300;box.style.left=(flip?e.point.x-14:e.point.x+14)+'px';box.style.top=e.point.y+'px';box.classList.toggle('is-left',flip);
  }
  function click(e){const h=hit(e.point);$('rh-tip').hidden=true;if(!h)return select(null);select(h.t==='station'?stationItem(h.i):h.t==='track'?trackAt(h.g,e.lngLat):zoneItem(h.t,h.id),h.t==='station'&&mode()==='connectivity');}
  class HomeControl{
    onAdd(){const b=node('button',null,'rh-home');b.type='button';b.id='rh-home';b.title='Ver toda España';b.setAttribute('aria-label',b.title);b.append(node('span','⌂'));b.onclick=()=>fit(HOME);this.el=node('div',null,'maplibregl-ctrl maplibregl-ctrl-group');this.el.append(b);return this.el;}
    onRemove(){this.el.remove();}
  }
  function createMap(){return new Promise(resolve=>{
    try{
      map=new maplibregl.Map({container:'rh-map',style:{version:8,glyphs:'fonts/{fontstack}/{range}.pbf',sources:{},layers:[]},bounds:HOME,
        fitBoundsOptions:{padding:pad()},minZoom:3.8,maxZoom:15,maxBounds:[[-24,28],[19,51]],attributionControl:false,dragRotate:false,
        pitchWithRotate:false,cooperativeGestures:true,
      locale:{'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','FullscreenControl.Enter':'Pantalla completa',
        'FullscreenControl.Exit':'Salir de pantalla completa','Map.Title':'Mapa ferroviario de España peninsular',
        'CooperativeGesturesHandler.WindowsHelpText':'Ctrl + rueda para acercar el mapa',
        'CooperativeGesturesHandler.MacHelpText':'⌘ + rueda para acercar el mapa',
        'CooperativeGesturesHandler.MobileHelpText':'Usa dos dedos para mover el mapa'}});
    }
    catch(e){map=null;console.error(e);return resolve(false);}
    map.touchZoomRotate.disableRotation();
    for(const c of [new maplibregl.AttributionControl({compact:false,customAttribution:'IGN · INE'}),
      new maplibregl.ScaleControl({unit:'metric'}),new maplibregl.FullscreenControl({container:$('rh-stage')}),new HomeControl(),
      new maplibregl.NavigationControl({showCompass:false})])
      map.addControl(c,'bottom-right');
    $('rh-map').classList.add('is-drawing');
    map.once('load',
      ()=>{
        map.once('idle',()=>$('rh-map').classList.remove('is-drawing'));
        buildLayers();
        mapReady=true;
        map.on('mousemove',tip);
        map.on('mouseout',()=>{$('rh-tip').hidden=true;hover(null);});
        map.on('movestart',()=>{$('rh-tip').hidden=true;});
        map.on('click',click);
        map.on('zoomend',()=>{if(legendSizes)legend();});
        resolve(true);
      });
  });}

  /* ── ir a una zona o estación ── */
  let options=[],pick=-1;const goto_=$('rh-goto'),listbox=$('rh-goto-list');
  const closeList=()=>{listbox.hidden=true;goto_.setAttribute('aria-expanded','false');goto_.removeAttribute('aria-activedescendant');};
  function go(o){goto_.value=o.n;closeList();select(o.k==='station'?stationItem(o.id):zoneItem(o.k,o.id),true);}
  goto_.addEventListener('input',()=>{
    const q=normal(goto_.value.trim());pick=-1;options=q.length<2?[]:gazetteer.filter(g=>g.s.includes(q)).sort((a,b)=>(b.s.startsWith(q)-a.s.startsWith(q))||b.w-a.w).slice(0,8);closeList();if(!options.length)return;
    listbox.replaceChildren(...options.map((o,i)=>{const li=node('li',o.n);li.id='rh-o'+i;li.setAttribute('role','option');li.setAttribute('aria-selected','false');li.append(node('span',o.d));li.onpointerdown=e=>{e.preventDefault();go(o);};return li;}));
    listbox.hidden=false;goto_.setAttribute('aria-expanded','true');
  });
  goto_.addEventListener('blur',closeList);
  goto_.addEventListener('keydown',e=>{
    if(e.key==='Escape')return closeList();if(e.key==='Enter'){e.preventDefault();const o=options[Math.max(0,pick)];if(o)go(o);return;}
    if(!options.length||!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();pick=(pick+(e.key==='ArrowDown'?1:pick<0?0:-1)+options.length)%options.length;
    [...listbox.children].forEach((li,i)=>li.setAttribute('aria-selected',String(i===pick)));goto_.setAttribute('aria-activedescendant','rh-o'+pick);
  });

  /* ── pintar y cargar ── */
  // Los recorridos por tramo solo se descargan al abrir esa lectura.
  let flowRequest=null;
  function loadFlow(){
    $('rh-status').classList.remove('visually-hidden');$('rh-status').textContent='Cargando los trenes por tramo…';
    flowRequest??=fetch('capas/rutas-tramos.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('rutas-tramos.json');return r.json();})
      .then(f=>{
        if(f.referencia!==activity.referencia[0])throw Error('Los tramos y las rutas son de semanas distintas');
        if(f.network&&activity.network&&f.network.order_sha256!==activity.network.order_sha256)
          throw Error('Los tramos y las rutas son de redes distintas');
        flow=f;
        $('rh-status').classList.add('visually-hidden');
        if(mode()==='routes')draw();
      })
      .catch(e=>{console.error(e);flowRequest=null;$('rh-status').textContent='No se han podido cargar los trenes por tramo. Vuelve a elegir la lectura para reintentarlo.';});
  }
  function draw(){
    if(!ready||!window.RutasHeatmapSelection)return;
    if(mode()==='routes'&&!flow)return loadFlow();
    const m=mode(),changed=m!==currentMode;currentMode=m;selectedKey=null;$('rh-inspector').hidden=true;$('rh-tip').hidden=true;$('rh-radius-field').hidden=m!=='coverage';hovered=null;
    compute();paint();if(!mapReady)legend();
    $('rh-table-title').textContent={routes:'Trenes por tramo',frequency:'Trenes por estación',connectivity:'Destinos directos por estación',coverage:'Cobertura por municipio',potential:'Oferta por provincia'}[m];
    $('rh-status').textContent=plural(context.rows.length,'ruta seleccionada','rutas seleccionadas')+' · '+activity.referencia[day()];
    if(changed){$('rh-search').value='';order={key:m==='coverage'?'stationCount':'value',dir:-1};}
    filterTable();window.RutasHeatmapData={mode:m,items,columns,map,select};
  }
  const script=src=>new Promise((ok,ko)=>{if(window.maplibregl)return ok();const s=node('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();ko(Error(src));};document.head.append(s);});
  async function load(){
    if(loading||ready)return;loading=true;const status=$('rh-status');$('rh-load').hidden=true;status.classList.remove('visually-hidden');status.textContent='Cargando el mapa…';
    try{
      const get=async path=>{const r=await fetch(path,{cache:'no-cache'});if(!r.ok)throw Error(path);return r.json();};
      [activity,demographics]=await Promise.all([get('capas/rutas-actividad.json'),get('capas/demografia.json'),script('vendor/maplibre-gl.js?v=a9c9e2aa36').catch(()=>{})]);
      if(!window.RutasHeatmapSelection)await new Promise(ok=>window.addEventListener('rutas-selection',ok,{once:true}));
      if(activity.referencia[0]!==window.RutasHeatmapSelection.reference.semana)throw Error('Los agregados y las rutas son de semanas distintas');
      ST=window.RutasHeatmapSelection.stations;
      const prep=f=>({...f,center:centroid(f.geometry),bounds:boundsOf(outer(f.geometry))}),within=(f,[x,y])=>x>=f.bounds[0]&&x<=f.bounds[2]&&y>=f.bounds[1]&&y<=f.bounds[3]&&inside([x,y],f.geometry);
      municipalities=demographics.municipalities.features.filter(allowed).map(f=>prep({...f,properties:{...f.properties,name:naturalName(f.properties.name)}}));provinces=demographics.provinces.features.filter(f=>!['35','38','51','52','07'].includes(f.properties.id)).map(prep);
      const caOf=new Map(municipalities.map(f=>[f.properties.id.slice(0,2),f.properties.community]));
      for(const f of provinces){f.community=caOf.get(f.properties.id)||'';provById.set(f.properties.id,f);}for(const f of municipalities)muniById.set(f.properties.id,f);
      ST.forEach((s,i)=>{if(!peninsular(s))return;const m=municipalities.find(f=>within(f,s.c)),p=provinces.find(f=>within(f,s.c));if(p)stationProv.set(i,p.properties.id);
        if(m){const id=m.properties.id;townOf.set(i,id);if(!stationsOf.has(id))stationsOf.set(id,[]);stationsOf.get(id).push(i);}});
      gazetteer=[...provinces.map(f=>({k:'province',id:f.properties.id,n:provinceLabel(f.properties.name),d:'Provincia',w:1})),...municipalities.map(f=>({k:'town',id:f.properties.id,n:f.properties.name,d:'Municipio · '+provinceLabel(f.properties.province),w:10+(f.properties.population||0)})),
        ...ST.flatMap((s,i)=>peninsular(s)?[{k:'station',id:i,n:s.n,d:'Estación · '+provinceLabel(s.pr||'')  ,w:0}]:[])].map(g=>({...g,s:normal(g.n)}));
      $('rh-content').hidden=false;C=dark()?DARK:LIGHT;ready=true;
      if(!(window.maplibregl&&await createMap())){$('rh-stage').classList.add('no-map');$('rh-map').replaceChildren(node('p','El navegador no puede dibujar el mapa (necesita WebGL). Los datos están en la tabla.','rh-nomap'));}
      status.classList.add('visually-hidden');draw();
    }catch(e){console.error(e);ready=false;$('rh-content').hidden=true;status.classList.remove('visually-hidden');status.textContent='No se ha podido cargar el mapa. La tabla de rutas sigue disponible.';$('rh-load').hidden=false;}
    finally{loading=false;}
  }
  $('rh-load').onclick=load;$('rh-close').onclick=()=>{select(null);map?.getCanvas().focus({preventScroll:true});};
  $('rh-search').addEventListener('input',filterTable);
  $('rh-more').onclick=()=>{pageStart+=PAGE;renderTable(false);};$('rh-prev').onclick=()=>{pageStart=Math.max(0,pageStart-PAGE);renderTable(false);};
  $('rh-csv').onclick=()=>{
    /* El texto que empieza como una fórmula lleva un apóstrofo delante; los números negativos, no. */
    const escape=(v,n)=>'"'+String(v??'Sin dato').replace(n?/^$/:/^(?=[=+\-@\t\r])/,n?'':"'").replaceAll('"','""')+'"',
      value=v=>typeof v==='number'?number(v).replace(/\./g,''):v,ref=activity.referencia[day()];
    const content=[columns.map(c=>escape(c.label)).join(';'),...tableRows.map(item=>columns.map(c=>escape(value(item[c.key]),typeof item[c.key]==='number')).join(';')),'Día;'+ref,'Método;'+methods[currentMode]].join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff'+content],{type:'text/csv;charset=utf-8'})),a=node('a');a.href=url;a.download='mapa-'+currentMode+'-'+ref+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  for(const id of ['rh-modes','rh-days','rh-radius'])$(id).addEventListener('change',draw);
  for(const id of ['rh-l-pr','rh-l-mu','rh-l-st'])$(id).addEventListener('change',layers);
  window.addEventListener('rutas-selection',draw);
  new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',theme);
  new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();load();}},{rootMargin:'300px'}).observe(document.querySelector('.rh-panel'));
})();
