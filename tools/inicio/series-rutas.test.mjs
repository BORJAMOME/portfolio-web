import test from 'node:test';
import assert from 'node:assert/strict';
import { seriesOf, addCapture, merge, between, summarize, addDays } from './series-rutas.mjs';
const st = [{ k: '1', n: 'Madrid-Chamartín', ca: 'Comunidad de Madrid', c: [-3.7, 40.4] }, { k: '2', n: 'Sevilla-Santa Justa', ca: 'Andalucía', c: [-6, 37.4] }, { k: '3', n: 'Lugo', ca: 'Galicia', c: [-7.5, 43] }];
const cap = (day, code, o = '1', d = '2') => ({ fechaActualizacion: day + 'T10:00:00', trenes: [{ codComercial: code, codOrigen: o, codDestino: d, codProduct: 2, mat: '100011' }] });
const empty = () => ({ dias: [], rutas: {} });
test('la unidad da la serie, también con locomotora y coches', () => {
  assert.deepEqual(seriesOf('334003,334025,6B3'), ['334']);
  assert.deepEqual(seriesOf(undefined), []);
});
test('repetir o unir capturas no duplica trenes', () => {
  const a = addCapture(addCapture(empty(), cap('2026-12-01', 'A')), cap('2026-12-01', 'A')), b = addCapture(empty(), cap('2026-12-02', 'A'));
  assert.equal(merge(a, b).rutas['100|1|2|2'].trenes.length, 2);
  assert.equal(merge(a, a).rutas['100|1|2|2'].trenes.length, 1);
});
test('ida y vuelta son una sola ruta y el recorte quita días y rutas vacías', () => {
  const l = addCapture(addCapture(empty(), cap('2026-12-01', 'A')), cap('2026-12-02', 'B', '2', '1'));
  assert.deepEqual(summarize(l, st).series['100'].r.map(r => r.slice(0, 3)), [['Madrid', 'Sevilla', 2]]);
  const cut = between(l, '2026-12-02', '2026-12-31');
  assert.deepEqual([cut.dias, Object.keys(cut.rutas)], [['2026-12-02'], ['100|2|1|2']]);
});
test('con 14 días, una ruta vista un solo día no se publica ni aporta comunidad', () => {
  const l = empty();
  for (let i = 0; i < 14; i++) addCapture(l, cap(addDays('2026-12-01', i), 'A'));
  addCapture(l, cap('2026-12-03', 'Z', '1', '3'));
  const s = summarize(l, st).series['100'];
  assert.deepEqual([s.n, s.r.length, s.ca], [14, 1, ['Andalucía', 'Comunidad de Madrid']]);
});
