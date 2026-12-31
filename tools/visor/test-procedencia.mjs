/* Procedencia de los datos del visor (D-04, D-10, D-11 y Q-07 de la auditoría): cada fichero publicado tiene ficha en
   procedencia.json, con sus fuentes, licencia, fecha, vigencia y generador. Sin red.
   node --test tools/visor/test-procedencia.mjs            comprobaciones de cada PR
   node tools/visor/test-procedencia.mjs --hoy [AAAA-MM-DD] antigüedad: sale con error si caduca lo que se renueva solo y
                                                            avisa de lo manual que toca revisar (tarea semanal) */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),V='visor-ferroviario/';
const leer=f=>fs.readFileSync(path.join(ROOT,f),'utf8'),J=f=>JSON.parse(leer(V+f)),P=JSON.parse(leer('tools/visor/procedencia.json'));
const patron=f=>f.replace(/\b\d{4}-\d\d(?=\.json$)/,'AAAA-MM'),dia=s=>/^\d{8}$/.test(s)?s.replace(/(....)(..)(..)/,'$1-$2-$3'):String(s??'').slice(0,10);
// La fecha de un fichero: la escrita en su ficha o la del campo que indica `fecha_en` (con # si está en otro fichero).
const fecha=(f,x)=>{if(x.fecha)return x.fecha;if(!x.fecha_en)return null;const [g,c]=x.fecha_en.includes('#')?x.fecha_en.split('#'):[f,x.fecha_en];return dia(c.split('.').reduce((o,k)=>o?.[k],J(g)));};
const DIA=/^20\d\d-\d\d-\d\d$/;

const i=process.argv.indexOf('--hoy');
if(i>0){
  const hoy=process.argv[i+1]||new Date().toISOString().slice(0,10),dias=d=>Math.round((Date.parse(hoy)-Date.parse(d))/864e5),mal=[],avisos=[];
  const h=J('capas/horarios.json').meta,r=J('capas/rutas.json');
  if(hoy>h.end)mal.push('capas/horarios.json: los horarios del buscador terminaron el '+h.end);
  if(dias(r.referencia.semana)>14)mal.push('capas/rutas.json: la semana de referencia ('+r.referencia.semana+') tiene '+dias(r.referencia.semana)+' días');
  // La tarea semanal tarda horas en arrancar algunos lunes: 10 días dejan pasar una ejecución tardía, no una perdida.
  for(const [f,n] of [['capas/rutas.json',10],['capas/servicios.json',10],['capas/incidencias.json',10],['capas/avisos/indice.json',10],['capas/retrasos/indice.json',10]]){const d=fecha(f,P.ficheros[f]);if(dias(d)>n)mal.push(f+': sin datos nuevos desde el '+d);}
  for(const [f,x] of Object.entries(P.ficheros))if(x.revisar_dias&&dias(x.fecha)>x.revisar_dias)avisos.push(f+': es del '+x.fecha+' y toca revisarlo cada '+x.revisar_dias+' días');
  for(const m of avisos)console.log('::warning::Datos del visor · '+m);
  for(const m of mal)console.log('::error::Datos del visor · '+m);
  if(!mal.length)console.log('✓ '+hoy+': horarios hasta el '+h.end+', semana de referencia '+r.referencia.semana+'; '+avisos.length+' ficheros manuales por revisar.');
  process.exitCode=mal.length?1:0;
}else{
  const datos=execFileSync('git',['ls-files','-z','--',V],{cwd:ROOT,encoding:'utf8'}).split('\0').filter(f=>/\.(geo)?json$/.test(f)).map(f=>f.slice(V.length)).filter(f=>!/^(styles|terrain-ign|vendor)\//.test(f));
  test('D-04 · cada fichero de datos publicado tiene ficha, y no hay fichas de ficheros que ya no están',()=>{
    assert(datos.length>45,'ficheros: '+datos.length);const vistos=new Set(datos.map(patron));
    assert.deepEqual([...vistos].filter(f=>!P.ficheros[f]),[]);assert.deepEqual(Object.keys(P.ficheros).filter(f=>!vistos.has(f)),[]);
  });
  test('D-04 · cada ficha dice de dónde sale, de cuándo es, hasta cuándo vale y quién la genera',()=>{
    for(const [f,x] of Object.entries(P.ficheros)){
      assert(x.fuentes?.length&&x.fuentes.every(k=>P.fuentes[k]),f+': fuentes');assert(x.vigencia,f+': vigencia');assert(['manual','semanal','diaria'].includes(x.cadencia),f);
      if(f.includes('AAAA-MM'))continue;assert.match(fecha(f,x)??'',DIA,f+': fecha');
    }
    const usadas=new Set(Object.values(P.ficheros).flatMap(x=>x.fuentes));assert.deepEqual(Object.keys(P.fuentes).filter(k=>!usadas.has(k)),[]);
  });
  test('D-10 · el generador está en el repositorio, o consta en cuál está, con qué versión y la huella de cada script',()=>{
    for(const [f,x] of Object.entries(P.ficheros)){const g=x.generador;
      if(typeof g==='string'){const m=g.match(/tools\/[\w./-]+\.(?:mjs|py)|visor-ferroviario\/[\w./-]+\.md/);assert(m||/^a mano/.test(g),f+': '+g);if(m)assert(fs.existsSync(path.join(ROOT,m[0])),f+': no existe '+m[0]);}
      else{assert.match(g.commit,/^[0-9a-f]{40}$/,f);assert(g.repositorio,f);const s=Object.entries(g.scripts);assert(s.length,f);for(const [n,h] of s)assert.match(h,/^[0-9a-f]{64}$/,f+': '+n);}}
  });
  test('D-11 · un fichero manual que cambia obliga a revisar su ficha (sha256 con finales de línea LF)',()=>{
    for(const [f,x] of Object.entries(P.ficheros)){if(x.cadencia!=='manual'){assert(!x.sha256,f);continue;}
      assert(x.revisar_dias>0,f);assert.equal(createHash('sha256').update(leer(V+f).replaceAll('\r\n','\n')).digest('hex'),x.sha256,f+' ha cambiado: revisar fecha, fuentes y sha256 en tools/visor/procedencia.json');}
  });
  test('Q-07 · cada fuente declara su licencia o dice que no consta y qué se sabe',()=>{
    for(const [k,s] of Object.entries(P.fuentes)){assert(s.titular&&s.nombre,k);assert(['oficial','comunitaria','tercero'].includes(s.tipo),k);assert.match(s.comprobada,DIA,k);
      assert(s.licencia?/^https:\/\//.test(s.licencia_url):s.licencia===null&&s.licencia_nota?.length>40,k+': licencia');}
    for(const f of ['velocidades','electrificacion'])assert.match(J('capas/'+f+'.json').fuentes.rinf.licencia,/sin licencia abierta expresa/,f);
    // Adif permite cualquier uso de su catálogo de líneas con esta mención exacta.
    assert.match(leer(V+'atlas.js'),/© Administrador de infraestructuras ferroviarias/);
  });
  test('F-09 · los atributos que transcribe el Atlas Estratégico no se presentan como descarga oficial de Adif',()=>{
    for(const f of ['capas/lineas-adif.json','capas/ejes.json'])assert.equal(P.fuentes[P.ficheros[f].fuentes[0]].tipo,'tercero',f);
    assert(leer(V+'atlas-fichas.mjs').includes('Atlas Estratégico de España transcribe de Adif'));
  });
}
