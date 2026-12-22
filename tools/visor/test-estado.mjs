/* Pruebas L01–L13 de la especificación v3 (sección 12) sobre el estado canónico (visor-ferroviario/estado.js).
   Registros sintéticos: solo existen aquí y nunca se publican como datos ferroviarios.
       node --test tools/visor/test-estado.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../../visor-ferroviario/estado.js');

// Universo de control de L01–L12 (tabla «Registros de control para la lógica»).
const SEG = [
  {id: 's1', ancho: '1435', titular: 'adifav', gestor: 'adifav', prestaciones: 'hs', tipo: 'rail', corredores: ['sur'], estado: 'service', len: 1000},
  {id: 's2', ancho: '1668', titular: 'adif', gestor: 'adif', prestaciones: 'conv', tipo: 'rail', corredores: [], estado: 'service', len: 2000},
  {id: 's3', ancho: '1000', titular: 'ets', gestor: 'ets', prestaciones: 'conv', tipo: 'rail', corredores: [], estado: 'service', len: 800},
  {id: 's4', ancho: '1435', titular: 'fgv', gestor: 'fgv', prestaciones: 'conv', tipo: 'metro', corredores: [], estado: 'service', len: 700},
  {id: 's5', ancho: 'unknown', titular: null, gestor: null, prestaciones: 'unknown', tipo: 'unknown', corredores: [], estado: 'project', len: 500},
  {id: 's6', ancho: 'mixed', titular: 'adifav', gestor: 'adifav', prestaciones: 'hs', tipo: 'rail', corredores: ['litoral'], estado: 'construction', len: 600}
];
const LEN = Object.fromEntries(SEG.map(s => [s.id, s.len]));
const ROUTES = [
  {id: 'r-ave', familia: 'alta', hijo: 'ave', edges: ['s1', 's2'], relation: 'ave'},
  {id: 'r-ouigo', familia: 'alta', hijo: 'ouigo', edges: ['s1'], relation: 'ouigo'},
  {id: 'r-regional', familia: 'regional', edges: ['s2'], relation: 'regional'},
  {id: 'r-cercanias', familia: 'cercanias', hijo: 'x', edges: ['s3'], relation: 'cercanias'},
  {id: 'r-metro', familia: 'urbano', hijo: 'red-x', edges: ['s4'], relation: 'metro'}
];
const ids = r => [...r.ids].sort();
const vias = (groups) => { let s = E.initial(); for (const [k, v] of Object.entries(groups)) s = E.setGroup(s, 'vias', k, E.sel(v)); return s; };
const tren = (fam, marca) => { let s = E.setLayer(E.initial(), 'tren', true); s = E.setGroup(s, 'tren', 'familia', E.sel(fam)); if (marca) s = E.setGroup(s, 'tren', 'marca', E.sel(marca)); return s; };
const autonomicas = E.ENTIDAD.filter(e => e.ambito === 'autonomico').map(e => e.id);

test('L01 Anchos combinados: Estándar o Ibérico → s1, s2, s4', () => {
  assert.deepEqual(ids(E.selectVias(SEG, vias({ancho: ['1435', '1668']}))), ['s1', 's2', 's4']);
});
test('L02 Cruce de grupos: L01 + Adif + Convencional → s2', () => {
  assert.deepEqual(ids(E.selectVias(SEG, vias({ancho: ['1435', '1668'], entidad: ['adif'], prestaciones: ['conv']}))), ['s2']);
});
test('L03 Intersección vacía: Métrico y Adif → 0 con explicación', () => {
  const r = E.selectVias(SEG, vias({ancho: ['1000'], entidad: ['adif']}));
  assert.equal(r.ids.length, 0);
  assert.equal(r.reason, 'no-match');
});
test('L04 Sin identificar → s5, que no es Privada', () => {
  assert.deepEqual(ids(E.selectVias(SEG, vias({entidad: ['none']}))), ['s5']);
  assert.deepEqual(ids(E.selectVias(SEG, vias({entidad: ['part']}))), []);
});
test('L05 Tipo y titular: Metro + titular autonómico → s4, sin volverse municipal', () => {
  assert.deepEqual(ids(E.selectVias(SEG, vias({tipo: ['metro'], entidad: autonomicas}))), ['s4']);
  assert.equal(E.ambitoDe('fgv'), 'autonomico');
  const local = E.ENTIDAD.filter(e => e.ambito === 'local').map(e => e.id);
  assert.deepEqual(ids(E.selectVias(SEG, vias({tipo: ['metro'], entidad: local}))), []);
});
test('L06 Clase Mixto → s6; la ruta AVE por s1 y s2 no produce vía mixta', () => {
  assert.deepEqual(ids(E.selectVias(SEG, vias({ancho: ['mixed']}))), ['s6']);
  const ave = E.selectTren(ROUTES, tren(['alta'], ['ave']), LEN);
  assert.ok(ave.edges.every(e => SEG.find(s => s.id === e).ancho !== 'mixed'));
  assert.equal(E.claseAncho({mm: 1435}), '1435');
});
test('L07 Familias combinadas: AVE y Regional mantienen ambas rutas; unión física s1, s2', () => {
  const r = E.selectTren(ROUTES, tren(['alta', 'regional'], ['ave']), LEN);
  assert.deepEqual(ids(r), ['r-ave', 'r-regional']);
  assert.deepEqual([...r.edges].sort(), ['s1', 's2']);
});
test('L08 Kilómetros únicos: AVE y OUIGO → 2 rutas y 3.000 m, no 4.000', () => {
  const r = E.selectTren(ROUTES, tren(['alta'], ['ave', 'ouigo']), LEN);
  assert.equal(r.ids.length, 2);
  assert.equal(r.metros, 3000);
});
test('L09 Capas independientes: Vías Métrico → s3; Tren AVE → s1, s2', () => {
  let s = vias({ancho: ['1000']});
  s = E.setLayer(s, 'tren', true); s = E.setGroup(s, 'tren', 'familia', E.sel(['alta'])); s = E.setGroup(s, 'tren', 'marca', E.sel(['ave']));
  assert.deepEqual(ids(E.selectVias(SEG, s)), ['s3']);
  assert.deepEqual(E.selectTren(ROUTES, s, LEN).edges.sort(), ['s1', 's2']);
});
test('L10 Todos y Ninguna: Todos → seis tramos; Selección vacía → cero', () => {
  assert.equal(E.selectVias(SEG, E.initial()).ids.length, 6);
  const r = E.selectVias(SEG, vias({ancho: []}));
  assert.equal(r.ids.length, 0);
  assert.equal(r.reason, 'empty-group');
  assert.deepEqual(r.empty, ['ancho']);
});
test('L11 Apagar y recuperar conserva filtros y conjunto', () => {
  const s = vias({ancho: ['1435', '1668'], prestaciones: ['conv']});
  const before = ids(E.selectVias(SEG, s));
  const off = E.setLayer(s, 'vias', false);
  assert.equal(E.selectVias(SEG, off).ids.length, 0);
  assert.deepEqual(off.vias.groups, s.vias.groups);
  assert.deepEqual(ids(E.selectVias(SEG, E.setLayer(off, 'vias', true))), before);
  const t = tren(['alta'], ['ave']);
  const back = E.setLayer(E.setLayer(t, 'tren', false), 'tren', true);
  assert.deepEqual(E.selectTren(ROUTES, back, LEN).ids, E.selectTren(ROUTES, t, LEN).ids);
});
test('L12 Presentación independiente: color y grosor no cambian los IDs', () => {
  const s = vias({ancho: ['1435', '1668']});
  const base = ids(E.selectVias(SEG, s));
  for (const c of E.COLOR) assert.deepEqual(ids(E.selectVias(SEG, E.setColor(s, c))), base);
  for (const g of E.GROSOR) assert.deepEqual(ids(E.selectVias(SEG, E.setGrosor(s, g))), base);
});
test('L13 Anchos distintos: 914 mm → Otros; narrow sin medida → Estrecho sin medida, nunca 1.000', () => {
  assert.equal(E.claseAncho({mm: 914}), 'other');
  assert.equal(E.claseAncho({categoria: 'narrow'}), 'narrow');
  assert.notEqual(E.claseAncho({categoria: 'narrow'}), '1000');
  const extra = [{id: 'x914', ancho: E.claseAncho({mm: 914})}, {id: 'xn', ancho: E.claseAncho({categoria: 'narrow'})}];
  assert.deepEqual(ids(E.selectVias(extra, vias({ancho: ['other']}))), ['x914']);
  assert.deepEqual(ids(E.selectVias(extra, vias({ancho: ['narrow']}))), ['xn']);
  assert.deepEqual(ids(E.selectVias(extra, vias({ancho: ['1000']}))), []);
  assert.equal(SEG.length, 6); // L13 no altera el universo de L10
});

/* Estado y URL (apoyo de T11): sin colisión de claves, ida y vuelta exacta y migración controlada. */
test('URL v2: ida y vuelta conserva capas, grupos, color y grosor', () => {
  let s = tren(['alta', 'regional'], ['ave']);
  s = E.setGroup(s, 'vias', 'ancho', E.sel(['1000'])); s = E.setGroup(s, 'vias', 'prestaciones', E.sel([]));
  s = E.setColor(s, 'entidad'); s = E.setGrosor(s, 'traffic');
  const raw = JSON.parse(JSON.stringify(E.serialize(s)));
  assert.equal(raw.v, 2);
  assert.ok(!('d' in raw));
  assert.deepEqual(E.deserialize(raw), s);
});
test('URL: JSON inválido o valores desconocidos no activan selecciones inventadas', () => {
  const s = E.migrate({v: 2, tr: {on: 1, g: {familia: ['alta', 'inventada'], marca: 'x'}}, vi: {g: {ancho: ['9999', '1668']}}, col: 'nada'}).state;
  assert.deepEqual(s.tren.groups.familia, E.sel(['alta']));
  assert.equal(s.tren.groups.marca.mode, 'all');
  assert.deepEqual(s.vias.groups.ancho, E.sel(['1668']));
  assert.equal(s.color, 'prestaciones');
  assert.deepEqual(E.migrate('{malformado').state, E.initial());
  assert.deepEqual(E.migrate(null).state, E.initial());
});
test('Migración v1: tema, claves, filtros y d', () => {
  const a = E.migrate({t: 'brands', k: 'ave,ouigo'}).state;
  assert.equal(a.tren.on, true); assert.deepEqual(a.tren.groups.familia, E.sel(['alta'])); assert.deepEqual(a.tren.groups.marca, E.sel(['ave', 'ouigo']));
  const b = E.migrate({t: 'all', d: 'net', gauge: ['1000', 'notApplicable']}).state;
  assert.equal(b.color, 'entidad'); assert.deepEqual(b.vias.groups.ancho, E.sel(['1000', 'unknown']));
  // d sobrescrito por Demografía: no se inventa el color.
  const c = E.migrate({t: 'all', d: {mun: 1}});
  assert.equal(c.state.color, 'prestaciones'); assert.ok(c.notes.length);
  const d = E.migrate({t: 'services', k: 'euromed'}).state;
  assert.deepEqual(d.tren.groups.familia, E.sel(['alta'])); assert.deepEqual(d.tren.groups.marca, E.sel(['ave']));
  assert.equal(E.migrate({gauge: []}).state.vias.groups.ancho.mode, 'all');
});
test('toggleValue desde Todos deja los demás valores; volver a marcar todo regresa a Todos', () => {
  const u = ['1000', '1435', '1668'];
  let s = E.toggleValue(E.initial(), 'vias', 'ancho', '1000', u);
  assert.deepEqual(s.vias.groups.ancho, E.sel(['1435', '1668']));
  s = E.toggleValue(s, 'vias', 'ancho', '1000', u);
  assert.equal(s.vias.groups.ancho.mode, 'all');
  assert.equal(E.clearGroup(E.setGroup(s, 'vias', 'ancho', E.sel([])), 'vias', 'ancho').vias.groups.ancho.mode, 'all');
});

/* Velocidad máxima: clases contiguas, filtro y enlace. */
test('Velocidad máxima: los límites caen en su clase y sin dato no cuenta como lenta', () => {
  const casos = {80: 'v80', 81: 'v120', 120: 'v120', 121: 'v160', 160: 'v160', 200: 'v200', 201: 'v250', 250: 'v250', 251: 'v300', 300: 'v300'};
  for (const [kmh, clase] of Object.entries(casos)) assert.equal(E.claseVelocidad(Number(kmh)), clase);
  for (const x of [undefined, null, 0, '']) assert.equal(E.claseVelocidad(x), 'unknown');
  const segs = [{id: 'a', velocidad: 'v300', len: 1}, {id: 'b', velocidad: 'v80', len: 1}, {id: 'c', len: 1}];
  assert.deepEqual(ids(E.selectVias(segs, vias({velocidad: ['v80']}))), ['b']);
  const s = E.setColor(vias({velocidad: ['v250', 'v300']}), 'velocidad');
  assert.deepEqual(E.deserialize(JSON.parse(JSON.stringify(E.serialize(s)))), s);
});
