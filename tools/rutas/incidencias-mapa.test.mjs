// Pruebas del directo y del horario de la página «Incidencias»: node --test tools/rutas/incidencias-mapa.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {cifrar} from './incidencias-mapa.mjs';
import './incidencias-zonas.test.mjs';   // así el CI también pasa las cuentas de «Dónde se concentran»
const L=createRequire(import.meta.url)('../../manual-estudio/incidencias-vivo.js');
const M=JSON.parse(fs.readFileSync(new URL('../../visor-ferroviario/capas/retrasos/mapa.json',import.meta.url),'utf8'));

// Horario mínimo: el 00001 sale a las 10:00 y para a los 30 (2 min) y llega a los 60; circula solo el primer día. El 00002 se divide en dos.
const T={desde:'2026-12-22',dias:28,estaciones:[['A',0,40],['B',1,40],['C',2,40]],rutas:[{o:0,d:2,t:[0]},{o:0,d:1,t:[0]}],paradas:[[0,1,2],[0,1]],horas:[[30,32,60],[30]],
  trenes:{'00001':[[0,1,600,0,0]],'00002':[[1,1,600,1,1],[0,1,600,0,0]]}};
const cero=L.medianoche('2026-12-22'),h=(m)=>cero+m*6e4,iso=(m)=>new Date(h(m)).toISOString();
const obs=(viaje,sched,canc,min,ret)=>({viaje,sched,canc,ult_sched:min==null?null:iso(min),ult_retraso:ret});
const uno=(o,ahora)=>L.estado(T,'2026-12-22',o,h(ahora)).trenes[0];

test('día operativo de 4:00 a 4:00 y medianoche peninsular, también en los cambios de hora', ()=>{
  assert.equal(L.diaOperativo(Date.parse('2026-12-23T02:59:00Z')),'2026-12-22');assert.equal(L.diaOperativo(Date.parse('2026-12-23T03:00:00Z')),'2026-12-23');
  assert.equal(new Date(L.medianoche('2026-12-22')).toISOString(),'2026-12-21T23:00:00.000Z');
  assert.equal(new Date(L.medianoche('2026-07-01')).toISOString(),'2026-06-30T22:00:00.000Z');
  assert.equal(new Date(L.medianoche('2027-03-28')).toISOString(),'2027-03-27T23:00:00.000Z');
});
test('circula, ha llegado o aún no ha salido', ()=>{
  const c=uno([obs('00001x',5,0,640,1200)],642);assert.equal(c.estado,'circula');assert.equal(c.ret,20);assert.equal(L.tipo(c),'leve');
  assert.deepEqual(c.pos,{a:0,b:1,f:20/30});                                   // 40 min desde la salida menos 20 de retraso
  assert.equal(uno([obs('00001x',9,0,660,0)],700).estado,'llego');              // 40 min sin verse: ha terminado
  assert.equal(uno([obs('00001x',9,0,590,0)],595),undefined);                   // visto antes de su hora: no ha salido
  assert.equal(uno([obs('00001x',1,0,640,0)],642),undefined);                   // una sola captura no basta
});
test('cancelado: dos capturas sin haber salido; con señales contradictorias se espera a la hora de salida', ()=>{
  assert.equal(uno([obs('00001x',0,2,null,null)],500).estado,'cancelado');assert.equal(uno([obs('00001x',0,1,null,null)],500),undefined);
  assert.equal(uno([obs('00001x',4,4,580,0)],590),undefined);assert.equal(uno([obs('00001x',4,4,580,0)],620).estado,'cancelado');
  assert.equal(uno([obs('00001x',9,9,640,0)],640).estado,'circula');
});
test('un número sin horario se cuenta aparte y el que se divide vale por uno, con el recorrido largo', ()=>{
  const V=L.estado(T,'2026-12-22',[obs('99999x',9,0,640,0),obs('00002a',9,0,640,0),obs('00002b',9,0,640,0)],h(640));
  assert.equal(V.sinHorario,1);assert.equal(V.trenes.length,1);assert.equal(V.trenes[0].ruta,0);
  assert.equal(L.estado(T,'2027-02-01',[],h(0)),null);assert.equal(L.estado(T,'2026-12-23',[obs('00001x',9,0,640,0)],h(640)).trenes.length,0);
});
test('tramos de retraso y KPI', ()=>{
  const t=(ret,estado='circula')=>({ret,estado});
  assert.deepEqual([14,15,29,30,59,60].map((r)=>L.tipo(t(r))),[null,'leve','leve','medio','medio','grave']);assert.equal(L.tipo(t(90,'llego')),null);
  const k=L.kpis({trenes:[t(2),t(15),t(75),t(300,'llego'),t(null,'cancelado')]});
  assert.deepEqual([k.circulan,k.tarde,k.grave,k.peor.ret,k.cancelados],[3,2,1,75,1]);
});
test('posición: en parada, en marcha, antes y después', ()=>{
  const t={paradas:[0,1,2],horas:[30,32,60]};
  assert.deepEqual([-5,31,46,99].map((m)=>L.situar(t,m)),[{a:0,b:0,f:0},{a:1,b:1,f:0},{a:1,b:2,f:.5},{a:2,b:2,f:0}]);
});
test('trazado: cifrar y descifrar dan lo mismo (4 decimales)', ()=>{
  const l=[[-3.6891,40.4064],[-3.7,40.5],[2.1402,41.3791]];
  L.descifrar(cifrar(l,1e4),1e4).forEach((p,i)=>p.forEach((x,j)=>assert.ok(Math.abs(x-l[i][j])<1e-6)));
});
test('mapa.json: índices válidos, trazados en su sitio y tramos en autobús completos', ()=>{
  const n=M.rutas.length;assert.ok(n>400&&M.tramos.length>100&&M.provincias.length>=50&&M.provincias_n.length===M.provincias.length);
  for(const r of M.rutas){assert.ok(M.estaciones[r.o]&&M.estaciones[r.d],r.id);for(const i of r.t)assert.ok(M.tramos[i],r.id);assert.ok(r.id.startsWith('renfe|'));}
  assert.ok(M.rutas.filter((r)=>!r.t.length).length<=n*.02,'demasiadas rutas sin trazado');
  for(const [num,vs] of Object.entries(M.trenes)){assert.match(num,/^\d{5}$/);for(const [r,dias,dep,p,q] of vs){assert.ok(r<n&&dias>0&&dias<2**M.dias&&dep>=0);assert.equal(M.horas[q].length,2*(M.paradas[p].length-1)-1,num);}}
  for(const t of M.tramos)for(const [x,y] of L.descifrar(t,1e4))assert.ok(x>-10&&x<10&&y>35&&y<49);
  for(const b of M.autobus){assert.ok(b.rutas.length&&b.linea.length>3,b.id);assert.match(b.url,/^https:/);assert.match(b.desde+b.comprobado,/^\d{4}-\d\d-\d\d\d{4}-\d\d-\d\d$/);}
});
