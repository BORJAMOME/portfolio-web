/* node --test tools/manual-estudio/repaso.test.mjs · Repaso del manual: intervalos, sesión, errores, guardado en dos dispositivos y
   sin conexión, y validación de lo que se publica. Tarjetas inventadas: el contenido real no está en el repositorio. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tarjetas as inventa, documentos, baseFalsa } from './repaso-prueba.mjs';
import { revisa } from './publish-repaso.mjs';
const require = createRequire(import.meta.url), C = require('../../manual-estudio/repaso-calc.js'), D = require('../../manual-estudio/repaso-datos.js');
const { corrige, estado, creaSesion, baraja, resumen, errores, refuerzo, trampas, escalones, debilidades, atascadas, HUECO, suma } = C;
const T = inventa(60);

const ops = [{ ok: 1 }, { ok: 1 }, { err: 'vecino' }, { err: 'grano' }];
const it = (dia, ok = true, seguro = true, id = 'x', err = []) => ({ id, dia, ok, seguro, err });

test('corrige: todo o nada', () => {
  assert.deepEqual(corrige(ops, [0, 1]), { ok: true, estados: ['acertada', 'acertada', 'descartada', 'descartada'], err: [] });
  assert.deepEqual(corrige(ops, [0]), { ok: false, estados: ['acertada', 'olvidada', 'descartada', 'descartada'], err: ['incompleta'] });
  assert.deepEqual(corrige(ops, [0, 1, 2]).err, ['vecino']);
});
test('escalera: 3, 7, 16 y dominada al cuarto acierto seguro tras 16 días; un fallo la devuelve al principio', () => {
  const l = [it('2027-01-01')]; assert.equal(estado(l).vence, '2027-01-04');
  l.push(it('2027-01-04')); assert.equal(estado(l).vence, '2027-01-11');
  l.push(it('2027-01-11')); assert.equal(estado(l).vence, '2027-01-27'); assert.equal(estado(l).dominada, false);
  l.push(it('2027-01-27')); assert.equal(estado(l).dominada, true); assert.equal(estado(l).vence, '2027-03-03');
  l.push(it('2027-03-10', false)); assert.equal(estado(l).dominada, false); assert.equal(estado(l).vence, '2027-03-11'); assert.equal(estado(l).subidas, 0);
});
test('acertar dudando no sube y vuelve mañana; repetir el mismo día tampoco sube', () => {
  const e = estado([it('2027-01-01'), it('2027-01-04', true, false)]); assert.equal(e.subidas, 1); assert.equal(e.vence, '2027-01-05');
  const f = estado([it('2027-01-01', false), it('2027-01-01')]); assert.equal(f.acertada, true); assert.equal(f.subidas, 0); assert.equal(f.vence, '2027-01-02');
});
test('acertar antes de que toque (refuerzo) no la hace subir; fallarla sí la baja', () => {
  const e = estado([it('2027-01-01'), it('2027-01-02'), it('2027-01-03')]); assert.equal(e.subidas, 1); assert.equal(e.vence, '2027-01-04');
  assert.equal(estado([it('2027-01-01'), it('2027-01-02', false)]).vence, '2027-01-03');
});

function juega(s, falla) {
  const orden = [], v = {}; let t;
  while ((t = s.siguiente())) { v[t.id] = (v[t.id] || 0) + 1; const ok = !falla(t, v[t.id]); orden.push({ id: t.id, nivel: t.nivel, ok }); s.responde({ ok, seguro: true, err: [] }); assert.ok(orden.length < 200, 'la sesión no termina'); }
  return orden;
}
test('sesión: 12 distintas y base antes que avanzado; se empieza por lo fácil y se sube dentro de la misma sesión', () => {
  const o = juega(creaSesion({ tarjetas: T, hoy: '2027-01-01' }), () => false), ids = o.map((x) => x.id);
  assert.equal(new Set(ids).size, 12); assert.equal(o.length, 12); assert.equal(o[0].nivel, 1); assert.ok(o.slice(6).some((x) => x.nivel > 1)); assert.ok(!o.slice(0, 3).some((x) => x.nivel > 2));
  for (const id of ids) for (const r of T.find((t) => t.id === id).requiere) assert.ok(ids.indexOf(r) >= 0 && ids.indexOf(r) < ids.indexOf(id), `${id} salió antes que ${r}`);
});
test('las sesiones seguidas enseñan todas las tarjetas', () => {
  const intentos = [], vistas = new Set();
  for (let i = 0; i < Math.ceil(T.length / 12); i++) { const s = creaSesion({ tarjetas: T, intentos, hoy: '2027-01-01' }); let t; while ((t = s.siguiente())) { vistas.add(t.id); intentos.push(s.responde({ ok: true, seguro: true, err: [] })); } }
  assert.equal(vistas.size, T.length);
});
test('lo fallado vuelve con tres distintas por medio y la sesión no acaba con fallos', () => {
  const una = juega(creaSesion({ tarjetas: T, hoy: '2027-01-01' }), () => false)[2].id, o = juega(creaSesion({ tarjetas: T, hoy: '2027-01-01' }), (t, n) => n === 1 && t.id === una), ids = o.map((x) => x.id);
  const a = ids.indexOf(una), b = ids.lastIndexOf(una); assert.ok(b > a && new Set(ids.slice(a + 1, b)).size >= HUECO); assert.equal(o[b].ok, true);
  const todo = juega(creaSesion({ tarjetas: T, hoy: '2027-01-01' }), (t, n) => n === 1), ult = {}; todo.forEach((x) => { ult[x.id] = x.ok; }); assert.ok(Object.values(ult).every(Boolean));
});
test('dos fallos seguidos traen de vuelta la base; las vencidas van antes que las nuevas; una lista fija no añade más', () => {
  const X = [{ id: 'base', nivel: 1, bloque: 'a' }, { id: 'alta', nivel: 2, bloque: 'b', requiere: ['base'] }, ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: 'r' + i, nivel: 1, bloque: 'c' }))];
  const ids = juega(creaSesion({ tarjetas: X, hoy: '2027-01-01', tamano: 8 }), (t, n) => t.id === 'alta' && n <= 2).map((x) => x.id), segundo = ids.indexOf('alta', ids.indexOf('alta') + 1);
  assert.ok(ids.indexOf('base', segundo) > segundo);
  assert.equal(creaSesion({ tarjetas: T, intentos: [it('2027-01-01', true, true, T[30].id)], hoy: '2027-01-04' }).siguiente().id, T[30].id);
  const f = creaSesion({ tarjetas: T, hoy: '2027-01-01', fijas: [T[0].id, T[4].id, 'no-existe'] }); assert.deepEqual(juega(f, () => false).map((x) => x.id), [T[0].id, T[4].id]);
});

/* ── Dificultad y aprendizaje de los fallos ── */
const parte = (n, bloque, nivel, ini = 0) => Array.from({ length: n }, (_, i) => ({ id: `${bloque}${nivel}-${i + ini}`, nivel, bloque, tipo: 'u', refs: [`${bloque}/s${i}`], ops: [{ ok: 1 }, { err: ['vecino', 'unidad', 'grano'][i % 3] }] }));
const X = ['a', 'b'].flatMap((b) => [1, 2, 3, 4].flatMap((n) => parte(9, b, n))), de = (id, dia, ok = true, seguro = true, err = []) => it(dia, ok, seguro, id, err);
test('escalón: sube con 3 aciertos seguros (2 si nunca se ha fallado en esa parte), baja con 2 fallos seguidos, dudar no mueve y no pasa de 1 ni de 4', () => {
  const bien = (n, k = 3, dia = '2027-01-01') => Array.from({ length: k }, (_, i) => de(`a${n}-${i}`, dia)), falla = de('a4-8', '2026-12-01', false), nv = (l) => escalones(X, [falla, ...l]).a.nivel;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((k) => escalones(X, bien(1).concat(bien(2), bien(3)).slice(0, k)).a.nivel), [1, 2, 2, 2, 3, 3], 'sin ningún fallo bastan dos');
  assert.deepEqual(escalones(X, []), { a: { nivel: 1, bien: 0, tocada: false }, b: { nivel: 1, bien: 0, tocada: false } });
  assert.equal(nv(bien(1, 2)), 1); assert.equal(nv(bien(1)), 2); assert.equal(nv([...bien(1), ...bien(2)]), 3); assert.equal(nv([1, 2, 3, 4].flatMap((n) => bien(n))), 4);
  assert.equal(nv([...bien(1, 2), de('a1-5', '2027-01-01', true, false)]), 1, 'con dudas no sube'); assert.equal(nv([...bien(1, 2), de('a1-5', '2027-01-01', false), de('a1-6', '2027-01-01')]), 1, 'un fallo corta la racha');
  assert.equal(nv([...bien(1), ...bien(1, 3, '2027-01-04')]), 2, 'lo ya superado no sube más'); const mal = [de('a2-0', '2027-01-01', false), de('a2-1', '2027-01-01', false)];
  assert.equal(nv([...bien(1), mal[0]]), 2); assert.equal(nv([...bien(1), ...mal]), 1); assert.equal(nv([...mal, ...mal.map((x) => ({ ...x, dia: '2027-01-02' }))]), 1);
  assert.equal(nv([...bien(1), mal[0], { ...mal[0] }]), 2, 'repetir el fallo el mismo día no cuenta dos veces'); assert.equal(nv([...bien(1), de('a4-0', '2027-01-01', false), de('a4-1', '2027-01-01', false)]), 2, 'fallar por encima de tu escalón no te baja');
  assert.deepEqual(escalones(X, [falla, ...[1, 2, 3].flatMap((n) => bien(n))]).b, { nivel: 3, bien: 0, tocada: false }, 'una parte nueva empieza un escalón por debajo de la media');
});
test('las nuevas salen en el escalón de su parte y, a turnos, por el error que se repite; una sesión de una parte usa el escalón de siempre', () => {
  const l = ['a', 'b'].flatMap((b) => [1, 2].flatMap((n) => [0, 1].map((i) => de(`${b}${n}-${i}`, '2027-01-01')))), o = juega(creaSesion({ tarjetas: X, intentos: l, hoy: '2027-01-02', tamano: 4 }), () => false); assert.ok(o.every((x) => x.nivel === 3), JSON.stringify(o));
  assert.equal(creaSesion({ tarjetas: X.filter((t) => t.bloque === 'a'), todas: X, intentos: l, hoy: '2027-01-02' }).siguiente().nivel, 3);
  l.push(...[5, 8].map((i) => de(`b1-${i}`, '2027-01-02', false, true, ['grano']))); const s = creaSesion({ tarjetas: X, intentos: l, hoy: '2027-01-02' }), vistas = [];
  for (let i = 0; i < 6; i++) { const t = s.siguiente(); vistas.push([s.porque()?.tipo, trampas(t).has('grano')]); s.responde({ ok: true, seguro: false, err: [] }); }
  assert.deepEqual(vistas.map((v) => v[0]), ['grano', undefined, 'grano', undefined, 'grano', undefined]); assert.ok(vistas.every(([k, x]) => !k || x));
});
test('lo flojo: pesa más lo fallado con seguridad y menos lo leído mal; se olvida al compensarlo o a las cuatro semanas', () => {
  const f = (i, tipo, seguro, extra = {}) => ({ ...de(`a1-${i}`, '2027-01-01', false, seguro, [tipo]), ...extra }), D = (l, h = '2027-01-02') => debilidades(X, l, h).map((d) => d.tipo);
  assert.deepEqual(D([]), []); assert.deepEqual(D([f(0, 'vecino', false), f(1, 'unidad', true)]), ['unidad', 'vecino']); assert.deepEqual(D([f(0, 'vecino', false), f(1, 'unidad', true, { motivo: 'Leí mal' }), f(3, 'vecino', false)]), ['vecino', 'unidad']);
  assert.deepEqual(D([f(1, 'unidad', false, { motivo: 'Confundí conceptos' })]).sort(), ['unidad', 'vecino']); assert.deepEqual(D([f(1, 'unidad', true)], '2027-01-29'), ['unidad']); assert.deepEqual(D([f(1, 'unidad', true)], '2027-01-30'), []);
  assert.deepEqual(D([...Array.from({ length: 9 }, () => f(1, 'unidad', true, { dia: '2026-06-01' })), f(1, 'unidad', false), f(0, 'vecino', true)]), ['vecino', 'unidad'], 'los fallos de hace meses no pesan');
  const con = X.filter((t) => trampas(t).has('unidad')).map((t) => t.id).filter((id) => id !== 'a1-1'); assert.deepEqual(D([f(1, 'unidad', true), ...con.slice(0, 5).map((id) => de(id, '2027-01-02'))]), []);
});
test('atascadas: tres días distintos fallando, hasta dos aciertos seguros a su tiempo', () => {
  const l = ['01', '02', '02', '03'].map((d) => de('a1-0', '2027-01-' + d, false)); assert.deepEqual(atascadas(X, l.slice(0, 3)), []); assert.deepEqual(atascadas(X, l), [{ id: 'a1-0', dias: 3, subidas: 0 }]);
  assert.equal(atascadas(X, [...l, de('a1-0', '2027-01-04')]).length, 1); assert.equal(atascadas(X, [...l, de('a1-0', '2027-01-04'), de('a1-0', '2027-01-07')]).length, 0);
  assert.equal(atascadas(X, [...l, de('a1-0', '2027-01-04'), de('a1-0', '2027-01-07'), de('a1-0', '2027-06-01', false)]).length, 0, 'un despiste tras superarla no la atasca');
});
test('barajar conserva las opciones y el resumen cuenta solo el primer intento del día', () => {
  assert.deepEqual(baraja([1, 2, 3, 4], () => 0.3).sort(), [1, 2, 3, 4]);
  const r = resumen([it('2027-01-01', false, true, 'a', ['denominador']), it('2027-01-01', true, true, 'a'), it('2027-01-01', true, false, 'b')]);
  assert.deepEqual([r.respondidas, r.bien, r.seguras, r.segurasBien, r.dudosas, r.dudosasBien, r.errores], [2, 1, 1, 0, 1, 1, [['denominador', 1]]]);
});

