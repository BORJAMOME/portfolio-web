// Pruebas de tools/avisos/avisos.mjs (sin red): node --test tools/avisos/avisos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {leerFeed,anotar,estadoVacio,validez,cerrar,importarSemanal,localDay,iso} from './avisos.mjs';

const T0=Date.parse('2026-12-11T09:00:00Z');                 // 10:00 en Madrid
const min=n=>T0+n*60e3;
const feed=(ts,...avisos)=>({header:{timestamp:String(Math.floor(ts/1000))},entity:avisos.map(([id,texto,ie=[],start])=>({id,alert:{
  activePeriod:start?[{start:String(start)}]:[],informedEntity:ie,descriptionText:{translation:[{text:texto,language:'es'}]}}}))});
const paso=(e,ts,...avisos)=>anotar(e,leerFeed(feed(ts,...avisos),ts),ts);

test('lectura: id repetido se une, líneas y estaciones sin duplicar, inicio = menor activePeriod.start', ()=>{
  const f=feed(T0,['A','Texto 1',[{routeId:'10T0017C5'}],1797000000],['A','Texto 1',[{routeId:'10T0018C5'},{stopId:'18002'}],1796000000]);
  const l=leerFeed(f,T0);
  assert.equal(l.ok,true);assert.equal(l.avisos.length,1);
  assert.deepEqual(l.avisos[0].lineas,['10T0017C5','10T0018C5']);assert.deepEqual(l.avisos[0].estaciones,['18002']);
  assert.equal(l.avisos[0].inicio,iso(1796000000*1000));assert.equal(l.avisos[0].texto,'Texto 1');
});

test('lectura: feed antiguo o mal formado no cuenta', ()=>{
  assert.equal(leerFeed(feed(T0-2*3600e3,['A','x']),T0).ok,false);
  assert.equal(leerFeed({entity:[]},T0).ok,false);
});

test('un aviso visto en capturas seguidas es un solo tramo; al desaparecer se anota fin_hasta', ()=>{
  const e=estadoVacio();
  paso(e,min(0),['A','obras']);paso(e,min(5),['A','obras']);paso(e,min(10),['A','obras']);
  let r=paso(e,min(15));
  assert.deepEqual(r,{ok:true,activos:0,nuevos:0,terminados:1});
  const a=e.avisos.A;
  assert.deepEqual(a.tramos,[[iso(min(0)),iso(min(10))]]);assert.equal(a.fin_hasta,iso(min(15)));assert.equal(a.capturas,3);
});

test('si reaparece, mismo aviso con un tramo nuevo (nunca se rellena el hueco)', ()=>{
  const e=estadoVacio();
  paso(e,min(0),['A','x']);paso(e,min(5));paso(e,min(10),['A','x']);
  assert.equal(Object.keys(e.avisos).length,1);
  assert.equal(e.avisos.A.tramos.length,2);assert.equal(e.avisos.A.fin_hasta,null);
});

test('más de 60 min sin capturas: tramo nuevo aunque siga presente', ()=>{
  const e=estadoVacio();
  paso(e,min(0),['A','x']);paso(e,min(90),['A','x']);
  assert.equal(e.avisos.A.tramos.length,2);
});

test('cambio de texto = otra versión del mismo aviso, no un aviso nuevo', ()=>{
  const e=estadoVacio();
  paso(e,min(0),['A','v1']);paso(e,min(5),['A','v1']);paso(e,min(10),['A','v2']);
  assert.equal(Object.keys(e.avisos).length,1);
  assert.deepEqual(e.avisos.A.textos.map(t=>t.texto),['v1','v2']);
});

test('feed vacío con avisos abiertos = caída del feed: no cierra nada ni cuenta como captura', ()=>{
  const e=estadoVacio();
  paso(e,min(0),['A','x'],['B','x'],['C','x'],['D','x'],['E','x']);
  const r=paso(e,min(5));
  assert.equal(r.ok,false);assert.equal(e.avisos.A.fin_hasta,null);
  assert.equal(e.capturas[localDay(min(0))].length,1);
});

