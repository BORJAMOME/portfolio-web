#!/usr/bin/env node
/* Registro histórico de avisos de Renfe (GTFS-RT alerts, CC BY 4.0 · Origen de los datos: Renfe Operadora).

     node tools/avisos/avisos.mjs reproducir  pasa por anotar() las capturas que guarda Supabase cada 5 min (avisos-captura, pg_cron) desde la última
     node tools/avisos/avisos.mjs captura     una captura directa del feed (ya no la usa el job: el programador de GitHub la lanzaba 1-6 veces al día de 288)
     node tools/avisos/avisos.mjs cierre      vuelca los días terminados a visor-ferroviario/capas/avisos/AAAA-MM.json (a partir de las 07:00)
     node tools/avisos/avisos.mjs importar    una sola vez: incorpora el histórico semanal de visor-ferroviario/capas/incidencias.json

   El feed (https://gtfsrt.renfe.com/alerts.json) solo trae los avisos activos de Cercanías y Rodalies: sin histórico, sin fecha de fin,
   sin causa ni gravedad. Este registro lo reconstruye capturándolo cada 5 minutos:
   · un aviso = un id del feed; un cambio de texto no crea un aviso nuevo (se guarda como otra versión en `textos`);
   · `inicio`: el menor activePeriod.start que publica Renfe (puede ser anterior a la primera captura);
   · `tramos`: intervalos [primera, última captura] en los que se ha visto. Si desaparece y vuelve, o pasa más de 60 min sin
     capturas que lo confirmen, empieza un tramo nuevo: nunca se rellena un hueco suponiendo que siguió activo;
   · `fin_hasta`: primera captura válida en la que ya no estaba. El fin real está entre el final del último tramo y `fin_hasta`;
     null = seguía activo en la última captura;
   · `precision`: 'continua' (capturas cada 5 min) o 'semanal' (procede del histórico semanal anterior: tramos y fin muy imprecisos).
   Una captura no cuenta si el feed es antiguo (> 1 h), no se puede leer, o llega vacío cuando había ≥ 5 avisos abiertos
   (caída del feed, no el fin de todos los avisos). Un día es válido con ≥ 90 % de las 288 capturas esperadas y ningún hueco
   de más de 30 min; los días no válidos no deben contarse como «días sin avisos».

   Estado de trabajo (no versionado): .cache/rt/avisos-estado.json, conservado entre ejecuciones con actions/cache junto al de
   retrasos. Si la caché se pierde, se reconstruye con los avisos abiertos de los archivos mensuales. Salida versionada: un archivo
   por mes con la cobertura de cada día (`dias`) y los avisos vistos por primera vez ese mes (`avisos`). Se escribe solo al cerrar
   un día, a partir de las 07:00, para coincidir con el commit diario de retrasos. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const STATE_FILE=path.join(ROOT,'.cache','rt','avisos-estado.json');
const SUPA_URL=process.env.RT_SUPABASE_URL||'https://rvizmzjkxunkbqomsvcv.supabase.co',SUPA_KEY=process.env.RT_SUPABASE_KEY||'sb_publishable_rozvXk1dBTGMHmd1h7j6Zw_AW2mIWJv';
const OUTDIR=path.join(ROOT,'visor-ferroviario','capas','avisos');
const SEMANAL=path.join(ROOT,'visor-ferroviario','capas','incidencias.json');
export const FEED='https://gtfsrt.renfe.com/alerts.json';
const UA={'user-agent':'borjamora.es visor ferroviario (portfolio)',accept:'application/json'};
const TZ='Europe/Madrid',ESPERADAS=288,MIN_CAPTURAS=Math.ceil(ESPERADAS*.9),MAX_HUECO=30,MAX_EDAD_S=3600,CONTINUIDAD_MIN=60,CIERRE_DESDE=420,MAX_TEXTOS=20;
export const FUENTE={label:'Renfe · GTFS-RT alerts (avisos de Cercanías y Rodalies)',licence:'CC BY 4.0 · Origen de los datos: Renfe Operadora',
  url:FEED,catalogo:'https://data.renfe.com/dataset/incidencias-avisos',generado_con:'tools/avisos/avisos.mjs'};

/* ── fechas en hora peninsular ── */
const parts=ms=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  .formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
export const localDay=ms=>{const p=parts(ms);return p.year+'-'+p.month+'-'+p.day;};
export const localMin=ms=>{const p=parts(ms);return +p.hour*60+ +p.minute;};
export const iso=ms=>new Date(ms).toISOString().slice(0,16)+'Z';
const ms=s=>Date.parse(s);
const addDays=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const readJson=(f,def)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return def;}};
const writeJson=(f,o)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(o)+'\n');};
const union=(a,b)=>[...new Set([...(a||[]),...(b||[])])].sort();

