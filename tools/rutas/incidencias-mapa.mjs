#!/usr/bin/env node
/* tools/rutas/incidencias-mapa.mjs: capa del mapa y del directo de la página «Incidencias» (AV/LD/MD de Renfe)
   ─────────────────────────────────────────────────
     node tools/rutas/incidencias-mapa.mjs           escribe visor-ferroviario/capas/retrasos/mapa.json
     node tools/rutas/incidencias-mapa.mjs --check   falla si no está al día con sus entradas

   Entradas: rutas.json, rutas-actividad.json (trazado inferido sobre la red IGN), horarios.json (número, días y horas de cada
   tren), demografia.json (contorno de las provincias) y tools/rutas/autobus.json (tramos con servicio por carretera).
   Salida determinista. La regenera rutas-semanal.yml con los horarios nuevos.
   · trenes: por número de tren (las cinco primeras cifras del trip_id del GTFS-RT, que sí es estable: el resto cambia cada
     día), sus variantes con ruta, días, paradas y horas. Con eso la página sabe qué tren es cada viaje del tiempo real;
   · tramos: la red dividida en trozos que comparten exactamente las mismas rutas, para no repetir geometría. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const V=path.join(ROOT,'visor-ferroviario','capas'),OUT=path.join(V,'retrasos','mapa.json');
const DIAS=28;                      // días de horario que lleva la capa; se regenera cada semana
const TOL=.0008,TOL_PROV=.012;      // simplificación en grados: ≈ 80 m en la vía y ≈ 1,2 km en los contornos
const FUERA=new Set(['Las Palmas','Santa Cruz de Tenerife','Palmas, Las','Ceuta','Melilla']);

const addDays=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
/* Líneas como enteros con diferencias: [x0,y0,dx,dy,…] en diezmilésimas de grado. */
export const cifrar=(pts,k=1e4)=>{const out=[];let x=0,y=0;for(const p of pts){const a=Math.round(p[0]*k),b=Math.round(p[1]*k);if(out.length&&a===x&&b===y)continue;out.push(a-x,b-y);x=a;y=b;}return out;};
export function simplificar(pts,tol){
  if(pts.length<3)return pts;
  const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const pila=[[0,pts.length-1]];
  while(pila.length){const [a,b]=pila.pop(),[x1,y1]=pts[a],[x2,y2]=pts[b],dx=x2-x1,dy=y2-y1,L=dx*dx+dy*dy;let max=0,m=-1;
    for(let i=a+1;i<b;i++){const [x,y]=pts[i],t=L?Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/L)):0,d=Math.hypot(x-x1-t*dx,y-y1-t*dy);if(d>max){max=d;m=i;}}
    if(max>tol){keep[m]=1;pila.push([a,m],[m,b]);}}
  return pts.filter((_,i)=>keep[i]);
}
const nudo=p=>p[0].toFixed(4)+','+p[1].toFixed(4);
/* Une los ejes de un mismo grupo en cadenas largas: por los nudos con dos extremos se sigue; en los demás se corta. */
export function encadenar(lineas){
  const en=new Map(),usadas=new Set(),out=[];
  lineas.forEach((l,i)=>{for(const p of [l[0],l.at(-1)]){const k=nudo(p);(en.get(k)||en.set(k,[]).get(k)).push(i);}});
  const seguir=pts=>{for(;;){const c=en.get(nudo(pts.at(-1)))||[];if(c.length!==2)return pts;const j=c.find(i=>!usadas.has(i));if(j===undefined)return pts;
    usadas.add(j);const l=lineas[j],r=nudo(l[0])===nudo(pts.at(-1))?l:[...l].reverse();pts.push(...r.slice(1));}};
  lineas.forEach((l,i)=>{if(usadas.has(i))return;usadas.add(i);const ida=seguir([...l]);out.push(seguir(ida.reverse()));});
  return out;
}
const km=(a,b)=>{const k=Math.cos((a[1]+b[1])/2*Math.PI/180);return 111.2*Math.hypot((a[0]-b[0])*k,a[1]-b[1]);};
/* Camino más corto por la red (red(líneas)) entre dos puntos: los nudos más próximos a cada estación. */
export function red(lineas){
  const G=new Map(),P=new Map();
  for(const l of lineas)for(let i=1;i<l.length;i++){const a=nudo(l[i-1]),b=nudo(l[i]),d=km(l[i-1],l[i]);P.set(a,l[i-1]);P.set(b,l[i]);
    (G.get(a)||G.set(a,[]).get(a)).push([b,d]);(G.get(b)||G.set(b,[]).get(b)).push([a,d]);}
  return {G,P};
}
export function camino({G,P},desde,hasta){
  const cerca=q=>{let m=null,d=Infinity;for(const [k,p] of P){const x=km(p,q);if(x<d){d=x;m=k;}}return m;};
  const A=cerca(desde),B=cerca(hasta),D=new Map([[A,0]]),prev=new Map(),hecho=new Set(),cola=[[0,A]];
  const subir=()=>{let i=cola.length-1;while(i){const p=(i-1)>>1;if(cola[p][0]<=cola[i][0])break;[cola[p],cola[i]]=[cola[i],cola[p]];i=p;}};
  const sacar=()=>{const r=cola[0],u=cola.pop();if(cola.length){cola[0]=u;let i=0;for(;;){let m=i;for(const c of [2*i+1,2*i+2])if(c<cola.length&&cola[c][0]<cola[m][0])m=c;if(m===i)break;[cola[m],cola[i]]=[cola[i],cola[m]];i=m;}}return r;};
  while(cola.length){const [d,k]=sacar();if(hecho.has(k))continue;hecho.add(k);if(k===B)break;
    for(const [n,w] of G.get(k)){const x=d+w;if(x<(D.get(n)??Infinity)){D.set(n,x);prev.set(n,k);cola.push([x,n]);subir();}}}
  if(!hecho.has(B))return null;
  const out=[];for(let k=B;k;k=prev.get(k))out.push(P.get(k));return out.reverse();
}

