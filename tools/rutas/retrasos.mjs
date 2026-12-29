#!/usr/bin/env node
/* Cancelaciones y retrasos por ruta a partir del tiempo real de Renfe (GTFS-RT, CC BY 4.0 · Origen de los datos: Renfe Operadora).
   No confundir con capas/incidencias.json (avisos de Cercanías de Cabina, tools/update-incidencias.mjs).

     node tools/rutas/retrasos.mjs programa         crea el programa de hoy (GTFS estático de hoy), a partir de las 03:30
     node tools/rutas/retrasos.mjs cierre           cierra los días terminados con la captura de Supabase y regenera capas/retrasos.json
     node tools/rutas/retrasos.mjs agrega           solo regenera capas/retrasos.json

   La captura cada 5 minutos la hace la Edge Function supabase/functions/retrasos-captura (pg_cron; supabase/retrasos.sql):
   por viaje y día operativo (04:00 a 04:00), cuántas capturas lo traen en circulación y cuántas cancelado, y su último
   retraso. El programador de GitHub Actions no servía para eso (en 53 horas lanzó la tarea de 5 min solo 3 veces); aquí solo
   hace falta una ejecución al día, y la tarea corre cada hora para tener margen.

   Qué se mide (por tren y día de circulación, con el GTFS estático de ESE día; nunca con el de hoy para días pasados):
   · programado: tren de Renfe activo ese día con la misma lectura que la tabla de rutas (build-rutas · trenesRenfe y
     claveRuta: sin CHARTER, sin autobuses de sustitución, sin las copias de Cercanías de trenes del GTFS nacional);
   · corte (capas/cortes.json, misma regla que tools/visor/anotar-taxonomia.mjs · cruza): un tren que pasa por los dos lados
     de un corte vigente ese día con `aplicar: true` no cuenta como programado (sup). Con `aplicar: false` sigue contando,
     pero se anota aparte (doc), para ver cuántos de esos trenes aparecen en el tiempo real;
   · visto: ≥ 2 capturas SCHEDULED en el día operativo y la última, después de la hora de salida;
   · cancelado: ≥ 2 capturas CANCELED y ninguna SCHEDULED después de la hora de salida;
   · contradictorio: CANCELED (≥ 2) y también SCHEDULED con retraso después de salir. Cuenta como visto: el tren circuló.
     Renfe publica a menudo el mismo viaje como CANCELED y SCHEDULED a la vez durante todo el día (su trip_id vale para varios
     días y el feed no dice a qué fecha se refiere la cancelación), así que un CANCELED solo es fiable si el tren no se ve;
   · retraso: el último retraso informado mientras se ve el tren (≥ 5 y ≥ 15 min). Es el último dato del feed, no
     necesariamente la llegada;
   · sin dato: el resto. NO es un tren cancelado: el feed de Renfe solo informa de una parte de los trenes (≈ 60 % en
     AV/LD/MD; los números 3xxxx casi nunca salen). Por eso nunca se calcula «previsto − visto».
   Un día cuenta para un feed solo si tiene ≥ 90 % de las capturas esperadas entre las 04:00 y las 24:00 y ningún hueco de más
   de 30 min. Una captura sin ningún tren SCHEDULED (el feed a veces solo trae cancelados durante horas) no cuenta, salvo que
   a esa hora el programa del día no tuviera ningún tren de ese feed en marcha (de madrugada no es un fallo de captura).

   Estado de trabajo (no versionado): .cache/rt/prog-AAAA-MM-DD.json. En GitHub Actions se conserva entre ejecuciones con
   actions/cache. Salida versionada: visor-ferroviario/capas/retrasos/AAAA-MM.json (un vector por ruta y
   día) y visor-ferroviario/capas/retrasos.json (agregados de 1, 7, 30 y 365 días que lee la tabla de rutas). */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {cachedGtfs} from './fuentes.mjs';
