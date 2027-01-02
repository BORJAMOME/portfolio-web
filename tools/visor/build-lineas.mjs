#!/usr/bin/env node
/* tools/visor/build-lineas.mjs: por dónde va cada línea de Adif y qué tramos del mapa la forman
   ─────────────────────────────────────────────────
     node tools/visor/build-lineas.mjs           escribe visor-ferroviario/capas/lineas.json
     node tools/visor/build-lineas.mjs --check   falla si no está al día con sus entradas

   Entradas: line-catalog.geojson (tramos en servicio de Adif) y datos.json (red del IGN).
   · Orden: el de los códigos de sección de Adif, que recorre la línea de punta a punta aunque el punto kilométrico (PK) vuelva
     a empezar (02200 lo hace seis veces entre Madrid y Barcelona). Cada sección se orienta para enlazar con sus vecinas.
   · Si entre dos secciones hay más de SALTO metros, el trazado se corta: no se une con una recta.
   · PK: los de Adif. Se omiten donde la diferencia de PK no cuadra con la longitud del trazado.
   · Estaciones (`d`): las que Adif da como extremo de una sección, por código; las demás las busca la ficha junto al trazado.
   · Tramos del mapa: cada 50 m, el identificado con esa línea (line-identity.js, el mismo criterio que la ficha de tramo) a 35 m
     o menos; si no hay, todos los que siguen la vía a 20 m o menos y no son de otra línea. No se guardan sus atributos. */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {huella} from '../rutas/huella-red.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..'),V=path.join(ROOT,'visor-ferroviario'),OUT=path.join(V,'capas','lineas.json');
const req=createRequire(import.meta.url),{AtlasLineIdentity:I}=req(path.join(V,'line-identity.js')),{STEP,metres}=req(path.join(V,'linea.js'));
const SALTO=60,PROPIO=35,LIBRE=20,FINO=1.5,CELDA=.005;

// Distancia de un punto a un segmento, en metros.
function aSegmento(p,a,b){
  const k=Math.cos(p[1]*Math.PI/180),x=(p[0]-a[0])*k,y=p[1]-a[1],dx=(b[0]-a[0])*k,dy=b[1]-a[1],l=dx*dx+dy*dy,u=l?Math.max(0,Math.min(1,(x*dx+y*dy)/l)):0;
  return Math.hypot(x-u*dx,y-u*dy)*111320;
}
// Douglas-Peucker: quita los puntos que se apartan menos de FINO metros.
function simplificar(g){
  const queda=new Uint8Array(g.length),pila=[[0,g.length-1]];queda[0]=queda[g.length-1]=1;
  while(pila.length){const [a,b]=pila.pop();let m=FINO,k=-1;for(let i=a+1;i<b;i++){const d=aSegmento(g[i],g[a],g[b]);if(d>m){m=d;k=i;}}if(k>0){queda[k]=1;pila.push([a,k],[k,b]);}}
  return g.filter((p,i)=>queda[i]);
}
const redondo=p=>[Math.round(p[0]*1e5)/1e5,Math.round(p[1]*1e5)/1e5];
const largo=g=>g.slice(1).reduce((t,p,i)=>t+metres(g[i],p),0);

// Sentido de cada sección: el que menos metros deja entre una y la siguiente; con una sola, el de Adif.
function orientar(s){
  const cabo=(x,r,fin)=>r===fin?x.g[0]:x.g.at(-1);   // r: sección recorrida al revés
  let coste=[0,0];
  const via=[];
  for(let i=1;i<s.length;i++){
    const sig=[false,true].map(r=>{const o=[false,true].map((q,n)=>coste[n]+metres(cabo(s[i-1],q,true),cabo(s[i],r,false)));const n=o[0]<=o[1]?0:1;return [o[n],n];});
    via.push(sig.map(x=>x[1]));coste=sig.map(x=>x[0]);
  }
  let n=coste[0]<=coste[1]?0:1;const r=[n];for(let i=via.length-1;i>=0;i--)r.unshift(n=via[i][n]);
  return s.map((x,i)=>r[i]?{...x,g:[...x.g].reverse(),a:x.pk_end,b:x.pk_start}:{...x,a:x.pk_start,b:x.pk_end});
}

