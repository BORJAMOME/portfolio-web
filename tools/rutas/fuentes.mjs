/* Descarga condicional y última copia válida. Sin dependencias: Node, ZIP/CSV del visor y caché V8.
   Un lote solo se sustituye después de validar sus entradas; un fallo al escribir revierte el lote. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {serialize,deserialize} from 'node:v8';
import {csv,readGtfs} from './gtfs.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const parser=()=>sha(fs.readFileSync(new URL('./gtfs.mjs',import.meta.url)));
const readJson=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return {};}};

export function atomicFiles(entries){
  const tag='.tmp-'+process.pid+'-'+randomUUID(),staged=[],done=[];
  try{
    for(const [file,value] of entries){
      const bytes=Buffer.isBuffer(value)?value:Buffer.from(value);
      if(fs.existsSync(file)&&fs.readFileSync(file).equals(bytes))continue;
      fs.mkdirSync(path.dirname(file),{recursive:true});
      const temporary=file+tag,previous=fs.existsSync(file)?fs.readFileSync(file):null;
      fs.writeFileSync(temporary,bytes);staged.push({file,temporary,previous});
    }
    for(const entry of staged){fs.renameSync(entry.temporary,entry.file);done.push(entry);}
  }catch(error){
    for(const {file,previous} of done.reverse()){
      if(previous===null)fs.unlinkSync(file);else fs.writeFileSync(file,previous);
    }
    throw error;
  }finally{
    for(const {temporary} of staged)if(fs.existsSync(temporary))fs.unlinkSync(temporary);
  }
  return staged.length;
}

export function validateGtfs(g){
  for(const name of ['agency','stops','routes','trips'])if(!g[name]?.length)throw new Error('GTFS sin '+name);
  const t=g.stop_times;
  if(!t?.trip_id?.length)throw new Error('GTFS sin stop_times');
  if(!g.calendar.length&&!g.calendar_dates.length)throw new Error('GTFS sin calendario');
  const stops=new Set(g.stops.map(s=>s.stop_id)),trips=new Set(g.trips.map(t=>t.trip_id)),routes=new Set(g.routes.map(r=>r.route_id));
  if(g.trips.some(t=>!routes.has(t.route_id)))throw new Error('GTFS con rutas inexistentes');
  for(let i=0;i<t.trip_id.length;i++){
    if(!trips.has(t.trip_id[i])||!stops.has(t.stop_id[i]))throw new Error('GTFS con referencias de parada o tren inexistentes');
    for(const k of ['arrival_time','departure_time'])if(t[k][i]&&!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(t[k][i]))throw new Error('Hora GTFS inválida');
  }
  return g;
}
/* Coordenadas y horas posibles: trenes de España y sus enlaces con Portugal y Francia, y hasta un día después de la salida.
   Un GTFS bien formado pero falso o corrupto no sustituye a la copia anterior (Q-08). Solo se mira al aceptar una descarga
   que tiene esa copia de respaldo: en las tareas que no la tienen (retrasos.mjs), un dato suelto no debe costar el día.
   Los nodos genéricos y las zonas de embarque (location_type 3 y 4) pueden ir sin coordenadas. */
function plausible(g){
  const dentro=(v,min,max)=>String(v??'').trim()!==''&&+v>=min&&+v<=max;
  const vacia=s=>['3','4'].includes(String(s.location_type??'').trim())&&!String(s.stop_lat??'').trim()&&!String(s.stop_lon??'').trim();
  const fuera=g.stops.find(s=>!vacia(s)&&(!dentro(s.stop_lat,27,52)||!dentro(s.stop_lon,-19,10)));
  if(fuera)throw new Error('GTFS con coordenadas imposibles: parada '+fuera.stop_id);
  for(const k of ['arrival_time','departure_time'])for(const h of g.stop_times[k])if(parseInt(h,10)>=48)throw new Error('Hora GTFS imposible: '+h);
}

export function cachedGtfs(file){
  const bytes=fs.readFileSync(file),hash=sha(bytes),format=parser(),cache=file+'.parsed';
  try{
    const saved=deserialize(fs.readFileSync(cache));
    if(saved.sha256===hash&&saved.parser===format&&saved.data?.trips?.length&&saved.data?.stop_times?.trip_id?.length)return saved.data;
  }catch{/* Caché ausente, antigua o dañada: reconstruir desde los originales. */}
  const data=validateGtfs(readGtfs(bytes));
  atomicFiles([[cache,serialize({sha256:hash,parser:format,data})]]);
  return data;
}

