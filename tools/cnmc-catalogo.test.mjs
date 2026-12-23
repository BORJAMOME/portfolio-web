import test from 'node:test';
import assert from 'node:assert/strict';
import {elegirRecurso, resolver} from './cnmc-catalogo.mjs';

const pkg = (name, title, recursos) => ({name, title, resources: recursos});
const csv = (id, ds = true) => ({id, format: 'CSV', datastore_active: ds});
const T = 'Evolución de los indicadores básicos de LD AV por CORREDORES';

test('elige el volcado del datastore del único conjunto con ese título, aunque cambie de número', () => {
  const r = [pkg('ds_24521_1', T, [{id: 'x', format: 'JSON'}, csv('B', false), csv('A')])];
  assert.deepEqual(elegirRecurso(r, T), {paquete: 'ds_24521_1', recurso: 'A', url: 'https://catalogodatos.cnmc.es/datastore/dump/A'});
  assert.equal(elegirRecurso(r, T.toUpperCase().replace('Ó', 'ó')).recurso, 'A');          // mayúsculas y espacios no importan
});

test('no adivina: dos conjuntos con el mismo título, un título parecido o ningún volcado → null', () => {
  assert.equal(elegirRecurso([pkg('a', T, [csv('1')]), pkg('b', T, [csv('2')])], T), null);
  assert.equal(elegirRecurso([pkg('a', T + ' (antiguo)', [csv('1')])], T), null);
  assert.equal(elegirRecurso([pkg('a', T, [csv('1', false)])], T), null);
  assert.equal(elegirRecurso([], T), null);
});

test('si la búsqueda falla o no concluye, usa el volcado guardado y avisa; sin respaldo, falla', async () => {
  const avisos = [], aviso = m => avisos.push(m), guardado = 'https://catalogodatos.cnmc.es/datastore/dump/184d01be';
  const ok = await resolver({titulo: T, url: guardado}, {fetchJson: async () => { throw new Error('HTTP 503'); }, aviso});
  assert.deepEqual([ok.via, ok.url, ok.recurso], ['guardado', guardado, '184d01be']);
  assert.equal(avisos.length, 2);
  const vacio = await resolver({titulo: T, url: guardado}, {fetchJson: async () => ({result: {results: []}}), aviso});
  assert.equal(vacio.via, 'guardado');
  await assert.rejects(resolver({titulo: T}, {fetchJson: async () => ({result: {results: []}}), aviso}), /no se encuentra/);
  const bien = await resolver({titulo: T, url: guardado}, {fetchJson: async () => ({result: {results: [pkg('ds_99999_1', T, [csv('NUEVO')])]}}), aviso});
  assert.deepEqual([bien.via, bien.recurso, bien.paquete], ['título', 'NUEVO', 'ds_99999_1']);
});