/* ── lectura del feed: un registro por id (Renfe a veces repite el id con otra traducción o más entidades) ── */
export function leerFeed(json,ts){
  const stamp=Number(json?.header?.timestamp);
  if(!Number.isFinite(stamp)||!Array.isArray(json?.entity))return {ok:false,motivo:'respuesta no válida'};
  const edad=ts/1000-stamp;
  if(edad>MAX_EDAD_S||edad<-300)return {ok:false,motivo:'feed con fecha '+new Date(stamp*1000).toISOString()};
  const tr=v=>((v?.translation||[]).find(t=>t.language==='es')||v?.translation?.[0])?.text?.trim()||'';
  const avisos=new Map();
  for(const e of json.entity){const a=e?.alert;if(!a||typeof e.id!=='string'||!e.id)continue;
    const x=avisos.get(e.id)||{id:e.id,textos:[],lineas:[],estaciones:[],starts:[],ends:[]};
    const t=tr(a.descriptionText)||tr(a.headerText);if(t&&!x.textos.includes(t))x.textos.push(t);
    for(const ie of a.informedEntity||[]){if(ie.routeId)x.lineas.push(String(ie.routeId));if(ie.stopId)x.estaciones.push(String(ie.stopId));}
    for(const p of a.activePeriod||[]){if(Number(p.start))x.starts.push(Number(p.start));if(Number(p.end))x.ends.push(Number(p.end));}
    avisos.set(e.id,x);}
  return {ok:true,fuente:iso(stamp*1000),avisos:[...avisos.values()].map(x=>({id:x.id,texto:x.textos.join('\n\n'),lineas:union(x.lineas),estaciones:union(x.estaciones),
    inicio:x.starts.length?iso(Math.min(...x.starts)*1000):null,fin_prevista:x.ends.length?iso(Math.max(...x.ends)*1000):null}))};
}

export const estadoVacio=()=>({version:1,ultima:null,capturas:{},avisos:{}});

/* ── una captura: actualiza el estado en memoria ──
   previos: avisos ya guardados en los archivos mensuales (por id), para no duplicar un aviso si la caché se ha perdido. */
