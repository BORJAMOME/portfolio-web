#!/usr/bin/env node
/* tools/visor/build-sin-tren.mjs: tramos sin trenes de viajeros en los que Renfe presta el servicio por carretera
   ─────────────────────────────────────────────────
     node tools/visor/build-sin-tren.mjs           escribe visor-ferroviario/capas/sin-tren.json
     node tools/visor/build-sin-tren.mjs --check   falla si no está al día con sus entradas

   Entrada mantenida a mano, con fuente y fecha de comprobación: tools/rutas/autobus.json (la misma que usa la página
   «Incidencias» del manual). Aquí se añade qué ejes del IGN cubre cada tramo, para marcarlos en el mapa y en la ficha:
   · camino más corto por la red entre los dos extremos;
   · más los ejes de la misma línea de Adif a menos de 150 m (vías paralelas y de estación);
   · menos los que usa algún tren que no está afectado (salidas de Zaragoza, Guadalajara, Antequera…), según las relaciones
     vigentes de servicios.json y los trenes de Cercanías, iryo y OUIGO de trafico-tramos.json.
   No cambia horarios ni borra vías: solo dice dónde no circulan ahora trenes de viajeros. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {huella} from '../rutas/huella-red.mjs';
import {red,camino} from '../rutas/incidencias-mapa.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..'),V=path.join(ROOT,'visor-ferroviario');
const OUT=path.join(V,'capas','sin-tren.json'),CERCA=150;
const nudo=p=>p[0].toFixed(4)+','+p[1].toFixed(4);
const metros=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])/2*Math.PI/180),a[1]-b[1])*111320;

/* Un recorrido está afectado si para en alguna estación del tramo cerrado: para llegar a ella o salir tiene que recorrerlo.
   Los extremos no bastan (por Zaragoza o Sagunt pasan otros trenes), y una sola parada sí: el directo Soria–Madrid solo
   tiene una y Renfe lo hace entero por carretera. Misma regla que roadCuts en ruta.js. */
export function afectada(codigos,b){const re=new RegExp(b.estaciones);return codigos.some(k=>re.test(k));}

export function construir({autobus,rail,servicios,trafico}){
  const vigentes=servicios.variants.filter(v=>v.tx?.vig==='vigente');
  const codigos=v=>v.calls.map(c=>String(c.s).split(':').at(-1));
  const otros=new Set();
  for(const v of vigentes)if(!autobus.tramos.some(b=>afectada(codigos(v),b)))for(const fid of v.edges||[])otros.add(fid);
  const col=['Cercanías','Alta velocidad','Avant'].map(n=>trafico.columnas.indexOf(n));
  if(col.includes(-1))throw new Error('trafico-tramos.json ha cambiado de columnas');
  for(const t of trafico.tramos)if(col.some(c=>t[c]>0))otros.add(t[0]);
  const coord=new Map();for(const [sid,st] of Object.entries(servicios.stations))if(sid.startsWith('renfe-national:'))coord.set(String(st.official_id),st.coordinates);
  const tramos=autobus.tramos.map(b=>{
    // Red candidata: los ejes de las relaciones afectadas; en toda la red el camino más corto podría irse por otra línea.
    const cand=new Set();for(const v of vigentes)if(afectada(codigos(v),b))for(const fid of v.edges||[])cand.add(fid);
    const [a,z]=b.extremos.map(k=>{const c=coord.get(k);if(!c)throw new Error('autobus.json · '+b.id+': estación '+k+' desconocida');return c;});
    const ruta=camino(red([...cand].map(f=>rail[f].geometry.coordinates)),a,z);
    if(!ruta)throw new Error('autobus.json · '+b.id+': sin camino por la red entre '+b.extremos.join(' y '));
    const en=new Set(ruta.map(nudo)),eje=[...cand].filter(f=>rail[f].geometry.coordinates.every(p=>en.has(nudo(p))));
    const lineas=new Set(eje.map(f=>rail[f].properties.line).filter(l=>l&&l!=='000')),fids=new Set(eje);
    // Rejilla de ≈ 1 km para buscar solo entre los puntos cercanos.
    const celda=p=>Math.floor(p[0]*100)+','+Math.floor(p[1]*100),G=new Map();for(const p of ruta){const k=celda(p);(G.get(k)||G.set(k,[]).get(k)).push(p);}
    const cerca=p=>{const x=Math.floor(p[0]*100),y=Math.floor(p[1]*100);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const q of G.get((x+i)+','+(y+j))||[])if(metros(p,q)<CERCA)return true;return false;};
    rail.forEach((f,i)=>{if(fids.has(i)||!lineas.has(f.properties.line))return;const c=f.geometry.coordinates;if(cerca(c[0])&&cerca(c.at(-1)))fids.add(i);});
    const lista=[...fids].filter(f=>!otros.has(f)).sort((x,y)=>x-y);
    if(!lista.length)throw new Error('autobus.json · '+b.id+': ningún eje');
    let ant=0;const saltos=lista.map(f=>{const d=f-ant;ant=f;return d;});
    return {...b,km_eje:Math.round(eje.filter(f=>!otros.has(f)).reduce((s,f)=>s+(rail[f].properties.length_m||0),0)/1000),tramos:saltos};
  });
  return {version:1,generado_con:'tools/visor/build-sin-tren.mjs',red:rail.length,network:huella(rail),
    nota:'Tramos sin trenes de viajeros en los que Renfe presta el servicio por carretera. Lista mantenida a mano en tools/rutas/autobus.json, con fuente y fecha de comprobación. «tramos» son índices de datos.json en saltos.',tramos};
}
function leer(){
  const j=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
  return construir({autobus:JSON.parse(fs.readFileSync(path.join(ROOT,'tools','rutas','autobus.json'),'utf8')),rail:j('datos.json').rail.features,servicios:j('capas/servicios.json'),trafico:j('capas/trafico-tramos.json')});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const D=leer(),txt=JSON.stringify(D)+'\n';
  if(process.argv.includes('--check')){
    if((fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8').replace(/\r\n/g,'\n'):'')!==txt){console.error('✖ visor-ferroviario/capas/sin-tren.json no está al día: node tools/visor/build-sin-tren.mjs');process.exit(1);}
    console.log('✓ tramos sin tren al día');
  }else{fs.writeFileSync(OUT,txt);console.log('Escrito visor-ferroviario/capas/sin-tren.json ·',Math.round(txt.length/1024),'KB');}
  for(const b of D.tramos)console.log('  ',b.nombre,'·',b.km_eje,'km ·',b.tramos.length,'ejes');
}