export function construir({rutas,actividad,horarios,provincias,autobus}){
  const E=rutas.estaciones,R=rutas.rutas.filter(r=>r.src==='renfe'),porId=new Map(R.map(r=>[r.id,r]));
  const T=actividad.traces.routes,G=actividad.traces.geometries;
  const codigo=new Map(E.map((e,i)=>[e.k,i]));

  /* ── trenes por número ── */
  const base=horarios.meta.start,dias=Array.from({length:DIAS},(_,i)=>addDays(base,i));
  const mascara=horarios.days.map(s=>{const b=Buffer.from(s,'base64');let m=0;for(let i=0;i<DIAS;i++)if(b[i>>3]>>(i&7)&1)m+=2**i;return m;});
  const paradas=[],posPar=new Map(),horas=[],posHor=new Map(),trenes={},sinRuta=new Set(),secuencia=new Map();
  const ids=R.map(r=>r.id).sort(),posRuta=new Map(ids.map((id,i)=>[id,i]));
  const unico=(lista,pos,x)=>{const k=JSON.stringify(x);if(!pos.has(k)){pos.set(k,lista.length);lista.push(x);}return pos.get(k);};
  const deTren=new Map();for(const r of R)for(const n of r.num||[])deTren.set(n+'|'+E[r.o].k+'|'+E[r.d].k,r.id);
  for(const [patron,viajes] of Object.entries(horarios.trips)){
    if(!patron.startsWith('renfe-national:'))continue;
    const cod=horarios.calls[patron].map(c=>c[0].split(':')[1]);
    for(const [dep,h,d,num] of viajes){
      const id=deTren.get(num+'|'+cod[0]+'|'+cod.at(-1));
      if(!id){sinRuta.add(num);continue;}
      const r=posRuta.get(id);if((secuencia.get(r)?.length||0)<cod.length)secuencia.set(r,cod);
      if(!mascara[d])continue;
      (trenes[num]??=[]).push([r,mascara[d],dep,unico(paradas,posPar,cod.map(k=>codigo.get(k))),unico(horas,posHor,horarios.patterns[h])]);
    }
  }
  // Mismo tren y mismo horario en varios calendarios: una sola fila con los días juntos.
  for(const num of Object.keys(trenes)){const m=new Map();for(const [r,d,...x] of trenes[num]){const k=r+'|'+x;const y=m.get(k);if(y){let s=0;for(let i=0;i<DIAS;i++)if(Math.floor(y[1]/2**i)%2||Math.floor(d/2**i)%2)s+=2**i;y[1]=s;}else m.set(k,[r,d,...x]);}trenes[num]=[...m.values()].sort((a,b)=>a[2]-b[2]||a[0]-b[0]||a[1]-b[1]);}

  /* ── trazado: los ejes que comparten las mismas rutas se unen en un tramo ── */
  const deEje=new Map();
  ids.forEach((id,i)=>{for(const e of T[id]||[])if(e.startsWith('ign:')&&G[e])(deEje.get(e)||deEje.set(e,[]).get(e)).push(i);});
  const grupos=new Map();
  for(const [e,rs] of deEje){const k=rs.join(',');(grupos.get(k)||grupos.set(k,{rs,l:[]}).get(k)).l.push(G[e]);}
  const tramos=[],deRuta=ids.map(()=>[]),aprox=[];
  const meter=(rs,pts)=>{const c=cifrar(simplificar(pts,TOL));if(c.length<4)return;const n=tramos.length;tramos.push(c);rs.forEach(r=>deRuta[r].push(n));};
  for(const {rs,l} of [...grupos.values()].sort((a,b)=>a.rs[0]-b.rs[0]||a.rs.length-b.rs.length||(a.rs+''<b.rs+''?-1:1)))for(const c of encadenar(l))meter(rs,c);
  // Sin trazado en la red IGN: rectas entre paradas, marcadas como aproximadas.
  ids.forEach((id,i)=>{if(deRuta[i].length)return;const cod=secuencia.get(i)||[E[porId.get(id).o].k,E[porId.get(id).d].k],pts=cod.map(k=>E[codigo.get(k)]?.c).filter(Boolean);if(pts.length>1){meter([i],pts);aprox.push(i);}});

  /* ── servicio por carretera ── */
  const todas=red([...deEje.keys()].map(e=>G[e]));
  const bus=autobus.tramos.map(b=>{
    const re=new RegExp(b.estaciones),[a,z]=b.extremos.map(k=>{const i=codigo.get(k);if(i===undefined)throw new Error('autobus.json · '+b.id+': estación '+k+' desconocida');return i;});
    const vale=k=>re.test(k)||b.extremos.includes(k);
    const linea=camino(todas,E[a].c,E[z].c)||[E[a].c,...E.filter(e=>re.test(e.k)).map(e=>e.c),E[z].c];
    const {estaciones,extremos,...x}=b;
    return {...x,rutas:ids.map((id,i)=>i).filter(i=>{const s=(secuencia.get(i)||(porId.get(ids[i]).est||[]).map(j=>E[j].k)).filter(vale);return s.length>1&&s.some(k=>re.test(k));}),linea:cifrar(simplificar(linea,TOL))};
  });

  /* ── estaciones usadas y contornos ── */
  const usa=new Set(paradas.flat());for(const r of R){usa.add(r.o);usa.add(r.d);}
  const orden=[...usa].sort((a,b)=>a-b),nueva=new Map(orden.map((x,i)=>[x,i]));
  const peso=new Map();for(const v of Object.values(trenes))for(const t of v)for(const s of paradas[t[3]])peso.set(s,(peso.get(s)||0)+1);
  const prov=[],provN=[];for(const f of provincias.features){if(FUERA.has(f.properties.name))continue;
    for(const poly of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){const s=simplificar(poly[0],TOL_PROV);if(s.length>5){prov.push(cifrar(s,1e3));provN.push(f.properties.name.split('/').pop());}}}
  return {version:1,generado_con:'tools/rutas/incidencias-mapa.mjs',referencia:rutas.referencia.semana,desde:base,dias:DIAS,
    fuente:'Renfe Operadora (GTFS, CC BY 4.0), IGN (red ferroviaria) e INE (provincias)',
    estaciones:orden.map(i=>[E[i].n,Math.round(E[i].c[0]*1e4)/1e4,Math.round(E[i].c[1]*1e4)/1e4,peso.get(i)||0]),
    rutas:ids.map((id,i)=>{const r=porId.get(id);return {id,o:nueva.get(r.o),d:nueva.get(r.d),sem:r.sem,dur:r.dur,km:r.via?.km??null,t:deRuta[i],...(aprox.includes(i)?{aprox:1}:{})};}),
    tramos,paradas:paradas.map(p=>p.map(i=>nueva.get(i))),horas,trenes,autobus:bus,provincias:prov,provincias_n:provN,sin_ruta:[...sinRuta].sort()};
}