test('aviso ya guardado en los archivos mensuales (caché perdida) no se duplica', ()=>{
  const e=estadoVacio(),previos={A:{id:'A',inicio:null,fin_prevista:null,tramos:[['2026-12-01T08:00Z','2026-12-01T09:00Z']],fin_hasta:'2026-12-01T09:05Z',capturas:13,precision:'continua',textos:[{desde:'2026-12-01T08:00Z',texto:'x'}],lineas:[],estaciones:[]}};
  const r=anotar(e,leerFeed(feed(min(0),['A','x']),min(0)),min(0),previos);
  assert.equal(r.nuevos,0);assert.equal(e.avisos.A.tramos.length,2);assert.equal(e.avisos.A.capturas,14);
});

test('validez del día: 288 capturas esperadas, ≥ 90 % y huecos ≤ 30 min', ()=>{
  const todas=Array.from({length:288},(_,i)=>i*5);
  assert.equal(validez(todas).valido,true);
  assert.equal(validez(todas.filter(m=>m<600||m>640)).valido,false);        // hueco de 45 min
  assert.equal(validez(todas.filter((m,i)=>i%10)).valido,false);             // 90 % justo no llega (259 < 260)
  assert.equal(validez([]).valido,false);
});

test('cierre: solo días terminados y a partir de las 07:00; aviso en el mes de su primera captura', ()=>{
  const e=estadoVacio(),ayer=Date.parse('2026-11-30T20:00:00Z');   // 21:00 del 30-11 en Madrid
  paso(e,ayer,['A','x']);paso(e,ayer+5*60e3,['A','x']);
  const meses={};
  assert.deepEqual(cerrar(e,meses,Date.parse('2026-12-01T05:00:00Z')),[]);      // 06:00: todavía no
  assert.deepEqual(cerrar(e,meses,Date.parse('2026-12-01T07:00:00Z')),['2026-11']);
  assert.equal(meses['2026-11'].dias['2026-11-30'].n,2);assert.equal(meses['2026-11'].dias['2026-11-30'].valido,false);
  assert.ok(meses['2026-11'].avisos.A);assert.equal(Object.keys(e.capturas).length,0);
  assert.deepEqual(cerrar(e,meses,Date.parse('2026-12-01T08:00:00Z')),[]);      // no hay más días: no reescribe
});

test('cierre: los terminados hace más de 2 días salen del estado; los abiertos se quedan', ()=>{
  const e=estadoVacio(),t=Date.parse('2026-12-01T10:00:00Z');
  paso(e,t,['A','x'],['B','y']);paso(e,t+5*60e3,['B','y']);
  paso(e,Date.parse('2026-12-04T10:00:00Z'),['B','y']);
  cerrar(e,{},Date.parse('2026-12-05T08:00:00Z'));
  assert.equal(e.avisos.A,undefined);assert.ok(e.avisos.B);
});

test('importación del histórico semanal: tramos por consultas consecutivas y fin en la primera consulta sin el aviso', ()=>{
  const data={schema:1,records:[
    {id:'A',firstSeen:'2026-11-20',lastSeen:'2026-11-27',text:'obras',routes:['10T0017C5'],stops:[],activePeriod:[{start:'1796000000'}]},
    {id:'B',firstSeen:'2026-11-27',lastSeen:'2026-12-07',text:'ascensor',routes:[],stops:['18002'],activePeriod:[]}],
    snapshots:[{date:'2026-11-20',collectedAt:'2026-11-20T22:16:08.696Z',ids:['A']},{date:'2026-11-27',collectedAt:'2026-11-27T08:00:00.000Z',ids:['A','B']},
      {date:'2026-12-07',collectedAt:'2026-12-07T20:55:04.264Z',ids:['B']}]};
  const m=importarSemanal(data);
  assert.deepEqual(Object.keys(m).sort(),['2026-11','2026-12']);
  const A=m['2026-11'].avisos.A,B=m['2026-11'].avisos.B;
  assert.deepEqual(A.tramos,[['2026-11-20T22:16Z','2026-11-27T08:00Z']]);assert.equal(A.fin_hasta,'2026-12-07T20:55Z');assert.equal(A.precision,'semanal');assert.equal(A.capturas,2);
  assert.equal(B.fin_hasta,null);assert.deepEqual(B.estaciones,['18002']);
  assert.deepEqual(m['2026-12'].dias['2026-12-07'],{n:1,valido:false,semanal:true});
});

