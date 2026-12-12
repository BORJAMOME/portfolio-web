import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url),api=require('../../ferro-analysis.js');
const data=JSON.parse(readFileSync(new URL('../../inicio-analisis/datos.json',import.meta.url)));

test('La suma anual exige doce meses completos y conserva el cero real',()=>{
 const points=Array.from({length:12},(_,i)=>['2024-'+String(i+1).padStart(2,'0'),i===0?0:1]);
 assert.deepEqual(api.yearly(points),[['2024',11]]);
 assert.deepEqual(api.yearly(points.slice(0,11)),[['2024',null]]);
 assert.deepEqual(api.yearly(points.map((p,i)=>i===4?[p[0],null]:p)),[['2024',null]]);
});
test('Un cero comunicado y una ausencia no producen la misma puntualidad',()=>{
 const index={national:{n:[0,'00001']},nationalExact:{},commuter:{c:[1,'10001']},routes:[{family:'Alta velocidad',product:'AVE',line:'A — B'},{family:'Cercanías',product:'C1',line:'C1 · Madrid'}],stops:{}};
 const snapshot={sources:{national:{status:'ok',observations:[{trip:'n2026-12-05',seconds:0},{trip:'n2026-12-05',seconds:900}]},commuter:{status:'ok',observations:[{trip:'c',seconds:null}]}}};
 const result=api.currentRows(snapshot,index);assert.equal(result.rows.length,2);
 const groups=api.aggregate(result.rows,'product',5);assert.equal(groups.find(r=>r.name==='AVE').percent,0);assert.equal(groups.find(r=>r.name==='Cercanías').percent,null);
});
test('Los umbrales son inclusivos y los adelantos no se convierten en demora negativa',()=>{
 const g=api.aggregate([{product:'AVE',seconds:299},{product:'AVE',seconds:300},{product:'AVE',seconds:null}],'product',5)[0];
 assert.equal(g.late,1);assert.equal(g.known,2);assert.equal(g.total,3);assert.equal(g.percent,50);
});
test('El mapa exacto de fecha prima sobre prefijos ambiguos; buses y desconocidos se separan',()=>{
 const index={national:{x:null},nationalExact:{'x2026-12-05':[0,'12345']},commuter:{bus:[1,'1']},routes:[{family:'Regional',product:'Regional',line:'A — B'},{family:'Autobús sustitutivo',product:'BUS',line:'A — B'}],stops:{}};
 const value=api.currentRows({sources:{national:{status:'ok',observations:[{trip:'x2026-12-05',seconds:60},{trip:'x2026-12-06',seconds:60}]},commuter:{status:'ok',observations:[{trip:'bus',seconds:300}]}}},index);
 assert.equal(value.rows.length,1);assert.equal(value.unmatched,1);assert.equal(value.buses,1);
});
test('Los dos feeds de Renfe no duplican un tren con número, parada y referencia coincidentes',()=>{
 const index={national:{n:[0,'12345']},nationalExact:{},commuter:{c:[1,'12345']},routes:[{family:'Regional',product:'Regional',line:'A — B'},{family:'Regional',product:'R11',line:'R11'}],stops:{x:'X'}};
 const value=api.currentRows({sources:{national:{status:'ok',observations:[{trip:'n2026-12-05',seconds:300,stop:'x',at:1000}]},commuter:{status:'ok',observations:[{trip:'c',seconds:300,stop:'x',at:1000}]}}},index);
 assert.equal(value.rows.length,1);assert.equal(value.rows[0].line,'A — B');
});
test('Edición publicada: 50 capitales, sentidos separados y desgloses contenidos',()=>{
 assert.equal(data.offer.capitals,50);
 for(const date of data.offer.dates){const day=data.offer.days[date];assert.equal(day.madrid.length,49);assert.equal(new Set(day.madrid.map(r=>r.id)).size,49);
  for(const row of day.madrid){assert.equal(row.trains,row.inbound+row.outbound);assert.ok(row.av<=row.trains);if(row.fastest)assert.ok(row.outbound>0&&row.fastest.minutes>0);}
  for(const row of day.connections){assert.equal(row.trains,row.forward+row.reverse);assert.ok(row.av<=row.trains);}
  // Capital de cada estación (12 km, el mismo criterio que las conexiones): nula o una de las capitales con conexión.
  const caps=new Set(day.connections.flatMap(c=>[c.a,c.b]));
  for(const row of day.stations){assert.ok(row.av<=row.trains);assert.ok('capital' in row,'falta la capital de '+row.name);assert.ok(row.capital===null||caps.has(row.capital)||/^capital:\d{5}$/.test(row.capital),row.name);}
 }
});
test('Las cifras mensuales no suman dos veces Cercanías y sus núcleos',()=>{
 for(const month of new Set(data.monthly.rows.map(r=>r.month))){const rows=data.monthly.rows.filter(r=>r.month===month&&r.kind==='cercanias');const total=rows.find(r=>r.scope==='service'),nuclei=rows.filter(r=>r.scope==='nucleus');assert.equal(nuclei.reduce((a,r)=>a+r.trains,0),total.trains);assert.equal(nuclei.length,13);}
 for(const row of data.monthly.rows){assert.ok(row.onTime.every((n,i)=>n>=0&&n<=row.trains&&(!i||n>=row.onTime[i-1])));}
});
test('El cargador file:// y el JSON contienen la misma edición',()=>{
 const text=readFileSync(new URL('../../inicio-analisis/datos.js',import.meta.url),'utf8'),context={window:{}};runInNewContext(text,context);
 const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');assert.equal(hash(context.window.FerroAnalysisData),hash(data));
});

