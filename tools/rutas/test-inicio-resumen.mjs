import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {routeActivity} from './heatmap.mjs';
import {annualPassengers, countConnections, serialize, withTimestamp} from '../build-inicio-resumen.mjs';

const week = ['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06'];
const stations = ['A','B','37300','37700','X','C','F'].map(k => ({k, ca:k === 'F' ? 'Fuera de España' : 'Madrid'}));
const stationIndex = new Map(stations.map((station, i) => [station.k, i]));
const train = (stops, date = week[2]) => ({stops, days:new Set([date])});
const row = trains => routeActivity(trains, stationIndex, week);

test('Un sentido por par comercial en un mismo tren y fecha, con alias, sentidos y operadores', () => {
  const outbound = {...train(['A','B','37300','F']), board:[true,false,true,true], alight:[false,true,true,true]};
  const activity = {referencia:week, rutas:{
    primera:row([outbound, outbound]), segunda:row([train(['A','37700'])]),
    regreso:row([train(['37300','A'])]), otroDia:row([train(['A','X'], week[3])]),
    enlace:row([train(['37300','C'])]), bucle:row([train(['37300','37700'])])
  }};
  // A→B, A→Puertollano, Puertollano→A, Puertollano→C. A→C exigiría transbordo.
  assert.deepEqual(countConnections(stations, activity, week[2]), {stations:4, pairs:4});
  assert.deepEqual(countConnections(stations, activity, week[3]), {stations:2, pairs:1});
  assert.throws(() => countConnections(stations, activity, '2026-12-09'), /fecha/);
});

test('El día y la dirección determinan por separado los permisos de subida y bajada', () => {
  const onlyBoard = {...train(['A','B','C']), board:[false,true,true], alight:[true,false,true]};
  const activity = {referencia:week, rutas:{permisos:row([onlyBoard])}};
  assert.deepEqual(countConnections(stations, activity, week[2]), {stations:3, pairs:1});
});

const monthRows = () => Array.from({length:13}, (_, i) =>
  [new Date(Date.UTC(2025, 9 + i, 1)).toISOString().slice(0,7), 1.25]);
const source = () => Object.fromEntries(['cercanias','media','av','resto_ld'].map(key => [key, {meses:monthRows()}]));

test('La demanda toma doce meses consecutivos comunes y convierte una sola vez desde miles', () => {
  const data = source();
  data.av.meses.pop();
  assert.deepEqual(annualPassengers(data), {start:'2025-10', end:'2026-09', value:60000});
  data.media.meses.splice(7, 1);
  assert.throws(() => annualPassengers(data), /mensual/);
  const repeated = source();
  repeated.av.meses.push(repeated.av.meses[0]);
  assert.throws(() => annualPassengers(repeated), /duplicados/);
});

test('El cargador file:// y el JSON ofrecen exactamente los mismos datos', () => {
  const files = serialize({version:1, metrics:[{id:'prueba', value:12}]});
  const context = {window:{}};
  vm.runInNewContext(files['inicio-resumen.js'], context);
  assert.equal(JSON.stringify(context.window.FerroHomeSummary) + '\n', files['inicio-resumen.json']);
});

test('La fecha de generación cambia únicamente al generar una edición con cambios', () => {
  const summary = {version:1, metrics:[{id:'od', value:4}]};
  const first = withTimestamp(summary, null, new Date('2026-12-03T08:30:00Z'));
  const later = new Date('2026-12-10T09:30:00Z');
  assert.deepEqual(withTimestamp(summary, first, later), first);
  assert.equal(withTimestamp({...summary, metrics:[]}, first, later).generatedAt, later.toISOString());
});
