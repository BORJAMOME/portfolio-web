/* Pruebas G01–G08 de la especificación v3 (datos y generación). Contrastan Python (tools/visor/servicios/calendario.py)
   y Node (tools/rutas/gtfs.mjs) sobre el MISMO fichero, más comprobaciones sobre los derivados publicados.
   Los GTFS sintéticos solo existen en una carpeta temporal y nunca se publican.
       node --test tools/visor/test-gtfs-reglas.mjs
   La regresión del 02075 usa un extracto real versionado; con FERRO_GTFS=<carpeta con renfe-avld.zip>, además el GTFS entero. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readGtfs, serviceDays, minutes, commercial, direct} from '../rutas/gtfs.mjs';
import {validate, install} from './fuentes-seguras.mjs';
import {createRequire} from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SVC = path.join(HERE, 'servicios');
const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ferro-g-'));
const py = (...args) => JSON.parse(execFileSync(PY, ['-X', 'utf8', path.join(SVC, 'reglas_helper.py'), ...args], {cwd: SVC, encoding: 'utf8', maxBuffer: 1 << 26}));
const pyRun = (...args) => execFileSync(PY, ['-X', 'utf8', ...args], {cwd: SVC, encoding: 'utf8', maxBuffer: 1 << 26});
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// GTFS sintético: un servicio solo por excepciones (sin calendar), uno semanal con alta, baja, festivo y cambio de mes,
// y un tren con paso 1/1, solo bajada 1/0, solo subida 0/1 y hora 25:10.
const SPEC = {
  agency: [{agency_id: 'X', agency_name: 'Prueba', agency_url: 'https://example.invalid', agency_timezone: 'Europe/Madrid'}],
  routes: [{route_id: 'R', agency_id: 'X', route_short_name: 'Regional', route_long_name: 'Prueba', route_type: '2'}],
  stops: ['A', 'B', 'C', 'D', 'E'].map((s, i) => ({stop_id: s, stop_name: 'Parada ' + s, stop_lat: String(40 + i / 10), stop_lon: String(-3 - i / 10)})),
  trips: [{route_id: 'R', service_id: 'EXC', trip_id: 'T1', trip_short_name: '00123', shape_id: ''},
          {route_id: 'R', service_id: 'SEM', trip_id: 'T2', trip_short_name: '', shape_id: ''}],
  stop_times: [
    ['T1', 'A', '1', '0', '0', '23:50:00'], ['T1', 'B', '2', '1', '1', '24:20:00'], ['T1', 'C', '3', '1', '0', '24:45:00'],
    ['T1', 'D', '4', '0', '1', '25:10:00'], ['T1', 'E', '5', '0', '0', '25:40:00'],
    ['T2', 'A', '1', '0', '0', '08:00:00'], ['T2', 'E', '2', '0', '0', '09:00:00']
  ].map(([trip_id, stop_id, stop_sequence, pickup_type, drop_off_type, t]) => ({trip_id, arrival_time: t, departure_time: t, stop_id, stop_sequence, pickup_type, drop_off_type})),
  calendar_dates: [
    {service_id: 'EXC', date: '20261208', exception_type: '1'},
    {service_id: 'SEM', date: '20261127', exception_type: '2'},   // baja de un viernes
    {service_id: 'SEM', date: '20261129', exception_type: '1'},   // alta de un domingo
    {service_id: 'SEM', date: '20261208', exception_type: '2'}    // festivo (Inmaculada)
  ]
};
const CAL = {calendar: [{service_id: 'SEM', monday: '1', tuesday: '1', wednesday: '1', thursday: '1', friday: '1', saturday: '0', sunday: '0', start_date: '20261124', end_date: '20261209'}]};
const spec = path.join(TMP, 'spec.json'), zip = path.join(TMP, 'prueba.zip');
fs.writeFileSync(spec, JSON.stringify({...SPEC, ...CAL}));
execFileSync(PY, ['-X', 'utf8', path.join(SVC, 'reglas_helper.py'), 'build', spec, zip], {cwd: SVC});
const P = py('rules', zip);
const G = readGtfs(zip), N = serviceDays(G);
const nodeTrip = tid => {
  const st = G.stop_times, rows = [];
  for (let i = 0; i < st.trip_id.length; i++) if (st.trip_id[i] === tid) rows.push({stop: st.stop_id[i], seq: +st.stop_sequence[i], pickup: st.pickup_type[i], dropoff: st.drop_off_type[i], t: st.departure_time[i]});
  rows.sort((a, b) => a.seq - b.seq);
  return {rows, ...commercial(rows)};
};

test('G01 Calendario solo por excepciones: se programa sin calendar y no da validez nula', () => {
  assert.deepEqual([...N.get('EXC')], ['2026-12-08']);
  assert.deepEqual(P.dates.EXC, ['2026-12-08']);
  assert.deepEqual(P.trips.T1.validity, {from: '2026-12-08', to: '2026-12-08', weekdays: 1, days: 1});
});
test('G02 Altas, bajas, festivo, cambio de mes y 25:10: Python y Node coinciden', () => {
  const node = [...N.get('SEM')].sort();
  assert.deepEqual(node, P.dates.SEM);
  assert.ok(!node.includes('2026-11-27'), 'la baja elimina el día');
  assert.ok(node.includes('2026-11-29'), 'el alta incorpora el día');
  assert.ok(!node.includes('2026-12-08'), 'festivo dado de baja');
  assert.ok(node.includes('2026-12-01') && node.includes('2026-11-30'), 'cambio de mes');
  assert.equal(minutes('25:10:00'), 1510);
  assert.deepEqual(nodeTrip('T1').rows.map(r => minutes(r.t)), P.trips.T1.minutes);
  assert.equal(P.trips.T1.minutes[3], 1510);
});
test('G03 Permisos comerciales: 1/1 paso, 1/0 solo bajada, 0/1 solo subida; conexión directa', () => {
  const n = nodeTrip('T1');
  assert.deepEqual(n.calls.map(c => [c.stop, c.board, c.alight]), P.trips.T1.calls);
  assert.deepEqual(n.via.map(c => c.stop), ['B']);
  assert.deepEqual(P.trips.T1.via, ['B']);
  const idx = s => n.calls.findIndex(c => c.stop === s);
  assert.equal(direct(n.calls, idx('A'), idx('C')), true);    // A sube, C baja
  assert.equal(direct(n.calls, idx('C'), idx('E')), false);   // C solo bajada: no se sube
  assert.equal(direct(n.calls, idx('A'), idx('D')), false);   // D solo subida: no se baja
  assert.equal(direct(n.calls, idx('D'), idx('E')), true);
});
const REAL = process.env.FERRO_GTFS || path.resolve(ROOT, '../manual-ferrocarriles/mapa/gtfs/2026-11-28');
const EXTRACTO = path.join(TMP, '02075.zip');
fs.writeFileSync(path.join(TMP, '02075.json'), JSON.stringify(JSON.parse(fs.readFileSync(path.join(SVC, 'fuentes/gtfs-02075.json'), 'utf8')).gtfs));
execFileSync(PY, ['-X', 'utf8', path.join(SVC, 'reglas_helper.py'), 'build', path.join(TMP, '02075.json'), EXTRACTO], {cwd: SVC});
for (const file of [EXTRACTO, path.join(REAL, 'renfe-avld.zip')].filter(f => fs.existsSync(f))) test('G03 Regresión real 02075 (' + path.basename(file) + '): Puertollano y Ciudad Real son pasos sin parada en Python y en Node', () => {
  const pr = py('rules', file, '02075');
  const g = readGtfs(file), st = g.stop_times, trips = new Set(g.trips.filter(t => t.trip_short_name.trim() === '02075').map(t => t.trip_id));
  assert.ok(trips.size > 0);
  for (const tid of trips) {
    const rows = [];
    for (let i = 0; i < st.trip_id.length; i++) if (st.trip_id[i] === tid) rows.push({stop: st.stop_id[i].trim(), seq: +st.stop_sequence[i], pickup: st.pickup_type[i], dropoff: st.drop_off_type[i]});
    rows.sort((a, b) => a.seq - b.seq);
    const c = commercial(rows);
    assert.deepEqual(c.via.map(x => x.stop).sort(), ['37200', '37300']);
    assert.deepEqual(c.calls.map(x => [x.stop, x.board, x.alight]), pr.trips[tid].calls);
  }
});
/* Contra el GTFS del que sale servicios.json, no contra el extracto: las paradas del 02075 pueden cambiar con los horarios.
   Ese GTFS solo está en la tarea semanal (.cache/rutas) o en un equipo con la misma descarga. */