function leer(){
  const j=(...p)=>JSON.parse(fs.readFileSync(path.join(...p),'utf8'));
  return construir({rutas:j(V,'rutas.json'),actividad:j(V,'rutas-actividad.json'),horarios:j(V,'horarios.json'),provincias:j(V,'demografia.json').provinces,autobus:j(ROOT,'tools','rutas','autobus.json')});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const D=leer(),txt=JSON.stringify(D)+'\n';
  if(process.argv.includes('--check')){
    if((fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8').replace(/\r\n/g,'\n'):'')!==txt){console.error('✖ visor-ferroviario/capas/retrasos/mapa.json no está al día: node tools/rutas/incidencias-mapa.mjs');process.exit(1);}
    console.log('✓ capa del mapa de incidencias al día');
  }else{
    fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,txt);
    console.log('Escrito visor-ferroviario/capas/retrasos/mapa.json ·',D.rutas.length,'rutas ·',D.tramos.length,'tramos ·',Object.keys(D.trenes).length,'números de tren ·',D.sin_ruta.length,'sin ruta ·',D.rutas.filter(r=>r.aprox).length,'con trazado aproximado ·',Math.round(txt.length/1024),'KB');
    for(const b of D.autobus)console.log('  autobús ·',b.nombre,'·',b.rutas.length,'rutas ·',b.linea.length/2,'puntos');
  }
}
