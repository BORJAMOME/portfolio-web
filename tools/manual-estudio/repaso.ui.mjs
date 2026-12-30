/* node tools/manual-estudio/repaso.ui.mjs [--out=<carpeta de capturas>] [--solo=<texto del nombre>]
   Repaso del manual (#/estudio/repaso) con Playwright, Supabase falso en memoria, la CSP real y axe: sesión con ratón, teclado y móvil,
   fallos, Mis fallos y refuerzo, exámenes de nivel y Tribunal, dos dispositivos, sin conexión y base sin preparar. Tarjetas inventadas (repaso-prueba.mjs).
   Con el contenido real, solo en local: --src=<carpeta del manual> [--parte=k/n] [--movil [--ancho=360]] juega todas las tarjetas y no hace lo demás;
   --src=… --examenes [--movil] hace los cinco exámenes seguidos. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, extname, normalize, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { documentos, baseFalsa } from './repaso-prueba.mjs';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), require = createRequire(import.meta.url), { chromium } = require('playwright'), AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), out = arg('out'), solo = arg('solo'), src = arg('src'); if (out) mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((q, r) => { const f = join(ROOT, normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/area-privada.html`, navegador = await chromium.launch();
const LIBRO = [{ kind: 'meta', pos: 0, data: { slug: 'ferro', title: 'Manual de ferrocarriles', edition: 'prueba' } }, { kind: 'block', pos: 0, data: { id: 'b1', n: 1, t: 'Bloque', s: 'Prueba' } }, { kind: 'topic', pos: 0, data: { id: 'demo', num: 1, b: 'b1', t: 'Capítulo de prueba', q: 'Pregunta', one: 'Texto', nsec: 1, clean: true, entries: [], vocab: [], rec: [] } }, { kind: 'chunk', pos: 0, data: { t: 'demo', i: 0, html: '<h3 class="s1" id="s1">Apartado de prueba</h3><p>Texto.</p>', secs: [{ id: 's1', t: 'Apartado de prueba', lvl: 1 }] } }];
const ESCRITORIO = { viewport: { width: 1360, height: 820 } }, MOVIL = { viewport: { width: +arg('ancho') || 375, height: 812 }, hasTouch: true, isMobile: true };
const limpia = (s) => s.replace(/[\u00a0\n]/g, ' ').replace(/\u2060/g, '').trim();

async function abre(base, aparato, { ruta = '/repaso', dia = '2027-01-04T10:00:00', tema = 'light', falta } = {}) {
  const ctx = await navegador.newContext({ ...aparato, reducedMotion: 'reduce', colorScheme: tema }), errores = [];
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, async (r) => {
    const q = r.request(), u = new URL(q.url()), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (status, x) => r.fulfill({ status, headers, contentType: 'application/json', body: x == null ? '' : JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (u.pathname.startsWith('/auth/')) return json(200, { id: 'u', email: 'x@example.invalid', access_token: 'x', refresh_token: 'y', expires_in: 3600 });
    if (u.pathname.endsWith('/me_docs')) { const k = u.searchParams.get('kind') || ''; return json(200, LIBRO.filter((x) => !k || k.slice(k.startsWith('in.(') ? 4 : 3).replace(')', '').split(',').includes(x.kind))); }
    if (!/\/fc_/.test(u.pathname)) return json(200, []);
    if (falta) return json(404, { code: 'PGRST205', message: 'no existe' });
    try { json(q.method() === 'GET' ? 200 : 201, await base.api(u.pathname + u.search, { method: q.method(), body: q.postData() })); } catch (e) { if (e.status) json(e.status, { code: 'PGRST103' }); else r.abort(); }
  });
  await ctx.addInitScript(() => {
    sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: 9e9, email: 'x@example.invalid' }));
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp ||= []).push(`${e.violatedDirective} ${e.blockedURI}`); });
  });
  // la CSP se mira en window.__csp antes de pasar axe, que provoca sus propios avisos en la consola
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); await p.clock.install({ time: new Date(dia) });
  p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|Content Security Policy/.test(m.text())) errores.push(m.text()); });
  await p.goto(`${BASE}#/estudio${ruta}`); await p.waitForSelector('#app h1');
  return Object.assign(p, { errores, cierra: async () => { assert.deepEqual(errores, []); assert.deepEqual(await p.evaluate(() => window.__csp || []), [], 'CSP'); await ctx.close(); } });
}
/* El reloj de Playwright 1.56 a veces retrocede: si coincide con su propio tictac, la hora vuelve a la de antes de fastForward.
   Se adelanta hasta que la hora de la página ha pasado de verdad. */
