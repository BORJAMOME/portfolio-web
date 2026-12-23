// Pruebas del índice y las cuentas de trenes de la página «Incidencias»: node --test tools/rutas/retrasos-indice.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {construir,serializar} from './retrasos-indice.mjs';
const C=createRequire(import.meta.url)('../../manual-estudio/retrasos-calc.js');

const rutas={estaciones:[{n:'MADRID-CHAMARTÍN',pr:'Madrid',ca:'Madrid, Comunidad de'},{n:'VALLADOLID',pr:'Valladolid',ca:'Castilla y León'},{n:'SEGOVIA AV',pr:'Segovia',ca:'Castilla y León'}],
  rutas:[{id:'renfe|AVE|17000|10600',src:'renfe',o:0,d:1,est:[0,2,1],tx:{fam:'av',reg:'comercial',amb:'nacional',ejes:['norte']}},
    {id:'renfe|Avant|17000|10600',src:'renfe',o:0,d:1,est:[0,1],tx:{fam:'av',reg:'osp-age',amb:'nacional',ejes:['norte']}}]};
const v=(...x)=>x;   // prog, vistos, canc, contra, ret5, ret15, sup, doc
const meses=[{dias:{
  '2026-12-14':{validez:{ld:{n:240,valido:true},cer:{valido:true}},rutas:{'renfe|AVE|17000|10600':v(10,8,1,0,2,1,0,0),'renfe|Avant|17000|10600':v(20,10,0,1,5,0,0,0),'cer|10|C5':v(99,99,0,0,0,0,0,0)}},
  '2026-12-15':{validez:{ld:{n:100,valido:false}},rutas:{'renfe|AVE|17000|10600':v(10,9,0,0,0,0,0,0)}},
  '2026-12-21':{validez:{ld:{n:240,valido:true}},rutas:{'renfe|AVE|17000|10600':v(10,6,2,0,3,3,0,1),'renfe|Media|1|2':v(4,2,0,0,0,0,0,0),'renfe|Regional|10600|2':v(1,1,0,0,0,0,0,0)}}}}];
const I=JSON.parse(serializar(construir(meses,rutas)));

test('índice: solo AV/LD/MD, solo días válidos, territorio y corredor desde rutas.json', ()=>{
  assert.deepEqual(I.rutas.map(r=>r.id),['renfe|AVE|17000|10600','renfe|Avant|17000|10600','renfe|Media|1|2','renfe|Regional|10600|2']);
  assert.deepEqual(Object.keys(I.series),['2026-12-14','2026-12-21']);
  assert.equal(I.dias['2026-12-15'].valido,false);assert.equal(I.seguimiento.validos,2);
  const ave=I.rutas[0];assert.equal(ave.origen,'Madrid-Chamartín');assert.deepEqual(ave.corredores,['Norte']);
  assert.deepEqual(ave.provincias,['Madrid','Segovia','Valladolid']);assert.equal(I.rutas[1].regimen,'Obligación de servicio público (Estado)');
  assert.equal(I.rutas[2].fuera,true);assert.equal(I.rutas[2].origen,'1');
  assert.deepEqual([I.rutas[3].origen,I.rutas[3].destino,I.rutas[3].provincias],['Valladolid','2',['Valladolid']]);   // fuera del horario: nombre por el código
});

test('resumen semanal: suma solo días válidos; tasas con su denominador correcto', ()=>{
  const r=C.resumen(I,'semana');
  assert.deepEqual(r.map(p=>[p.f,p.dias,p.validos]),[['2026-12-14',7,1],['2026-12-21',1,1]]);
  assert.deepEqual(r[0].v,[30,18,1,1,7,1,0,0]);              // el 15 (no válido) no suma
  assert.equal(r[0].t.visto,18/30);assert.equal(r[0].t.canc,1/19);assert.equal(r[0].t.ret5,7/18);
  const soloAve=C.resumen(I,'semana',(i)=>i===0);assert.deepEqual(soloAve[1].v,[10,6,2,0,3,3,0,1]);
});

test('por ruta y tasas sin denominador = null (no 0 %)', ()=>{
  const t=C.porRuta(I,null);assert.deepEqual(t[0].v,[20,14,3,0,5,4,0,1]);assert.equal(t[0].dias,2);
  assert.equal(C.tasas([0,0,0,0,0,0,0,0]).ret5,null);
});