test('un error se abre con 3 tarjetas distintas en 14 días y se cierra con 5 aciertos y otro a los 7 días', () => {
  const con = T.filter((t) => trampas(t).has('unidad')).map((t) => t.id), mal = (dia, i) => it(dia, false, i === 0, con[i], ['unidad']);
  assert.ok(con.length >= 12); assert.equal(errores(T, [mal('2027-01-01', 0), mal('2027-01-01', 0), mal('2027-01-02', 1)])[0].abierto, null, 'dos tarjetas no bastan');
  assert.equal(errores(T, [mal('2027-01-01', 0), mal('2027-01-02', 1), mal('2027-01-15', 2)])[0].abierto, null, 'fuera de los 14 días');
  const l = [mal('2027-01-01', 0), mal('2027-01-02', 1), mal('2027-01-10', 2)]; let [e] = errores(T, l);
  assert.deepEqual([e.tipo, e.abierto, e.veces, e.seguros, e.faltan, e.comprueba], ['unidad', '2027-01-10', 3, 1, 5, null]);
  const r = refuerzo(T, l, '2027-01-11', 'unidad'); assert.equal(r.length, 5); assert.ok(r.every((id) => con.includes(id) && !con.slice(0, 3).includes(id)));
  r.forEach((id) => l.push(it('2027-01-11', true, true, id))); [e] = errores(T, l); assert.equal(e.faltan, 0); assert.equal(e.comprueba, '2027-01-17'); assert.ok(e.abierto);
  assert.ok(errores(T, [...l, it('2027-01-12', true, true, con[9])])[0].abierto, 'antes de los 7 días no se cierra');
  assert.ok(errores(T, [...l, it('2027-01-17', true, false, con[9])])[0].abierto, 'acertar dudando no lo cierra');
  assert.equal(errores(T, [...l, it('2027-01-17', true, true, con[9])]).length, 0, 'cerrado');
  [e] = errores(T, [...l, it('2027-01-17', false, true, con[9], ['unidad'])]); assert.equal(e.faltan, 5); assert.equal(e.abierto, '2027-01-10');
});
test('repetir una tarjeta recién fallada no cuenta para cerrar el error; los abiertos van primero y los seguros pesan el doble', () => {
  const con = T.filter((t) => trampas(t).has('unidad')).map((t) => t.id), l = [0, 1, 2].flatMap((i) => [it('2027-01-01', false, true, con[i], ['unidad']), it('2027-01-01', true, true, con[i])]);
  assert.equal(errores(T, l)[0].faltan, 5);
  const E = errores(T, [...[1, 2, 3, 4].map((i) => it('2027-01-0' + i, false, true, 'z', ['causa'])), ...l]); assert.deepEqual(E.map((e) => [e.tipo, !!e.abierto]), [['unidad', true], ['causa', false]]);
});

