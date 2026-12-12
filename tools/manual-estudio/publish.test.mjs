// Pruebas de publish.mjs --prune sin red ni Supabase real: fetch simulado, credenciales falsas y carpeta temporal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readdirSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {publish, pruneSummary} from './publish.mjs';

const env = {ME_SUPABASE_URL: 'https://fake.invalid', ME_SUPABASE_KEY: 'k', ME_EMAIL: 'a@b.c', ME_PASSWORD: 'p'};
const kept = [{id: 'glosario', kind: 'glossary', pos: 1, data: {}}];
const stale = (...items) => items.map(([id, kind, title]) => ({id, kind, pos: 1, data: title ? {title} : {}}));

function fakeFetch(remote) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    calls.push({url: String(url), method});
    const reply = (status, body) => ({ok: status < 300, status, text: async () => JSON.stringify(body)});
    if (String(url).includes('/auth/v1/token')) return reply(200, {access_token: 't'});
    if (method === 'GET') return reply(200, remote);
    return reply(204, {});
  };
  return calls;
}
const writes = (calls) => calls.filter((c) => (c.method === 'POST' || c.method === 'DELETE') && !c.url.includes('/auth/v1/'));
const withSrc = async (fn) => { const src = mkdtempSync(join(tmpdir(), 'publish-')); try { return await fn(src); } finally { rmSync(src, {recursive: true, force: true}); } };
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });

test('pruneSummary nombra los capítulos y cuenta el resto por tipo', () => {
  const s = pruneSummary(stale(['t1', 'topic', 'Tema uno'], ['t2', 'topic', null], ['g1', 'glossary'], ['g2', 'glossary']));
  assert.deepEqual(s.topics, ['t1 («Tema uno»)', 't2']);
  assert.deepEqual(s.byKind, {topic: 2, glossary: 2});
  assert.match(s.text, /borraría 4 documentos/);
  assert.match(s.text, /Capítulos completos:/);
});

test('--prune con capítulos completos y sin --borrar-capitulos no escribe ni borra nada', () => withSrc(async (src) => {
  const calls = fakeFetch(stale(['t1', 'topic', 'Tema uno']).concat(kept));
  await assert.rejects(publish(kept, {prune: true, env, log() {}, src, confirm: async () => true, allowTopics: false}), /capítulos completos/);
  assert.equal(writes(calls).length, 0);
  assert.equal(existsSync(join(src, '.publicaciones')), false);
}));

test('Si la confirmación se rechaza no se toca la base ni se guarda copia', () => withSrc(async (src) => {
  const calls = fakeFetch(stale(['g9', 'glossary']).concat(kept));
  await assert.rejects(publish(kept, {prune: true, env, log() {}, src, confirm: async () => false, allowTopics: false}), /Cancelado/);
  assert.equal(writes(calls).length, 0);
}));

test('Confirmado: guarda la copia completa de lo borrado antes de subir y borrar', () => withSrc(async (src) => {
  const calls = fakeFetch(stale(['g9', 'glossary']).concat(kept));
  const r = await publish(kept, {prune: true, env, log() {}, src, confirm: async () => true, allowTopics: false});
  assert.deepEqual(r, {sent: 1, pruned: 1});
  const files = readdirSync(join(src, '.publicaciones'));
  assert.equal(files.length, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(src, '.publicaciones', files[0]), 'utf8')).map((x) => x.id), ['g9']);
  const w = writes(calls);
  assert.deepEqual(w.map((c) => c.method), ['POST', 'DELETE']);
  assert.match(w[1].url, /id=eq\.g9$/);
}));

test('Sin --prune solo sube: nunca lee la lista de la base ni borra', () => withSrc(async (src) => {
  const calls = fakeFetch(stale(['g9', 'glossary']));
  const r = await publish(kept, {prune: false, env, log() {}, src, confirm: async () => true, allowTopics: false});
  assert.deepEqual(r, {sent: 1, pruned: 0});
  assert.equal(calls.filter((c) => c.method === 'DELETE').length, 0);
  assert.equal(calls.filter((c) => c.method === 'GET').length, 0);
}));