function inspect(bytes,source){
  if(source.file.endsWith('.csv')){
    // El listado oficial de estaciones usa punto y coma y, en algunas ediciones, Latin-1.
    const text=bytes.toString('utf8').includes('\ufffd')?bytes.toString('latin1'):bytes.toString('utf8');
    const rows=csv(Buffer.from(text),text.split(/\r?\n/,1)[0].includes(';')?';':',');
    if(!rows.length||!['CODIGO','DESCRIPCION','LATITUD','LONGITUD'].every(k=>k in rows[0])||/^\s*</.test(text))throw new Error('CSV de estaciones vacío o inesperado');
    return null;
  }
  return validateGtfs(readGtfs(bytes));
}

export async function updateSources(sources,directory,{fetcher=fetch,now=()=>new Date().toISOString(),timeout=60000}={}){
  fs.mkdirSync(directory,{recursive:true});
  const metaFile=path.join(directory,'meta.json'),old=readJson(metaFile),next={...old},entries=[],status=[];
  for(const [id,source] of Object.entries(sources)){
    if(path.basename(source.file)!==source.file)throw new Error('Nombre de recurso inválido');
    const file=path.join(directory,source.file),previous=old[id]||{},stamp=now();
    const validOld=()=>{
      if(previous.url&&previous.url!==source.url)throw new Error('La copia anterior procede de otra URL');
      const bytes=fs.readFileSync(file);
      if(previous.sha256&&sha(bytes)!==previous.sha256)throw new Error('La huella de la copia anterior no coincide');
      if(source.file.endsWith('.csv'))inspect(bytes,source);else cachedGtfs(file);
      return bytes;
    };
    try{
      const headers={'user-agent':'borjamora.es visor ferroviario (portfolio)'};
      if(fs.existsSync(file)&&(!previous.url||previous.url===source.url)&&previous.etag)headers['if-none-match']=previous.etag;
      let response=await fetcher(source.url,{headers,signal:AbortSignal.timeout(timeout)});
      if(response.status===304){
        try{
          const bytes=validOld();
          next[id]={...previous,url:source.url,sha256:sha(bytes),checked:stamp,status:'unchanged',error:undefined};
          status.push({id,status:'unchanged'});continue;
        }catch{
          // Un 304 sin copia válida requiere una descarga completa.
          delete headers['if-none-match'];
          response=await fetcher(source.url,{headers,signal:AbortSignal.timeout(timeout)});
        }
      }
      if(!response.ok)throw new Error('HTTP '+response.status);
      if(/text\/html/i.test(response.headers.get('content-type')||''))throw new Error('HTML en lugar del recurso');
      const bytes=Buffer.from(await response.arrayBuffer());
      if(/^\s*(?:<!doctype|<html)/i.test(bytes.toString('utf8',0,150)))throw new Error('HTML en lugar del recurso');
      const hash=sha(bytes);
      if(fs.existsSync(file)&&hash===previous.sha256&&sha(fs.readFileSync(file))===hash){
        validOld();
      }else{
        const data=inspect(bytes,source);if(data)plausible(data);
        entries.push([file,bytes]);
        if(data)entries.push([file+'.parsed',serialize({sha256:hash,parser:parser(),data})]);
      }
      const changed=hash!==previous.sha256;
      next[id]={url:source.url,sha256:hash,etag:response.headers.get('etag')||null,
        downloaded:changed?stamp:(previous.downloaded||stamp),checked:stamp,status:changed?'updated':'unchanged'};
      status.push({id,status:next[id].status});
    }catch(error){
      let bytes;
      try{bytes=validOld();}catch{throw new Error(id+': '+error.message+'; no hay copia válida anterior');}
      next[id]={...previous,url:source.url,sha256:sha(bytes),checked:stamp,status:'fallback',error:error.message};
      status.push({id,status:'fallback',error:error.message});
    }
  }
  entries.push([metaFile,JSON.stringify(next,null,1)+'\n']);
  atomicFiles(entries);
  return {sources:next,status,changed:status.some(s=>s.status==='updated')};
}