/* ── Exámenes ── */
const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;   // azar repetible
test('examen: reparto por niveles, sin repetir, por todas las partes y dejando para el final lo contestado hoy', () => {
  const X = inventa(240), nivel = new Map(X.map((t) => [t.id, t.nivel])), parte = new Map(X.map((t) => [t.id, t.bloque]));
  for (const [tipo, espera] of [['n1', { 1: 20 }], ['n2', { 1: 4, 2: 16 }], ['n4', { 1: 4, 4: 16 }], ['tribunal', { 1: 10, 2: 10, 3: 10, 4: 10 }]]) for (let s = 1; s < 20; s++) {
    const l = C.creaExamen({ tarjetas: X, hoy: '2027-01-01', tipo, rnd: azar(s) }), n = {}; l.forEach((p) => { n[nivel.get(p.id)] = (n[nivel.get(p.id)] || 0) + 1; });
    assert.deepEqual(n, espera); assert.equal(new Set(l.map((p) => p.id)).size, l.length); assert.ok(l.every((p) => [...p.orden].sort().join() === '0,1,2,3')); assert.equal(new Set(l.map((p) => parte.get(p.id))).size, 4);
  }
  const deHoy = X.filter((t) => t.nivel === 1).slice(0, 40).map((t) => it('2027-01-01', true, true, t.id)), l = C.creaExamen({ tarjetas: X, intentos: deHoy, hoy: '2027-01-01', tipo: 'n1', rnd: azar(3) }); assert.ok(l.every((p) => !deHoy.some((a) => a.id === p.id)));
  assert.equal(C.creaExamen({ tarjetas: X, intentos: deHoy.concat(X.map((t) => it('2027-01-01', true, true, t.id))), hoy: '2027-01-01', tipo: 'n1' }).length, 20, 'si todas son de hoy, las usa');
});
test('nota: 17 de 20 y 34 de 40 aprueban, uno menos no, y una básica fallada con seguridad suspende', () => {
  const X = inventa(240), de = (n) => X.filter((t) => t.nivel === n), hoja = (l, mal, seguro) => l.map((t, i) => ({ id: t.id, ok: i >= mal, seguro }));
  assert.equal(C.minimo(20), 17); assert.equal(C.minimo(40), 34);
  assert.equal(C.notaExamen(X, hoja(de(2).slice(0, 20), 3, true)).aprobado, true); assert.equal(C.notaExamen(X, hoja(de(2).slice(0, 20), 4, true)).aprobado, false);
  assert.equal(C.notaExamen(X, hoja(de(1).slice(0, 20), 3, false)).aprobado, true, 'fallar básicas dudando solo resta'); const n = C.notaExamen(X, hoja(de(1).slice(0, 20), 1, true)); assert.equal(n.aprobado, false); assert.deepEqual(n.basicas, [de(1)[0].id]); assert.equal(n.bien, 19);
  assert.equal(C.notaExamen(X, hoja(de(4).slice(0, 40), 6, true)).aprobado, true); assert.equal(C.notaExamen(X, hoja(de(4).slice(0, 40), 7, true)).aprobado, false);
});
test('los niveles se abren en orden, suspender obliga a esperar 3 días y el Tribunal pide los cuatro', () => {
  const ex = (tipo, dia, aprobado) => ({ tipo, dia, aprobado }), S = (l, h) => C.situacionExamenes(l, h).map((s) => s.estado).join(' ');
  assert.equal(S([], '2027-01-01'), 'abierto cerrado cerrado cerrado cerrado'); const l = [ex('n1', '2027-01-01', false)];
  assert.equal(S(l, '2027-01-03'), 'espera cerrado cerrado cerrado cerrado'); assert.equal(S(l, '2027-01-04'), 'abierto cerrado cerrado cerrado cerrado');
  l.push(ex('n1', '2027-01-04', true)); assert.equal(S(l, '2027-01-04'), 'aprobado abierto cerrado cerrado cerrado');
  l.push(...['n2', 'n3', 'n4'].map((t) => ex(t, '2027-01-05', true))); assert.equal(S(l, '2027-01-05'), 'aprobado aprobado aprobado aprobado abierto'); l.push(ex('tribunal', '2027-01-06', false)); assert.equal(C.situacionExamenes(l, '2027-01-07')[4].desde, '2027-01-09');
});

