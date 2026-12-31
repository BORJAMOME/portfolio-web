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
  assert.equal(J.oferta.fuentes.cercanias, undefined, 'Cabina solo estudia larga y media distancia');
  for (const [id, source] of Object.entries(map)) {
    assert.match(source.sha256, /^[0-9a-f]{64}$/);
    for (const data of id === 'cercanias' ? [R, O, E] : [R, O, E, J.oferta]) assert.equal(data.fuentes[id].sha256, source.sha256, id);
  }
  for (const data of [E, J.oferta]) assert.deepEqual(data.referencia, O.referencia);
});

test('trenes, estaciones y paradas de Cabina concilian con oferta y fichas', () => {
  for (const day of ['lab', 'sab', 'dom']) assert.equal(J.oferta.trenes[day], Object.entries(O.familias).reduce((s, [n, f]) => s + (n === 'Cercanías' ? 0 : f[day]), 0));
  const ld = p => p[3].slice(0, 4).reduce((a, b) => a + b, 0);   // sin Cercanías
  const spanish = O.por_estacion.filter((p, i) => ld(p) > 0 && O.estaciones[i].ca && O.estaciones[i].ca !== 'Fuera de España');
  assert.equal(J.oferta.estaciones_con_tren, spanish.length);
  assert.equal(J.oferta.paradas, spanish.reduce((s, p) => s + ld(p), 0));
  assert.ok(!J.oferta.familias['Cercanías']);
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

test('la cobertura cae al exigir más trenes y cuenta cada tren una vez', () => {
  const c = J.cobertura;
  c.por_umbral.forEach((x, k) => {
    assert.equal(x.pct, Math.round(1000 * x.pob / c.poblacion) / 10);
    if (k) assert.ok(x.pob <= c.por_umbral[k - 1].pob && x.municipios <= c.por_umbral[k - 1].municipios);
  });
  for (const m of c.grandes) m[7].forEach((sin, k) => assert.equal(sin === null, m[5] >= c.umbrales[k], m[0] + ' ' + c.umbrales[k]));
  // Bilbao suma Abando y La Concordia, que no comparten trenes; ninguna suma supera los trenes del país.
  // Una semana sin servicio en una de las dos no debe parar la publicación de los datos.
  const conTren = n => J.oferta.estaciones.some(s => s[0].includes(n) && s[4] === 'Bilbao');
  if (conTren('Abando') && conTren('Concordia')) assert.ok(c.grandes.find(m => m[0] === 'Bilbao')[6].length >= 2);
  assert.ok(Math.max(...c.grandes.map(m => m[5])) < J.oferta.trenes.lab);
});

test('el uso de la red reparte los mismos km y trenes·km en cada clasificación', () => {
  const L = J.red.ld, suma = (l, k) => l.reduce((s, x) => s + x[k], 0);
  for (const k of ['ancho', 'electrica', 'tipo', 'tipo_electrica', 'vias', 'titular', 'intensidad']) {
    assert.ok(Math.abs(suma(L[k], 'km') - L.km) <= L[k].length + 1, k + ' km');
    assert.ok(Math.abs(suma(L[k], 'tkm') - L.tkm) <= L[k].length + 1, k + ' trenes·km');
  }
  assert.ok(L.trenes_sin_trazado / L.trenes < .02);
});

test('la distancia entre capitales no toma la variante larga cuando hay dos', () => {
  const v = J.oferta.velocidad.find(x => x.de === 'A Coruña' && x.destino === 'Ourense');
  if (v) assert.ok(v.km < 170, 'A Coruña–Ourense: ' + v.km + ' km');   // 233 km salía al promediar con el rodeo
});

test('las estaciones tienen municipio; Bordils-Juià conserva la consulta oficial del punto a Juià', () => {
  assert.deepEqual(J.oferta.estaciones.filter(s => !s[4]).map(s => s[0]), []);
  const station = J.oferta.estaciones.find(s => s[0] === 'Bordils-Juià');
  if (station) {
    assert.equal(station[4], 'Juià');
    assert.ok(J.oferta.municipios_verificados.some(s => s.estacion === '79302' && s.municipio === '17087'));
  }
});