import {SOURCES,trenesRenfe,claveRuta,nucleosRenfe} from '../build-rutas.mjs';
import {cruza} from '../visor/anotar-taxonomia.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const STATE=path.join(ROOT,'.cache','rt'),V=path.join(ROOT,'visor-ferroviario','capas'),OUTDIR=path.join(V,'retrasos');
const FEEDS={ld:'https://gtfsrt.renfe.com/trip_updates_LD.json',cer:'https://gtfsrt.renfe.com/trip_updates.json'};
const STATIC={ld:SOURCES.renfe.url,cer:SOURCES.cercanias.url};
const UA={'user-agent':'borjamora.es visor ferroviario (portfolio)'};
// Validez de un día: capturas entre las 04:00 y las 24:00 (el programa del día no existe hasta que Renfe regenera el estático,
// hacia las 02:00 en invierno y las 03:00 en verano; se crea a partir de las 03:30).
const TZ='Europe/Madrid',DESDE_MIN=240,ESPERADAS=(1440-DESDE_MIN)/5,MIN_CAPTURAS=Math.ceil(ESPERADAS*.9),MAX_HUECO=30,PROG_DESDE=210;
// Supabase: la clave publicable (la misma de area-privada.js); rt_obs y rt_capturas son de lectura pública.
const SUPA_URL=process.env.RT_SUPABASE_URL||'https://rvizmzjkxunkbqomsvcv.supabase.co',SUPA_KEY=process.env.RT_SUPABASE_KEY||'sb_publishable_rozvXk1dBTGMHmd1h7j6Zw_AW2mIWJv';
// Vector diario por ruta: [programados, vistos (contradictorios incluidos), cancelados, contradictorios, retraso ≥ 5 min,
// retraso ≥ 15 min, suprimidos por un corte aplicado, programados que cruzan un corte documentado sin aplicar,
// vistos con retraso informado (el denominador de ret5 y ret15: un tren sin retraso informado no es un tren puntual)]
export const CAMPOS=['prog','vistos','canc','contra','ret5','ret15','sup','doc','conret'];
// Renfe dejó de publicar el campo delay en el feed de Cercanías el 18-12-2026 (63 % de los trenes sin retraso ese día, 100 % desde el 19).
// Los días ya cerrados con 8 campos no traen «conret»: en Cercanías desde esa fecha no hay dato de retraso (el 18-12 solo lo traía
// el 37 % de los trenes, sin saber cuáles: se descarta el día entero) y en el resto se toman los vistos (en larga distancia el
// 98-99 % de los vistos tenía retraso informado).
export const CER_SIN_RETRASO_DESDE='2026-12-18';
const sinRetraso=(v,day,feed)=>v.length<=8&&feed==='cer'&&day>=CER_SIN_RETRASO_DESDE;
export const conretDe=(v,day,feed)=>v.length>8?v[8]:sinRetraso(v,day,feed)?0:v[1];

/* ── fechas en hora peninsular ── */
const parts=ms=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  .formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
export const localDay=ms=>{const p=parts(ms);return p.year+'-'+p.month+'-'+p.day;};
export const localMin=ms=>{const p=parts(ms);return +p.hour*60+ +p.minute;};
// Instante (ms) de «día D a los m minutos» en hora peninsular (m puede pasar de 1440: trenes que cruzan la medianoche).
export function epochOf(day,m){const [y,mo,d]=day.split('-').map(Number);let t=Date.UTC(y,mo-1,d)+m*60e3;
  for(let i=0;i<2;i++){const p=parts(t),shown=Date.UTC(+p.year,+p.month-1,+p.day)+(+p.hour*60+ +p.minute)*60e3,want=Date.UTC(y,mo-1,d)+m*60e3;t+=want-shown;}return t;}
const addDays=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const readJson=(f,def)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'));}catch{return def;}};
const writeJson=(f,o)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(o)+'\n');};

/* ── programa del día: cada viaje con su ruta (mismo id que rutas.json), salida y llegada ── */
async function fetchTo(url,file){const r=await fetch(url,{headers:UA});if(!r.ok)throw new Error('HTTP '+r.status+' en '+url);
  fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()));}
