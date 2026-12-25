/* node tools/manual-estudio/repaso.ui.mjs [--out=<carpeta de capturas>] [--solo=<texto del nombre>]
   Repaso del manual (#/estudio/repaso) con Playwright, Supabase falso en memoria, la CSP real y axe: sesión con ratón, teclado y móvil,
   fallos, Mis fallos y refuerzo, dos dispositivos, sin conexión y base sin preparar. Tarjetas inventadas (repaso-prueba.mjs).
   Con el contenido real, solo en local: --src=<carpeta del manual> [--parte=k/n] [--movil] juega todas las tarjetas y no hace lo demás. */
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
const ESCRITORIO = { viewport: { width: 1360, height: 820 } }, MOVIL = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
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
const h1 = async (p) => limpia(await p.locator('#app h1').textContent()), foto = (p, n) => out && p.screenshot({ path: join(out, n + '.png'), fullPage: true });
/* Nada se sale por la derecha y axe no encuentra nada (sin contar lo que haya fuera del repaso). */
async function revisa(p, donde) {
  const csp = await p.evaluate(() => window.__csp || []); assert.deepEqual(csp, [], `${donde}: CSP`);
  const d = await p.evaluate(() => { const r = document.querySelector('.me-host').shadowRoot.querySelector('.rp-host').shadowRoot, w = document.documentElement.clientWidth; return [document.documentElement.scrollWidth > w && 'página', ...[...r.querySelectorAll('.txt, .por, .sala, .enun, .lam, .q, .nom, .b, .reglas')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className)].filter(Boolean); });
  assert.deepEqual(d, [], `${donde}: desborda`);
  if (!(await p.evaluate(() => !!window.axe))) await p.evaluate(AXE);
  const v = await p.evaluate(async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }); return { ok: r.passes.length, mal: r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 2).map((n) => n.target.flat().join(' ')).join(' | ')}`) }; });
  assert.ok(v.ok > 5); assert.deepEqual(v.mal, [], `${donde}: axe`); await p.evaluate(() => { window.__csp = []; });
}
/* Contesta la tarjeta que hay en pantalla. Devuelve su id. */
async function contesta(p, tarjetas, { falla = false, seguro = true, tecla = false, repite = true, mira } = {}) {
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
  if (mira) await mira('corrección', t);
  return t.id;
}
const sigue = async (p, tecla) => { if (tecla) await p.keyboard.press('Enter'); else await p.locator('#sig').click(); };
const enCarta = (p) => p.locator('.ops').count();
let mal = 0; const pasos = [], paso = (nombre, fn) => { if (!solo || nombre.includes(solo)) pasos.push([nombre, fn]); };

if (src) {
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
      if (n === 1) { await p.click('#mas'); await p.locator('#leccion[open]').waitFor(); await revisa(p, 'saber más'); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-saber-mas`); assert.equal(await p.locator('#leccion .datos a').getAttribute('href'), '#/estudio/tema/demo/s1'); await p.click('#cierra'); }
      if (tecla) await p.locator('#app h1').focus(); await sigue(p, tecla);
    }
    assert.equal(await h1(p), 'Sesión terminada'); assert.equal(n, 14); assert.equal(await p.locator('.fallos li strong', { hasText: /^Regla \d+/ }).count(), 2); assert.equal(await p.locator('.gran b').textContent(), '10 de 12'); await revisa(p, 'final'); await foto(p, `${aparato === MOVIL ? 'm' : 'e'}-final`);
    assert.equal(await p.locator('.appbar').isVisible(), true);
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
    base.caida = false; await p.reload(); await p.waitForSelector('#fallos'); await p.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); assert.equal(base.intentos.length, 2);
    base.caida = true; await p.reload(); await p.locator('#reintenta').waitFor(); assert.match(await h1(p), /No se han podido cargar/); base.caida = false; await p.click('#reintenta'); await p.locator('#empezar').waitFor(); await p.cierra();
  });

  paso('Mis fallos: error abierto, refuerzo, comprobación y cierre', async () => {
    const base = baseFalsa(DOCS), con = trampa('unidad'); let i = 0;
    for (const id of con.slice(0, 3)) base.intentos.push(fila(id, '2027-01-02', false, i === 0, ['unidad'], i++));
    base.intentos.push(fila('t1', '2027-01-02', false, false, ['causa'], i++)); T.filter((t) => t.nivel < 4 && !con.slice(0, 3).includes(t.id) && t.id !== 't1').forEach((t) => base.intentos.push(fila(t.id, '2027-01-02', true, false, [], i++)));
    for (const [n, ap] of [['e', ESCRITORIO], ['m', MOVIL]]) {
      const p = await abre(base, ap); await p.locator('#fallos .cuenta').waitFor(); await p.click('#fallos'); await p.locator('.errores').waitFor(); assert.equal(await h1(p), 'Mis fallos');
      assert.equal(await p.locator('.mm-sl[aria-current="page"]').textContent(), 'Mis fallos'); assert.equal(await p.locator('.errores>li').count(), 1); assert.match(limpia(await p.locator('.errores>li').textContent()), /Unidad o escala3 fallos, uno estando seguro/); assert.match(await p.locator('.v-fallos').textContent(), /En observaciónCausa sin prueba: 1 fallo/); assert.ok((await p.locator('.reglas li').allTextContents()).every((x) => /^Regla \d+/.test(x)), 'regla vacía'); await revisa(p, 'mis fallos'); await foto(p, `${n}-mis-fallos`);
      if (n === 'm') { await p.cierra(); continue; }
      await p.click('[data-ref]'); let k = 0; while (await enCarta(p)) { const id = await contesta(p, T); assert.ok(con.includes(id)); k++; await sigue(p); } assert.equal(k, 5);
      await p.click('#verfallos'); await p.locator('.cierra', { hasText: 'Falta la comprobación' }).waitFor(); assert.equal(await p.locator('[data-ref]').count(), 0); await p.waitForFunction(() => !JSON.parse(localStorage.bm_me_repaso_cola).filas.length); await p.cierra();
      const d = await abre(base, ap, { ruta: '/repaso/fallos', dia: '2027-01-09T10:00:00' }); assert.match(await d.locator('[data-ref]').textContent(), /Hacer la comprobación/); await d.click('[data-ref]'); await contesta(d, T); await d.click('#mas'); await d.locator('#leccion .datos a').click(); await d.waitForURL(/tema/); await d.goBack(); await d.locator('.v-tarjeta').waitFor(); await d.click('#salir'); await d.locator('.v-fallos').waitFor(); assert.match(await d.locator('.partes h2').first().textContent(), /Ningún error abierto/); await d.cierra();
      base.intentos.splice(base.intentos.findIndex((x) => x.dia > '2027-01-02'));
    }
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
