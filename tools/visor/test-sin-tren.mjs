/* Tramos sin trenes (capas/sin-tren.json) y ubicaciones corregidas del visor, contra los datos del repositorio.
   node --test tools/visor/test-sin-tren.mjs */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {afectada} from './build-sin-tren.mjs';
const J=f=>JSON.parse(fs.readFileSync(new URL('../../'+f,import.meta.url),'utf8'));
const S=J('visor-ferroviario/capas/sin-tren.json'),B=J('tools/rutas/autobus.json').tramos,D=J('visor-ferroviario/datos.json');
const de=id=>S.tramos.find(t=>t.id===id),en=(id,k)=>new RegExp(de(id).estaciones).test(k);
const fids=t=>{let f=0;return t.tramos.map(d=>f+=d);};

test('cada tramo lleva fuente enlazada, fecha de comprobación y ejes de la red actual',()=>{
  assert.equal(S.red,D.rail.features.length);assert.equal(S.tramos.length,B.length);
  for(const t of S.tramos){
    assert.match(t.url,/^https:\/\//,t.id);assert.match(t.desde,/^\d{4}-\d\d-\d\d$/);assert.match(t.comprobado,/^\d{4}-\d\d-\d\d$/);
    assert(t.desde<=t.comprobado,t.id+': comprobado antes de empezar');assert(t.motivo&&t.fuente&&t.km_eje>10,t.id);
    assert(fids(t).every(f=>D.rail.features[f]),t.id);
  }
});
test('Teruel: corte desde el 17-02-2025 en las dos listas y con la línea 610 marcada',()=>{
  assert.equal(de('zaragoza-teruel-sagunt').desde,'2025-02-17');
  assert.equal(J('visor-ferroviario/capas/cortes.json').cortes.find(c=>c.id.startsWith('zaragoza-teruel')).desde,'2025-02-17');
  const km=fids(de('zaragoza-teruel-sagunt')).map(f=>D.rail.features[f].properties).filter(p=>p.line==='610').reduce((a,p)=>a+p.length_m/1000,0);
  assert(km>300,'línea 610: '+km+' km');
});
test('las estaciones con trenes no quedan dentro de un corte',()=>{
  for(const k of ['67200','67010','67211'])assert(en('zaragoza-teruel-sagunt',k),k);          // Teruel, Cariñena, Caudiel
  for(const k of ['04040','65200'])assert(!en('zaragoza-teruel-sagunt',k),k);                 // Zaragoza Delicias, Sagunt
  assert(en('xativa-alcoi','69011'));for(const k of ['69103','69104','69110'])assert(!en('xativa-alcoi',k),k);   // Sueca, Cullera y Gandia: C1 de València
  assert(!en('guadalajara-jalon','70200'));
});
test('ningún eje marcado lleva Cercanías ni alta velocidad en el horario',()=>{
  const T=J('visor-ferroviario/capas/trafico-tramos.json'),c=['Cercanías','Alta velocidad','Avant'].map(n=>T.columnas.indexOf(n)),con=new Set(T.tramos.filter(t=>c.some(i=>t[i]>0)).map(t=>t[0]));
  for(const t of S.tramos)assert.deepEqual(fids(t).filter(f=>con.has(f)),[],t.id);
});
test('el directo Soria–Madrid cuenta como afectado; el que solo pasa por los extremos, no',()=>{
  const soria=B.find(b=>b.id==='soria'),teruel=B.find(b=>b.id==='zaragoza-teruel-sagunt');
  assert(afectada(['82100','17000'],soria));assert(!afectada(['04040','65200'],teruel));
});
test('ubicaciones corregidas: iguales a las de la tabla de estaciones del manual',()=>{
  const C=J('visor-ferroviario/capas/correcciones-estaciones.json').estaciones,M=J('tools/estaciones-renfe/correcciones.json'),I=J('tools/estaciones-renfe/cartociudad.json');
  const cod=new Set(D.stations.features.map(f=>String(f.properties.CODIGO)));
  for(const [k,x] of Object.entries(C)){
    assert(cod.has(k),k);assert(x.motivo,k);
    if(M[k]){if(M[k].provincia!==undefined)assert.equal(x.PROVINCIA,M[k].provincia,k);if(M[k].pais)assert.equal(x.PAIS,M[k].pais,k);}
  }
  assert.equal(C['97015'].PROVINCIA,'TARRAGONA');assert.match(JSON.stringify(I),/"muni":"Salou","prov":"Tarragona"/);
  assert.equal(C['79316'].PAIS,'FRANCIA');assert.equal(C['22402'].PAIS,'PORTUGAL');
});
