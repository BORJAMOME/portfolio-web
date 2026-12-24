/* Coherencia entre las salidas publicadas del mapa, Rutas, las fichas y Cabina. Sin red ni calendarios ficticios. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadRed} from './red.mjs';

const V = fileURLToPath(new URL('../../visor-ferroviario/', import.meta.url));
const read = f => JSON.parse(fs.readFileSync(new URL('../../visor-ferroviario/' + f, import.meta.url), 'utf8'));
const J = read('capas/cabina.json'), O = read('capas/oferta.json'), R = read('capas/rutas.json'), S = read('capas/servicios.json'), E = read('capas/estaciones-oferta.json');

test('mapa, tabla, oferta, fichas y Cabina proceden de los mismos GTFS', () => {
  const map = {renfe: S.meta.sources['renfe-national'], cercanias: S.meta.sources['renfe-commuter'], iryo: S.meta.iryo_source};
  for (const [id, source] of Object.entries(map)) {
    assert.match(source.sha256, /^[0-9a-f]{64}$/);
    for (const data of [R, O, E, J.oferta]) assert.equal(data.fuentes[id].sha256, source.sha256, id);
  }
  for (const data of [E, J.oferta]) assert.deepEqual(data.referencia, O.referencia);
});

test('trenes, estaciones y paradas de Cabina concilian con oferta y fichas', () => {
  for (const day of ['lab', 'sab', 'dom']) assert.equal(J.oferta.trenes[day], Object.values(O.familias).reduce((s, f) => s + f[day], 0));
  const spanish = O.por_estacion.filter((p, i) => p[0] > 0 && O.estaciones[i].ca && O.estaciones[i].ca !== 'Fuera de España');
  assert.equal(J.oferta.estaciones_con_tren, spanish.length);
  assert.equal(J.oferta.paradas, spanish.reduce((s, p) => s + p[0], 0));
  const byCode = new Map(O.estaciones.map((s, i) => [s.k, O.por_estacion[i]]));
  for (const f of E.fichas) assert.deepEqual(f.slice(1, 4), byCode.get(E.estaciones[f[0]][0]).slice(0, 3));
});

test('cada velocidad usa el mínimo horario de su propio sentido y las estaciones de ese tren', () => {
  const minima = new Map();
  for (const x of O.capitales) { const key = x[6] + '>' + x[7]; if (!minima.has(key) || x[2] < minima.get(key)[2]) minima.set(key, x); }
  assert.ok(J.oferta.velocidad.length > 0);
  const seen = new Set();
  for (const v of J.oferta.velocidad) {
    const key = v.capitales.join('>'), expected = minima.get(key);
    assert.ok(expected, v.rel);
    assert.equal(v.min, expected[2], v.rel);
    assert.deepEqual(v.estaciones, expected.slice(0, 2), v.rel);
    assert.equal(v.marca, expected[3], v.rel);
    assert.equal(v.rel, v.origen + ' → ' + v.destino);
    assert.equal(v.distancia_estimada, true);
    assert.ok(!seen.has(key), 'sentido duplicado: ' + key); seen.add(key);
  }
  assert.ok(J.oferta.velocidad.some(v => {
    const reverse = J.oferta.velocidad.find(r => r.origen === v.destino && r.destino === v.origen);
    return reverse && reverse.min !== v.min;
  }), 'la muestra debe conservar tiempos distintos entre ida y vuelta');
});

test('los km de Vías se concilian sin atribuir las obras a la base IGN', () => {
  const {rail, obras, C} = loadRed(V), base = C.metrics(rail);
  const extra = [...read('capas/corredores.geojson').features.map(f => f.properties).filter(p => p.status !== 'service'), ...obras.obras];
  const extraKm = extra.reduce((s, p) => s + (Number(p.km) || 0), 0);
  assert.equal(J.red.km, Math.round(base.km));
  assert.equal(J.red.visor.km, Math.round(base.km + extraKm));
  assert.equal(J.red.visor.tramos, base.sections + extra.length);
  assert.equal(J.red.visor.km_adicionales, Math.round(extraKm));
});

test('los porcentajes de cobertura corresponden a su población municipal y mantienen los umbrales', () => {
  const c = J.cobertura;
  c.curva.forEach((row, i) => row.forEach((p, k) => {
    assert.equal(p, Math.round(1000 * c.curva_pob[i][k] / c.poblacion) / 10);
    if (k) assert.ok(p <= row[k - 1]);
    if (i) assert.ok(p >= c.curva[i - 1][k]);
  }));
});

test('las estaciones tienen municipio; Bordils-Juià conserva la consulta oficial del punto a Juià', () => {
  assert.deepEqual(J.oferta.estaciones.filter(s => !s[4]).map(s => s[0]), []);
  const station = J.oferta.estaciones.find(s => s[0] === 'Bordils-Juià');
  if (station) {
    assert.equal(station[4], 'Juià');
    assert.ok(J.oferta.municipios_verificados.some(s => s.estacion === '79302' && s.municipio === '17087'));
  }
});