export function programa(day,G,cortes,nuc){
  // G = {renfe, cercanias} leídos con cachedGtfs; cortes = capas/cortes.json; nuc = núcleos de Cercanías (build-rutas).
  const {renfe,unique}=trenesRenfe(G,nuc),names=new Map();
  for(const g of [G.renfe,G.cercanias])for(const s of g.stops)if(!names.has(s.stop_id))names.set(s.stop_id,s.stop_name);
  const out={};
  for(const t of [...renfe.trains,...unique.trains]){
    if(!t.days.has(day))continue;
    const k=corteDe(t.stops.map(c=>names.get(c)||c),day,cortes);
    const g=t.gemelos?.filter(x=>x.days.has(day)).map(x=>x.trip.slice(x.trip.indexOf(':')+1));   // el mismo tren, publicado en otro viaje
    out[t.trip.slice(t.trip.indexOf(':')+1)]={f:t.src==='renfe'?'ld':'cer',r:claveRuta(t),dep:t.dep,arr:t.arr,...(k?{[k]:1}:{}),...(g?.length?{g}:{})};
  }
  return out;
}
// 'sup' si el tren cruza un corte vigente ese día con aplicar=true; 'doc' si solo cruza cortes documentados; si no, null.
export function corteDe(nombres,day,cortes){
  const en=(cortes?.cortes||[]).filter(c=>c.desde<=day&&(!c.hasta||c.hasta>=day)&&cruza(nombres,c));
  return en.some(c=>c.aplicar)?'sup':en.length?'doc':null;
}
async function asegurarPrograma(day){
  const f=path.join(STATE,'prog-'+day+'.json');if(fs.existsSync(f))return readJson(f);
  const tmp=path.join(STATE,'gtfs'),G={};
  for(const [k,src] of [['renfe','ld'],['cercanias','cer']]){const z=path.join(tmp,k+'.zip');await fetchTo(STATIC[src],z);G[k]=cachedGtfs(z);}
  const cortes=readJson(path.join(V,'cortes.json'),{cortes:[]});
  const p={dia:day,generado:new Date().toISOString(),trenes:programa(day,G,cortes,nucleosRenfe())};
  writeJson(f,p);
  // Los GTFS (y su caché de lectura) solo hacen falta para crear el programa: fuera, para que la caché de Actions no los suba cada 5 min.
  fs.rmSync(tmp,{recursive:true,force:true});
  return p;
}

/* ── programa de hoy ── */
async function programaHoy(){
  const ts=Date.now(),hoy=localDay(ts);
  if(fs.existsSync(path.join(STATE,'prog-'+hoy+'.json'))){console.log('Programa de',hoy,'ya creado');return;}
  if(localMin(ts)<PROG_DESDE){console.log('Aún no: Renfe puede no haber regenerado el estático de',hoy);return;}
  const p=await asegurarPrograma(hoy);const T=Object.values(p.trenes);
  console.log('Programa de',hoy+':',T.length,'trenes ·',T.filter(t=>t.sup).length,'en cortes aplicados ·',T.filter(t=>t.doc).length,'en cortes documentados');
}

/* ── captura del día, desde Supabase (lectura pública, paginada) ── */
async function supa(tabla,query){
  const out=[];
  for(let desde=0;;desde+=1000){
    const r=await fetch(SUPA_URL+'/rest/v1/'+tabla+'?'+query,{headers:{apikey:SUPA_KEY,Authorization:'Bearer '+SUPA_KEY,Range:desde+'-'+(desde+999),'Range-Unit':'items'}});
    if(!r.ok)throw new Error('Supabase '+tabla+': HTTP '+r.status+' '+await r.text());
    const a=await r.json();out.push(...a);if(a.length<1000)return out;
  }
}
async function capturaDe(day){
  const obs=await supa('rt_obs','dia=eq.'+day+'&select=feed,viaje,sched,canc,ult_sched,ult_retraso&order=feed,viaje');
  const caps=await supa('rt_capturas','dia=eq.'+day+'&select=feed,ts,ok,motivo&order=ts');
  return {obs:obsDeFilas(obs),capturas:capturasDeFilas(caps)};
}
// rt_obs → {viaje: {s, c, u (ms de la última captura en circulación), r}}; rt_capturas → {ld:[minuto peninsular], cer:[…]}
export const obsDeFilas=filas=>Object.fromEntries(filas.map(f=>[f.viaje,{s:f.sched,c:f.canc,u:f.ult_sched?Date.parse(f.ult_sched):null,r:f.ult_retraso}]));
// Buenas en ld y cer; en vacias, las que leyeron bien un feed sin ningún tren en circulación. El resto (errores) no cuenta.
export const SIN_TRENES='ningún tren en circulación';   // motivo que anota supabase/functions/retrasos-captura
export function capturasDeFilas(filas){const c={ld:[],cer:[],vacias:{ld:[],cer:[]}};
  for(const f of filas){const l=f.ok!==false?c:f.motivo===SIN_TRENES?c.vacias:null;if(l)l[f.feed].push(localMin(Date.parse(f.ts)));}
  return c;}