export function anotar(estado,lectura,ts,previos={}){
  if(!lectura.ok)return {ok:false,motivo:lectura.motivo};
  const abiertos=Object.values(estado.avisos).filter(r=>!r.fin_hasta).length;
  if(!lectura.avisos.length&&abiertos>=5)return {ok:false,motivo:'feed vacío con '+abiertos+' avisos abiertos'};
  const ahora=iso(ts),dia=localDay(ts),presentes=new Set();
  (estado.capturas[dia]??=[]).push(localMin(ts));
  let nuevos=0;
  for(const a of lectura.avisos){presentes.add(a.id);
    let r=estado.avisos[a.id];
    if(!r&&previos[a.id])r=estado.avisos[a.id]=structuredClone(previos[a.id]);
    if(!r){r=estado.avisos[a.id]={id:a.id,inicio:a.inicio,fin_prevista:a.fin_prevista,tramos:[],fin_hasta:null,capturas:0,precision:'continua',textos:[],lineas:[],estaciones:[]};nuevos++;}
    const ult=r.tramos.at(-1);
    // Se alarga el último tramo solo si no había desaparecido y la captura anterior que lo vio es reciente.
    if(ult&&!r.fin_hasta&&ts-ms(ult[1])<=CONTINUIDAD_MIN*60e3)ult[1]=ahora;else r.tramos.push([ahora,ahora]);
    r.fin_hasta=null;r.capturas++;
    if(a.inicio&&(!r.inicio||a.inicio<r.inicio))r.inicio=a.inicio;
    if(a.fin_prevista)r.fin_prevista=a.fin_prevista;
    if(a.texto&&r.textos.at(-1)?.texto!==a.texto){r.textos.push({desde:ahora,texto:a.texto});if(r.textos.length>MAX_TEXTOS)r.textos.splice(1,1);}
    r.lineas=union(r.lineas,a.lineas);r.estaciones=union(r.estaciones,a.estaciones);
  }
  let terminados=0;
  for(const r of Object.values(estado.avisos))if(!presentes.has(r.id)&&!r.fin_hasta){r.fin_hasta=ahora;terminados++;}
  estado.ultima=ahora;
  return {ok:true,activos:presentes.size,nuevos,terminados};
}

/* ── reproducción de las capturas guardadas en Supabase (supabase/avisos.sql, función avisos-captura) ──
   capturas: filas de rt_av_capturas {ts, feed_ts, ok, motivo, hash}; cuerpos: {hash: cuerpo reducido}. Se pasan por leerFeed y anotar
   en orden, igual que lo hacía una captura directa; las que no son válidas se anotan como tales. estado.reproducido = ts de la última. */
export function reproducirCapturas(estado,capturas,cuerpos,previos={}){
  let n=0,validas=0;
  for(const c of [...capturas].sort((a,b)=>ms(a.ts)-ms(b.ts))){
    const ts=ms(c.ts);let lectura;
    if(!c.ok||!cuerpos[c.hash])lectura={ok:false,motivo:c.motivo||'sin cuerpo guardado'};
    else lectura=leerFeed({header:{timestamp:String(Math.floor(ms(c.feed_ts)/1000))},entity:cuerpos[c.hash].entity},ts);
    if(anotar(estado,lectura,ts,previos).ok)validas++;
    estado.reproducido=c.ts;n++;}
  return {capturas:n,validas};
}
// Inicio de un día peninsular en ms (para retomar tras una caché perdida sin duplicar días ya archivados).
export function inicioDeDia(day){const [y,m,d]=day.split('-').map(Number);let t=Date.UTC(y,m-1,d)-2*3600e3;while(localDay(t)<day)t+=60e3;return t;}

/* ── validez de un día de capturas ── */
export function validez(caps){
  const m=[...new Set(caps||[])].sort((a,b)=>a-b);
  if(!m.length)return {n:0,valido:false};
  let hueco=m[0];for(let i=1;i<m.length;i++)hueco=Math.max(hueco,m[i]-m[i-1]);hueco=Math.max(hueco,1440-m.at(-1));
  return {n:m.length,hueco,valido:m.length>=MIN_CAPTURAS&&hueco<=MAX_HUECO};
}

const mesVacio=mes=>({version:1,mes,fuente:FUENTE,dias:{},avisos:{}});
const ordenar=o=>Object.fromEntries(Object.entries(o).sort(([a],[b])=>a.localeCompare(b)));

/* ── cierre: días anteriores a hoy → archivos mensuales ──
   meses: {AAAA-MM: contenido}; devuelve los meses tocados. Solo hace algo si hay algún día terminado: así los archivos versionados
   cambian como mucho una vez al día. Los avisos terminados hace más de 2 días salen del estado (ya están guardados). */
