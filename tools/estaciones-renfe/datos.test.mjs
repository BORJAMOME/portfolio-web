/* node --test tools/estaciones-renfe/datos.test.mjs
   Los datos de la tabla «Estaciones» (estaciones/renfe.js) cuadran con los horarios del visor y no repiten errores ya corregidos. Sin red. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { hhmm, leerOferta } from './oferta.mjs';
import { revisar } from './calidad.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const D = (() => { const w = {}; new Function('window', readFileSync(join(ROOT, 'estaciones', 'renfe.js'), 'utf8'))(w); return w.RenfeEstaciones; })();
const rows = D.rows.map((r) => Object.fromEntries(D.cols.map((k, i) => [k, r[i]]))), by = Object.fromEntries(rows.map((r) => [r.codigo, r]));
const O = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'estaciones-oferta.json'), 'utf8')), of = leerOferta(ROOT);
const REGENERA = 'ejecuta node tools/estaciones-renfe/build.mjs y node tools/version-assets.mjs';

test('misma semana que el visor', () => {
  assert.equal(D.offer.weekday, O.referencia.laborable, REGENERA);
  assert.equal(D.offer.week, of.ref.semana, REGENERA);
});
test('toda estación con trenes está en la tabla y sus paradas, primer y último tren son los de su propio código', () => {
  let n = 0;
  O.fichas.forEach((f) => {
    const [k, nombre] = O.estaciones[f[0]], r = by[k];
    assert.ok(r, k + ' ' + nombre + ' tiene trenes y no está en la tabla: ' + REGENERA);
    assert.ok(/^(Con trenes|En autobús por obras)$/.test(r.estado), k + ': ' + r.estado);
    assert.deepEqual([r.paradas, r.primero, r.ultimo], [f[1], hhmm(f[4]), hhmm(f[5])], k + ' ' + nombre + ': ' + REGENERA); n++;
  });
  assert.ok(n > 1300, 'solo ' + n + ' estaciones con trenes');
});
test('el mapa (estaciones/rutas-mapa.json) es de la misma semana y toda estación con trenes tiene ruta', () => {
  const M = JSON.parse(readFileSync(join(ROOT, 'estaciones', 'rutas-mapa.json'), 'utf8')), on = new Set(M.rutas.flatMap((r) => r.st)), ko = 'ejecuta node tools/estaciones-renfe/rutas-mapa.mjs';
  assert.equal(M.semana, D.offer.week, ko);
  assert.deepEqual(rows.filter((r) => r.estado === 'Con trenes' && !on.has(r.codigo)).map((r) => r.codigo), [], ko);
  on.forEach((k) => assert.ok(by[k], 'ruta con una estación que no está en la tabla: ' + k));
  assert.deepEqual(M.rutas.map((_, i) => i).filter((i) => !M.tramos.some((t) => t[0].includes(i))), [], 'rutas sin línea');
  M.historico.forEach((h) => { assert.match(h.src, /^https:\/\//); h.st.forEach((k) => assert.ok(by[k], h.n + ': ' + k)); });
  Object.entries(M.mismo).forEach(([a, b]) => { assert.notEqual(by[a].estado, 'Con trenes'); assert.equal(by[b].estado, 'Con trenes'); });
});
test('estado y oferta son coherentes', () => {
  assert.ok(rows.length > 1500 && rows.filter((r) => r.apertura).length > 100, 'cobertura hundida: ' + rows.length + ' estaciones');
  rows.forEach((r) => {
    if (r.estado === 'En autobús por obras') assert.match(r.codigo, /^(67|70|82100$|8410)/);   // avisos de NOTICES: Teruel y C-5, Guadalajara–Plasencia de Jalón y Soria
    else if (r.estado !== 'Con trenes') assert.deepEqual([r.paradas, r.primero, r.servicios.filter((s) => s !== 'Regional autonómico')], ['', '', []], r.codigo);
    else assert.ok(r.operadores.length, r.codigo + ' con trenes y sin operador');
    if (r.estado === 'Fuera de España') assert.notEqual(r.pais, 'ESPAÑA');
  });
  assert.equal(Object.values(D.offer.states).reduce((a, b) => a + b, 0), rows.length);
});
test('el primer tren no es el último de la noche anterior', () => assert.deepEqual(rows.filter((r) => /^0[0-3]:/.test(r.primero)).map((r) => r.codigo), []));
test('códigos distintos no se funden', () => {
  // cada pareja comparte nombre o UIC en Wikidata y en el catálogo salía con la oferta de la otra
  for (const [a, b] of [['37300', '37700'], ['10500', '08240'], ['67206', '67207']]) for (const k of [a, b]) assert.equal(by[k].paradas === '' ? 0 : by[k].paradas, of.by[k] ? of.by[k].paradas : 0, k);
});
test('municipios y ancho corregidos', () => {
  for (const k of ['12009', '12010', '12011']) assert.equal(by[k].poblacion, 'EL ESPINAR');
  assert.deepEqual([by['05807'].poblacion, by['05807'].provincia, by['05807'].ccaa], ['GARRAFE DE TORÍO', 'LEÓN', 'Castilla y León']);
  assert.match(by['05807'].avisos, /SANTANDER/);
  assert.ok(rows.every((r) => !r.listas.some((l) => /FEVE/.test(l)) || r.ancho === 'SI'));
});
test('calidad: solo se corrige el municipio si está lejos y el CP coincide', () => {
  const fila = (cp) => ({ codigo: '1', estacion: 'X', poblacion: 'LEJOS', provincia: 'SEGOVIA', pais: 'ESPAÑA', cp, direccion: 'C/ A, 1', lat: 1, lon: 1 }), carto = { 1: { found: true, cp: '40410', muni: 'El Espinar', prov: 'Segovia' } };
  const caso = (cp, km) => { const r = fila(cp); revisar([r], carto, {}, { km: () => km }); return [r.poblacion, r.calidad]; };
  assert.deepEqual(caso('40410', 300), ['EL ESPINAR', 'Corregido']);
  assert.deepEqual(caso('40410', 1), ['LEJOS', 'Revisar']);
  assert.deepEqual(caso('40001', 300), ['LEJOS', 'Revisar']);
  assert.deepEqual(caso('40410', null), ['LEJOS', 'Revisar']);
});
test('fin de semana, destinos y datos del municipio (vista de consulta) salen de sus fuentes', () => {
  O.fichas.forEach((f) => { const r = by[O.estaciones[f[0]][0]]; assert.deepEqual([r.sabado, r.domingo, r.destinos], [f[2], f[3], f[9]], r.codigo + ': ' + REGENERA); });
  const I = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'cruces-ine.json'), 'utf8')), ip = I.meta.years.indexOf(D.ine.poblacion), ir = I.meta.years.indexOf(D.ine.renta);
  rows.filter((r) => r.pais === 'ESPAÑA').forEach((r) => {
    const m = I.rows[r.ine]; assert.ok(m, r.codigo + ' ' + r.estacion + ' sin municipio del INE');
    assert.deepEqual([r.habitantes, r.renta], [m.p[ip], m.r[ir] ?? ''], r.codigo); assert.ok(Math.abs(r.mayores - 100 * m.o[ip] / m.p[ip]) < .06, r.codigo);
  });
});
test('mayor espera y tiempo directo a Madrid (los añade la tarea semanal) son posibles', async () => {
  const { mayorEspera } = await import('../build-rutas.mjs');
  assert.equal(mayorEspera([600, 360, 375]), 225); assert.equal(mayorEspera([600]), null);
  O.fichas.filter((f) => f.length > 10).forEach((f) => {
    const [k, n] = O.estaciones[f[0]];
    if (f[10] != null) assert.ok(f[10] >= 0 && f[10] <= f[5] - f[4], k + ' ' + n + ': espera ' + f[10]);
    if (f[11] != null) assert.ok(f[11] > 0 && f[11] < 900 && !['60000', '18000', '17000', '10000'].includes(k), k + ' ' + n + ': ' + f[11] + ' min a Madrid');
  });
});
