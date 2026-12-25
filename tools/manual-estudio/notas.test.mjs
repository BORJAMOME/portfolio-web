/* Sincronización de notas y progreso del Manual de estudio (manual-estudio/notas.js) con una base simulada.
   node --test tools/manual-estudio/notas.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { crear } = createRequire(import.meta.url)('../../manual-estudio/notas.js');

/* La tabla me_notas: clave única, un cambio más antiguo no pisa y jsonb devuelve los campos en otro orden */
function base() {
  const T = new Map(), b = { T, fallo: null, peticiones: 0, alSubir: null };
  b.api = async (url, op) => {
    b.peticiones++; await null;
    if (b.fallo) throw b.fallo;
    if (!op) {
      const q = new URL(url, 'http://x').searchParams, d = +q.get('offset');
      return [...T.values()].sort((x, y) => (x.id < y.id ? -1 : 1)).slice(d, d + +q.get('limit')).map((r) => ({ ...r, data: r.data && Object.fromEntries(Object.entries(r.data).reverse()) }));
    }
    assert.ok(!/\\u0000|\\ud[89a-f]/i.test(op.body), 'texto que jsonb no admite');
    for (const r of JSON.parse(op.body)) {
      assert.match(r.id, /^(marca:[\w.-]{1,80}:m[a-z0-9]{1,40}|prog:[\w.-]{1,80})$/); assert.ok(Number.isInteger(r.mod) && r.mod > 0);
      if (!T.has(r.id) || r.mod >= T.get(r.id).mod) T.set(r.id, r);
    }
    if (b.alSubir) b.alSubir();
    return null;
  };
  return b;
}
let reloj = 1000;
function equipo(b, ini = {}) {
  const S = new Map(Object.entries(ini).map(([k, v]) => ['bm_me_' + k, JSON.stringify(v)])), e = { S, avisos: 0, lleno: false };
  const almacen = { getItem: (k) => (S.has(k) ? S.get(k) : null), setItem: (k, v) => { if (e.lleno) throw new Error('lleno'); S.set(k, v); } };
  e.n = crear({ almacen, api: b.api, ahora: () => ++reloj, alCambiar: () => e.avisos++ });
  e.lee = (k) => JSON.parse(S.get('bm_me_' + k) || 'null');
  e.pon = (k, v) => { S.set('bm_me_' + k, JSON.stringify(v)); e.n.cambio(); };
  e.notas = (c = 't5') => (e.lee('marcas')?.[c] || []).map((r) => r.id + ':' + r.note).sort();
  return e;
}
const M = (id, note = '', t = 500) => ({ id, s: 3, q: 'fragmento ' + id, p: 'antes', n: 'después', hl: 1, b: 0, i: 0, u: 0, note, t });

test('lo que ya había en el navegador sube a la cuenta y llega a otro dispositivo', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'uno'), M('mb')], t9: [M('mc')] }, prog: { t5: 2, t9: 1 } });
  await a.n.sincroniza(); assert.equal(a.n.estado(), 'guardado'); assert.equal(b.T.size, 5); assert.equal(a.avisos, 0);
  const c = equipo(b); await c.n.sincroniza();
  assert.deepEqual(c.lee('marcas'), a.lee('marcas')); assert.deepEqual(c.lee('prog'), { t5: 2, t9: 1 }); assert.equal(c.avisos, 1);
  const antes = JSON.stringify([...b.T]); await c.n.sincroniza(); await a.n.sincroniza();
  assert.equal(JSON.stringify([...b.T]), antes); assert.equal(c.avisos, 1, 'sin cambios no se repinta');
});

test('dos navegadores con notas distintas se suman sin perder ninguna', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'casa')] }, prog: { t5: 1 } }), c = equipo(b, { marcas: { t5: [M('mz', 'móvil')] }, prog: { t5: 2 } });
  await a.n.sincroniza(); await c.n.sincroniza(); await a.n.sincroniza();
  for (const e of [a, c]) { assert.deepEqual(e.notas(), ['ma:casa', 'mz:móvil']); assert.equal(e.lee('prog').t5, 2); }
});

test('gana el cambio más reciente, y quitar una nota la quita en todos', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'v1'), M('mb', 'fija')] } }), c = equipo(b);
  await a.n.sincroniza(); await c.n.sincroniza();
  a.pon('marcas', { t5: [M('ma', 'v2'), M('mb', 'fija')] }); c.pon('marcas', { t5: [M('ma', 'v3'), M('mb', 'fija')] });
  await c.n.sincroniza(); await a.n.sincroniza(); await c.n.sincroniza();
  assert.deepEqual([a.notas(), c.notas()], [['ma:v3', 'mb:fija'], ['ma:v3', 'mb:fija']]);
  c.pon('marcas', { t5: [M('mb', 'fija')] }); await c.n.sincroniza(); await a.n.sincroniza();
  assert.deepEqual(a.notas(), ['mb:fija']); assert.equal(b.T.get('marca:t5:ma').data, null);
  a.pon('marcas', {}); await a.n.sincroniza(); await c.n.sincroniza(); assert.deepEqual(c.notas(), []);
});

