#!/usr/bin/env node
/* Actualiza el buscador a partir de los mismos GTFS validados de Rutas. Se puede ejecutar por separado.
   node tools/visor/actualizar-horarios.mjs --download */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {atomicFiles,cachedGtfs,updateSources} from '../rutas/fuentes.mjs';
import {buildTimetable,fingerprint} from '../rutas/horarios.mjs';
import {SOURCES} from '../build-rutas.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export function timetableFiles(root=ROOT){
  const cache=path.join(root,'.cache/rutas'),dir=path.join(root,'visor-ferroviario/capas');
  const serviceBytes=fs.readFileSync(path.join(dir,'servicios.json')),old=JSON.parse(fs.readFileSync(path.join(dir,'horarios.json'),'utf8'));
  let meta={};try{meta=JSON.parse(fs.readFileSync(path.join(cache,'meta.json'),'utf8'));}catch{/* Entrada local sin metadatos de descarga. */}
  const ids={'renfe-national':'renfe','renfe-commuter':'cercanias'},inputs={services:fingerprint(serviceBytes),
    runner:fingerprint(fs.readFileSync(fileURLToPath(import.meta.url))),
    generator:fingerprint(fs.readFileSync(new URL('../rutas/horarios.mjs',import.meta.url))),
    reader:fingerprint(fs.readFileSync(new URL('../rutas/gtfs.mjs',import.meta.url)))};
  for(const [source,id] of Object.entries(ids))inputs[source]=fingerprint(fs.readFileSync(path.join(cache,SOURCES[id].file)));
  inputs.ouigo=fingerprint(JSON.stringify((old.ouigo||[]).map(([s,t,p,c,a])=>{
    const dates=[],bits=Buffer.from(old.days[c],'base64'),start=Date.parse(old.meta.start+'T00:00:00Z');
    for(let k=0;k<bits.length*8;k++)if(bits[k>>3]&(1<<(k&7)))dates.push(new Date(start+k*864e5).toISOString().slice(0,10));
    return [s,t,old.patterns[p],dates,a];
  })));
  const update={checked:Object.values(ids).map(id=>meta[id]?.checked).filter(Boolean).sort().at(-1)||null,
    sources:Object.fromEntries(Object.entries(ids).map(([source,id])=>[source,{...meta[id],title:SOURCES[id].label}])),
    fallback:Object.entries(ids).filter(([,id])=>meta[id]?.status==='fallback').map(([source])=>source)};
  if(old.meta.inputs&&JSON.stringify(old.meta.inputs)===JSON.stringify(inputs))return [[path.join(dir,'actualizacion-horarios.json'),JSON.stringify(update)+'\n']];
  const feeds=Object.fromEntries(Object.entries(ids).map(([source,id])=>[source,cachedGtfs(path.join(cache,SOURCES[id].file))]));
  const h=buildTimetable(JSON.parse(serviceBytes),feeds,old,Object.fromEntries(Object.entries(ids).map(([source,id])=>[source,
    {...meta[id],sha256:inputs[source],url:SOURCES[id].url}])));
  h.meta.inputs=inputs;
  return [[path.join(dir,'horarios.json'),JSON.stringify(h)+'\n'],[path.join(dir,'actualizacion-horarios.json'),JSON.stringify(update)+'\n']];
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  if(process.argv.includes('--download')){
    const wanted={renfe:SOURCES.renfe,cercanias:SOURCES.cercanias};
    const result=await updateSources(wanted,path.join(ROOT,'.cache/rutas'));
    for(const s of result.status)console.log(s.id+': '+s.status+(s.error?' ('+s.error+')':''));
  }
  const files=timetableFiles();atomicFiles(files);
  console.log('Horario del buscador validado; '+files.length+' recurso(s) comprobados.');
}