/* ── cierre de un día: vector por ruta ── */
export function validez(caps){
  const m=[...new Set(caps||[])].filter(x=>x>=DESDE_MIN).sort((a,b)=>a-b);if(m.length<MIN_CAPTURAS)return {n:m.length,valido:false};
  let hueco=m[0]-DESDE_MIN;for(let i=1;i<m.length;i++)hueco=Math.max(hueco,m[i]-m[i-1]);hueco=Math.max(hueco,1440-m.at(-1));
  return {n:m.length,hueco,valido:hueco<=MAX_HUECO};
}
// Capturas vacías que valen: las de un momento en el que el programa no tenía ningún tren de ese feed en marcha.
export function sinTrenPrevisto(minutos,trenes,feed){
  const t=Object.values(trenes).filter(p=>p.f===feed&&!p.sup);
  return (minutos||[]).filter(m=>!t.some(p=>p.dep<=m&&p.arr>=m));
}
export function cerrarDia(prog,obs,capturas){
  const valida=feed=>validez([...capturas[feed],...sinTrenPrevisto(capturas.vacias?.[feed],prog.trenes,feed)]);
  const rutas={};
  for(const [id,p] of Object.entries(prog.trenes)){const v=rutas[p.r]??=CAMPOS.map(()=>0);
    if(p.sup){v[6]++;continue;}
    v[0]++;if(p.doc)v[7]++;const x=[id,...(p.g||[])].map(i=>obs[i]).filter(Boolean).sort((a,b)=>(b.u??0)-(a.u??0)||b.s-a.s)[0];if(!x)continue;   // de un tren con dos viajes, el visto más tarde
    const tras=x.u!=null&&x.u>=epochOf(prog.dia,p.dep);   // visto en circulación después de su hora de salida
    if(x.c>=2&&!tras)v[2]++;
    else if(x.s>=2&&tras){v[1]++;if(x.c>=2)v[3]++;if(x.r!=null){v[8]++;if(x.r>=300)v[4]++;if(x.r>=900)v[5]++;}}
  }
  return {validez:{ld:valida('ld'),cer:valida('cer')},rutas};
}
async function cierre(){
  const hoy=localDay(Date.now());let n=0;
  for(const f of fs.existsSync(STATE)?fs.readdirSync(STATE).filter(x=>/^prog-\d{4}-\d\d-\d\d\.json$/.test(x)).sort():[]){
    const day=f.slice(5,15);
    // El día operativo D acaba a las 04:00 de D+1; se cierra a partir de las 05:00 para dar margen a la última captura.
    if(day>=hoy||(day===addDays(hoy,-1)&&localMin(Date.now())<300))continue;
    const prog=readJson(path.join(STATE,f)),{obs,capturas}=await capturaDe(day);
    const mf=path.join(OUTDIR,day.slice(0,7)+'.json'),M=readJson(mf,{campos:CAMPOS,dias:{}});
    M.campos=CAMPOS;M.dias[day]=cerrarDia(prog,obs,capturas);M.dias=Object.fromEntries(Object.entries(M.dias).sort());writeJson(mf,M);
    fs.rmSync(path.join(STATE,f));n++;
    console.log('Cerrado',day,'·',Object.keys(obs).length,'viajes en el tiempo real ·',JSON.stringify(M.dias[day].validez));
  }
  if(!n)console.log('Ningún día por cerrar');
  agrega();
}

