// Pruebas del buscador del manual de estudio (manual-estudio/buscador.js): node --test tools/manual-estudio/buscador.test.mjs
// Las fichas de aquí son inventadas para la prueba: el contenido del manual es privado y no está en este repositorio.
// Con ME_SRC=<carpeta del manual> mide además los aciertos con el glosario real y su banco de consultas (busquedas.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { familyErrors, loadSource, toRows } from './publish.mjs';

const B = createRequire(import.meta.url)('../../manual-estudio/buscador.js');
const F = [
  { id: 'paso-nivel', k: 'Paso a nivel', d: 'Cruce de una carretera y la vía.' },
  { id: 'tren', k: 'Tren', al: ['Trenes'], d: 'Vehículos que circulan juntos.' },
  { id: 'tren-km', k: 'Tren·km', d: 'Un tren recorre un kilómetro.' },
  { id: 'catenaria', k: 'Catenaria', d: 'Cables sobre la vía.', q: ['cable de la luz'], c: 'Se ve desde el <b>andén</b>.' },
  { id: 'osp', k: 'Obligación de servicio público (OSP)', d: 'Servicio que se compensa.' },
  { id: 'acero', k: 'Carril', d: 'Perfil de acero laminado.' },
  { id: 'ef', k: 'Empresa ferroviaria', d: 'Presta el transporte.' },
  { id: 'voz', k: 'Luz de cabina', d: 'Alumbra.' }
];
const S = [{ s: 'EF', d: 'Empresa ferroviaria', g: 'ef' }, { s: 'CER', d: 'Comunidad de ferrocarriles', x: 'Asociación.' }];
const docs = B.glosario(F, S), m = B.crear(docs);
const ids = (q) => m.buscar(q).res.map((x) => x.id);

test('fichas en su orden y, detrás, las siglas sin ficha', () => {
  assert.deepEqual(docs.map((d) => d.id), [...F.map((f) => f.id), 'sigla:CER']);
  assert.equal(docs.at(-1).sigla, S[1]);
});
test('palabras no contiguas, en otro orden y sin artículos', () => {
  for (const q of ['nivel paso', 'paso nivel', 'el paso a nivel', 'PASOS A NIVEL']) assert.equal(ids(q)[0], 'paso-nivel', q);
});
test('una sigla no coincide dentro de otra palabra', () => { assert.deepEqual(ids('CER'), ['sigla:CER']); assert.equal(ids('EF')[0], 'ef'); });
test('siglas con puntos y nombres con punto medio', () => { assert.equal(ids('O.S.P.')[0], 'osp'); assert.equal(ids('trenkm')[0], 'tren-km'); assert.equal(ids('tren km')[0], 'tren-km'); });
test('primero el nombre exacto y luego lo que solo lo menciona', () => {
  const r = m.buscar('tren').res; assert.equal(r[0].id, 'tren'); assert.ok(r[0].nombre);
  const a = m.buscar('andén'); assert.equal(a.modo, 'todo'); assert.deepEqual(a.res.map((x) => [x.id, x.nombre]), [['catenaria', false]]);
});
test('plurales y tildes', () => { assert.equal(ids('luces')[0], 'voz'); assert.equal(ids('obligacion')[0], 'osp'); });
test('las erratas solo cuentan si no hay nada exacto', () => {
  const r = m.buscar('catenria'); assert.equal(r.modo, 'parecido'); assert.equal(r.res[0].id, 'catenaria'); assert.equal(m.buscar('catenaria').modo, 'todo');
});
test('al empezar a teclear salen nombres; sin nada que buscar o sin coincidencias, vacío', () => {
  assert.ok(ids('ca').includes('catenaria')); for (const q of ['', '  ', '·', 'zzzz']) assert.deepEqual(ids(q), [], q);
});
test('frases en lenguaje llano: cuentan enteras, no por palabras sueltas', () => {
  for (const q of ['cable de la luz', 'la luz del cable', 'cable de la luz del tren', 'cable de']) { const x = m.buscar(q).res[0]; assert.equal(x.id, 'catenaria', q); assert.ok(x.sin && x.nombre, q); }
  assert.ok(!ids('luz').includes('catenaria')); assert.ok(m.buscar('catenaria').res.every((x) => !x.sin));
});
test('caracteres especiales no rompen la búsqueda', () => { for (const q of ['(', '[a', '\\', '*', '<b>', 'constructor', '__proto__']) assert.ok(Array.isArray(ids(q)), q); });