/* ── captura en Supabase (supabase/functions/avisos-captura) y reproducción ── */
import fs from 'node:fs';
import {reproducirCapturas,inicioDeDia,localMin} from './avisos.mjs';
import {reducir,huella} from '../../supabase/functions/avisos-captura/reducir.ts';

const real=JSON.parse(fs.readFileSync(new URL('./muestras/alerts-2026-12-23.json',import.meta.url),'utf8'));   // 12 avisos reales de Renfe

test('el feed reducido se lee igual que el completo (feed real de Renfe)',()=>{
  const ts=Number(real.header.timestamp)*1000+60e3,r=reducir(real);
  assert.ok(r.entity.length>=5);
  assert.deepEqual(leerFeed({header:real.header,entity:r.entity},ts),leerFeed(real,ts));
});

test('reproducir las capturas guardadas equivale a anotarlas directamente, y las no válidas no cuentan',async()=>{
  const t0=Date.parse('2026-12-23T08:00:00Z'),cuerpo=reducir(real),hash=await huella(cuerpo);
  const vacio=reducir({entity:[]}),hv=await huella(vacio);
  const caps=[0,1,2,3,4].map(i=>({ts:new Date(t0+i*300e3).toISOString(),feed_ts:new Date(t0+i*300e3-20e3).toISOString(),ok:true,motivo:null,hash:i<3?hash:hv}));
  caps.splice(2,0,{ts:new Date(t0+450e3).toISOString(),feed_ts:null,ok:false,motivo:'descarga: HTTP 500',hash:null});
  const directo=estadoVacio();
  for(const c of caps){const ts=Date.parse(c.ts);anotar(directo,c.ok?leerFeed({header:{timestamp:String(Math.floor(Date.parse(c.feed_ts)/1000))},entity:(c.hash===hash?cuerpo:vacio).entity},ts):{ok:false,motivo:c.motivo},ts);}
  const repro=estadoVacio(),res=reproducirCapturas(repro,[...caps].reverse(),{[hash]:cuerpo,[hv]:vacio});   // llegan desordenadas: se ordenan
  assert.equal(res.capturas,6);assert.equal(res.validas,3);   // la caída de descarga y las 2 capturas vacías (≥ 5 avisos abiertos: caída del feed) no cuentan
  const {reproducido,...resto}=repro;
  assert.deepEqual(resto,directo);assert.equal(reproducido,caps.at(-1).ts);
  // los avisos siguen abiertos: una captura vacía no los cierra
  assert.equal(Object.values(repro.avisos).filter(a=>a.fin_hasta).length,0);
});

test('una captura ok sin cuerpo guardado no cuenta (nunca se inventa el contenido)',()=>{
  const e=estadoVacio(),res=reproducirCapturas(e,[{ts:'2026-12-23T08:00:00Z',feed_ts:'2026-12-23T07:59:50Z',ok:true,motivo:null,hash:'x'}],{});
  assert.deepEqual(res,{capturas:1,validas:0});assert.deepEqual(e.capturas,{});
});

test('inicio de un día peninsular: medianoche local, también en verano',()=>{
  for(const d of ['2026-12-23','2026-07-15','2026-03-29']){const t=inicioDeDia(d);assert.equal(localDay(t),d);assert.equal(localMin(t),0);assert.equal(localDay(t-60e3)<d,true);}
});
