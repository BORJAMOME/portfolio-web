#!/usr/bin/env node
/* Índice de avisos para la página «Incidencias» del Manual de ferrocarriles: un solo archivo con cada aviso ya enriquecido
   (tipo, causa, servicio, núcleo, líneas, territorio) y la cobertura de cada día.

     node tools/avisos/indice.mjs            escribe visor-ferroviario/capas/avisos/indice.json
     node tools/avisos/indice.mjs --check    falla si el índice no está al día con los archivos mensuales y la referencia

   Se regenera en retrasos-rt.yml después de cada cierre diario y en rutas-semanal.yml tras la referencia territorial.
   Formato compacto: `cols` nombra las columnas de `filas`; las columnas de varios valores (servicio, núcleos, líneas, estaciones,
   municipios, provincias, comunidades) guardan índices de `dic[col]`. Determinista: sin fecha de generación, para que el archivo
   solo cambie cuando cambian los datos. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {enriquecer} from './enriquecer.mjs';
import {TIPOS,OTROS,CAUSAS} from './tipos.mjs';
import {FUENTE} from './avisos.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const DIR=path.join(ROOT,'visor-ferroviario','capas','avisos');
export const OUT=path.join(DIR,'indice.json');
export const MULTI=['servicio','nucleos','lineas','estaciones','municipios','provincias','comunidades'];
export const COLS=['id','publicado','desde','hasta','fin','tramos','capturas','precision','tipo','causa','ambito',...MULTI,'texto','versiones'];

export function construirIndice(meses,ref){
  const avisos={},dias={};
  for(const k of Object.keys(meses).sort()){Object.assign(dias,meses[k].dias);
    // Un mismo id solo debería estar en un mes (el de su primera captura); si aparece en dos, manda el que tiene la última captura.
    for(const [id,a] of Object.entries(meses[k].avisos))if(!avisos[id]||a.tramos.at(-1)[1]>avisos[id].tramos.at(-1)[1])avisos[id]=a;}
  const dic=Object.fromEntries(MULTI.map(c=>[c,[]])),pos=Object.fromEntries(MULTI.map(c=>[c,new Map()]));
  const ix=(c,v)=>{let i=pos[c].get(v);if(i===undefined){i=dic[c].length;dic[c].push(v);pos[c].set(v,i);}return i;};
  const filas=Object.values(avisos).sort((a,b)=>a.tramos[0][0].localeCompare(b.tramos[0][0])||a.id.localeCompare(b.id)).map(a=>{
    const e=enriquecer(a,ref),fila={id:a.id,publicado:a.inicio,desde:a.tramos[0][0],hasta:a.tramos.at(-1)[1],fin:a.fin_hasta,tramos:a.tramos,
      capturas:a.capturas,precision:a.precision,tipo:e.tipo,causa:e.causa,ambito:e.ambito,texto:a.textos.at(-1)?.texto||'',versiones:a.textos.length};
    for(const c of MULTI)fila[c]=e[c].map(v=>ix(c,v));
    return COLS.map(c=>fila[c]);});
  // Diccionarios ordenados alfabéticamente: se reindexan las filas para que el orden no dependa del orden de llegada.
  for(const c of MULTI){const orden=dic[c].map((v,i)=>[v,i]).sort((x,y)=>x[0].localeCompare(y[0],'es')),nuevo=new Map(orden.map(([,i],j)=>[i,j])),ci=COLS.indexOf(c);
    dic[c]=orden.map(([v])=>v);for(const f of filas)f[ci]=f[ci].map(i=>nuevo.get(i)).sort((x,y)=>x-y);}
  const lista=Object.keys(dias).sort();
  return {version:1,fuente:FUENTE,referencia:ref.fuente||null,
    tipos:Object.fromEntries([...TIPOS,OTROS].map(([k,l])=>[k,l])),causas:Object.fromEntries(CAUSAS.map(([k,l])=>[k,l])),
    seguimiento:{desde:lista[0]||null,hasta:lista.at(-1)||null},dias:Object.fromEntries(lista.map(d=>[d,dias[d]])),cols:COLS,dic,filas};
}

function leer(){
  const meses={};for(const f of fs.readdirSync(DIR).filter(f=>/^\d{4}-\d\d\.json$/.test(f)).sort())meses[f.slice(0,7)]=JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8'));
  return {meses,ref:JSON.parse(fs.readFileSync(path.join(DIR,'referencia.json'),'utf8'))};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const {meses,ref}=leer(),txt=JSON.stringify(construirIndice(meses,ref))+'\n';
  if(process.argv.includes('--check')){
    const ok=fs.existsSync(OUT)&&fs.readFileSync(OUT,'utf8')===txt;
    console.log(ok?'✓ índice de avisos al día':'✗ índice de avisos desactualizado: node tools/avisos/indice.mjs');process.exit(ok?0:1);
  }
  fs.writeFileSync(OUT,txt);
  const I=JSON.parse(txt);console.log('Escrito',path.relative(ROOT,OUT),'·',I.filas.length,'avisos ·',Object.keys(I.dias).length,'días ·',(txt.length/1024).toFixed(0),'KB');
}