/* ── Guardado ── */
const almacen = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
let reloj = Date.parse('2027-01-01T10:00:00Z');
const aparato = (base, a = almacen(), alEstado) => D.crear({ api: base.api, almacen: a, ahora: () => (reloj += 1000), alEstado });
const responde = (d, id, ok = true) => d.guarda(it('2027-01-01', ok, true, id, ok ? [] : ['vecino']));

test('dos dispositivos llegan a la misma situación y nada se duplica', async () => {
  const b = baseFalsa(documentos(60)), movil = aparato(b), pc = aparato(b), m = await movil.carga(), p = await pc.carga();
  assert.equal(m.tarjetas.length, 60); assert.ok(m.config.bloques);
  responde(movil, 't1'); const f = responde(movil, 't2', false); movil.motivo(f, 'Leí mal'); await movil.envia(); await movil.envia(); responde(pc, 't3'); await pc.envia();
  assert.equal(b.intentos.length, 3); assert.equal(b.intentos.find((x) => x.tarjeta === 't2').motivo, 'Leí mal');
  assert.equal(await pc.refresca(), true); assert.equal(await movil.refresca(), true); assert.equal(await pc.refresca(), false);
  assert.deepEqual(C.situacion(m.tarjetas, m.intentos), C.situacion(p.tarjetas, p.intentos)); assert.deepEqual(m.intentos.map((x) => x.id), ['t1', 't2', 't3']);
  assert.deepEqual((await aparato(b).carga()).intentos.map((x) => [x.id, x.ok, x.motivo]), [['t1', true, undefined], ['t2', false, 'Leí mal'], ['t3', true, undefined]]);
});
test('sin conexión se guarda en el navegador, sobrevive a cerrar la página y se sube después en su orden', async () => {
  const b = baseFalsa(documentos(60)), a = almacen(), d = aparato(b, a); await d.carga();
  b.caida = true; const x = responde(d, 't1', false); responde(d, 't2'); d.motivo(x, 'No lo sabía'); await d.envia(); assert.deepEqual(d.estado(), { pendientes: 3, fallo: true, local: true }); assert.equal(b.intentos.length, 0);
  b.caida = false; const pc = aparato(b); await pc.carga(); responde(pc, 't5'); await pc.envia();
  const otra = aparato(b, a), c = await otra.carga(); assert.deepEqual(c.intentos.map((i) => i.id), ['t1', 't2', 't5']); await otra.envia();
  assert.equal(b.intentos.length, 3); assert.equal(b.intentos.find((i) => i.tarjeta === 't1').motivo, 'No lo sabía'); assert.deepEqual(otra.estado(), { pendientes: 0, fallo: false, local: true });
  await pc.refresca(); assert.deepEqual((await pc.carga()).intentos.map((i) => i.id), ['t1', 't2', 't5']);
});
test('si la respuesta llegó pero el navegador no se enteró, reenviarla no la duplica', async () => {
  const b = baseFalsa(documentos(60)), d = aparato(b); await d.carga(); b.corta = true; responde(d, 't1'); await d.envia(); assert.equal(b.intentos.length, 1); assert.equal(d.estado().pendientes, 1);
  b.corta = false; await d.envia(); assert.equal(b.intentos.length, 1); assert.equal(d.estado().pendientes, 0);
});
test('lee más filas de las que da la base por consulta, y sin almacenamiento sigue funcionando', async () => {
  const b = baseFalsa(documentos(60), { tope: 25 }), d = aparato(b, { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }), c = await d.carga(); assert.equal(c.tarjetas.length, 60);
  for (let i = 0; i < 60; i++) responde(d, 't' + (i % 59 + 1)); await d.envia(); await d.envia(); assert.equal(b.intentos.length, 60); assert.equal((await aparato(b).carga()).intentos.length, 60);
});