const adelanta = async (p, ms) => {
  const hora = () => p.evaluate(() => Date.now()), fin = await hora() + ms;
  for (let falta = ms; falta > 0; falta = fin - await hora()) { await p.clock.fastForward(falta); await new Promise((z) => setTimeout(z, 50)); }
};
const h1 = async (p) => limpia(await p.locator('#app h1').textContent()), foto = (p, n) => out && p.screenshot({ path: join(out, n + '.png'), fullPage: true });
/* Nada se sale por la derecha y axe no encuentra nada (sin contar lo que haya fuera del repaso). */
async function revisa(p, donde) {
  const csp = await p.evaluate(() => window.__csp || []); assert.deepEqual(csp, [], `${donde}: CSP`);
  const d = await p.evaluate(() => { const r = document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot, w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth > w && 'página', ...[...r.querySelectorAll('.txt, .por, .sala, .enun, .lam, .q, .nom, .b, .reglas')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className)].filter(Boolean); });
  assert.deepEqual(d, [], `${donde}: desborda`);
  if (!(await p.evaluate(() => !!window.axe))) await p.evaluate(AXE);
  const pasa = () => p.evaluate(async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }); return { ok: r.passes.length, mal: r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.flat().join(' ')).join(' | ')}`) }; });
  let v = await pasa();
  /* La barra fija de abajo tapa a medias lo que en ese momento quede debajo, y con desplazar un poco se ve entero: solo es un fallo si sigue siéndolo sin ella encima. */
  if (v.mal.length && v.mal.every((x) => x.startsWith('target-size'))) { const suelta = (pos) => p.evaluate((pos) => { for (const e of document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot.querySelectorAll('.pest, .pie')) e.style.position = pos; }, pos); await suelta('static'); v = await pasa(); await suelta(''); }
  assert.ok(v.ok > 5); assert.deepEqual(v.mal, [], `${donde}: axe`); await p.evaluate(() => { window.__csp = []; });
}
/* Contesta la tarjeta que hay en pantalla. Devuelve su id. */
async function contesta(p, tarjetas, { falla = false, seguro = true, tecla = false, repite = true, mira } = {}) {
  if (await p.locator('#destapa').count()) { assert.equal(await p.locator('.op').count(), 0); if (mira) await mira('tapada', {}); if (tecla) await p.keyboard.press('Enter'); else await p.click('#destapa'); }
  const q = await h1(p), textos = (await p.locator('.op .txt').allTextContents()).map(limpia), caras = tarjetas.flatMap((t) => (t.caras ? t.caras.map((c) => ({ ...t, ...c })) : [t]));
  const t = caras.find((x) => limpia(x.q) === q && x.ops.every((o) => textos.includes(limpia(o.t)))); assert.ok(t, 'tarjeta desconocida: ' + q);
  const buenas = textos.flatMap((x, i) => (t.ops.some((o) => o.ok && limpia(o.t) === x) ? [i] : [])), malas = textos.flatMap((_, i) => (buenas.includes(i) ? [] : [i]));
  const marca = async (l) => { for (const i of l) { if (tecla) await p.keyboard.press(String(i + 1)); else await p.locator('.op').nth(i).click(); } };
  const envia = async (s) => { if (tecla) await p.keyboard.press(s ? 'Enter' : 'd'); else await p.locator(`[data-s="${s ? 1 : 0}"]`).click(); };
  if (mira) await mira('pregunta', t);
  await marca(falla ? [malas[0]] : buenas); await envia(seguro);
  if (falla && t.tipo === 'u') {
    assert.equal(await p.locator('.op.ko .por').count(), 1); assert.equal(await p.locator('.op.ok').count(), 0, 'enseña la correcta antes de tiempo'); if (mira) await mira('fallo', t);
    if (repite) { await marca(buenas); await envia(true); assert.match(await p.locator('.dice').textContent(), /cuenta como fallo/); } else await p.locator('#rinde').click();
  }
  assert.equal(await p.locator('.por').count(), t.ops.length, `${t.id}: no explica todas`); assert.equal(await p.locator('.op.ok').count(), buenas.length); assert.equal(await h1(p), limpia(t.regla));
  assert.ok(await p.evaluate(() => { let n = document.activeElement; while (n?.shadowRoot) n = n.shadowRoot.activeElement; return scrollY === 0 && n?.tagName === 'H1'; }), `${t.id}: el foco no va al título`);
  const tonos = await p.locator('.op').evaluateAll((l) => l.map((o) => [o.classList.contains('ok') ? 'ok' : o.classList.contains('ko') ? 'ko' : '', getComputedStyle(o.querySelector('label')).backgroundColor, getComputedStyle(o.querySelector('.por')).backgroundColor]));
  for (const [cl, a, b] of tonos) assert.deepEqual([a, b], Array(2).fill({ ok: 'rgb(191, 227, 195)', ko: 'rgb(255, 179, 199)', '': 'rgb(255, 255, 255)' }[cl]), `${t.id}: color de la corrección`);
  if (mira) await mira('corrección', t);
  return t.id;
}
const sigue = async (p, tecla) => { if (tecla) await p.keyboard.press('Enter'); else await p.locator('#sig').click(); };
const enCarta = (p) => p.locator('.ops').count();
/* Contesta un examen entero. falla(nivel, n): si esa pregunta va mal; seguro(nivel, n): cómo se contesta. Devuelve cuántas por nivel. */
async function examina(p, X, { falla = () => false, seguro = () => true, tecla, cada } = {}) {
  const caras = X.flatMap((t) => (t.caras ? t.caras.map((c) => ({ ...t, ...c })) : [t])), niveles = {}; let n = 0;
  while (await p.locator('.examen').count()) {
    const q = await h1(p), textos = (await p.locator('.op .txt').allTextContents()).map(limpia), t = caras.find((x) => limpia(x.q) === q && x.ops.every((o) => textos.includes(limpia(o.t)))); assert.ok(t, 'tarjeta desconocida: ' + q); n++; niveles[t.nivel] = (niveles[t.nivel] || 0) + 1;
    assert.equal(await p.locator('.por, .sello, #mas, .op.ok').count(), 0, 'enseña algo antes de tiempo'); if (cada) await cada(n, t);
    const mal = falla(t.nivel, niveles[t.nivel]), va = textos.flatMap((x, i) => (t.ops.some((o) => o.ok && limpia(o.t) === x) !== mal ? [i] : [])).slice(0, mal ? 1 : 4), s = seguro(t.nivel, niveles[t.nivel]);
    for (const i of va) { if (tecla) await p.keyboard.press(String(i + 1)); else await p.locator('.op').nth(i).click(); }
    if (tecla) await p.keyboard.press(s ? 'Enter' : 'd'); else await p.locator(`[data-s="${s ? 1 : 0}"]`).click();
    if (await p.locator('.examen').count()) assert.notEqual(await h1(p), q);
  }
  return niveles;
}
let mal = 0; const pasos = [], paso = (nombre, fn) => { if (!solo || nombre.includes(solo)) pasos.push([nombre, fn]); };

if (src && process.argv.includes('--examenes')) {
  process.env.PORTFOLIO_WEB ||= ROOT;
  const docs = await (await import(pathToFileURL(resolve(src, 'tarjetas/exporta.mjs')).href)).exporta(), X = docs.slice(1).map((d) => d.data), base = baseFalsa(docs), movil = process.argv.includes('--movil');
  paso(`${movil ? 'móvil' : 'escritorio'}: los cinco exámenes con las tarjetas reales`, async () => {
    const p = await abre(base, movil ? MOVIL : ESCRITORIO, { ruta: '/repaso/examenes' });
    for (const tipo of ['n1', 'n2', 'n3', 'n4', 'tribunal']) {
      await p.click(`[data-examen="${tipo}"]`); const h = await examina(p, X, { falla: (nv, k) => nv === (+tipo[1] || 4) && k <= 3, seguro: () => false, cada: (n, t) => revisa(p, `${tipo} ${t.id}`) });
      assert.equal(Object.values(h).reduce((x, y) => x + y, 0), tipo === 'tribunal' ? 40 : 20); assert.match(await h1(p), /: aprobado$/); await revisa(p, tipo + ' nota'); await foto(p, `${movil ? 'm' : 'e'}-real-${tipo}`); await p.click('#lista');
    }
    await p.cierra();
  });
} else if (src) {
  process.env.PORTFOLIO_WEB ||= ROOT;
  const docs = await (await import(pathToFileURL(resolve(src, 'tarjetas/exporta.mjs')).href)).exporta(), [k, n] = (arg('parte') || '1/1').split('/').map(Number), movil = process.argv.includes('--movil');
  const mios = docs.filter((d, i) => !i || i % n === k - 1), tarjetas = mios.slice(1).map((d) => d.data), base = baseFalsa(mios), vistas = new Set(); let turno = 0;
  paso(`${movil ? 'móvil' : 'escritorio'} ${k}/${n}: ${tarjetas.length} tarjetas reales`, async () => {
    const p = await abre(base, movil ? MOVIL : ESCRITORIO); await p.waitForSelector('#empezar');
    while (await p.locator('#empezar').count()) {
      await p.click('#empezar'); const falladas = new Set();
      while (await enCarta(p)) {
        const q = await h1(p), falla = ++turno % 3 === 0 && !falladas.has(q); if (falla) falladas.add(q);
        vistas.add(await contesta(p, tarjetas, { falla, repite: turno % 2 === 0, seguro: turno % 4 !== 1, mira: async (cuando, t) => {
          if (vistas.has(t.id)) return; await revisa(p, `${t.id} ${cuando}`);
          if (cuando === 'pregunta') { assert.equal(await p.locator('.lam svg, .lam table, .lam .flujo').count() > 0, !!t.fig, `${t.id}: figura`); if (!movil) assert.ok(await p.evaluate(() => { const r = document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot; return [...r.querySelectorAll('.op, .acc .fila, .lam')].every((e) => e.getBoundingClientRect().bottom <= innerHeight); }), `${t.id}: pide scroll`); }
        } })); await sigue(p);
      }
      await p.click('#otra');
    }
    assert.equal(vistas.size, tarjetas.length); await p.cierra();
  });
} else {
  const DOCS = documentos(60), T = DOCS.slice(1).map((d) => d.data);
  const fila = (id, dia, ok, seguro, err, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, tarjeta: id, dia, hecho_en: `${dia}T09:00:${String(i % 60).padStart(2, '0')}+00:00`, ok, seguro, err, variante: 0, motivo: null, created_at: `${dia}T09:00:${String(i % 60).padStart(2, '0')}+00:00` });
  const trampa = (k) => T.filter((t) => (t.caras || [t]).some((c) => c.ops.some((o) => o.err === k))).map((t) => t.id);

  for (const [nombre, aparato, tecla] of [['escritorio con teclado', ESCRITORIO, true], ['móvil', MOVIL, false]]) paso(`Sesión completa en ${nombre}: fallos, segundo intento, motivo, Saber más y final`, async () => {
    const base = baseFalsa(DOCS), p = await abre(base, aparato), vistas = new Set(), falladas = new Set(); let n = 0;
    assert.match(await h1(p), /^Hoy tienes 12 tarjetas/); assert.equal(await p.locator('.tarj').count(), 4); assert.equal(await p.locator('#fallos').count(), 0); await revisa(p, 'portada'); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-portada`);
    await p.click('#empezar'); assert.equal(await p.locator('.appbar').isVisible(), false, 'la cabecera del manual estorba');
    if (tecla) { await p.keyboard.press('Enter'); assert.match(await p.locator('.aviso').textContent(), /Elige antes/); }
    while (await enCarta(p)) {
      assert.ok(++n < 40, 'no termina'); const falla = n === 2 || n === 5;
      const id = await contesta(p, T, { falla, tecla, repite: n === 2, seguro: n !== 3, mira: async (c, t) => { if (!vistas.has(t.nivel + c + falla)) { vistas.add(t.nivel + c + falla); await revisa(p, `${t.id} ${c}`); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-${t.nivel}-${c}${falla ? '-fallo' : ''}`); } } });
      if (falla) { falladas.add(id); const m = p.locator('#motivo button').nth(1); if (await m.count()) { await m.click(); assert.equal(await m.getAttribute('aria-pressed'), 'true'); } }
      if (n === 1) { await p.click('#mas'); await p.locator('#leccion[open]').waitFor(); await revisa(p, 'saber más'); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-saber-mas`); assert.equal(await p.locator('#leccion .datos a').getAttribute('href'), '#/estudio/tema/demo/s1'); if (tecla) { await p.setViewportSize({ width: 800, height: 700 }); await p.setViewportSize(ESCRITORIO.viewport); assert.equal(await p.locator('#leccion .datos a').count(), 1, 'cambiar el ancho vacía «Saber más»'); } await p.click('#cierra'); }
      if (tecla) await p.locator('#app h1').focus(); await sigue(p, tecla);
    }
    assert.equal(await h1(p), 'Sesión terminada'); assert.equal(n, 14); assert.equal(await p.locator('.fallos li strong', { hasText: /^Regla \d+/ }).count(), 2); assert.equal(await p.locator('.gran b').textContent(), '10 de 12'); await revisa(p, 'final'); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-final`);
    assert.equal(await p.locator('.appbar').isVisible(), aparato !== MOVIL, 'en el móvil, la cabecera del Manual no sale en el Repaso');
    await p.waitForFunction(() => { const c = JSON.parse(localStorage.bm_me_repaso_cola); return !c.filas.length && !Object.keys(c.motivos).length; });
    assert.equal(base.intentos.length, 14); assert.equal(base.intentos.filter((x) => !x.ok).length, 2); assert.equal(base.intentos.filter((x) => x.motivo === 'Confundí conceptos').length, 2); assert.equal(base.intentos.filter((x) => !x.seguro).length, 1); assert.ok(base.intentos.every((x) => x.dia === '2027-01-04'));
    await p.cierra();
  });

  paso('Dos dispositivos: la misma situación en móvil y ordenador, también al volver a la pestaña', async () => {
    const base = baseFalsa(DOCS), m = await abre(base, MOVIL), e = await abre(base, ESCRITORIO), cuenta = (p) => p.locator('.niveles .cu, .partes .cu, .lema h1, .vuelven li').allTextContents();
    assert.deepEqual(await cuenta(m), await cuenta(e)); const antes = await cuenta(e);
    await m.click('#empezar'); for (let i = 0; i < 6; i++) { await contesta(m, T, { falla: i === 1 }); await sigue(m); } await m.click('#salir');
    await m.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); assert.equal(base.intentos.length, 6);
    await e.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await e.locator('#fallos').waitFor();
    assert.deepEqual(await cuenta(e), await cuenta(m)); assert.notDeepEqual(await cuenta(e), antes);
    const otro = await abre(base, ESCRITORIO); assert.deepEqual(await cuenta(otro), await cuenta(m));
    await Promise.all([m, e, otro].map((p) => p.cierra()));
  });

  paso('Sin conexión: se puede seguir, avisa y lo sube al recuperarla', async () => {
    const base = baseFalsa(DOCS), p = await abre(base, MOVIL); await p.click('#empezar'); base.caida = true;
    await contesta(p, T, { falla: true }); await p.locator('.sync', { hasText: /navegador/ }).waitFor(); assert.match(await p.locator('.sync').textContent(), /^Una respuesta está solo en este navegador\. Se subirán? solas? cuando/); await revisa(p, 'sin conexión'); await foto(p, 'm-sin-conexion'); await sigue(p);
    await contesta(p, T); await p.click('#salir'); await p.locator('.sync', { hasText: '2 respuestas' }).waitFor(); assert.equal(base.intentos.length, 0);
    base.caida = false; await p.reload(); await p.locator('#fallos').waitFor({ state: 'attached' }); await p.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); assert.equal(base.intentos.length, 2);
    base.caida = true; await p.reload(); await p.locator('#reintenta').waitFor(); assert.match(await h1(p), /No se han podido cargar/); base.caida = false; await p.click('#reintenta'); await p.locator('#empezar').waitFor(); await p.cierra();
  });

  paso('Mis fallos: error abierto, refuerzo, comprobación y cierre', async () => {
    const base = baseFalsa(DOCS), con = trampa('unidad'); let i = 0;
    for (const id of con.slice(0, 3)) base.intentos.push(fila(id, '2027-01-02', false, i === 0, ['unidad'], i++));
    base.intentos.push(fila('t1', '2027-01-02', false, false, ['causa'], i++)); T.filter((t) => t.nivel < 4 && !con.slice(0, 3).includes(t.id) && t.id !== 't1').forEach((t) => base.intentos.push(fila(t.id, '2027-01-02', true, false, [], i++)));
    for (const [n, ap] of [['e', ESCRITORIO], ['m', MOVIL]]) {
      const p = await abre(base, ap); const va = ap === MOVIL ? '.pest [href$=fallos]' : '#fallos'; await p.locator(va + ' .cuenta').waitFor(); await p.click(va); await p.locator('.errores').waitFor(); assert.equal(await h1(p), 'Mis fallos');
      assert.equal(await p.locator('.mm-sl[aria-current="page"]').textContent(), 'Mis fallos'); assert.equal(await p.locator('.errores>li').count(), 1); assert.match(limpia(await p.locator('.errores>li').textContent()), /Unidad o escala3 fallos, uno estando seguro/); assert.match(await p.locator('.v-fallos').textContent(), /En observaciónCausa sin prueba: 1 fallo/); assert.ok((await p.locator('.reglas li').allTextContents()).every((x) => /^Regla \d+/.test(x)), 'regla vacía'); await revisa(p, 'mis fallos'); await foto(p, `${n}-mis-fallos`);
      if (n === 'm') { await p.cierra(); continue; }
      await p.click('[data-ref]'); let k = 0; while (await enCarta(p)) { const id = await contesta(p, T); assert.ok(con.includes(id)); k++; await sigue(p); } assert.equal(k, 5);
      await p.click('#verfallos'); await p.locator('.cierra', { hasText: 'Falta la comprobación' }).waitFor(); assert.equal(await p.locator('[data-ref]').count(), 0); await p.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); await p.cierra();
      const d = await abre(base, ap, { ruta: '/repaso/fallos', dia: '2027-01-09T10:00:00' }); assert.match(await d.locator('[data-ref]').textContent(), /Hacer la comprobación/); await d.click('[data-ref]'); await contesta(d, T); await d.click('#mas'); await d.locator('#leccion .datos a').click(); await d.waitForURL(/tema/); await d.goBack(); await d.locator('.v-tarjeta').waitFor(); await d.click('#salir'); await d.locator('.v-fallos').waitFor(); assert.match(await d.locator('.partes h2').first().textContent(), /Ningún error abierto/); await d.cierra();
      base.intentos.splice(base.intentos.findIndex((x) => x.dia > '2027-01-02'));
    }
  });

  paso('Sube la dificultad, las de cálculo vuelven sin respuestas a la vista y las que se resisten se practican aparte', async () => {
    const base = baseFalsa(DOCS); let i = 0; for (const t of T.filter((t) => t.nivel < 3 && t.bloque === 'suma').slice(0, 5)) base.intentos.push(fila(t.id, '2027-01-03', true, true, [], i++));
    base.intentos.push(fila('t3', '2027-01-01', true, true, [], i++)); for (const d of ['01', '02', '03']) base.intentos.push(fila('t5', '2027-01-' + d, false, true, ['grano'], i++)); base.intentos.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
    for (const [n, ap] of [['e', ESCRITORIO], ['m', MOVIL]]) {
      const p = await abre(base, ap), hechos = base.intentos.length; assert.match(await p.locator('.lema p').first().textContent(), /^Una ya la fallaste\. El Pato insiste hoy en: grano o ámbito\.$/); assert.match(await p.locator('.tarj').first().locator('.esc').textContent(), /^Vas por (Distinguir|Calcular)$/); assert.deepEqual(await p.locator('.esc', { hasText: 'Sin empezar' }).count(), 2); await revisa(p, 'portada con escalones'); await foto(p, `${n}-escalones`);
      await p.goto(`${BASE}#/estudio/repaso/fallos`); await p.locator('#duras').waitFor(); await revisa(p, 'se te resisten'); await foto(p, `${n}-se-resisten`); await p.click('#duras'); assert.match(await h1(p), /^Tarjeta 5:/); await p.click('#salir'); await p.goto(`${BASE}#/estudio/repaso`); await p.locator('#empezar').waitFor(); await p.click('#empezar');
      let tapadas = 0, k = 0; while (await enCarta(p) || await p.locator('#destapa').count()) { assert.ok(++k < 40); await contesta(p, T, { tecla: n === 'e', mira: async (c) => { if (c === 'tapada') { tapadas++; assert.equal(await p.locator('.pie [data-s]').count(), 0); await revisa(p, 'tapada'); await foto(p, `${n}-tapada`); } } }); if (n === 'e') await p.locator('#app h1').focus(); await sigue(p, n === 'e'); }
      assert.equal(tapadas, 1); assert.match(await p.locator('.sala', { hasText: 'Tu dificultad' }).textContent(), /Subes a/); await revisa(p, 'final con cambios'); await foto(p, `${n}-final-cambios`);
      await p.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); base.intentos.splice(hechos); await p.cierra();
    }
  });

  const subido = (p) => p.waitForFunction(() => { const c = JSON.parse(localStorage.bm_me_repaso_cola); return !c.filas.length && !c.examenes.length; });
  const GRANDE = documentos(120), G = GRANDE.slice(1).map((d) => d.data), aprobada = (tipo, i) => ({ id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, tipo, dia: '2027-01-02', hecho_en: `2027-01-02T09:00:0${i}+00:00`, aprobado: true, bien: 20, total: 20, respuestas: [], created_at: `2027-01-02T09:00:0${i}+00:00` });

  for (const [n, ap, tecla] of [['e', ESCRITORIO, true], ['m', MOVIL, false]]) paso(`Prueba de nivel suspendida y después aprobada (${n === 'e' ? 'escritorio con teclado' : 'móvil'})`, async () => {
    const base = baseFalsa(GRANDE); let p = await abre(base, ap);
    await p.click(n === 'e' ? '#examenes' : '.pest [href$=examenes]'); await p.locator('.v-examenes').waitFor(); assert.equal(await h1(p), 'Exámenes'); assert.equal(await p.locator('[data-examen]').count(), 1); assert.equal(await p.locator('.cerrado').count(), 4); await revisa(p, 'exámenes'); await foto(p, `${n}-examenes`);
    await p.click('[data-examen="n1"]'); const hechas = await examina(p, G, { tecla, falla: (_, k) => k <= 4, seguro: () => false, cada: async (k) => { if (k === 1) { await revisa(p, 'pregunta de examen'); await foto(p, `${n}-examen`); } if (k === 2) assert.equal(base.intentos.length, 0, 'sube respuestas antes de acabar'); } });
    assert.deepEqual(hechas, { 1: 20 }); assert.equal(await h1(p), 'Reconocer: suspenso'); assert.match(limpia(await p.locator('.cierre').textContent()), /16 de 20.*Necesitabas 17: te ha faltado una\..*dentro de 3 días/); assert.equal(await p.locator('.errores>li').count(), 4); await revisa(p, 'suspenso'); await foto(p, `${n}-suspenso`);
    await subido(p); assert.equal(base.examenes.length, 1); assert.equal(base.examenes[0].aprobado, false); assert.equal(base.intentos.length, 20); await p.click('#lista'); assert.equal(await p.locator('[data-examen]').count(), 0); assert.match(await p.locator('.espera').textContent(), /Suspenso, 16 de 20/); await p.cierra();
    p = await abre(base, ap, { ruta: '/repaso/examenes', dia: '2027-01-06T10:00:00' }); assert.equal(await p.locator('[data-examen]').count(), 0, 'dos días después'); await p.cierra();
    p = await abre(base, ap, { ruta: '/repaso/examenes', dia: '2027-01-07T10:00:00' }); await p.click('[data-examen="n1"]'); await examina(p, G, { falla: (_, k) => k <= 3, seguro: (_, k) => k > 3 });
    assert.equal(await h1(p), 'Reconocer: aprobado'); assert.match(await p.locator('.cierre').textContent(), /Se ha abierto Distinguir/); await revisa(p, 'aprobado'); await foto(p, `${n}-aprobado`); await subido(p);
    await p.click('#lista'); await p.click('[data-examen="n2"]'); assert.deepEqual(await examina(p, G, { falla: (nv, k) => nv === 1 && k === 1 }), { 1: 4, 2: 16 }); assert.equal(await h1(p), 'Distinguir: suspenso'); assert.match(limpia(await p.locator('.cierre').textContent()), /19 de 20.*La nota te daba\. Pero has fallado estando seguro una pregunta básica/);
    await p.click('#lista'); await p.locator(n === 'e' ? '.volver' : '.pest a >> nth=0').click(); await p.locator('.v-inicio').waitFor(); assert.match(await p.locator('.niveles .hecho').textContent(), /Examen aprobado/); await p.cierra();
  });

  paso('Tribunal: 40 preguntas, reloj de 90 segundos, salir no lo para, y se aprueba', async () => {
    const base = baseFalsa(GRANDE); base.examenes.push(...['n1', 'n2', 'n3', 'n4'].map(aprobada)); const p = await abre(base, ESCRITORIO, { ruta: '/repaso/examenes' }); await foto(p, 'e-tribunal-abierto'); await p.click('[data-examen="tribunal"]');
    assert.equal(await p.locator('.reloj').textContent(), '1:30'); await revisa(p, 'tribunal'); await foto(p, 'e-tribunal'); const uno = await h1(p); await adelanta(p, 76000); await p.locator('.reloj.poco').waitFor(); assert.match(await p.locator('.aviso').textContent(), /15 segundos/); await adelanta(p, 15000); await p.locator('div.barra>span', { hasText: '2 de 40' }).waitFor();
    await p.click('#salir'); assert.match(await p.locator('.tribunal').textContent(), /no se ha parado.*Seguir, 1 de 40/); await adelanta(p, 120000); await p.reload(); await p.locator('[data-sigue]').click(); assert.equal(await p.locator('div.barra>span').textContent(), '3 de 40'); assert.equal(await p.locator('.reloj').textContent(), '1:30');
    const h = await examina(p, G, { falla: (nv, k) => nv === 4 && k <= 4 }); assert.equal(Object.values(h).reduce((a, b) => a + b, 0), 38); assert.equal(await h1(p), 'Tribunal: aprobado'); assert.match(limpia(await p.locator('.cierre').textContent()), /34 de 40/); assert.equal(await p.locator('dd', { hasText: 'Se acabó el tiempo' }).count(), 2); await revisa(p, 'tribunal aprobado'); await foto(p, 'e-tribunal-aprobado');
    await subido(p); assert.equal(base.examenes.at(-1).tipo, 'tribunal'); assert.equal(base.intentos.length, 40); await p.reload(); await p.locator('.tribunal [data-ver]').click(); assert.equal(await h1(p), 'Tribunal: aprobado'); assert.equal(await p.locator('.errores>li').count(), 6); await p.cierra();
    const m = await abre(base, MOVIL, { ruta: '/repaso/examenes' }); assert.match(await m.locator('.tribunal').textContent(), /Aprobado hoy, 34 de 40/); await m.locator('.tribunal [data-ver]').click(); await revisa(m, 'corrección en otro dispositivo'); await m.cierra();
    const b2 = baseFalsa(GRANDE); b2.examenes.push(...['n1', 'n2', 'n3', 'n4'].map(aprobada)); const t = await abre(b2, MOVIL, { ruta: '/repaso/examenes' }); await revisa(t, 'tribunal abierto en móvil'); await foto(t, 'm-tribunal-abierto'); await t.click('[data-examen="tribunal"]'); await revisa(t, 'tribunal en móvil'); await foto(t, 'm-tribunal');
    await examina(t, G, { falla: (nv, k) => nv > 1 && k <= 3 }); assert.equal(await h1(t), 'Tribunal: suspenso'); assert.match(limpia(await t.locator('.cierre').textContent()), /31 de 40.*han faltado 3/); await t.cierra();
  });

  /* Lo que lo hace usable con el pulgar: los botones siempre a la vista, sin desplazar, en cualquier tamaño y giro. */
  const TAMANOS = [[320, 568], [360, 640], [390, 664], [430, 740], [768, 1024], [844, 390]];
  paso('Móvil como app: botones siempre a la vista, barra de secciones y nada pisado, de 320 px a tableta y en horizontal', async () => {
    const base = baseFalsa(DOCS), p = await abre(base, MOVIL), T = DOCS.slice(1).map((d) => d.data);
    const mide = async (donde) => { for (const [w, h] of TAMANOS) {
      await p.setViewportSize({ width: w, height: h });
      const mal = await p.evaluate(() => {
        const m = document.querySelector('.me-host').shadowRoot, r = m.querySelector('.rp-host').shadowRoot, caja = (e) => e.getBoundingClientRect(), ve = (e) => e.getClientRects().length > 0, x = [];
        for (const b of r.querySelectorAll('.pie .b, .pest a')) if (ve(b) && (caja(b).bottom > innerHeight + 1 || caja(b).top < 0)) x.push('fuera de la pantalla: ' + b.textContent);
        if (!r.querySelector('.pie') && !ve(r.querySelector('.pest'))) x.push('sin barra');
        for (const b of r.querySelectorAll('button, a.b, a.t, .pest a, .op:not(.ab) label')) if (ve(b) && (caja(b).height < 43.5 || caja(b).width < 43.5)) x.push(`pequeño: ${b.textContent} ${Math.round(caja(b).width)}×${Math.round(caja(b).height)}`);
        const marca = m.querySelector('.mm-brand'), boton = m.querySelector('.mm-btn'); if (marca && ve(marca)) { const q = document.createRange(); q.selectNodeContents(marca); if (q.getBoundingClientRect().right > caja(boton).left) x.push('la cabecera se pisa'); }
        if (document.documentElement.scrollWidth > innerWidth) x.push('desborda');
        return x;
      });
      assert.deepEqual(mal, [], `${donde} a ${w}×${h}`); if ([320, 844].includes(w)) await revisa(p, `${donde} a ${w}×${h}`);
    } await p.setViewportSize(MOVIL.viewport); };
    await mide('portada'); await p.click('#empezar'); await contesta(p, T, { falla: true, repite: false, mira: async (fase) => mide(fase) });
    await p.click('#mas'); assert.ok(await p.evaluate(() => { const d = document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot.querySelector('dialog').getBoundingClientRect(); return Math.abs(d.bottom - innerHeight) < 2; }), 'Saber más no sale desde abajo'); await p.click('#cierra');
    await p.click('#salir'); const pest = p.locator('.pest a');
    await pest.nth(1).click(); await p.locator('.v-temas').waitFor(); assert.equal(await h1(p), 'Temas'); await mide('temas'); await pest.nth(2).click(); await p.locator('.v-fallos').waitFor(); await mide('fallos'); await pest.nth(3).click(); await p.locator('.v-examenes').waitFor(); assert.equal(await p.locator('.pest [aria-current]').textContent(), 'Exámenes'); await mide('exámenes');
    await p.click('[data-examen="n1"]'); await mide('examen'); await p.click('#salir'); await pest.nth(1).click(); await p.locator('.v-temas').waitFor(); await p.setViewportSize({ width: 375, height: 520 }); await p.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); assert.ok(await p.evaluate(() => scrollY) > 0); await pest.nth(1).click(); assert.equal(await p.evaluate(() => scrollY), 0, 'tocar la sección actual sube al principio'); await p.cierra();
    const e = await abre(baseFalsa(DOCS), ESCRITORIO); assert.equal(await e.locator('.pest').isVisible(), false); await e.cierra();
  });

  paso('Móvil como app: cambiar de sección no recarga, «Atrás» sale de la tarjeta y no del Repaso, y las hojas se arrastran', async () => {
    const base = baseFalsa(DOCS); base.intentos.push(fila('t1', '2027-01-03', false, true, ['vecino'], 1));
    const p = await abre(base, MOVIL), pest = p.locator('.pest a'), dir = () => p.evaluate(() => location.hash), va = async (i, clase) => { await pest.nth(i).click(); await p.locator(clase).waitFor(); };
    await p.evaluate(() => { document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').dataset.marca = '1'; });
    const misma = () => p.evaluate(() => document.querySelector('.me-host')?.shadowRoot.querySelector('.rp-host')?.dataset.marca === '1');
    /* Hoy: el botón principal se ve sin desplazar; los temas y los niveles están en su sección */
    assert.ok(await p.evaluate(() => document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot.querySelector('#empezar').getBoundingClientRect().bottom < innerHeight - 62)); assert.equal(await p.locator('.tarj').first().isVisible(), false);
    /* Las secciones no se apilan: desde la última, «Atrás» vuelve a Hoy */
    await va(1, '.v-temas'); await va(2, '.v-fallos'); await va(3, '.v-examenes'); assert.equal(await p.locator('.pest [aria-current]').textContent(), 'Exámenes'); assert.ok(await misma(), 'ha vuelto a montar la página');
    await p.goBack(); await p.locator('.hoy').waitFor(); assert.equal(await dir(), '#/estudio/repaso'); assert.ok(await misma()); await va(1, '.v-temas'); await va(0, '.hoy'); assert.equal(await dir(), '#/estudio/repaso');
    /* «Atrás» dentro de una tarjeta vuelve a donde se estaba, a la misma altura */
    await p.setViewportSize({ width: 375, height: 520 }); await va(1, '.v-temas'); await p.evaluate(() => scrollTo({ top: 60, behavior: 'instant' })); await p.locator('.tarj').nth(2).evaluate((b) => b.click()); await p.locator('.v-tarjeta').waitFor(); await contesta(p, T);
    await p.goBack(); await p.locator('.v-temas').waitFor(); assert.equal(await dir(), '#/estudio/repaso/temas'); assert.equal(await p.evaluate(() => Math.round(scrollY)), 60); await p.setViewportSize(MOVIL.viewport);
    await p.locator('.tarj').first().click(); await p.locator('.v-tarjeta').waitFor(); await p.evaluate(() => { const b = document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot.querySelector('#salir'); b.click(); b.click(); }); await p.locator('.v-temas').waitFor(); assert.equal(await dir(), '#/estudio/repaso/temas', 'dos toques seguidos en Salir se salen del Repaso');
    /* Corregida: las otras respuestas se piden aparte y lo demás se pasa de lado */
    await p.locator('.tarj').first().click(); await contesta(p, T, { falla: true, repite: false, mira: async (fase) => { if (fase !== 'fallo') return; assert.equal(await p.evaluate(() => Math.round(document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot.querySelector('.pie').getBoundingClientRect().bottom - innerHeight)), 0, 'la barra de botones no llega al borde de abajo'); } }); const otras = p.locator('.fin .op:not(.ok,.ko)').first(); assert.equal(await otras.isVisible(), false); await p.locator('.otras').click(); assert.equal(await otras.isVisible(), true); await revisa(p, 'otras respuestas');
    assert.ok(await p.locator('.tira').evaluate((e) => e.scrollWidth > e.clientWidth + 100 && e.querySelectorAll('.sala').length > 1));
    /* La hoja: un arrastre corto la deja; uno largo la cierra */
    const arrastra = async (hoja, dy) => { const c = await p.locator(hoja + ' .ltit h2').boundingBox(); await p.mouse.move(c.x + 10, c.y + 10); await p.mouse.down(); await p.mouse.move(c.x + 10, c.y + 10 + dy / 2); await p.mouse.move(c.x + 10, c.y + 10 + dy); await p.mouse.up(); return p.locator(hoja).evaluate((d) => d.open); };
    await p.click('#mas'); assert.equal(await arrastra('#leccion', 40), true); assert.equal(await arrastra('#leccion', 160), false); await p.click('#salir'); await p.locator('.v-temas').waitFor();
    await p.click('#opciones'); await revisa(p, 'opciones'); await foto(p, 'm-opciones'); assert.match(await p.locator('#opc').textContent(), /Añadir a pantalla de inicio/);
    await p.locator('#opc .ltit button').click();
    /* Al acabar una sesión, tocar su sección sale de ella: no queda un «Atrás» sin efecto */
    await p.locator('.tarj').first().click(); for (let i = 0; i < 40 && !(await p.locator('.v-final').count()); i++) { await contesta(p, T); await p.click('#sig'); }
    await p.locator('.v-final').waitFor(); await pest.nth(1).click(); await p.locator('.v-temas').waitFor(); assert.equal(await p.evaluate(() => !!history.state.rpDentro), false);
    /* ...y pasar a otra tampoco: un solo «Atrás» lleva a Hoy */
    await p.locator('.tarj').nth(1).click(); for (let i = 0; i < 40 && !(await p.locator('.v-final').count()); i++) { await contesta(p, T); await p.click('#sig'); }
    await p.locator('.v-final').waitFor(); await pest.nth(3).click(); await p.locator('.v-examenes').waitFor(); await p.goBack(); await p.locator('.hoy').waitFor(); assert.equal(await p.evaluate(() => !!history.state.rpDentro), false);
    /* Sin conexión con la base, o si falla un archivo, se puede salir de ahí */
    base.caida = true; await p.reload(); await p.locator('#reintenta').waitFor(); await pest.nth(0).click(); await p.locator('#reintenta').waitFor(); assert.equal(await pest.nth(1).isVisible(), true); await foto(p, 'm-aviso'); await revisa(p, 'aviso'); base.caida = false;
    await p.route(/repaso-calc\.js/, (r) => r.abort()); await p.reload(); await p.locator('[data-rep-retry]').waitFor(); assert.equal(await p.locator('.appbar').isVisible(), true, 'sin el Repaso, la cabecera del Manual tiene que verse'); await p.unroute(/repaso-calc\.js/); await p.click('[data-rep-retry]'); await p.locator('.hoy').waitFor(); assert.equal(await p.locator('.appbar').isVisible(), false); await va(1, '.v-temas'); await p.click('#opciones');
    /* Instalable solo desde el Repaso */
    const cabeza = () => p.evaluate(() => [document.querySelector('link[rel=manifest]')?.getAttribute('href'), document.querySelector('link[rel=apple-touch-icon]').getAttribute('href'), document.querySelector('meta[name=theme-color]').content, /viewport-fit/.test(document.querySelector('meta[name=viewport]').content)]);
    assert.deepEqual(await cabeza(), ['./repaso.webmanifest', './img/apps/repaso-180.png', 'rgb(255, 207, 63)', true]);
    const m = await p.evaluate(async () => { const x = await (await fetch('./repaso.webmanifest')).json(), u = (h) => new URL(h, new URL('./repaso.webmanifest', location.href)).href; return { inicio: u(x.start_url), modo: x.display, iconos: await Promise.all(x.icons.map(async (i) => { const f = await createImageBitmap(await (await fetch(u(i.src))).blob()); return `${f.width}x${f.height}` === i.sizes; })) }; });
    assert.equal(m.inicio, `${BASE}#/estudio/repaso`); assert.equal(m.modo, 'standalone'); assert.ok(m.iconos.every(Boolean));
    await p.click('#opc a'); await p.waitForURL(/#\/estudio$/); await p.locator('.appbar').waitFor(); assert.deepEqual(await cabeza(), [undefined, './img/apple-touch-icon.png', '#111111', false]);
    await p.goto(`${BASE}#/estudio/repaso`); await p.locator('.hoy').waitFor(); assert.equal((await cabeza())[0], './repaso.webmanifest'); await p.evaluate(() => { location.hash = '#/portfolio'; }); await p.waitForFunction(() => !document.querySelector('.me-host')); assert.deepEqual(await cabeza(), [undefined, './img/apple-touch-icon.png', '#111111', false], 'fuera del Manual'); await p.cierra();
  });

  paso('Examen sin su tabla: lo dice y el repaso sigue funcionando', async () => {
    const base = baseFalsa(DOCS); base.sinExamenes = true; const p = await abre(base, ESCRITORIO); await p.locator('#empezar').waitFor(); await p.click('#examenes'); await p.locator('.v-examenes').waitFor(); assert.match(await p.locator('.cierre').textContent(), /manual-estudio-examenes\.sql/); await p.cierra();
  });

  paso('Se abre un apartado del manual y «Atrás» vuelve a la misma tarjeta; el tema oscuro y el buscador no estorban', async () => {
    const base = baseFalsa(DOCS), p = await abre(base, ESCRITORIO, { tema: 'dark' }); await revisa(p, 'portada oscura'); await foto(p, 'e-oscuro'); await p.click('#empezar'); await contesta(p, T); await sigue(p); await contesta(p, T); const regla = await h1(p);
    await p.click('#mas'); await p.locator('#leccion .datos a').click(); await p.waitForURL(/tema\/demo\/s1$/); await p.locator('#detail h3#s1').waitFor(); assert.equal(await p.locator('.appbar').isVisible(), true);
    await p.goBack(); await p.locator('.v-tarjeta').waitFor(); assert.equal(await h1(p), regla); await p.click('#sig'); const q = await h1(p);
    await p.keyboard.press('Control+k'); await p.keyboard.type('d1'); assert.equal(await h1(p), q); assert.equal(await p.locator('.por').count(), 0); await p.keyboard.press('Escape');
    await contesta(p, T); await p.click('#salir'); await p.click('#elegir'); await p.locator('.tarj').nth(1).click(); assert.match(await p.locator('.lugar').textContent(), /Restas/); await p.click('#salir'); await p.locator('[data-n="1"]').click(); assert.match(await p.locator('.lugar').textContent(), /Reconocer/); await p.cierra();
  });

  paso('Al día siguiente vuelve lo fallado, y la base sin preparar o vacía lo dice', async () => {
    const base = baseFalsa(DOCS); base.intentos.push(fila('t1', '2027-01-03', false, true, ['vecino'], 1), fila('t5', '2027-01-03', true, true, [], 2));
    const p = await abre(base, ESCRITORIO); assert.equal(await p.locator('.vuelven h2').textContent(), 'Vuelven hoy'); assert.equal(await p.locator('.vuelven li').count(), 1); assert.match(await p.locator('.lema p').first().textContent(), /Una ya la fallaste/); await p.cierra();
    const f = await abre(base, MOVIL, { falta: true }); await f.locator('h1', { hasText: 'Falta preparar la base' }).waitFor(); await revisa(f, 'sin tablas'); await f.cierra();
    const v = await abre(baseFalsa([]), ESCRITORIO); await v.locator('h1', { hasText: 'Todavía no hay tarjetas' }).waitFor(); await v.cierra();
  });

  paso('Lo que venga de la base se escapa', async () => {
    const malo = '<img src=x onerror="window.__mal=1">', docs = documentos(8), t = docs[1].data; Object.assign(t, { q: malo + t.q, regla: malo, exp: malo, ctx: malo, nota: malo, fecha: malo }); t.ops.forEach((o) => { o.t += malo; o.por = malo; }); t.leccion = { dilo: malo, trabajo: malo, cod: malo, cifra: malo, que: malo, fuente: { t: malo, u: 'javascript:alert(1)' } }; t.fig = { tipo: 'tabla', cab: [malo, malo], filas: [[malo, malo]] }; t.pasos = [[malo, malo]]; docs[0].data.bloques.suma.n = malo; docs[0].data.apartados['demo/s1'] = malo; docs[0].data.bloques.suma.color = '"><b>';
    const p = await abre(baseFalsa(docs), ESCRITORIO); await p.click('#empezar'); await p.locator('.op').nth(0).click(); await p.locator('[data-s="1"]').click(); if (await p.locator('#rinde').count()) await p.click('#rinde'); await p.click('#mas');
    assert.equal(await p.locator('#app img').count(), 0); assert.equal(await p.locator('#leccion a[href^="javascript"]').count(), 0); await p.click('#cierra'); await p.click('#salir'); assert.equal(await p.locator('#app img').count(), 0); assert.equal(await p.evaluate(() => window.__mal), undefined); await p.cierra();
  });
}
await Promise.all(Array.from({ length: 3 }, async () => { for (let x; (x = pasos.shift());) { const t0 = Date.now(); try { await x[1](); console.log(`OK · ${x[0]} (${((Date.now() - t0) / 1000).toFixed(1)} s)`); } catch (e) { mal++; console.log(`FALLO · ${x[0]}\n  ${String(e.stack || e).split('\n').slice(0, 9).join('\n  ')}`); } } }));
await navegador.close(); server.close(); process.exitCode = mal ? 1 : 0;