export function cerrar(estado,meses,ts){
  const hoy=localDay(ts),dias=Object.keys(estado.capturas).filter(d=>d<hoy).sort();
  if(!dias.length||localMin(ts)<CIERRE_DESDE)return [];
  const tocados=new Set(),mes=k=>{tocados.add(k);return meses[k]??=mesVacio(k);};
  for(const d of dias){const M=mes(d.slice(0,7));M.dias[d]=validez(estado.capturas[d]);M.dias=ordenar(M.dias);delete estado.capturas[d];}
  for(const r of Object.values(estado.avisos)){if(!r.tramos.length)continue;const M=mes(r.tramos[0][0].slice(0,7));M.avisos[r.id]=structuredClone(r);M.avisos=ordenar(M.avisos);}
  const limite=addDays(hoy,-2);
  for(const [id,r] of Object.entries(estado.avisos))if(r.fin_hasta&&localDay(ms(r.fin_hasta))<limite)delete estado.avisos[id];
  return [...tocados].sort();
}

/* ── histórico semanal anterior (capas/incidencias.json, consultas del 20-11-2026 en adelante) ── */
export function importarSemanal(data){
  if(data?.schema!==1||!Array.isArray(data.records)||!Array.isArray(data.snapshots))throw new Error('Histórico semanal no válido');
  const snaps=[...data.snapshots].sort((a,b)=>a.collectedAt.localeCompare(b.collectedAt)).map(s=>({at:iso(ms(s.collectedAt)),dia:s.date,ids:new Set(s.ids)}));
  const meses={},mes=k=>meses[k]??=mesVacio(k);
  for(const s of snaps)mes(s.dia.slice(0,7)).dias[s.dia]={n:1,valido:false,semanal:true};
  for(const rec of data.records){
    const tramos=[];let fin=null,dentro=false;
    for(const s of snaps){if(s.ids.has(rec.id)){if(dentro)tramos.at(-1)[1]=s.at;else{tramos.push([s.at,s.at]);dentro=true;}fin=null;}
      else if(dentro){fin=s.at;dentro=false;}}
    if(!tramos.length)continue;
    const starts=(rec.activePeriod||[]).map(p=>Number(p.start)).filter(Boolean),ends=(rec.activePeriod||[]).map(p=>Number(p.end)).filter(Boolean);
    const M=mes(tramos[0][0].slice(0,7));
    M.avisos[rec.id]={id:rec.id,inicio:starts.length?iso(Math.min(...starts)*1000):null,fin_prevista:ends.length?iso(Math.max(...ends)*1000):null,
      tramos,fin_hasta:fin,capturas:tramos.reduce((n,[a,b])=>n+snaps.filter(s=>s.at>=a&&s.at<=b).length,0),precision:'semanal',
      textos:[{desde:tramos[0][0],texto:rec.text}],lineas:union(rec.routes),estaciones:union(rec.stops)};
  }
  for(const M of Object.values(meses)){M.dias=ordenar(M.dias);M.avisos=ordenar(M.avisos);}
  return meses;
}

