// Pruebas de las reglas de tools/rutas/retrasos.mjs (sin red): node --test tools/rutas/retrasos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {epochOf,localDay,localMin,cerrarDia,validez,agregar,corteDe,obsDeFilas,capturasDeFilas,SIN_TRENES,conretDe} from './retrasos.mjs';

const DIA='2026-11-25';
const prog={dia:DIA,trenes:{
  A:{f:'ld',r:'renfe|AVE|60000|71801',dep:600,arr:780},           // 10:00 → 13:00
  B:{f:'ld',r:'renfe|AVE|60000|71801',dep:720,arr:900},
  C:{f:'ld',r:'renfe|AVE|60000|71801',dep:840,arr:1020},
  D:{f:'ld',r:'renfe|AVE|60000|71801',dep:960,arr:1140,doc:1},
  S:{f:'ld',r:'renfe|AVE|60000|51003',dep:600,arr:760,sup:1}}};
const at=m=>epochOf(DIA,m);

test('hora peninsular: invierno, verano y trenes que pasan de medianoche', ()=>{
  assert.equal(new Date(epochOf('2026-11-25',600)).toISOString(),'2026-11-25T09:00:00.000Z');
  assert.equal(new Date(epochOf('2026-07-01',600)).toISOString(),'2026-07-01T08:00:00.000Z');
  assert.equal(new Date(epochOf('2026-11-25',1500)).toISOString(),'2026-11-26T00:00:00.000Z');
  assert.equal(localDay(epochOf(DIA,1439)),DIA);assert.equal(localMin(epochOf(DIA,615)),615);
});

test('visto, cancelado, contradictorio, sin dato y suprimido por corte (contadores de Supabase)', ()=>{
  // Filas como las devuelve rt_obs. A: circula; su último retraso, 20 min. B: solo cancelado. C: cancelado y a la vez
  // circulando (Renfe lo hace a menudo). E: solo se ve antes de salir (no cuenta como visto). D: no aparece. S: en un corte.
  const iso=m=>new Date(at(m)).toISOString();
  const obs=obsDeFilas([
    {viaje:'A',sched:5,canc:0,ult_sched:iso(760),ult_retraso:1200},
    {viaje:'B',sched:0,canc:6,ult_sched:null,ult_retraso:null},
    {viaje:'C',sched:5,canc:5,ult_sched:iso(900),ult_retraso:60},
    {viaje:'E',sched:3,canc:0,ult_sched:iso(500),ult_retraso:0}]);
  const prog2={...prog,trenes:{...prog.trenes,E:{f:'ld',r:'renfe|AVE|60000|71801',dep:600,arr:780}}};
  const D=cerrarDia(prog2,obs,{ld:[],cer:[]});
  // [prog, vistos, canc, contra, ret5, ret15, sup, doc, conret]: D cruza un corte documentado sin aplicar, cuenta y se anota en doc.
  assert.deepEqual(D.rutas['renfe|AVE|60000|71801'],[5,2,1,1,1,1,0,1,2]);
  assert.deepEqual(D.rutas['renfe|AVE|60000|51003'],[0,0,0,0,0,0,1,0,0]);
});

test('un tren publicado en dos viajes cuenta una vez, y vale el viaje que se ve en el tiempo real', ()=>{
  const p={dia:prog.dia,trenes:{A:{f:'ld',r:'R',dep:600,arr:700,g:['B']},C:{f:'ld',r:'R',dep:600,arr:700,g:['D']}}},ult_sched=new Date(at(650)).toISOString();
  const obs=obsDeFilas([{viaje:'A',sched:0,canc:4,ult_sched:null,ult_retraso:null},{viaje:'B',sched:4,canc:0,ult_sched,ult_retraso:0}]);
  assert.deepEqual(cerrarDia(p,obs,{ld:[],cer:[]}).rutas.R.slice(0,3),[2,1,0]);
});

test('un cancelado que se ve en circulación antes de salir sigue contando como cancelado', ()=>{
  const obs=obsDeFilas([{viaje:'A',sched:4,canc:3,ult_sched:new Date(at(590)).toISOString(),ult_retraso:0}]);
  assert.deepEqual(cerrarDia(prog,obs,{ld:[],cer:[]}).rutas['renfe|AVE|60000|71801'].slice(0,4),[4,0,1,0]);
});

test('capturas de rt_capturas a minutos peninsulares, separadas por feed', ()=>{
  const c=capturasDeFilas([{feed:'ld',ts:'2026-11-25T09:00:00Z'},{feed:'cer',ts:'2026-11-25T09:05:00+00:00'}]);
  assert.deepEqual(c,{ld:[600],cer:[605],vacias:{ld:[],cer:[]}});
  const v=capturasDeFilas([{feed:'ld',ts:'2026-11-25T03:00:00Z',ok:false,motivo:SIN_TRENES},{feed:'ld',ts:'2026-11-25T03:05:00Z',ok:false,motivo:'descarga: HTTP 500'}]);
  assert.deepEqual(v,{ld:[],cer:[],vacias:{ld:[240],cer:[]}});
});