/* ── agregados para la tabla ── */
export function agregar(meses){
  const dias={};for(const M of meses)Object.assign(dias,M.dias);
  const lista=Object.keys(dias).sort();if(!lista.length)return null;
  const ult=lista.at(-1),PER={d1:1,d7:7,d30:30,d365:365},rutas={},cobertura={};
  for(const [k,n] of Object.entries(PER)){const desde=addDays(ult,1-n);
    for(const day of lista){if(day<desde)continue;const D=dias[day];
      for(const [id,v] of Object.entries(D.rutas)){const feed=id.startsWith('cer|')?'cer':'ld';if(!D.validez[feed]?.valido)continue;
        const a=(rutas[id]??={})[k]??={dias:0,v:CAMPOS.map(()=>0)};a.dias++;const w=v.slice(0,8);w[8]=conretDe(v,day,feed);if(sinRetraso(v,day,feed))w[4]=w[5]=0;w.forEach((x,i)=>a.v[i]+=x);}
      for(const feed of ['ld','cer']){const c=(cobertura[feed]??={})[k]??={dias:0,validos:0};c.dias++;if(D.validez[feed]?.valido)c.validos++;}}}
  return {primero:lista[0],ultimo:ult,cobertura,rutas};
}
function agrega(){
  const meses=fs.existsSync(OUTDIR)?fs.readdirSync(OUTDIR).filter(f=>/^\d{4}-\d\d\.json$/.test(f)).sort().slice(-13).map(f=>readJson(path.join(OUTDIR,f))):[];
  const a=agregar(meses);
  const out={version:1,generado_con:'tools/rutas/retrasos.mjs',campos:CAMPOS,
    fuente:{label:'Renfe · GTFS-RT trip_updates (AV/LD/MD y Cercanías)',licence:'CC BY 4.0 · Origen de los datos: Renfe Operadora',urls:Object.values(FEEDS)},
    definiciones:{visto:'≥ 2 capturas en circulación en el día operativo y la última después de la hora de salida',cancelado:'≥ 2 capturas CANCELED y ninguna en circulación después de salir',
      contradictorio:'marcado como cancelado y visto en circulación después de salir; cuenta como visto (el feed no dice a qué fecha se refiere la cancelación)',retraso:'último retraso informado mientras se ve el tren; el porcentaje se calcula sobre los vistos con retraso informado (conret). Desde el 18-12-2026 Renfe no publica el retraso de Cercanías: esos días no tienen dato de retraso, no cuentan como puntuales',
      sin_dato:'programado y nunca visto: el feed solo informa de una parte de los trenes; no es una cancelación',
      corte:'sup: tren que cruza un corte de capas/cortes.json con aplicar=true, fuera de los programados; doc: programado que cruza un corte documentado con aplicar=false',
      dia_valido:'≥ '+MIN_CAPTURAS+' de las '+ESPERADAS+' capturas esperadas entre las 04:00 y las 24:00 y ningún hueco de más de '+MAX_HUECO+' min; una captura sin trenes en circulación cuenta solo si el programa no tenía ninguno en marcha a esa hora'},
    sin_tiempo_real:['iryo','ouigo'],...(a||{primero:null,ultimo:null,cobertura:{},rutas:{}})};
  writeJson(path.join(V,'retrasos.json'),out);
  console.log('Escrito visor-ferroviario/capas/retrasos.json ·',a?a.primero+' – '+a.ultimo+' · '+Object.keys(a.rutas).length+' rutas':'sin días cerrados');
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const cmd=process.argv[2];
  if(cmd==='programa')await programaHoy();
  else if(cmd==='cierre')await cierre();
  else if(cmd==='agrega')agrega();
  else{console.error('Uso: retrasos.mjs programa | cierre | agrega');process.exit(2);}
}
