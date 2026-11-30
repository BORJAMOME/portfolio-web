import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {dimensions,filename,splitRows,uniformScale,northArrow,waitMap}=createRequire(import.meta.url)('../../visor-ferroviario/export-map.js');

test('A4 y A3 conservan tamaño y orientación; la salida móvil respeta su presupuesto',()=>{
  assert.deepEqual(dimensions('A4','landscape',150),{mmW:297,mmH:210,dpi:150,W:1754,H:1240});
  for(const paper of ['A4','A3'])for(const orientation of ['portrait','landscape'])for(const dpi of [150,300])for(const mobile of [false,true]){
    const d=dimensions(paper,orientation,dpi,mobile);
    assert.ok(d.W*d.H<=(mobile?12e6:24e6));assert.ok(Math.max(d.W,d.H)<=(mobile?4096:8192));
    assert.ok(d.dpi>0&&d.dpi<=dpi);assert.ok(Math.abs(d.W/d.H-d.mmW/d.mmH)<.002);
  }
});
test('los nombres de archivo conservan el título sin rutas ni caracteres problemáticos',()=>{
  assert.equal(filename('Ávila / León: red 2026'),'avila-leon-red-2026');
  assert.equal(filename('../../'),'mapa-ferroviario');assert.equal(filename('a'.repeat(100)).length,75);
});
test('la paginación conserva todas las filas y su orden sin exceder la hoja',()=>{
  const rows=Array.from({length:71},(_,i)=>({id:i,height:4+i%5})),pages=splitRows(rows,50);
  assert.deepEqual(pages.flat(),rows);assert.ok(pages.every(p=>p.reduce((s,r)=>s+r.height,0)<=50));
  assert.deepEqual(splitRows([],50),[]);
});
test('la escala métrica solo se dibuja en planta; el norte gira con el mapa',()=>{
  assert.equal(uniformScale(false,0),true);assert.equal(uniformScale(false,55),false);assert.equal(uniformScale(true,0),false);
  const north=northArrow(90);assert.ok(Math.abs(north.lines[0][0][0]-5)<1e-8);assert.ok(Math.abs(north.lines[0][0][1])<1e-8);
});
const fake=(loaded)=>({getStyle:()=>({sources:{rail:{type:'geojson'},basemap:{type:'vector'}},layers:[{source:'rail'},{source:'basemap'}]}),isSourceLoaded:id=>id==='rail'&&loaded()});
test('se espera a los datos activos sin quedar bloqueado por el fondo externo',async()=>{
  let loaded=false;setTimeout(()=>{loaded=true;},40);await waitMap(fake(()=>loaded),{timeout:1000});assert.equal(loaded,true);
});
test('cancelar interrumpe la espera y una capa bloqueada da un error con su nombre',async()=>{
  const c=new AbortController();const pending=waitMap(fake(()=>false),{signal:c.signal});c.abort();await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(waitMap(fake(()=>false),{timeout:1}),/rail/);
});
