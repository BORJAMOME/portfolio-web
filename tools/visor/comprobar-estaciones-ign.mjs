#!/usr/bin/env node
/* Compara, por código, la posición de las estaciones de Renfe (datos.json + capas/correcciones-estaciones.json) con las del IGN
   (api-features.idee.es, railwaystationnode). Falla si alguna queda a más de 200 m sin corregir ni figurar en `excepciones`.
   Descarga unos 3.000 puntos: se ejecuta a mano al actualizar datos.json; la prueba sin red es tools/visor/test-fiabilidad.mjs.
     node tools/visor/comprobar-estaciones-ign.mjs */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const V=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../visor-ferroviario'),J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
export const metros=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1])*111195;
const LIMITE=200,cod=s=>String(s??'').trim().padStart(5,'0'),ign=new Map();
for(let o=0,n=1000;n===1000;o+=1000){
  const r=await fetch('https://api-features.idee.es/collections/railwaystationnode/items?f=json&limit=1000&offset='+o,{signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw new Error('IGN '+r.status);
  const fs_=(await r.json()).features;n=fs_.length;
  for(const f of fs_)if(f.properties.stationcode){const k=cod(f.properties.stationcode);(ign.get(k)??ign.set(k,[]).get(k)).push([f.properties.nombre,f.geometry.coordinates.slice(0,2)]);}
}
const C=J('capas/correcciones-estaciones.json');let comparadas=0;const mal=[];
for(const f of J('datos.json').stations.features){
  const k=String(f.properties.CODIGO),L=ign.get(cod(k));if(!L)continue;comparadas++;
  const p=C.estaciones[k]?.coordenadas||f.geometry.coordinates,[m,x]=L.map(g=>[metros(p,g[1]),g]).sort((a,b)=>a[0]-b[0])[0];
  if(m>LIMITE&&!C.excepciones[k])mal.push([k,f.properties.DESCRIPCION,Math.round(m)+' m',x[0],x[1].map(v=>v.toFixed(5)).join(',')].join(' | '));
}
if(comparadas<1000)throw new Error('Solo '+comparadas+' estaciones comparadas: ¿ha cambiado el servicio del IGN?');
console.log(comparadas+' estaciones comparadas con el IGN; '+mal.length+' a más de '+LIMITE+' m sin justificar');
if(mal.length){console.error(mal.join('\n'));process.exit(1);}