export function construir({catalogo,rail}){
  const otro=catalogo.features.find(f=>f.properties.status!=='En servicio');
  if(otro)throw new Error('line-catalog.geojson trae líneas que no están en servicio ('+otro.properties.status+'): la ficha de línea dice que todas lo están.');
  const identidad=I.build(catalogo),deLinea=rail.map(f=>identidad(f.geometry.coordinates)?.code||null);
  const rejilla=new Map();
  rail.forEach((f,i)=>{const g=f.geometry.coordinates;for(let j=1;j<g.length;j++){const a=g[j-1],b=g[j];
    for(let x=Math.floor(Math.min(a[0],b[0])/CELDA);x<=Math.floor(Math.max(a[0],b[0])/CELDA);x++)for(let y=Math.floor(Math.min(a[1],b[1])/CELDA);y<=Math.floor(Math.max(a[1],b[1])/CELDA);y++){
      const k=x+'|'+y;if(!rejilla.has(k))rejilla.set(k,[]);rejilla.get(k).push([a,b,i]);}}});
  // Tramos del mapa que siguen la vía en un punto: los de la línea y los que no se han podido identificar.
  function cercanos(p,d,code){
    const k=Math.cos(p[1]*Math.PI/180),n=Math.hypot(d[0]*k,d[1]),propios=new Map(),libres=new Map(),cx=Math.floor(p[0]/CELDA),cy=Math.floor(p[1]/CELDA);
    for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++)for(const [a,b,i] of rejilla.get(x+'|'+y)||[]){
      if(deLinea[i]&&deLinea[i]!==code)continue;
      const ex=(b[0]-a[0])*k,ey=b[1]-a[1],m=Math.hypot(ex,ey);if(!m||!n||Math.abs(d[0]*k*ex+d[1]*ey)<.9*m*n)continue;
      const z=aSegmento(p,a,b),en=deLinea[i]?propios:libres;if(z<=(deLinea[i]?PROPIO:LIBRE)&&z<(en.get(i)??Infinity))en.set(i,z);
    }
    return [propios,libres];
  }
  const porLinea=new Map();
  for(const f of catalogo.features){const k=I.lineKey(f.properties);if(!porLinea.has(k))porLinea.set(k,[]);porLinea.get(k).push({...f.properties,g:f.geometry.coordinates});}
  const lineas={};
  for(const code of [...porLinea.keys()].sort()){
    const s=orientar(porLinea.get(code).sort((a,b)=>a.section_id<b.section_id?-1:1)),partes=[],secciones=[],saltosPk=[];
    let parte=null,ultimo=null,total=0;
    s.forEach((x,i)=>{
      const g=simplificar(x.g).map(redondo);
      if(parte&&metres(ultimo,x.g[0])<=SALTO){const c=parte.at(-1);if(c[0]===g[0][0]&&c[1]===g[0][1])g.shift();}else{parte=[];partes.push(parte);}
      const antes=parte.length?largo([parte.at(-1),...g]):largo(g);parte.push(...g);ultimo=x.g.at(-1);
      const km=largo(x.g)/1000,d=Math.abs(x.a-x.b),vale=Math.abs(d-km)<=Math.max(.25,.15*Math.max(d,km))&&d>0;
      if(i&&Math.abs(x.a-s[i-1].b)>.15)saltosPk.push([Math.round(total),s[i-1].b,x.a]);
      total+=antes;secciones.push(vale?[Math.round(antes),x.a,x.b]:[Math.round(antes)]);
    });
    // Tramos del mapa cada STEP metros; con vía doble se sigue por la misma mientras valga, para no saltar de una a otra.
    const pasos=[];let d=0,meta=STEP/2;
    for(const p of partes)for(let i=1;i<p.length;i++){const m=metres(p[i-1],p[i]);while(meta<=d+m){const t=(meta-d)/m;pasos.push([[p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t],[p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]]]);meta+=STEP;}d+=m;}
    let previo=null;const abiertos=new Map(),tramos=[];
    pasos.forEach(([p,dir],u)=>{
      const [propios,libres]=cercanos(p,dir,code);let ids;
      if(propios.size){previo=propios.has(previo)?previo:[...propios].sort((a,b)=>a[1]-b[1]||a[0]-b[0])[0][0];ids=[previo];}else{previo=null;ids=[...libres.keys()];}
      for(const [i,t] of abiertos)if(!ids.includes(i)){tramos.push(t);abiertos.delete(i);}
      for(const i of ids)if(abiertos.has(i))abiertos.get(i)[1]++;else abiertos.set(i,[u,1,i]);
    });
    tramos.push(...abiertos.values());tramos.sort((a,b)=>a[0]-b[0]||a[2]-b[2]);
    let pu=0,pi=0;const e=tramos.flatMap(([u,n,i])=>{const o=[u-pu,n,i-pi];pu=u;pi=i;return o;});
    const xy=partes.map(g=>{let x=0,y=0;return g.flatMap(c=>{const X=Math.round(c[0]*1e5),Y=Math.round(c[1]*1e5),o=[X-x,Y-y];x=X;y=Y;return o;});});
    const cabos=[...new Set(s.flatMap(x=>[x.origin_code,x.destination_code]).filter(c=>/^[1-9]\d{3,4}$/.test(c)).map(c=>c.padStart(5,'0')))].sort();
    lineas[code]={n:s[0].line_name,x:s[0].axis,...(cabos.length&&{d:cabos}),...(saltosPk.length&&{p:saltosPk}),xy,s:secciones,e};
  }
  return {version:1,generado_con:'tools/visor/build-lineas.mjs',red:rail.length,network:huella(rail),fuente:{nombre:'Tramos en servicio de Adif',url:catalogo.provenance.source_url,fecha:catalogo.provenance.source_date},
    nota:'Trazado, puntos kilométricos y tramos del mapa de cada línea. `e` señala tramos de datos.json por su posición; sus atributos se leen del mapa.',lineas};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const j=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
  const D=construir({catalogo:j('line-catalog.geojson'),rail:j('datos.json').rail.features}),txt=JSON.stringify(D)+'\n';
  if(process.argv.includes('--check')){
    if((fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8').replace(/\r\n/g,'\n'):'')!==txt){console.error('✖ visor-ferroviario/capas/lineas.json no está al día: node tools/visor/build-lineas.mjs');process.exit(1);}
    console.log('✓ líneas al día');
  }else{fs.writeFileSync(OUT,txt);console.log('Escrito visor-ferroviario/capas/lineas.json ·',Object.keys(D.lineas).length,'líneas ·',Math.round(txt.length/1024),'KB');}
}