// La fusión de fichas de capítulo, vocabulario y glosario la hace la página: se ejecuta su propio código, no una copia.
function fichasReales(src, siglas) {
  const js = fs.readFileSync(new URL('../../area-privada-estudio.js', import.meta.url), 'utf8');
  const a = js.indexOf('  function buildGloss(d)'), z = js.indexOf('  function gHref(g)', a); assert.ok(a > 0 && z > a, 'buildGloss ha cambiado de sitio en area-privada-estudio.js');
  const buildGloss = new Function('norm', 'esc', 'ID', js.slice(a, z) + '; return buildGloss;')(B.norm, String, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  const rows = toRows(loadSource(src)), of = (k) => rows.filter((r) => r.kind === k).map((r) => r.data);
  siglas.push(...of('gsig'));
  return buildGloss({ GTERMS: of('gterm'), GLOSS: of('gloss'), TOPICS: of('topic').sort((x, y) => x.num - y.num), GFAM: of('gfam'), GCONF: of('gconf')[0] || {} });
}

const src = process.env.ME_SRC, banco = src && path.join(src, 'busquedas.json');
test('banco de consultas sobre el glosario real', { skip: !banco || !fs.existsSync(banco) ? 'sin ME_SRC' : false }, () => {
  const siglas = [], real = B.glosario(fichasReales(src, siglas), siglas), motor = B.crear(real), hay = new Set(real.map((x) => x.id));
  for (const [grupo, { minimo, consultas }] of Object.entries(JSON.parse(fs.readFileSync(banco, 'utf8')))) {
    const con = consultas.filter((c) => c.esperado.length), falla = [];
    for (const c of con) {
      for (const id of c.esperado) assert.ok(hay.has(id), `${grupo} · «${c.q}» espera una ficha que no existe: ${id}`);
      if (!motor.buscar(c.q).res.slice(0, 3).some((x) => c.esperado.includes(x.id))) falla.push(c.q);
    }
    const ok = con.length - falla.length;
    console.log(`${grupo}: ${ok}/${con.length} entre los tres primeros. Fallan: ${falla.join(' · ')}`);
    assert.ok(ok >= minimo, `${grupo}: ${ok} aciertos, mínimo ${minimo}`);
  }
});

test('publicar: familias y fusiones del glosario mal escritas o sin asignar dan error', () => {
  const rows = [{ kind: 'gloss', data: { k: 'Uno', t: 't1' } }, { kind: 'topic', data: { id: 't2', num: 2, vocab: [['Dos', 'd'], ['Uno bis', 'd']] } }];
  const G = (o) => ({ GFAM: [{ id: 'a' }], GTERMS: [], GMERGE: { famT: { t1: 'a' }, famK: { Dos: 'a' }, dup: { 'Uno bis': 'Uno' }, ...o } });
  assert.deepEqual(familyErrors(G(), rows), []);
  assert.match(familyErrors(G({ famK: { Dos: 'x' } }), rows).join(), /familia desconocida x/);
  assert.match(familyErrors(G({ famK: {} }), rows).join(), /«Dos» \(t2\): sin familia/);
  assert.match(familyErrors(G({ famK: { Dos: 'a', Tres: 'a' } }), rows).join(), /Tres: no corresponde/);
  assert.match(familyErrors(G({ dup: { Uno: 'Uno bis' } }), rows).join(), /no se fusiona/);
});
