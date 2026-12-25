/* Tarjetas inventadas y una base falsa en memoria para probar el Repaso (repaso.test.mjs y repaso.ui.mjs).
   Aritmética de andar por casa: aquí no entra contenido del manual, que es privado. */
const ERR = ['denominador', 'vecino', 'unidad', 'grano', 'causa', 'caducado', 'margen'];
const PARTES = { suma: ['Sumas', 'red'], resta: ['Restas', 'economia'], doble: ['Dobles', 'perfil'], mitad: ['Mitades', 'datos'] };

export function tarjetas(n) {
  return Array.from({ length: n }, (_, k) => {
    const i = k + 1, nivel = k % 4 + 1, bloque = Object.keys(PARTES)[Math.floor(k / 4) % 4], tipo = i % 10 === 0 ? 'm' : 'u', e = (j) => ERR[(k + j) % ERR.length];
    const ops = (a, b) => [{ t: `${a + b}`, ok: 1, por: 'Es la suma de los dos.' }, tipo === 'm' ? { t: `${a} más ${b}`, ok: 1, por: 'Es la misma cuenta sin hacer.' } : { t: `${a + b + 1}`, por: 'Te sobra uno.', err: e(0) }, { t: `${a + b + 10}`, por: 'Te sobra una decena.', err: e(1) }, { t: `${a + b + 20}`, por: 'Te sobran dos decenas.', err: e(2) }];
    const cara = (a, b) => ({ q: `Tarjeta ${i}: ¿cuánto suman ${a} y ${b}?`, ops: ops(a, b), regla: `Regla ${i}: suma las unidades y luego las decenas`, exp: `${a} más ${b} son ${a + b}.`, pasos: [['Primero', `${a}`], ['Segundo', `${b}`], ['Suma', `${a + b}`]] });
    const t = { id: 't' + i, nivel, bloque, tipo, refs: ['demo/s1'], requiere: nivel > 1 ? ['t' + (i - 1)] : [], leccion: { dilo: 'La suma está hecha y comprobada.', trabajo: 'Comprueba siempre la cuenta al revés.', ...(i % 5 === 0 ? { cod: 'SELECT SUM([a]) FROM t' } : {}), ...(i % 3 === 0 ? { cifra: '12', que: 'es el número de la prueba.', fuente: { t: 'Fuente de prueba', u: 'https://example.com/' } } : {}) } };
    if (nivel === 3) t.caras = [cara(i, 20), cara(i, 30), cara(i, 40)]; else Object.assign(t, cara(i, 5));
    if (nivel === 2) t.fig = { tipo: 'filas', items: [{ t: 'Uno', v: i, txt: `${i}` }, { t: 'Otro', v: 5, txt: '5' }] };
    if (nivel === 4) t.ctx = 'Una línea de contexto.';
    return t;
  });
}
export function documentos(n) {
  const bloques = Object.fromEntries(Object.entries(PARTES).map(([id, [nombre, dib]]) => [id, { n: nombre, dib }]));
  return [{ id: 'conf:base', pos: 0, data: { bloques, apartados: { 'demo/s1': 'Apartado de prueba' } } }, ...tarjetas(n).map((t, i) => ({ id: 'card:' + t.id, pos: i + 1, data: t }))];
}

/* Lo que hace PostgREST con las dos tablas, con sus reglas: tope de filas por consulta, sin duplicar por id y solo `motivo` editable.
   caida: no hay red. corta: la base lo guarda, pero la respuesta no llega. */
export function baseFalsa(docs, { tope = 1000 } = {}) {
  const b = { docs, intentos: [], examenes: [], sinExamenes: false, caida: false, corta: false, peticiones: 0 }; let serie = Date.parse('2027-01-01T09:00:00Z');
  b.api = async (ruta, op = {}) => {
    const u = new URL(ruta, 'https://base.invalid'), q = u.searchParams, tabla = u.pathname.split('/').pop(); b.peticiones++;
    if (b.caida) throw Object.assign(new Error('Sin conexión'), { status: 0 });
    if (tabla === 'fc_examenes' && b.sinExamenes) throw Object.assign(new Error('no existe'), { status: 404 });
    const suya = tabla === 'fc_examenes' ? b.examenes : b.intentos;
    if (op.method === 'POST') { for (const f of JSON.parse(op.body)) if (!suya.some((x) => x.id === f.id)) suya.push({ ...(suya === b.intentos ? { motivo: null } : {}), ...f, created_at: new Date(serie += 1000).toISOString() }); }
    else if (op.method === 'PATCH') { const c = JSON.parse(op.body), f = b.intentos.find((x) => 'eq.' + x.id === q.get('id')); if (Object.keys(c).join() !== 'motivo') throw Object.assign(new Error('permiso'), { status: 403 }); if (f) f.motivo = c.motivo; }
    else {
      const desde = q.get('created_at')?.replace('gte.', ''), filas = tabla === 'fc_tarjetas' ? b.docs : suya.filter((x) => !desde || x.created_at >= desde), n = +q.get('offset') || 0;
      if (n && n > filas.length) throw Object.assign(new Error('rango'), { status: 416 });
      return structuredClone(filas.slice(n, n + Math.min(tope, +q.get('limit') || tope)));
    }
    if (b.corta) throw Object.assign(new Error('Sin respuesta'), { status: 0 });
    return null;
  };
  return b;
}
