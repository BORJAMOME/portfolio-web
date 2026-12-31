/* Cálculos de Análisis de la oferta (cabina-analisis.html), sin DOM: se prueban en tools/analisis/test-modelo.mjs.
   Reciben capas/analisis-trenes.json (tools/analisis/trenes.mjs) o la clave «demanda» de capas/analisis.json. */
(function(g){
  'use strict';
  const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2;};
  const metros=(a,b)=>Math.hypot((a[1]-b[1])*Math.cos((a[2]+b[2])/2*Math.PI/180),a[2]-b[2])*111320;

  /* Cada tren: est = estaciones, lle y sal = minutos de llegada y salida desde las 0:00 (lle[0] = sal[0]; sal del final = llegada). */
  function abrir(T){
    return T.trenes.map(([m,dias,num,est,d])=>{
      const h=[];let a=0;for(const x of d)h.push(a+=x);
      const n=est.length,lle=[],sal=[];for(let i=0;i<n;i++){lle.push(i?h[2*i-1]:h[0]);sal.push(i<n-1?h[2*i]:h[2*n-3]);}
      return {m,marca:T.marcas[m],fam:T.familias[m],dias,num,est,lle,sal,sinLlegada:T.sin_llegada.includes(m)};});
  }
  const circula=(t,dia)=>!!(t.dias&1<<dia);
  /* Trenes directos de un lugar a otro (un lugar puede tener varias estaciones: cuenta la última del origen y la primera del destino). */
  function directos(T,trenes,o,d,{dia=2,fams=null}={}){
    const L=T.estaciones,out=[];
    for(const t of trenes){if(dia!==null&&!circula(t,dia)||fams&&!fams.includes(t.fam))continue;
      const j=t.est.findIndex((e,i)=>i>0&&L[e][3]===d&&t.est.slice(0,i).some(x=>L[x][3]===o));if(j<0)continue;
      let i=j-1;while(L[t.est[i]][3]!==o)i--;
      out.push({t,i,j,sale:t.sal[i],llega:t.lle[j],min:t.lle[j]-t.sal[i],paradas:j-i-1});}
    return out.sort((a,b)=>a.sale-b.sale||a.min-b.min);
  }
  /* Destinos con tren directo desde un lugar, con su número de trenes. */
  function destinos(T,trenes,o,op){
    const n=new Map(),L=T.estaciones,{dia=2,fams=null}=op||{};
    for(const t of trenes){if(!circula(t,dia)||fams&&!fams.includes(t.fam))continue;const v=new Set();let dentro=false;
      for(const e of t.est){const l=L[e][3];if(l===o)dentro=true;else if(dentro)v.add(l);}
      for(const l of v)n.set(l,(n.get(l)||0)+1);}
    return n;
  }

  /* ── Lo que cuesta parar ──
     Coste de una parada = minutos en el andén + lo que se pierde al frenar y volver a arrancar. Lo segundo se mide en los trenes que
     comparten un tramo a → b: los que paran en s frente a los que pasan de largo. Sin comparación posible, la mediana de su clase. */
  const CLASE={'Alta velocidad':'av','Avant':'av','Intercity':'conv','Regional':'conv'};
  const mediana=m=>new Map([...m].map(([k,v])=>[k,med(v)]));
  function aprende(trenes){
    const out={};
    for(const c of ['av','conv']){
      const run=new Map(),anden=new Map(),mete=(m,k,v)=>{const a=m.get(k);if(a)a.push(v);else m.set(k,[v]);};
      const Ts=trenes.filter(t=>CLASE[t.fam]===c&&!t.sinLlegada);
      for(const t of Ts)for(let i=1;i<t.est.length;i++){mete(run,t.est[i-1]+'>'+t.est[i],t.lle[i]-t.sal[i-1]);if(i<t.est.length-1)mete(anden,t.est[i],t.sal[i]-t.lle[i]);}
      const R=mediana(run),A=mediana(anden),obs=new Map(),visto=new Set();
      for(const t of Ts)for(let i=1;i<t.est.length-1;i++){const [a,s,b]=t.est.slice(i-1,i+2),k=a+'>'+s+'>'+b;if(visto.has(k))continue;visto.add(k);
        const dir=R.get(a+'>'+b);if(dir===undefined)continue;const p=R.get(a+'>'+s)+R.get(s+'>'+b)-dir;if(p>-1&&p<20)mete(obs,s,Math.max(0,p));}
      const P=mediana(obs);
      out[c]={run:R,anden:A,frenar:P,frenarTipo:med([...P.values()]),andenTipo:med([...A.values()]),estaciones:P.size};
    }
    return out;
  }
  /* Lo que cuesta cada parada, medido estación a estación: trenes del mismo servicio que hacen a → s → b parando en s, frente a los que
     hacen a → b sin parar. Cada estación es la mediana de sus comparaciones; anden es la parada y frenar, lo que se pierde alrededor. */
  function comparaciones(trenes){
    const out=[];
    for(const fam of ['Alta velocidad','Avant','Intercity','Regional']){
      const run=new Map(),anden=new Map(),por=new Map(),visto=new Set(),mete=(m,k,v)=>{const a=m.get(k);if(a)a.push(v);else m.set(k,[v]);},Ts=trenes.filter(t=>t.fam===fam&&!t.sinLlegada);
      for(const t of Ts)for(let i=1;i<t.est.length;i++){mete(run,t.est[i-1]+'>'+t.est[i],t.lle[i]-t.sal[i-1]);if(i<t.est.length-1)mete(anden,t.est[i],t.sal[i]-t.lle[i]);}
      for(const t of Ts)for(let i=1;i<t.est.length-1;i++){const [a,s,b]=t.est.slice(i-1,i+2),k=a+'>'+s+'>'+b;if(visto.has(k))continue;visto.add(k);const dir=run.get(a+'>'+b);if(!dir)continue;
        const p=med(run.get(a+'>'+s))+med(run.get(s+'>'+b))-med(dir);if(p>-1&&p<20)mete(por,s,{a,b,frenar:Math.max(0,p),pasan:dir.length,paran:Math.min(run.get(a+'>'+s).length,run.get(s+'>'+b).length)});}
      const est=[...por].map(([s,v])=>({s,n:v.length,frenar:med(v.map(x=>x.frenar)),anden:med(anden.get(s)),ej:[...v].sort((x,y)=>y.pasan*y.paran-x.pasan*x.paran)[0]})).map(x=>({...x,total:x.frenar+x.anden})).sort((x,y)=>x.total-y.total);
      out.push({fam,est,total:med(est.map(x=>x.total)),frenar:med(est.map(x=>x.frenar)),anden:med(est.map(x=>x.anden))});}
    return out;
  }
  const costeDe=(M,s,andenHoy)=>({frenar:M.frenar.get(s)??M.frenarTipo,medido:M.frenar.has(s),anden:andenHoy??M.anden.get(s)??M.andenTipo});

  /* Estaciones donde el tren podría parar entre medias: aquellas en las que para otro tren de su clase que va por el mismo camino. */
  function candidatas(T,trenes,base){
    const {t,i,j}=base,ruta=t.est.slice(i,j+1),pos=new Map(ruta.map((e,k)=>[e,k])),E=T.estaciones,c=CLASE[t.fam],en=new Map();
    for(const x of trenes){if(CLASE[x.fam]!==c)continue;
      let a=-1;const pend=[];
      for(const e of x.est){const k=pos.get(e);
        if(k!==undefined){if(a>=0&&k>a)for(const s of pend){const v=en.get(s);if(!v||k-a<v[1]-v[0])en.set(s,[a,k]);}pend.length=0;a=k;}
        else if(a>=0)pend.push(e);}
    }
    const out=[];
    for(const [s,[a,b]] of en){if(E[s][1]===null||pos.has(s))continue;let mejor=null;
      for(let k=a;k<b;k++){const A=E[ruta[k]],B=E[ruta[k+1]];if(A[1]===null||B[1]===null)continue;const p=metros(A,E[s]),q=metros(E[s],B),recta=metros(A,B)||1;
        if(!mejor||p+q-recta<mejor.extra)mejor={k,f:p/(p+q||1),extra:p+q-recta,recta};}
      if(mejor&&mejor.extra<=.35*mejor.recta)out.push({s,tramo:mejor.k,f:mejor.f});}
    return out.sort((a,b)=>a.tramo-b.tramo||a.f-b.f);
  }
  /* Todas las paradas posibles de un tren, con la hora a la que pasaría por cada una si no parase en ninguna («paso», en minutos). */
  function plan(T,trenes,M,base){
    const {t,i,j}=base,m=M[CLASE[t.fam]],hoy=[];
    for(let k=i+1;k<j;k++)hoy.push({s:t.est[k],hoy:true,...costeDe(m,t.est[k],t.sinLlegada?null:t.sal[k]-t.lle[k]),k:k-i});
    const total=t.lle[j]-t.sal[i],coste=hoy.reduce((a,p)=>a+p.frenar+p.anden,0),limpio=Math.max(1,total-coste);
    // Paso de las paradas de hoy: la hora real menos lo perdido antes de llegar.
    let antes=0;const pasos=[0];for(const p of hoy){p.paso=Math.max(pasos.at(-1),(t.sinLlegada?t.sal[i+p.k]-p.anden:t.lle[i+p.k])-t.sal[i]-antes-p.frenar/2);antes+=p.frenar+p.anden;pasos.push(p.paso);}
    pasos.push(limpio);
    const nuevas=candidatas(T,trenes,base).map(c=>({s:c.s,hoy:false,...costeDe(m,c.s,null),paso:pasos[c.tramo]+(pasos[c.tramo+1]-pasos[c.tramo])*c.f}));
    return {total,limpio,paradas:[...hoy,...nuevas].sort((a,b)=>a.paso-b.paso)};
  }
  /* Recorrido con las paradas activas: tramos en marcha y paradas, en minutos desde la salida. */
  function recorrido(limpio,activas){
    let extra=0;const paradas=[...activas].sort((a,b)=>a.paso-b.paso).map(p=>{const llega=p.paso+extra+p.frenar/2,sale=llega+p.anden;extra+=p.frenar+p.anden;return {s:p.s,ini:llega-p.frenar/2,llega,sale,fin:sale+p.frenar/2,coste:p.frenar+p.anden};});
    return {total:limpio+extra,extra,paradas};
  }

  /* ── La carrera ──
     p = paradas del tren de verdad [estación, km, llegada, salida]. Entre dos paradas va a la velocidad media de ese tramo: el horario no
     dice más. El otro tren no para nunca y va siempre a v km/h. t = minutos desde la salida. */
  function posicion(p,t){
    const n=p.length-1,m=p[0][3]+t;if(t<=0)return {km:0,kmh:0,parada:0};
    for(let i=1;i<=n;i++){const a=p[i-1],b=p[i],d=b[2]-a[3];
      if(m<b[2])return {km:a[1]+(b[1]-a[1])*(m-a[3])/d,kmh:60*(b[1]-a[1])/d,parada:null};
      if(m<b[3]||i===n)return {km:b[1],kmh:0,parada:i};}
  }
  /* Tu tren con el mismo formato que el de verdad: siempre a v km/h y, si para, en las mismas estaciones y los mismos minutos. */
  function tuTren(p,v,para){
    const out=[[p[0][0],0,0,0]],n=p.length-1;let t=0;
    for(let i=1;i<=n;i++){t+=60*(p[i][1]-p[i-1][1])/v;const quieto=para&&i<n?p[i][3]-p[i][2]:0;if(para||i===n)out.push([p[i][0],p[i][1],t,t+quieto]);t+=quieto;}
    return out;
  }
  /* Minutos desde la salida en los que un tren llega a un km. */
  function llegaA(p,km){
    for(let i=1;i<p.length;i++)if(km<=p[i][1]+1e-9){const a=p[i-1],b=p[i],d=b[1]-a[1];return a[3]-p[0][3]+(d?(b[2]-a[3])*(km-a[1])/d:0);}
    return p.at(-1)[2]-p[0][3];
  }
  /* Quién va delante cambia donde se cruzan las dos curvas de km recorridos. Se mira tramo a tramo: en cada uno las dos son rectas.
     q es el otro tren (como p) o los km/h de uno que no para. */
  function adelantamientos(p,q){
    const K=p.at(-1)[1],v=typeof q==='number'?q:0,Q=v?[[0,0,0,0],[0,K,60*K/v,60*K/v]]:q,t0=p[0][3],q0=Q[0][3],fin=Math.min(p.at(-1)[2]-t0,Q.at(-1)[2]-q0);
    const T=[...new Set([0,...p.flatMap(x=>[x[2]-t0,x[3]-t0]),...Q.flatMap(x=>[x[2]-q0,x[3]-q0]),fin])].filter(t=>t>=0&&t<=fin).sort((a,b)=>a-b),dif=t=>posicion(p,t).km-posicion(Q,t).km,out=[];
    let lado=0;
    for(let i=1;i<T.length;i++){const a=dif(T[i-1]),b=dif(T[i]),s=Math.abs(b)<1e-6?0:Math.sign(b);if(!s)continue;
      if(lado&&s!==lado){const t=T[i-1]+(T[i]-T[i-1])*a/(a-b),u=Math.min(t+1e-6,fin),quieto=posicion(p,u).parada??(v?null:posicion(Q,u).parada);out.push({t,km:posicion(Q,t).km,quien:s>0?'real':'tuyo',parada:quieto});}
      lado=s;}
    return out;
  }
  /* ── El mismo viaje en otros medios ── Antelación en minutos: la de la CNMC (INF/DTSP/269/25). El avión y el autobús son estimaciones:
     vuelo = 40 min de despegue, subida, bajada y rodaje + la distancia a 780 km/h; autobús = coche + 8 % y 15 min de paradas. */
  const ANTELA={Madrid:35,Barcelona:30,resto:25,avion:60,bus:15};
  function medios(r,recta,coche,vuela){
    const ant=r.fam==='Regional'?0:/^Madrid/.test(r.n)?ANTELA.Madrid:/^Barcelona/.test(r.n)?ANTELA.Barcelona:ANTELA.resto,out=[{k:'tren',t:'Tren',min:r.min,ant,km:r.km}];
    if(coche&&coche[0]!==null)out.push({k:'coche',t:'Coche',min:coche[1],ant:0,km:coche[0],est:true},{k:'bus',t:'Autobús',min:Math.round(coche[1]*1.08+15),ant:ANTELA.bus,km:coche[0],est:true});
    if(vuela)out.push({k:'avion',t:'Avión',min:Math.round(40+recta/13),ant:ANTELA.avion,km:recta,est:true});
    return out;
  }

  /* ── Hora punta ── */
  function porHora(viajes){const n=new Array(24).fill(0);for(const v of viajes)n[Math.floor(v.sale/60)%24]++;return n;}
  /* Punta: horas con al menos 1,25 veces la media de su ventana de servicio; valle: 0,75 veces o menos. La ventana va de la primera a la última hora con tren. */
  function franjas(n,{punta=1.25,valle=.75}={}){
    const a=n.findIndex(x=>x>0),b=n.length-1-[...n].reverse().findIndex(x=>x>0);if(a<0)return null;
    const horas=b-a+1,total=n.reduce((x,y)=>x+y,0),media=total/horas;
    return {a,b,horas,total,media,tipo:n.map((x,h)=>h<a||h>b?null:x>=punta*media?'punta':x<=valle*media?'valle':'llano'),coef:Math.max(...n)/media};
  }
  const huecos=v=>v.slice(1).map((x,i)=>({desde:v[i].sale,hasta:x.sale,min:x.sale-v[i].sale}));
  /* Carga de cada hora: su parte de los viajeros entre su parte de los trenes. 1 = como la media del día; 2 = el doble de viajeros por tren. */
  function carga(viajeros,trenes){
    const s=a=>a.reduce((x,y)=>x+y,0),V=s(viajeros),N=s(trenes);
    return viajeros.map((v,h)=>trenes[h]&&V?(v/V)/(trenes[h]/N):null);
  }
  /* Cambia k trenes de hora, de uno en uno: de la hora con menos viajeros por tren (que se queda al menos con uno) a la de más. */
  function mueve(viajeros,trenes,k){
    const n=[...trenes];let hechos=0;
    const peor=m=>Math.max(...m.map((x,h)=>x?viajeros[h]/x:0));
    for(;hechos<k;hechos++){let de=-1,a=-1;n.forEach((x,h)=>{if(!x)return;const q=viajeros[h]/x;if(a<0||q>viajeros[a]/n[a])a=h;if(x>1&&(de<0||q<viajeros[de]/n[de]))de=h;});
      if(de<0||de===a)break;const p=peor(n);n[de]--;n[a]++;if(peor(n)>=p){n[de]++;n[a]--;break;}}
    return {n,hechos};
  }

  /* ── ¿Compensa parar? ── Viajeros que se van por alargar el viaje: P·λ·VT·Δt·(1 − cuota), con λ y VT de la CNMC. Quien sube o baja a
     mitad de camino hace, de media, medio trayecto: para igualar los ingresos hacen falta dos por cada uno que se va. */
  function compensa({min,abordo,cuota,mod}){const van=abordo*mod.lambda*mod.valor_tiempo/60*min*(1-cuota/100);return {van,faltan:2*van,horas:min*abordo/60};}
  /* Viajeros por tren en los cuatro últimos trimestres de la CNMC: viajeros-km ÷ tren-km. */
  function porTren(tri){const u=tri.slice(-4),s=k=>u.reduce((a,x)=>a+x[k],0);return {viajeros:1000*s(2)/s(4),plazas:1000*s(3)/s(4),ocupacion:100*s(2)/s(3),desde:u[0][0],hasta:u.at(-1)[0]};}

  /* ── Ida y vuelta en el día ── */
  function jornada(ida,vuelta,{desde=360,hasta=1440}={}){
    const i=ida.filter(v=>v.sale>=desde).sort((a,b)=>a.llega-b.llega||b.sale-a.sale)[0],v=vuelta.filter(x=>x.llega<=hasta).sort((a,b)=>b.sale-a.sale||a.llega-b.llega)[0];
    return i&&v?{ida:i,vuelta:v,util:v.sale-i.llega}:null;
  }

  /* ── Demanda: coste generalizado de la CNMC (INF/DTSP/269/25) ──
     CG = precio + tiempo × valor del tiempo. Cuota nueva = s·e^(−λΔCG) ÷ (s·e^(−λΔCG) + 1 − s): logit incremental sobre la cuota de partida,
     con el total de viajes de la ruta constante. */
  const cuotaNueva=(s,dCG,lambda)=>{const u=s*Math.exp(-lambda*dCG);return u/(u+1-s);};
  /* Espera entre trenes con H horas de servicio: H·60 ÷ frecuencias (la definición de la CNMC). */
  const espera=(frec,horas)=>horas*60/frec;
  function escenario(c,mod,{precio,minutos,frecuencias,vt=mod.valor_tiempo}){
    const s=c.cuota/100,dt=minutos-c.minutos+espera(frecuencias,mod.horas_utiles)-espera(c.frecuencias,mod.horas_utiles),dCG=precio-c.precio+dt*vt/60;
    const q=cuotaNueva(s,dCG,mod.lambda),viajeros=c.viajeros*q/s,ocupacion=c.ocupacion*(viajeros/c.viajeros)*(c.frecuencias/frecuencias);
    return {cuota:100*q,viajeros,ingresos:viajeros*precio,ocupacion,dCG};
  }
  /* Trenes que pide cada mes en un corredor. tri = trimestres de la CNMC [t, viajeros, viajeros-km M, plazas-km M, tren-km miles]; ine =
     viajeros de cada mes en toda España, que reparten el trimestre entre sus meses. v = viajes completos al día en cada sentido. */
  function porMeses(tri,ine,km,anio){
    const V=new Map(ine),clave=i=>`${anio}-${String(i+1).padStart(2,'0')}`,dias=i=>new Date(anio,i+1,0).getDate();
    return Array.from({length:12},(_,i)=>{const q=Math.floor(i/3),x=tri.find(t=>t[0]===`${anio}T${q+1}`),ms=[0,1,2].map(j=>q*3+j),parte=V.get(clave(i))/ms.reduce((a,m)=>a+V.get(clave(m)),0),dq=ms.reduce((a,m)=>a+dias(m),0);
      const v=x[2]*1e6*parte/km/dias(i)/2,reales=x[4]*1000/km/dq/2,plazas=1000*x[3]/x[4];return {i,dias:dias(i),v,reales,plazas,ocup:100*v/(reales*plazas)};});
  }
  /* Índice estacional: media de cada mes ÷ media mensual de su año (100 = mes medio), con los años completos elegidos. */
  function estacional(meses,anios){
    const por=new Map();for(const [m,v] of meses){const [a,k]=m.split('-').map(Number);if(anios.includes(a)){if(!por.has(a))por.set(a,[]);por.get(a)[k-1]=v;}}
    const comp=[...por].filter(([,v])=>v.length===12&&v.every(Number.isFinite));if(!comp.length)return null;
    const idx=Array.from({length:12},(_,k)=>comp.reduce((s,[,v])=>s+100*v[k]/(v.reduce((a,b)=>a+b)/12),0)/comp.length);
    return {idx,anios:comp.map(c=>c[0]),ultimo:Math.max(...comp.map(c=>c[0])),total:comp.sort((a,b)=>b[0]-a[0])[0][1].reduce((a,b)=>a+b)};
  }
  g.AN_MODELO={med,metros,abrir,circula,directos,destinos,CLASE,aprende,comparaciones,candidatas,plan,recorrido,posicion,tuTren,llegaA,adelantamientos,medios,ANTELA,porHora,franjas,huecos,carga,mueve,compensa,porTren,jornada,cuotaNueva,espera,escenario,porMeses,estacional};
})(typeof window==='undefined'?globalThis:window);
