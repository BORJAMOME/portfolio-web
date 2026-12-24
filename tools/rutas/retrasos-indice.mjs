#!/usr/bin/env node
/* tools/rutas/retrasos-indice.mjs: índice de trenes de la página «Incidencias» del Manual de ferrocarriles (AV/LD/MD de Renfe)
   ─────────────────────────────────────────────────
     node tools/rutas/retrasos-indice.mjs           escribe visor-ferroviario/capas/retrasos/indice.json
     node tools/rutas/retrasos-indice.mjs --check   falla si el índice no está al día con los meses y rutas.json

   Entrada: visor-ferroviario/capas/retrasos/AAAA-MM.json (tools/rutas/retrasos.mjs, un vector por ruta y día) y
   visor-ferroviario/capas/rutas.json (servicio, corredor, régimen y estaciones de cada ruta).
   Misma regla que retrasos.mjs · agregar: una ruta de AV/LD/MD solo suma los días en los que el feed LD es válido.
   Los días no válidos quedan en `dias` (para la cobertura), sin vectores. Salida determinista (sin fecha de generación). */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const V=path.join(ROOT,'visor-ferroviario','capas'),DIR=path.join(V,'retrasos'),OUT=path.join(DIR,'indice.json');
export const CAMPOS=['prog','vistos','canc','contra','ret5','ret15','sup','doc'];
const MAX_DIAS=400;
const FAM={av:'Alta velocidad','ld-md':'Larga y media distancia'};
const REG={'osp-age':'Obligación de servicio público (Estado)','osp-ccaa':'Obligación de servicio público (comunidad)','comercial':'Comercial','comercial-plazas-osp':'Comercial con plazas OSP'};
const AMB={nacional:'Nacional','internacional-fr':'Internacional (Francia)','internacional-pt':'Internacional (Portugal)'};
const EJE={norte:'Norte',sur:'Sur',noreste:'Noreste',levante:'Levante',extremadura:'Extremadura',mediterraneo:'Mediterráneo',noroeste:'Noroeste',cantabrico:'Cantábrico'};
const title=(s)=>s.split(/[\s-]+/).map((w)=>w[0].toUpperCase()+w.slice(1)).join(' ');
const nombre=(s)=>s.toLowerCase().replace(/(^|[\s\-/(«])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase());

// extra: nombres por código del listado de estaciones de Renfe, para las que no salen en ningún horario de la semana.
export function construir(meses,rutas,extra={}){
  const R=new Map(rutas.rutas.filter((r)=>r.src==='renfe').map((r)=>[r.id,r])),E=rutas.estaciones;
  const dias={},series={},usadas=new Map();
  const lista=meses.flatMap((M)=>Object.keys(M.dias).map((d)=>[d,M.dias[d]])).sort((a,b)=>a[0]<b[0]?-1:1).slice(-MAX_DIAS);
  for(const [d,D] of lista){
    const v=D.validez&&D.validez.ld||{};dias[d]={n:v.n||0,valido:!!v.valido};
    if(!v.valido)continue;
    const filas=[];
    for(const [id,vec] of Object.entries(D.rutas)){
      if(!id.startsWith('renfe|'))continue;
      if(!usadas.has(id))usadas.set(id,usadas.size);
      filas.push([usadas.get(id),...vec]);
    }
    series[d]=filas.sort((a,b)=>a[0]-b[0]);
  }
  // diccionario de rutas en orden estable (por id) y reindexado de las series
  const ids=[...usadas.keys()].sort(),pos=new Map(ids.map((id,i)=>[id,i])),viejo=[...usadas.keys()];
  for(const d of Object.keys(series))series[d]=series[d].map((f)=>[pos.get(viejo[f[0]]),...f.slice(1)]).sort((a,b)=>a[0]-b[0]);
  // Las rutas fuera del horario semanal solo traen códigos: nombre y territorio de sus extremos salen de las demás rutas.
  const cod=new Map();for(const r of R.values()){const p=r.id.split('|');cod.set(p[2],E[r.o]);cod.set(p[3],E[r.d]);}
  const lr=ids.map((id)=>{
    const r=R.get(id),p=id.split('|'),u=(a)=>[...new Set(a.filter(Boolean))].sort((x,y)=>x.localeCompare(y,'es'));
    if(!r){const x=[cod.get(p[2]),cod.get(p[3])],n=(e,c)=>e?nombre(e.n):c,t=x.filter(Boolean);return {id,servicio:p[1],familia:'',regimen:'',ambito:'',origen:n(x[0]||extra[p[2]],p[2]),destino:n(x[1]||extra[p[3]],p[3]),corredores:[],provincias:u(t.map((e)=>e.pr)),comunidades:u(t.map((e)=>e.ca)),fuera:true};}
    const est=(r.est||[]).map((i)=>E[i]).filter(Boolean);
    return {id,servicio:p[1],familia:FAM[r.tx&&r.tx.fam]||'',regimen:REG[r.tx&&r.tx.reg]||'',ambito:AMB[r.tx&&r.tx.amb]||'',
      origen:E[r.o]?nombre(E[r.o].n):p[2],destino:E[r.d]?nombre(E[r.d].n):p[3],
      corredores:u(((r.tx&&r.tx.ejes)||[]).map((e)=>EJE[e]||title(e))),provincias:u(est.map((e)=>e.pr)),comunidades:u(est.map((e)=>e.ca))};
  });
  const valid=Object.keys(series);
  return {version:1,campos:CAMPOS,
    fuente:{label:'Renfe · GTFS-RT trip_updates (AV/LD/MD)',licence:'CC BY 4.0 · Origen de los datos: Renfe Operadora',url:'https://gtfsrt.renfe.com/trip_updates_LD.json',catalogo:'https://data.renfe.com/dataset'},
    seguimiento:{desde:lista.length?lista[0][0]:null,hasta:lista.length?lista.at(-1)[0]:null,validos:valid.length},
    dias,rutas:lr,series};
}

function leer(){
  const meses=fs.existsSync(DIR)?fs.readdirSync(DIR).filter((f)=>/^\d{4}-\d\d\.json$/.test(f)).sort().map((f)=>JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'))):[];
  const extra={},est=path.join(V,'..','..','estaciones','renfe.js');
  if(fs.existsSync(est))for(const m of fs.readFileSync(est,'utf8').matchAll(/"(\d{5})","([^"]+)","/g))extra[m[1]]??={n:m[2]};
  return construir(meses,JSON.parse(fs.readFileSync(path.join(V,'rutas.json'),'utf8')),extra);
}
// Una fila de la serie por línea: legible en los diffs y compacto.
export function serializar(I){
  const {series,...rest}=I,head=JSON.stringify(rest);
  const s=Object.keys(series).map((d)=>JSON.stringify(d)+':['+series[d].map((f)=>JSON.stringify(f)).join(',')+']').join(',\n');
  return head.slice(0,-1)+',"series":{\n'+s+'\n}}\n';
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const txt=serializar(leer());
  if(process.argv.includes('--check')){
    const cur=fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8').replace(/\r\n/g,'\n'):'';
    if(cur!==txt){console.error('✖ visor-ferroviario/capas/retrasos/indice.json no está al día: node tools/rutas/retrasos-indice.mjs');process.exit(1);}
    console.log('✓ índice de retrasos al día');
  }else{
    fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(OUT,txt);
    const I=JSON.parse(txt);console.log('Escrito visor-ferroviario/capas/retrasos/indice.json ·',I.rutas.length,'rutas ·',Object.keys(I.dias).length,'días ·',I.seguimiento.validos,'válidos ·',Math.round(txt.length/1024),'KB');
  }
}