test('una captura sin trenes cuenta solo si el programa no tenía ninguno en marcha', ()=>{
  // Tren único 10:00 → 23:55: antes de las 10:00 un feed vacío es lo esperado; después, es un hueco.
  const unico={dia:DIA,trenes:{A:{f:'ld',r:'renfe|AVE|60000|71801',dep:600,arr:1435}}};
  const todas=[...Array(240)].map((_,i)=>240+i*5),de=(a,b)=>todas.filter(m=>m>=a&&m<b);
  const cierra=(ld,vacias)=>cerrarDia(unico,{},{ld,cer:[],vacias:{ld:vacias,cer:[]}}).validez.ld;
  assert.equal(cierra(de(600,1440),de(240,600)).valido,true);
  assert.equal(cierra(de(600,1440),[]).valido,false);                                   // sin las vacías, hueco desde las 04:00
  assert.equal(cierra(todas.filter(m=>m<720||m>=780),de(720,780)).valido,false);       // vacías con un tren en marcha: fallo
});

test('validez del día: 90 % de las capturas de 04:00 a 24:00 y huecos de 30 min como mucho', ()=>{
  const todas=[...Array(240)].map((_,i)=>240+i*5);
  assert.equal(validez(todas).valido,true);
  assert.equal(validez(todas.filter(m=>m<600||m>640)).valido,false);         // hueco de 45 min
  assert.equal(validez(todas.filter((m,i)=>i%10)).valido,true);              // 216 de 240, huecos de 10 min
  assert.equal(validez(todas.filter((m,i)=>i%5)).valido,false);              // 192 de 240
});

test('agregados: solo cuentan los días válidos de cada feed', ()=>{
  const dia=(v,ok)=>({validez:{ld:{valido:ok},cer:{valido:true}},rutas:{'renfe|X|1|2':v,'cer|10|C1':[10,8,1,0,2,1,0,0]}});   // vectores antiguos, de 8 campos
  const a=agregar([{dias:{'2026-11-24':dia([10,6,1,0,2,1,0,0],true),'2026-11-25':dia([10,7,0,0,1,0,0,0],false)}}]);
  assert.equal(a.ultimo,'2026-11-25');
  assert.equal(a.rutas['renfe|X|1|2'].d1,undefined);                          // el último día no es válido en AV/LD/MD
  assert.deepEqual(a.rutas['renfe|X|1|2'].d7,{dias:1,v:[10,6,1,0,2,1,0,0,6]});   // sin «conret»: se toman los vistos
  assert.deepEqual(a.rutas['cer|10|C1'].d7,{dias:2,v:[20,16,2,0,4,2,0,0,16]});
  assert.deepEqual(a.cobertura.ld.d7,{dias:2,validos:1});
});

test('cortes de capas/cortes.json: misma regla que la taxonomía y solo en sus fechas', ()=>{
  const cortes={cortes:[{id:'x',desde:'2026-10-28',hasta:null,aplicar:false,entre:[['Madrid'],['Córdoba','Sevilla']]},
    {id:'y',desde:'2026-11-01',hasta:'2026-11-30',aplicar:true,entre:[['València'],['Teruel']]}]};
  assert.equal(corteDe(['Madrid-Puerta de Atocha-Almudena Grandes','Córdoba-Julio Anguita'],DIA,cortes),'doc');   // sin aplicar
  assert.equal(corteDe(['Madrid-Chamartín-Clara Campoamor','València-Joaquín Sorolla'],DIA,cortes),null);       // no cruza
  assert.equal(corteDe(['València-Estació del Nord','Sagunt','Teruel'],DIA,cortes),'sup');                        // aplicado
  assert.equal(corteDe(['València-Estació del Nord','Teruel'],'2026-12-01',cortes),null);                          // ya terminó
  assert.equal(corteDe(['Madrid-Puerta de Atocha-Almudena Grandes','Sevilla-Santa Justa'],'2026-10-27',cortes),null); // aún no empezaba
});

test('un tren visto sin retraso informado no cuenta como puntual', ()=>{
  const obs=obsDeFilas([{viaje:'A',sched:5,canc:0,ult_sched:new Date(at(760)).toISOString(),ult_retraso:null},
    {viaje:'C',sched:5,canc:0,ult_sched:new Date(at(900)).toISOString(),ult_retraso:600}]);
  const p={dia:DIA,trenes:{A:{f:'ld',r:'R',dep:600,arr:780},C:{f:'ld',r:'R',dep:600,arr:780}}};
  assert.deepEqual(cerrarDia(p,obs,{ld:[],cer:[]}).rutas.R,[2,2,0,0,1,0,0,0,1]);        // 2 vistos, solo 1 con retraso informado
});

test('Cercanías desde el 18-12-2026 no tiene retraso: los cierres antiguos salen sin dato, no puntuales', ()=>{
  assert.equal(conretDe([10,8,0,0,0,0,0,0],'2026-12-17','cer'),8);
  assert.equal(conretDe([10,8,0,0,0,0,0,0],'2026-12-18','cer'),0);
  assert.equal(conretDe([10,8,0,0,0,0,0,0],'2026-12-21','ld'),8);                         // larga distancia sigue informando
  assert.equal(conretDe([10,8,0,0,0,0,0,0,3],'2026-12-21','cer'),3);                      // los cierres nuevos traen el dato
  const dia=(v)=>({validez:{ld:{valido:true},cer:{valido:true}},rutas:{'cer|10|C1':v}});
  const a=agregar([{dias:{'2026-12-17':dia([10,8,0,0,2,1,0,0]),'2026-12-18':dia([10,8,0,0,3,2,0,0])}}]);   // el 18-12 llevaba algo de retraso (37 % de los trenes)
  assert.deepEqual(a.rutas['cer|10|C1'].d7.v,[20,16,0,0,2,1,0,0,8]);                      // 16 vistos, 8 con retraso: 1 de 8, no 3 de 16
});
