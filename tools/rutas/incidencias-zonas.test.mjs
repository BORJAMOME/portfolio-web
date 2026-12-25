/* Pruebas de manual-estudio/incidencias-zonas.js (cuentas de «Dónde se concentran»): node --test tools/rutas/incidencias-zonas.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const Z = createRequire(import.meta.url)('../../manual-estudio/incidencias-zonas.js');
// [ruta, programados, vistos, cancelados, contradictorios, ≥5, ≥15, suprimidas, doc]
const IR = { rutas: [{}, {}], series: { '2026-12-12': [[0, 10, 8, 1, 0, 5, 3, 0, 0], [1, 6, 0, 0, 0, 0, 0, 0, 0]], '2026-12-14': [[0, 10, 9, 0, 0, 2, 1, 0, 0], [1, 6, 1, 1, 0, 0, 0, 0, 0]] } };
test('autobús: solo en rutas cortadas, desde el corte, y nunca cuenta un tren visto o cancelado', () => {
  const c = Z.cuentas(IR, [undefined, [{ desde: '2026-12-13', hasta: null }]], null);
  assert.deepEqual(c[0], { prog: 20, vistos: 17, canc: 1, ret: 4, bus: 0 }); assert.equal(c[1].bus, 4);
  assert.equal(Z.cuentas(IR, [undefined, [{ desde: '2026-01-01', hasta: '2026-12-12' }]], null)[1].bus, 6);
});
test('periodo y total: las tres medidas no se solapan', () => {
  const c = Z.cuentas(IR, [undefined, [{ desde: '2026-01-01' }]], { f: '2026-12-14', next: '2026-12-15' });
  assert.equal(c[0].prog, 10); assert.deepEqual(Z.valor(c[1], 'total'), [5, 6]); assert.deepEqual(['ret', 'canc', 'bus'].map((k) => Z.valor(c[1], k)[0]), [0, 1, 4]);
});
test('clases: hasta cinco, sin repetidas, y la más alta siempre es la 5', () => {
  assert.deepEqual(Z.clases([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), [1, 3, 5, 7, 9]); assert.deepEqual(Z.clases([1, 1, 2]), [1, 2]); assert.deepEqual(Z.clases([0]), []);
  assert.equal(Z.claseDe([1, 2], 2), 5); assert.equal(Z.claseDe([1, 2], 1), 4); assert.equal(Z.claseDe([1, 3, 5, 7, 9], 4), 2); assert.equal(Z.claseDe([3], 1), 0);
});
