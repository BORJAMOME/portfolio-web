import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {contains,centroid,distance} from './build-cruces.mjs';
const require=createRequire(import.meta.url),C=require('../../visor-ferroviario/cruces-core.js');
const read=name=>JSON.parse(fs.readFileSync(new URL('../../visor-ferroviario/capas/'+name,import.meta.url),'utf8'));

test('Los valores cero se conservan; los faltantes y ámbitos no cubiertos no se convierten en cero',()=>{
  const row={p:[1000,2000],o:[250,null],r:[0,null]},rail={covered:true,calls:[0,20,30],stations:[0,1,1],nearest:[2,3,null]};
  assert.equal(C.xValue('income',row,0,1),0);assert.equal(C.xValue('income',row,1,1),null);
  assert.equal(C.xValue('older',row,0,1),25);assert.equal(C.xValue('older',row,1,1),null);
  assert.equal(C.yValue('calls',row,rail,0,'weekday'),0);
  assert.equal(C.yValue('calls',row,{...rail,covered:false},0,'weekday'),null);
  assert.equal(C.yValue('distance',row,rail,0,'sunday'),null);
});
test('Las tasas y variaciones usan el denominador municipal del año seleccionado',()=>{
  const row={p:[1000,2000],o:[250,600]},rail={covered:true,calls:[20,10,5]};
  assert.equal(C.yValue('rate',row,rail,0,'weekday'),200);
  assert.equal(C.yValue('rate',row,rail,1,'weekday'),100);
  assert.equal(C.xValue('growth',row,1,1),100);assert.equal(C.xValue('growth',row,0,1),null);
  assert.equal(C.xValue('density',row,1,10),200);
});
test('La clasificación separa ausencia de paradas de oferta positiva sin perder los empates',()=>{
  const s=C.scale([0,0,0,0,0,0,5,10,20],true);
  assert.equal(s.kind,'zero');assert.equal(C.bin(0,s),0);assert.equal(C.bin(5,s),1);assert.equal(C.bin(20,s),2);assert.equal(C.bin(null,s),-1);
  assert.equal(C.bin(7,C.scale([7,7,7])),1);assert.equal(C.bin(1,C.scale([])),-1);
});
test('El estado compartible rechaza coerciones, claves ajenas e identificadores inválidos',()=>{
  const state=C.normalize({on:'true',x:'__proto__',y:'constructor',year:'2026',province:'<img>',q:'a'.repeat(100),selected:['01059','01059','<script>',1059],log:'false'});
  assert.equal(state.on,false);assert.equal(state.x,'income');assert.equal(state.y,'calls');assert.equal(state.year,2024);assert.equal(state.province,'');assert.equal(state.q.length,80);assert.deepEqual(state.selected,['01059']);assert.equal(state.log,false);
});
test('La correlación no se calcula con varianza cero o valores ausentes',()=>{
  assert.equal(C.summary([{x:1,y:2},{x:2,y:4},{x:3,y:6},{x:null,y:8}]).r,1);
  assert.equal(C.summary([{x:1,y:2},{x:1,y:4}]).r,null);
  assert.equal(C.summary([]).n,0);
});
test('CSV: periodos de fin de semana, comillas, nulos, decimales y protección frente a fórmulas',()=>{
  const data=C.csv([{id:'01001',name:'=HYPERLINK("x")',province:'Araba',x:null,y:0}],C.normalize({year:2024,day:'saturday'}),{income:{url:'https://www.ine.es/jaxiT3/Tabla.htm?t=30824'}},{reference:{laborable:'2026-12-02',sabado:'2026-12-05',domingo:'2026-12-06'}});
  assert.ok(data.startsWith('\ufeff'));assert.ok(data.includes("'="));assert.ok(data.includes('"2026-12-05"'));assert.ok(!data.includes('undefined'));assert.ok(data.includes('"Renta neta por persona";;"€/persona/año"'));assert.ok(data.includes(';0;'));
});
test('La asignación espacial respeta huecos y el centroide del polígono mayor',()=>{
  const g={type:'Polygon',coordinates:[[[0,0],[4,0],[4,4],[0,4],[0,0]],[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
  assert.equal(contains([.5,.5],g),true);assert.equal(contains([1.5,1.5],g),false);assert.equal(contains([5,5],g),false);
  const c=centroid(g);assert.ok(Math.abs(c[0]-61/30)<1e-12&&Math.abs(c[1]-61/30)<1e-12,'El hueco desplaza el centroide por su superficie');
  assert.deepEqual(centroid({...g,coordinates:g.coordinates.map(r=>r.toReversed())}),c,'La orientación de los anillos no cambia el centroide');
  assert.ok(Math.abs(distance([0,0],[0,1])-111.195)<.01);
});
test('Datos publicados: códigos únicos, total nacional 2026, valores de referencia y ocho grupos de edad',()=>{
  const ine=read('cruces-ine.json'),demo=read('demografia.json'),rows=Object.values(ine.rows);
  assert.equal(rows.length,8132);assert.equal(new Set(demo.municipalities.features.map(f=>f.properties.id)).size,8132);
  assert.equal(rows.reduce((n,r)=>n+r.p[5],0),49618622);assert.equal(ine.rows['01059'].p[5],262657);assert.equal(ine.rows['02001'].r[3],14781);
  assert.equal(rows.filter(r=>r.r[3]!==null).length,8052);
  assert.ok(rows.every(r=>r.o[5]>=0&&r.o[5]<=r.p[5]));assert.equal(demo.meta.municipalityDate,'2026-01-01');
  assert.equal(ine.meta.older.filters.filter(f=>!ine.meta.population.filters.includes(f)).length,8);
});
test('La oferta coincide con las referencias semanales y conserva sin dato los territorios no cubiertos',()=>{
  const rail=read('cruces-oferta.json'),offer=read('estaciones-oferta.json');
  assert.deepEqual(rail.meta.reference,offer.referencia);assert.equal(Object.keys(rail.rows).length,8132);
  assert.equal(rail.rows['07040'].covered,false);assert.equal(rail.rows['35016'].covered,false);assert.equal(rail.rows['28079'].covered,true);
  assert.ok(rail.rows['28079'].calls[0]>1000);assert.ok(rail.rows['17087'].calls[0]>0);
  assert.ok(Object.values(rail.rows).every(r=>r.calls.every(n=>Number.isInteger(n)&&n>=0)&&r.stations.every(n=>Number.isInteger(n)&&n>=0)));
});

test('el color más intenso cae en la situación desfavorable sin tren', ()=>{
  const at=(x,y,a,b)=>C.colorsFor({x,y})[b*3+a];
  assert.equal(at('older','calls',2,0),'#812208');
  assert.equal(at('income','calls',0,0),'#812208');
  assert.equal(at('older','distance',2,2),'#812208');
});

test('las brechas ponderan habitantes y no municipios', ()=>{
  const state={x:'older',y:'calls'};
  const rows=[{id:'a',x:35,y:0,population:100},{id:'b',x:35,y:5,population:900},{id:'c',x:10,y:0,population:50},{id:'d',x:25,y:40,population:50}];
  const classes=C.classify(rows,state),{groups,total}=C.gaps(rows,classes,state);
  assert.deepEqual(classes.x.cuts,[20,30]);
  assert.equal(groups[2].share,0.1);
  assert.equal(groups[0].share,1);
  assert.equal(total.populationWithout,150);
  assert.deepEqual(C.focus(rows,classes,state).map(r=>r.id),['a']);
});

test('el titular nombra el territorio, la diferencia no juzga y el eje no redondea a cero', ()=>{
  assert.equal(C.scopeText({q:'',province:''},'',8132),'');
  assert.equal(C.scopeText({q:'',province:'44'},'Teruel',236),'En la provincia de Teruel');
  assert.equal(C.scopeText({q:'madrid',province:''},'',7),'En los 7 municipios filtrados');
  assert.match(C.gapText('> 1271','≤ 220','habitantes',-64.1),/64,1 puntos menor/);
  assert.match(C.gapText('> 30','≤ 20','%',39.3),/39,3 puntos mayor/);
  assert.equal(C.tickText(0.01),'0,01');
});
