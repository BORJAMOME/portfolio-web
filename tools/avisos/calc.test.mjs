// Pruebas de manual-estudio/avisos-calc.js (cuentas por periodo): node --test tools/avisos/calc.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../../manual-estudio/avisos-calc.js');

test('semana ISO y medianoche peninsular (invierno y verano)', ()=>{
  assert.equal(C.isoWeek('2026-12-11'),'2026-W50');assert.equal(C.isoWeek('2027-01-01'),'2026-W53');assert.equal(C.isoWeek('2026-01-01'),'2026-W01');
  assert.equal(new Date(C.midnight('2026-12-11')).toISOString(),'2026-12-10T23:00:00.000Z');
  assert.equal(new Date(C.midnight('2026-07-01')).toISOString(),'2026-06-30T22:00:00.000Z');
});

test('periodos: semana empieza en lunes, mes y año completos', ()=>{
  const s=C.periodos('semana','2026-12-09','2026-12-15');
  assert.deepEqual(s.map(p=>p.f),['2026-12-07','2026-12-14']);
  assert.deepEqual(C.periodos('mes','2026-11-20','2027-01-02').map(p=>p.k),['2026-11','2026-12','2027-01']);
  assert.deepEqual(C.periodos('anio','2026-11-20','2027-01-02').map(p=>p.k),['2026','2027']);
});

/* Índice mínimo: A (10-12 09:00 → 10-12 15:00, terminado), B (publicado antes de la primera captura, abierto),
   C (11-12 23:30 → 12-12 00:30, cruza medianoche). Datos cerrados hasta el 12-12. */
const I={cols:['id','publicado','desde','hasta','fin','tipo','provincias'],dic:{provincias:['Barcelona','Madrid']},
  seguimiento:{desde:'2026-12-10',hasta:'2026-12-12'},
  filas:[['A',null,'2026-12-10T08:00Z','2026-12-10T14:00Z','2026-12-10T14:05Z','obras',[1]],
    ['B','2026-12-01T10:00Z','2026-12-10T08:00Z','2026-12-12T22:00Z',null,'accesibilidad',[0,1]],
    ['C',null,'2026-12-11T22:30Z','2026-12-11T23:30Z','2026-12-11T23:35Z','incidencia',[0]]]};
const D=C.decode(I);
const dias={'2026-12-10':{valido:true},'2026-12-11':{valido:true},'2026-12-12':{valido:false}};

test('decode: inicio = publicación si es anterior; abiertos hasta el corte', ()=>{
  const B=D.rows.find(r=>r.id==='B');
  assert.equal(new Date(B.ini).toISOString(),'2026-12-01T10:00:00.000Z');assert.equal(B.activo,true);
  assert.equal(B.end,C.midnight('2026-12-13'));assert.deepEqual(B.provincias,['Barcelona','Madrid']);
  assert.equal(D.rows.find(r=>r.id==='A').horas,6);
});

test('resumen diario: nuevos, activos, horas, mediana y cobertura', ()=>{
  const r=C.resumen(D.rows,'dia',{desde:'2026-12-10',hasta:'2026-12-12',corte:D.corte,dias});
  assert.deepEqual(r.map(p=>p.nuevos),[1,1,0]);          // B empezó el 1-12, fuera del rango
  assert.deepEqual(r.map(p=>p.activos),[2,2,2]);          // C cuenta el 11 y el 12 (cruza la medianoche)
  assert.equal(r[0].horas,6+24);assert.equal(r[1].horas,24+0.5);assert.equal(r[2].horas,24+0.5);
  assert.equal(r[0].medianaH,6);
  assert.deepEqual(r.map(p=>[p.cob.validos,p.cob.total]),[[1,1],[1,1],[0,1]]);
});

test('resumen semanal y mensual: los nuevos se pueden sumar; los activos no', ()=>{
  const sem=C.resumen(D.rows,'semana',{desde:'2026-12-01',hasta:'2026-12-12',corte:D.corte,dias});
  assert.deepEqual(sem.map(p=>p.nuevos),[1,2]);assert.deepEqual(sem.map(p=>p.activos),[1,3]);
  const mes=C.resumen(D.rows,'mes',{desde:'2026-12-01',hasta:'2026-12-12',corte:D.corte,dias});
  assert.equal(mes[0].nuevos,3);assert.equal(mes[0].cob.total,12);   // días transcurridos hasta el corte, no los 31
});

test('tabla dinámica: un aviso con dos provincias cuenta en las dos (no aditiva)', ()=>{
  const ps=C.periodos('dia','2026-12-10','2026-12-12');
  const p=C.pivot(D.rows,'provincias',ps,'activos');
  const by=Object.fromEntries(p.filas.map(x=>[x.k,x]));
  assert.equal(by.Madrid.total,2);assert.equal(by.Barcelona.total,2);
  assert.deepEqual(by.Barcelona.por,[1,2,2]);
  const n=C.pivot(D.rows,'tipo',ps,'nuevos');assert.deepEqual(n.filas.map(x=>x.k).sort(),['incidencia','obras']);
});
