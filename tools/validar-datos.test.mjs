import test from 'node:test';
import assert from 'node:assert/strict';
import { comparar } from './validar-datos.mjs';

const lista = n => Array.from({ length: n }, (_, i) => i), j = JSON.stringify;
const base = { version: 1, dias: lista(3), filas: lista(100), dic: { a: 1 } };
test('acepta datos que crecen, cambian de valor o bajan poco', () => {
  assert.deepEqual(comparar(j(base), j({ ...base, version: 2, filas: lista(101), extra: [] })), []);
  assert.deepEqual(comparar(j(base), j({ ...base, dias: lista(1), filas: lista(80) })), []);
});
test('rechaza un archivo truncado, vacío o sin un bloque', () => {
  assert.match(comparar(j(base), j(base).slice(0, 40))[0], /JSON/);
  assert.match(comparar(null, '{}')[0], /no contiene/);
  assert.match(comparar(j(base), j({ ...base, filas: undefined }))[0], /falta «filas»/);
});
test('rechaza un bloque vacío, de otro tipo o que encoge más de un 20 %', () => {
  assert.match(comparar(j(base), j({ ...base, dias: [] }))[0], /vacío/);
  assert.match(comparar(j(base), j({ ...base, dic: [1] }))[0], /era object/);
  assert.match(comparar(j(base), j({ ...base, filas: lista(79) }))[0], /de 100 a 79/);
});