test('La descomposición del retraso reparte la variación exacta en tres efectos (LMDI)',()=>{
 const cases=[
  [{trains:100,meanAll:2,meanDelayed:8},{trains:120,meanAll:2.5,meanDelayed:9}],
  [{trains:5000,meanAll:1.2,meanDelayed:7},{trains:4200,meanAll:0.9,meanDelayed:6.5}],
  [{trains:300,meanAll:4,meanDelayed:10},{trains:300,meanAll:4,meanDelayed:10}]
 ];
 for(const [a,b] of cases){
  const x=api.decompose(a,b);
  assert.ok(Math.abs(x.volume+x.frequency+x.magnitude-(x.d1-x.d0))<1e-9,'los tres efectos suman la variación sin residuo');
  assert.equal(x.d0,a.trains*a.meanAll/60);assert.equal(x.d1,b.trains*b.meanAll/60);
 }
});
test('Un solo factor que cambia solo mueve su propio efecto',()=>{
 const base={trains:100,meanAll:2,meanDelayed:8};
 const volume=api.decompose(base,{...base,trains:200});
 assert.ok(volume.volume>0);assert.ok(Math.abs(volume.frequency)<1e-12);assert.ok(Math.abs(volume.magnitude)<1e-12);
 const duration=api.decompose(base,{trains:100,meanAll:4,meanDelayed:16});
 assert.ok(Math.abs(duration.volume)<1e-12);assert.ok(duration.magnitude>0);
 const same=api.decompose(base,base);
 assert.equal(same.volume,0);assert.equal(same.frequency,0);assert.equal(same.magnitude,0);
});
test('La descomposición no inventa un resultado con datos ausentes, nulos o no finitos',()=>{
 const ok={trains:100,meanAll:2,meanDelayed:8};
 assert.equal(api.decompose(null,ok),null);
 assert.equal(api.decompose(ok,undefined),null);
 assert.equal(api.decompose(ok,{...ok,trains:0}),null);
 assert.equal(api.decompose(ok,{...ok,meanDelayed:null}),null);
 assert.equal(api.decompose(ok,{...ok,meanAll:NaN}),null);
 assert.equal(api.decompose({...ok,meanAll:-1},ok),null);
});