test('un examen terminado sube la nota y sus respuestas una sola vez, también si se terminó sin conexión', async () => {
  const b = baseFalsa(documentos(60)), a = almacen(), d = aparato(b, a); await d.carga(); assert.deepEqual(d.examenes(), []); b.caida = true;
  d.curso({ tipo: 'n1' }); assert.equal(aparato(b, a).curso().tipo, 'n1'); d.curso(null); assert.equal(d.curso(), null);
  const r = (id, ok, hecho) => ({ id, variante: 0, marcadas: [ok ? 0 : 1], ok, seguro: true, err: ok ? [] : ['vecino'], dia: '2027-01-01', hecho });
  d.guardaExamen({ tipo: 'n1', dia: '2027-01-01', aprobado: false, bien: 1, total: 2, respuestas: [r('t1', true, reloj), r('t5', false, reloj + 5)] }); await d.envia(); assert.equal(d.estado().pendientes, 3); assert.equal(d.examenes().length, 1);
  b.caida = false; b.corta = true; await d.envia(); b.corta = false; await d.envia(); await d.envia(); assert.equal(b.examenes.length, 1); assert.equal(b.intentos.length, 2); assert.equal(d.estado().pendientes, 0);
  const pc = aparato(b), c = await pc.carga(); assert.deepEqual(c.intentos.map((x) => [x.id, x.ok]), [['t1', true], ['t5', false]]); assert.deepEqual(pc.examenes().map((e) => [e.tipo, e.bien, e.total, e.respuestas.length]), [['n1', 1, 2, 2]]);
  await d.refresca(); assert.equal(d.examenes().length, 1); assert.equal(await d.refresca(), false);
});
test('sin la tabla de exámenes, el resto del repaso funciona igual', async () => {
  const b = baseFalsa(documentos(60)); b.sinExamenes = true; const d = aparato(b), c = await d.carga(); assert.equal(c.tarjetas.length, 60); assert.equal(d.examenes(), null); responde(d, 't1'); await d.envia(); assert.equal(b.intentos.length, 1);
});

test('la revisión antes de publicar acepta lo correcto y dice qué está mal', () => {
  assert.deepEqual(revisa(documentos(60)), []);
  const mal = (f) => { const d = documentos(60); f(d.find((x) => x.id === 'card:t5').data, d); return revisa(d).join(' | '); };
  assert.match(mal((t) => { t.ops[1].err = 'otro'; }), /t5: una respuesta sin texto/); assert.match(mal((t) => { t.ops[1].ok = 1; }), /t5: número de respuestas/); assert.match(mal((t) => { t.ops[1].t = t.ops[0].t; }), /repetidas/);
  assert.match(mal((t) => { t.requiere = ['nada']; }), /requiere «nada»/); assert.match(mal((t) => { t.fig = { tipo: 'raro' }; }), /figura «raro»/); assert.match(mal((t) => { t.refs = ['x/y']; }), /sin título/); assert.match(mal((t, d) => { d.shift(); }), /conf:base/);
});