/* ── E/S ── */
const archivoMes=k=>path.join(OUTDIR,k+'.json');
function leerMeses(n=3){
  const fs_=fs.existsSync(OUTDIR)?fs.readdirSync(OUTDIR).filter(f=>/^\d{4}-\d\d\.json$/.test(f)).sort().slice(-n):[];
  return Object.fromEntries(fs_.map(f=>[f.slice(0,7),readJson(path.join(OUTDIR,f))]));
}
async function captura(){
  const ts=Date.now(),existe=fs.existsSync(STATE_FILE),estado=existe?readJson(STATE_FILE,estadoVacio()):estadoVacio();
  const previos={};for(const M of Object.values(leerMeses()))Object.assign(previos,M.avisos);
  // Caché perdida: se retoman los avisos que seguían abiertos en el último cierre, para poder registrar su fin.
  if(!existe)for(const r of Object.values(previos))if(!r.fin_hasta)estado.avisos[r.id]=structuredClone(r);
  let lectura;
  try{const r=await fetch(FEED,{headers:UA,signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error('HTTP '+r.status);lectura=leerFeed(await r.json(),ts);}
  catch(e){lectura={ok:false,motivo:e.message};}
  const res=anotar(estado,lectura,ts,previos);
  writeJson(STATE_FILE,estado);
  console.log(iso(ts),'avisos',JSON.stringify(res));
}
async function supa(tabla,query){
  const out=[];
  for(let desde=0;;desde+=1000){
    const r=await fetch(SUPA_URL+'/rest/v1/'+tabla+'?'+query,{headers:{apikey:SUPA_KEY,Authorization:'Bearer '+SUPA_KEY,Range:desde+'-'+(desde+999),'Range-Unit':'items'},signal:AbortSignal.timeout(60000)});
    if(!r.ok)throw new Error('Supabase '+tabla+': HTTP '+r.status+' '+await r.text());
    const a=await r.json();out.push(...a);if(a.length<1000)return out;
  }
}
async function reproducir(){
  const existe=fs.existsSync(STATE_FILE),estado=existe?readJson(STATE_FILE,estadoVacio()):estadoVacio();
  const meses=leerMeses(),previos={};for(const M of Object.values(meses))Object.assign(previos,M.avisos);
  if(!existe)for(const r of Object.values(previos))if(!r.fin_hasta)estado.avisos[r.id]=structuredClone(r);
  let desde=estado.reproducido;
  if(!desde){
    // Sin marca (primera vez o caché perdida): desde el día siguiente al último archivado, para no contar dos veces un día cerrado.
    const archivados=Object.values(meses).flatMap(M=>Object.keys(M.dias)).sort(),inicio=archivados.length?addDays(archivados.at(-1),1):null;
    desde=inicio?new Date(inicioDeDia(inicio)).toISOString():'1970-01-01T00:00:00Z';
    if(inicio)for(const d of Object.keys(estado.capturas))if(d>=inicio)delete estado.capturas[d];   // las de la captura directa antigua
  }
  const caps=await supa('rt_av_capturas','ts=gt.'+encodeURIComponent(desde)+'&select=ts,feed_ts,ok,motivo,hash&order=ts');
  const hashes=[...new Set(caps.filter(c=>c.ok&&c.hash).map(c=>c.hash))],cuerpos={};
  for(let i=0;i<hashes.length;i+=20){for(const r of await supa('rt_av_cuerpos','hash=in.('+hashes.slice(i,i+20).join(',')+')&select=hash,cuerpo'))cuerpos[r.hash]=r.cuerpo;}
  const res=reproducirCapturas(estado,caps,cuerpos,previos);
  writeJson(STATE_FILE,estado);
  console.log('Avisos: reproducidas',JSON.stringify(res),'desde',desde,'· última',estado.reproducido||'—');
}
function cierre(){
  const ts=Date.now(),estado=readJson(STATE_FILE,null);
  if(!estado){console.log('Avisos: sin estado que cerrar');return;}
  const meses=leerMeses(),tocados=cerrar(estado,meses,ts);
  for(const k of tocados)writeJson(archivoMes(k),meses[k]);
  writeJson(STATE_FILE,estado);
  console.log(tocados.length?'Avisos: escritos '+tocados.map(k=>k+' ('+Object.keys(meses[k].avisos).length+' avisos)').join(', '):'Avisos: ningún día por cerrar');
}
function importar(){
  const nuevos=importarSemanal(readJson(SEMANAL,null));
  for(const [k,M] of Object.entries(nuevos)){
    const f=archivoMes(k),prev=readJson(f,null);
    // Nunca pisa lo capturado de forma continua: el histórico semanal solo rellena lo que falta.
    if(prev){M.dias={...M.dias,...prev.dias};M.avisos={...M.avisos,...prev.avisos};M.dias=ordenar(M.dias);M.avisos=ordenar(M.avisos);}
    writeJson(f,M);console.log('Importado',k,Object.keys(M.avisos).length,'avisos,',Object.keys(M.dias).length,'días con consulta');
  }
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const cmd=process.argv[2];
  if(cmd==='reproducir')await reproducir();
  else if(cmd==='captura')await captura();
  else if(cmd==='cierre')cierre();
  else if(cmd==='importar')importar();
  else{console.error('Uso: avisos.mjs reproducir | captura | cierre | importar');process.exit(2);}
}