test('abrir un capítulo en un dispositivo nuevo no rebaja «Entendido»; desmarcarlo a mano sí', async () => {
  const b = base(), a = equipo(b, { prog: { t5: 2 } }); await a.n.sincroniza();
  const c = equipo(b); c.pon('prog', { t5: 1 }); await c.n.sincroniza(); assert.equal(c.lee('prog').t5, 2);
  c.pon('prog', { t5: 1 }); await c.n.sincroniza(); await a.n.sincroniza(); assert.equal(a.lee('prog').t5, 1);
});

test('si el navegador pierde los datos, se recuperan de la cuenta en vez de borrarlos de ella', async () => {
  for (const como of [(e) => { e.S.delete('bm_me_marcas'); e.S.delete('bm_me_prog'); }, (e) => { e.S.set('bm_me_marcas', '{roto'); e.S.set('bm_me_prog', ''); }, (e) => e.S.clear()]) {
    const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'uno')] }, prog: { t5: 2 } }); await a.n.sincroniza();
    como(a); await a.n.sincroniza(); assert.deepEqual(a.notas(), ['ma:uno']); assert.equal(a.lee('prog').t5, 2);
  }
});

test('navegador lleno: lo que no cabe no se da por borrado', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'uno')] } }); await a.n.sincroniza();
  const c = equipo(b, { marcas: {} }); c.lleno = true; await c.n.sincroniza(); assert.equal(c.n.estado(), 'error');
  c.lleno = false; await c.n.sincroniza(); assert.deepEqual(c.notas(), ['ma:uno']); assert.ok(b.T.get('marca:t5:ma').data);
});

test('sin conexión queda pendiente y sube después; un cambio durante la subida también', async () => {
  const b = base(), a = equipo(b, { marcas: {} }); b.fallo = new TypeError('Failed to fetch');
  a.pon('marcas', { t5: [M('ma', 'tren')] }); assert.equal(a.n.estado(), 'pendiente'); await a.n.sincroniza(); assert.equal(a.n.estado(), 'error');
  b.fallo = null; b.alSubir = () => { b.alSubir = null; a.pon('marcas', { t5: [M('ma', 'tren'), M('mb', 'a mitad')] }); };
  await a.n.repasa(); assert.equal(a.n.estado(), 'guardado'); assert.equal(b.T.get('marca:t5:mb').data.note, 'a mitad');
});

test('sin la tabla funciona como antes y no insiste', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma')] } }); b.fallo = Object.assign(new Error(), { status: 404, code: 'PGRST205' });
  await a.n.sincroniza(); assert.equal(a.n.estado(), 'local'); a.pon('marcas', { t5: [M('ma'), M('mb')] }); await a.n.repasa();
  assert.equal(b.peticiones, 1); assert.equal(a.notas().length, 2); assert.equal(a.n.estado(), 'local');
});

test('filas raras de la base se ignoran; medio emoji, notas enormes y más de una página', async () => {
  const b = base(); b.T.set('x', { id: 'marca:t5:"><img>', data: M('m1'), mod: 9 }); b.T.set('y', { id: 'marca:t5:mx', data: { q: 5 }, mod: 9 });
  const muchas = Array.from({ length: 1203 }, (_, i) => M('m' + i.toString(36).padStart(4, '0')));
  const a = equipo(b, { marcas: { t5: [...muchas, { ...M('mzz1'), p: '\ude00 corta', n: 'corta \ud83d', note: 'ok 😀\u0000' }, M('mzz2', 'x'.repeat(95000))] } });
  await a.n.sincroniza(); assert.equal(a.n.estado(), 'grande'); assert.equal(b.T.get('marca:t5:mzz1').data.note, 'ok 😀');
  b.T.delete('x'); const c = equipo(b); await c.n.sincroniza(); assert.equal(c.notas().length, 1204);
});

test('copia: recupera lo que falta, también lo quitado, y no toca lo que ya está', async () => {
  const b = base(), a = equipo(b, { marcas: { t5: [M('ma', 'uno'), M('mb', 'dos')] }, prog: { t5: 2, t9: 1 } });
  await a.n.sincroniza(); const copia = JSON.parse(JSON.stringify(a.n.copia()));
  a.pon('marcas', { t5: [M('mb', 'dos corregida')] }); await a.n.sincroniza();
  assert.deepEqual(a.n.recupera(copia), { marcas: 1, prog: 0 }); await a.n.sincroniza();
  assert.deepEqual(a.notas(), ['ma:uno', 'mb:dos corregida']); assert.ok(b.T.get('marca:t5:ma').data);
  const c = equipo(base()); assert.deepEqual(c.n.recupera(copia), { marcas: 2, prog: 2 }); assert.deepEqual(c.n.recupera(copia), { marcas: 0, prog: 0 });
  for (const mala of [null, 3, [], {}, { tipo: 'otra' }, { ...copia, version: 2 }]) assert.equal(c.n.recupera(mala), null);
});
