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

  /* ── Hora punta ── */
  function porHora(viajes){const n=new Array(24).fill(0);for(const v of viajes)n[Math.floor(v.sale/60)%24]++;return n;}
  /* Punta: horas con al menos 1,25 veces la media de su ventana de servicio; valle: 0,75 veces o menos. La ventana va de la primera a la última hora con tren. */
  function franjas(n,{punta=1.25,valle=.75}={}){
    const a=n.findIndex(x=>x>0),b=n.length-1-[...n].reverse().findIndex(x=>x>0);if(a<0)return null;
    const horas=b-a+1,total=n.reduce((x,y)=>x+y,0),media=total/horas;
    return {a,b,horas,total,media,tipo:n.map((x,h)=>h<a||h>b?null:x>=punta*media?'punta':x<=valle*media?'valle':'llano'),coef:Math.max(...n)/media};
  }
  const huecos=v=>v.slice(1).map((x,i)=>({desde:v[i].sale,hasta:x.sale,min:x.sale-v[i].sale}));
  /* Demanda supuesta: reparto por horas de un viajero de negocios (dos picos) y de uno de ocio (centro del día). No son datos observados. */
  const NEG=[0,0,0,0,0,2,8,13,12,7,4,3,3,4,5,6,8,10,9,6,3,1,0,0],OCIO=[0,0,0,0,0,1,2,4,7,10,11,10,8,7,8,9,9,7,5,3,2,1,0,0];
  function demandaHoras(f,viajeros,negocio){
    const s=a=>a.reduce((x,y)=>x+y,0),peso=NEG.map((x,h)=>f.tipo[h]===null?0:negocio*x/s(NEG)+(1-negocio)*OCIO[h]/s(OCIO)),t=s(peso)||1;
    return peso.map(p=>viajeros*p/t);
  }
  const reparto=(n,plazas,dem)=>{let fuera=0,vacias=0;const horas=n.map((x,h)=>{const c=x*plazas,sube=Math.min(c,dem[h]);fuera+=dem[h]-sube;vacias+=c-sube;return {plazas:c,demanda:dem[h],sube};});return {horas,fuera,vacias};};
  /* Mueve k trenes, de uno en uno, de la hora con más plazas vacías a la hora con más viajeros sin plaza. */
  function mueve(n,plazas,dem,k){
    const m=[...n];let hechos=0;
    for(;hechos<k;hechos++){let de=-1,a=-1;m.forEach((x,h)=>{const s=x*plazas-dem[h];if(x&&(de<0||s>m[de]*plazas-dem[de]))de=h;if(dem[h]>0&&(a<0||s<m[a]*plazas-dem[a]))a=h;});
      if(de<0||a<0||de===a)break;const antes=reparto(m,plazas,dem).fuera;m[de]--;m[a]++;if(reparto(m,plazas,dem).fuera>=antes-.5){m[de]++;m[a]--;break;}}
    return {n:m,hechos};
  }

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
  /* Tren o coche: el dinero del coche se reparte entre quienes van dentro; el tiempo lo pone cada uno. Solo compara los dos modos. */
  function trenCoche(c,mod,{vt,ocupantes,precio=c.tren[0],minutos=0}){
    const k=vt/mod.valor_tiempo,tren=[precio,c.tren[1]*k+minutos*vt/60],coche=[c.coche[0]*mod.ocupacion_coche/ocupantes,c.coche[1]*k];
    const a=Math.exp(-mod.lambda*(tren[0]+tren[1])),b=Math.exp(-mod.lambda*(coche[0]+coche[1]));
    return {tren,coche,cuota:100*a/(a+b)};
  }
  /* Índice estacional: media de cada mes ÷ media mensual de su año (100 = mes medio), con los años completos elegidos. */
  function estacional(meses,anios){
    const por=new Map();for(const [m,v] of meses){const [a,k]=m.split('-').map(Number);if(anios.includes(a)){if(!por.has(a))por.set(a,[]);por.get(a)[k-1]=v;}}
    const comp=[...por].filter(([,v])=>v.length===12&&v.every(Number.isFinite));if(!comp.length)return null;
    const idx=Array.from({length:12},(_,k)=>comp.reduce((s,[,v])=>s+100*v[k]/(v.reduce((a,b)=>a+b)/12),0)/comp.length);
    return {idx,anios:comp.map(c=>c[0]),ultimo:Math.max(...comp.map(c=>c[0])),total:comp.sort((a,b)=>b[0]-a[0])[0][1].reduce((a,b)=>a+b)};
  }
  g.AN_MODELO={med,metros,abrir,circula,directos,destinos,CLASE,aprende,candidatas,plan,recorrido,porHora,franjas,huecos,demandaHoras,reparto,mueve,jornada,cuotaNueva,espera,escenario,trenCoche,estacional};
})(typeof window==='undefined'?globalThis:window);