const ACTUAL = path.join(ROOT, '.cache/rutas/renfe.zip'), CAPAS = path.join(ROOT, 'visor-ferroviario/capas');
const ENTRADA = JSON.parse(fs.readFileSync(path.join(CAPAS, 'servicios.manifest.json'), 'utf8')).inputs['renfe-national'].sha256;
test('G03 servicios.json tiene las paradas y los pasos del 02075 del GTFS del que sale', {skip: !(fs.existsSync(ACTUAL) && sha(ACTUAL) === ENTRADA) && 'sin el GTFS de esta edición (se comprueba en la tarea semanal)'}, () => {
  const g = readGtfs(ACTUAL), st = g.stop_times, porTren = new Map(g.trips.filter(t => t.trip_short_name.trim() === '02075').map(t => [t.trip_id, []]));
  for (let i = 0; i < st.trip_id.length; i++) porTren.get(st.trip_id[i])?.push({stop: st.stop_id[i].trim(), seq: +st.stop_sequence[i], pickup: st.pickup_type[i], dropoff: st.drop_off_type[i]});
  const clave = (paradas, pasos) => paradas.join() + '|' + [...pasos].sort().join(), id = s => s.split(':').pop();
  const deRenfe = new Set([...porTren.values()].map(rows => { const c = commercial(rows.sort((a, b) => a.seq - b.seq)); return clave(c.calls.map(x => x.stop), c.via.map(x => x.stop)); }));
  const s = JSON.parse(fs.readFileSync(path.join(CAPAS, 'servicios.json'), 'utf8'));
  for (const v of s.variants.filter(v => v.source === 'renfe-national' && v.numbers?.includes('02075'))) assert.ok(deRenfe.has(clave(v.calls.map(c => id(c.s)), (v.via || []).map(id))), v.id);
});
test('G04 Huella y edición: cambiar los bytes de la entrada cambia la huella y la procedencia del derivado', () => {
  const zip2 = path.join(TMP, 'prueba2.zip');
  const spec2 = JSON.parse(fs.readFileSync(spec, 'utf8'));
  spec2.stops[0].stop_name = 'Parada A modificada';
  fs.writeFileSync(path.join(TMP, 'spec2.json'), JSON.stringify(spec2));
  execFileSync(PY, ['-X', 'utf8', path.join(SVC, 'reglas_helper.py'), 'build', path.join(TMP, 'spec2.json'), zip2], {cwd: SVC});
  assert.notEqual(sha(zip), sha(zip2));
  const out = f => { const o = path.join(TMP, path.basename(f) + '.catalog.json'); pyRun('preparar_servicios.py', '--national', f, '--commuter', f, '--out', o, '--cutoff', '2026-11-28'); return JSON.parse(fs.readFileSync(o, 'utf8')); };
  const a = out(zip), b = out(zip2);
  assert.equal(a.sources['renfe-national'].sha256, sha(zip));
  assert.equal(b.sources['renfe-national'].sha256, sha(zip2));
  // Derivado publicado: hereda la huella real de su entrada (no la edición curada antigua).
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/servicios.json'), 'utf8'));
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/servicios.manifest.json'), 'utf8'));
  assert.equal(s.meta.sources['renfe-national'].sha256, m.inputs['renfe-national'].sha256);
  assert.equal(s.meta.sources['renfe-national'].imported, true);
  // REAL es una captura histórica para la regresión del 02075, no necesariamente la entrada de la edición publicada.
  // Si existe la instantánea usada por la tarea actual, la huella debe corresponder a ella.
  const current = path.join(ROOT, '.cache/rutas/renfe.zip');
  if (fs.existsSync(current)) assert.equal(m.inputs['renfe-national'].sha256, sha(current));
  assert.equal(m.sha256, sha(path.join(ROOT, 'visor-ferroviario/capas/servicios.json')));
});
test('G05 Identidad y orden: la huella de la red detecta una reordenación; etapas ordenadas y continuas', () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/datos.json'), 'utf8'));
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/servicios.json'), 'utf8'));
  const ids = d.rail.features.map(f => f.properties.id);
  const h = list => crypto.createHash('sha256').update(list.join('\n')).digest('hex');
  assert.equal(h(ids), s.meta.network.order_sha256, 'la red del visor es la de los servicios');
  const swapped = ids.slice(); [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.notEqual(h(swapped), s.meta.network.order_sha256, 'una reordenación se detecta');
  const end = f => { const c = d.rail.features[f].geometry.coordinates; return [c[0], c.at(-1)]; };
  const m = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180), a[1] - b[1]) * 111320;
  // Uniones que faltan en el IGN, comprobadas una a una (tools/visor/test-red-conectada.mjs revisa la lista).
  const conexiones = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/visor/servicios/fuentes/conexiones-red.json'), 'utf8')).conexiones.map(c => c.nodos);
  const toca = (f, n) => end(f).some(p => m(p, n) < 2);
  const conocida = (a, b) => conexiones.some(([x, y]) => (toca(a, x) && toca(b, y)) || (toca(a, y) && toca(b, x)));
  let joints = 0, gaps = 0;
  for (const v of s.variants) {
    if (!v.legs) continue;
    assert.equal(v.legs.length, v.segments, v.id + ': una etapa por par de paradas consecutivas');
    assert.equal(v.legs.filter((l, i) => l === null && !v.legs_ext?.[i]).length, v.pending_segments, v.id + ': pendientes = etapas sin trazado en ninguna red');
    // Rutas completas (decisión del 29-11-2026): ninguna etapa entre dos paradas españolas queda sin dibujar.
    v.legs.forEach((l, i) => assert.ok(l !== null || v.legs_ext?.[i] || !s.stations[v.calls[i].s].spain || !s.stations[v.calls[i + 1].s].spain,
      v.id + ': etapa ' + s.stations[v.calls[i].s].name + ' – ' + s.stations[v.calls[i + 1].s].name + ' sin trazado dentro de España'));
    for (const leg of v.legs) if (leg) for (let i = 0; i + 1 < leg.length; i++) {
      joints++; const [a0, a1] = end(leg[i]), [b0, b1] = end(leg[i + 1]);
      if (Math.min(m(a0, b0), m(a0, b1), m(a1, b0), m(a1, b1)) > 10 && !conocida(leg[i], leg[i + 1])) gaps++;
    }
    assert.deepEqual([...new Set(v.legs.flat().filter(x => x !== null))].sort((a, b) => a - b), v.edges, v.id + ': el dibujo deduplicado sale de las etapas');
  }
  assert.ok(joints > 100000);
  assert.equal(gaps, 0, 'uniones a más de 10 m (umbral de revisión del proyecto)');
});
test('G06 Atributos desconocidos: sin evidencia no hay prestaciones, ni 1.000 mm por «narrow», ni propiedad privada por defecto', () => {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/datos.json'), 'utf8'));
  const a = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/ancho.json'), 'utf8'));
  const none = d.rail.features.filter(f => f.properties.net === 'none');
  assert.ok(none.length > 1000);
  assert.ok(none.every(f => f.properties.perf === 'none' && f.properties.kind === 'unknown'), 'sin correspondencia: prestaciones y tipo sin determinar');
  const nonStd = d.rail.features.filter(f => f.properties.net === 'none' && f.properties.nominalgauge !== 1435);
  assert.ok(nonStd.every(f => f.properties.perf !== 'conv'), 'un ancho distinto de 1.435 no prueba «convencional»');
  assert.ok(!Object.keys(a.groups).some(k => k === '1000|net'), 'ya no hay «narrow → 1.000 mm» inferido por red');
  assert.ok(Object.keys(a.groups).some(k => k.startsWith('narrow|')));
  assert.ok(d.rail.features.filter(f => f.properties.net === 'part').length < 500, 'privada solo con titular particular documentado');
  // La lógica del visor no confirma inferencias: estado.js clasifica sin medida como «narrow» o «unknown».
  const E = createRequireSafe('../../visor-ferroviario/estado.js');
  assert.equal(E.claseAncho({categoria: 'narrow'}), 'narrow');
  assert.equal(E.claseAncho({}), 'unknown');
});
test('G07 Números y estaciones: más de 40 números íntegros, trip_id aparte, ceros y espacios de nombres', () => {
  const trips = Array.from({length: 45}, (_, i) => ({number: String(i + 1).padStart(5, '0')})).concat([{number: ''}, {number: null}]);
  const [numbers, unnumbered] = py('numbers', JSON.stringify(trips));
  assert.equal(numbers.length, 45);
  assert.equal(numbers[0], '00001');
  assert.equal(unnumbered, 2);
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/servicios.json'), 'utf8'));
  assert.ok(Object.keys(s.stations).every(k => /^[a-z-]+:\S+$/.test(k)), 'identificadores con espacio de nombres');
  assert.ok(Object.values(s.stations).every(x => typeof x.official_id === 'string'), 'códigos como texto');
  assert.ok(s.variants.some(v => v.numbers.some(n => n.startsWith('0'))), 'ceros iniciales conservados');
  const cat = path.resolve(ROOT, 'tools/visor/conciliacion/anexo-a.json');
  assert.ok(fs.existsSync(cat), 'el anexo A original sigue conciliable (tools/visor/conciliacion)');
  const fgc = path.join(REAL, 'fgc.zip');
  if (fs.existsSync(fgc)) {
    const g = readGtfs(fgc);
    assert.ok(g.stops.some(x => x.parent_station), 'FGC conserva parent_station (andenes y estación principal)');
    assert.ok(!g.calendar.length && g.calendar_dates.length > 0, 'FGC: feed sin calendar, solo calendar_dates');
    assert.ok(serviceDays(g).size > 0);
  }
});
test('G08 Fallos y activación: HTTP 500, HTML, ZIP truncado, JSON incompleto y derivado incompatible conservan la versión válida', () => {
  const dest = path.join(TMP, 'actual.zip');
  fs.copyFileSync(zip, dest);
  const before = sha(dest);
  const good = fs.readFileSync(zip);
  const cases = [
    ['gtfs', good, {status: 500}, 'HTTP 500'],
    ['gtfs', Buffer.from('<!doctype html><html>error</html>'), {contentType: 'text/html'}, 'HTML inesperado'],
    ['gtfs', good.subarray(0, Math.floor(good.length / 2)), {}, 'ZIP truncado'],
  ];
  for (const [kind, bytes, opts, reason] of cases) {
    const r = install(dest, bytes, kind, opts);
    assert.equal(r.installed, false); assert.equal(r.reason, reason); assert.equal(sha(dest), before);
  }
  const jdest = path.join(TMP, 'servicios.json');
  fs.writeFileSync(jdest, JSON.stringify({meta: {network: {count: 3}}, variants: [1], stations: {}}));
  const jb = sha(jdest);
  const req = {variants: v => Array.isArray(v) && v.length > 0, meta: m => m?.network?.count === 3};
  assert.equal(install(jdest, Buffer.from('{"variants":[1'), 'json', {require: req}).reason, 'JSON incompleto o malformado');
  assert.equal(install(jdest, Buffer.from(JSON.stringify({meta: {network: {count: 9}}, variants: [1]})), 'json', {require: req}).reason, 'derivado incompatible: «meta»');
  assert.equal(sha(jdest), jb);
  assert.equal(install(dest, good, 'gtfs').installed, true, 'el reintento con un recurso válido lo instala');
  assert.equal(validate('gtfs', {bytes: good, file: zip}).ok, true);
});

function createRequireSafe(rel) { return createRequire(import.meta.url)(rel); }
