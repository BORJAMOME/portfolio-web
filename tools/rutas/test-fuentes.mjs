import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {updateSources,cachedGtfs,atomicFiles} from './fuentes.mjs';
import {gtfsFixture} from './fixture-gtfs.mjs';

const source={tren:{file:'tren.zip',url:'https://example.test/tren.zip'}};
function temp(t){const p=fs.mkdtempSync(path.join(os.tmpdir(),'visor-fuentes-'));
  t.after(()=>{assert.equal(path.dirname(p),path.resolve(os.tmpdir()));fs.rmSync(p,{recursive:true,force:true});});return p;}
const response=()=>new Response(gtfsFixture(),{status:200,headers:{etag:'"v1"'}});
const stamp='2026-11-28T12:00:00.000Z',now=()=>stamp;

test('una descarga válida conserva original, ETag, huella y fecha',async t=>{
  const dir=temp(t),r=await updateSources(source,dir,{fetcher:async()=>response(),now});
  assert.equal(r.status[0].status,'updated');assert.equal(r.sources.tren.etag,'"v1"');
  assert.match(r.sources.tren.sha256,/^[a-f0-9]{64}$/);assert.equal(r.sources.tren.downloaded,stamp);
  assert(fs.readFileSync(path.join(dir,'tren.zip')).equals(gtfsFixture()));
});
test('el CSV oficial con punto y coma y Latin-1 se valida sin alterar sus bytes',async t=>{
  const dir=temp(t),bytes=Buffer.from('"CODIGO";"DESCRIPCION";"LATITUD";"LONGITUD"\n"01003";"Estación";"40";"-3"\n','latin1');
  const r=await updateSources({estaciones:{file:'estaciones.csv',url:'https://example.test/estaciones.csv'}},dir,{fetcher:async()=>new Response(bytes),now});
  assert.equal(r.status[0].status,'updated');assert(fs.readFileSync(path.join(dir,'estaciones.csv')).equals(bytes));
});
test('un 304 reutiliza el original y el procesado sin reescribirlos',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  const raw=fs.statSync(path.join(dir,'tren.zip')).mtimeMs,parsed=fs.statSync(path.join(dir,'tren.zip.parsed')).mtimeMs;
  const r=await updateSources(source,dir,{now,fetcher:async(url,options)=>{
    assert.equal(options.headers['if-none-match'],'"v1"');return new Response(null,{status:304});
  }});
  assert.equal(r.changed,false);assert.equal(fs.statSync(path.join(dir,'tren.zip')).mtimeMs,raw);
  assert.equal(fs.statSync(path.join(dir,'tren.zip.parsed')).mtimeMs,parsed);
});
test('una respuesta 200 idéntica también evita reprocesar',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  const date=fs.statSync(path.join(dir,'tren.zip.parsed')).mtimeMs;
  const r=await updateSources(source,dir,{fetcher:async()=>response(),now});
  assert.equal(r.changed,false);assert.equal(fs.statSync(path.join(dir,'tren.zip.parsed')).mtimeMs,date);
});
test('un error HTTP conserva la copia válida y su fecha real',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  const r=await updateSources(source,dir,{fetcher:async()=>new Response('error',{status:500}),now:()=> '2026-11-29T10:00:00.000Z'});
  assert.equal(r.status[0].status,'fallback');assert.equal(r.sources.tren.downloaded,stamp);
  assert.equal(r.sources.tren.checked,'2026-11-29T10:00:00.000Z');assert.match(r.sources.tren.error,/500/);
  assert(fs.readFileSync(path.join(dir,'tren.zip')).equals(gtfsFixture()));
});
test('HTML, ZIP truncado y GTFS incompleto no sustituyen una copia válida',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  for(const body of ['<html>Error</html>',gtfsFixture().subarray(0,80),gtfsFixture({'routes.txt':'route_id\n'})]){
    const r=await updateSources(source,dir,{fetcher:async()=>new Response(body),now});
    assert.equal(r.status[0].status,'fallback');assert(fs.readFileSync(path.join(dir,'tren.zip')).equals(gtfsFixture()));
  }
});
test('un GTFS bien formado con coordenadas u horas imposibles no sustituye una copia válida',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  const stops=c=>'stop_id,stop_name,stop_lat,stop_lon,parent_station\nO,Origen,'+c+',\nX,Paso,40,1,\nD,Destino,40,2,P\nP,Estacion,40,2,\n';
  const horas=h=>'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nt,08:00:00,08:00:00,O,1,0,1\nt,'+h+','+h+',D,3,1,0\n';
  for(const [cambio,motivo] of [[{'stops.txt':stops('999,0')},/coordenadas/],[{'stops.txt':stops('0,0')},/coordenadas/],[{'stops.txt':stops(',')},/coordenadas/],[{'stop_times.txt':horas('999:59:00')},/imposible/]]){
    const r=await updateSources(source,dir,{fetcher:async()=>new Response(gtfsFixture(cambio)),now});
    assert.equal(r.status[0].status,'fallback');assert.match(r.status[0].error,motivo);assert(fs.readFileSync(path.join(dir,'tren.zip')).equals(gtfsFixture()));
  }
  // Fuera de las descargas con copia de respaldo, una hora suelta no detiene la tarea.
  fs.writeFileSync(path.join(dir,'dia.zip'),gtfsFixture({'stop_times.txt':horas('48:10:00')}));assert.equal(cachedGtfs(path.join(dir,'dia.zip')).trips.length,1);
  // Un nodo genérico (location_type 3) puede ir sin coordenadas; una parada, no.
  const nodo=t=>'stop_id,stop_name,stop_lat,stop_lon,parent_station,location_type\nO,Origen,40,0,,0\nX,Paso,40,1,,0\nD,Destino,40,2,P,0\nP,Estacion,40,2,,1\nN,Nodo,,,P,'+t+'\n';
  for(const [t,estado] of [['3','updated'],['0','fallback']])assert.equal((await updateSources(source,dir,{fetcher:async()=>new Response(gtfsFixture({'stops.txt':nodo(t)})),now})).status[0].status,estado);
  // Un tren que llega de madrugada sí vale.
  assert.equal((await updateSources(source,dir,{fetcher:async()=>new Response(gtfsFixture({'stop_times.txt':horas('25:40:00')})),now})).status[0].status,'updated');
});
test('sin copia válida un fallo es explícito y no deja una descarga parcial',async t=>{
  const dir=temp(t);
  await assert.rejects(updateSources(source,dir,{fetcher:async()=>new Response('<html>Error</html>'),now}),/no hay copia válida/);
  assert(!fs.existsSync(path.join(dir,'tren.zip')));assert(!fs.existsSync(path.join(dir,'meta.json')));
});
test('si falla otra entrada del lote no se activa la primera a medias',async t=>{
  const dir=temp(t),sources={...source,otra:{file:'otra.zip',url:'https://example.test/otra.zip'}};
  await assert.rejects(updateSources(sources,dir,{fetcher:async url=>url.endsWith('/tren.zip')?response():new Response('error',{status:500}),now}));
  assert(!fs.existsSync(path.join(dir,'tren.zip')));assert(!fs.existsSync(path.join(dir,'meta.json')));
});
test('un 304 con el original dañado fuerza una descarga completa',async t=>{
  const dir=temp(t);await updateSources(source,dir,{fetcher:async()=>response(),now});
  fs.writeFileSync(path.join(dir,'tren.zip'),'roto');let calls=0;
  const r=await updateSources(source,dir,{now,fetcher:async(url,options)=>{
    calls++;if(calls===1)return new Response(null,{status:304});
    assert(!options.headers['if-none-match']);return response();
  }});
  assert.equal(calls,2);assert.notEqual(r.status[0].status,'fallback');
  assert(fs.readFileSync(path.join(dir,'tren.zip')).equals(gtfsFixture()));
});
test('un procesado corrupto se reconstruye desde el ZIP válido',async t=>{
  const dir=temp(t),file=path.join(dir,'tren.zip');fs.writeFileSync(file,gtfsFixture());
  cachedGtfs(file);fs.writeFileSync(file+'.parsed','roto');
  const g=cachedGtfs(file);assert.equal(g.trips[0].trip_short_name,'02075');
  assert.equal(g.stop_times.pickup_type[1],'1');assert.equal(g.stop_times.drop_off_type[1],'1');
});
test('actualizar solo Renfe conserva los metadatos de otras fuentes',async t=>{
  const dir=temp(t);fs.writeFileSync(path.join(dir,'meta.json'),JSON.stringify({otra:{etag:'otra-edicion',downloaded:stamp}}));
  await updateSources(source,dir,{fetcher:async()=>response(),now});
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'meta.json'))).otra.etag,'otra-edicion');
});
test('un fallo de escritura revierte los archivos anteriores del lote',t=>{
  const dir=temp(t),a=path.join(dir,'a'),b=path.join(dir,'b');fs.writeFileSync(a,'anterior A');fs.writeFileSync(b,'anterior B');
  const rename=fs.renameSync;let n=0;
  const mock=t.mock.method(fs,'renameSync',(...args)=>{if(++n===2)throw new Error('fallo simulado');return rename(...args);});
  assert.throws(()=>atomicFiles([[a,'nuevo A'],[b,'nuevo B']]),/fallo simulado/);mock.mock.restore();
  assert.equal(fs.readFileSync(a,'utf8'),'anterior A');assert.equal(fs.readFileSync(b,'utf8'),'anterior B');
  assert(!fs.readdirSync(dir).some(f=>f.includes('.tmp-')));
});
