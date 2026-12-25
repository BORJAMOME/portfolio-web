/* Notas y progreso del Manual en la cuenta (manual-estudio/notas.js): dos dispositivos, sin conexión, copia, móvil, CSP y axe.
   Contenido de prueba. --out=<carpeta de capturas> y --solo=<texto del nombre> son opcionales. Las reglas de mezcla se prueban en tools/manual-estudio/notas.test.mjs. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPreview } from './preview.mjs';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6); if (out) mkdirSync(out, { recursive: true });
const solo = process.argv.find((a) => a.startsWith('--solo='))?.slice(7);
const browser = await chromium.launch(); let bien = 0, mal = 0;

async function paso(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  const pv = await createPreview({ axePath: require.resolve('axe-core/axe.min.js') }), abiertos = [], errores = [];
  const equipo = async ({ ancho = 1280, alto = 800, tema = 'light', guardado } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: 'reduce', colorScheme: tema }); abiertos.push(ctx);
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await ctx.addInitScript((g) => {
      for (const k in g) if (localStorage.getItem(k) == null) localStorage.setItem(k, JSON.stringify(g[k]));   // sin datos que poner no se toca: una página en blanco no lo permite
      document.addEventListener('securitypolicyviolation', (e) => { (window.__csp ||= []).push(e.violatedDirective); });
    }, guardado || {});
    return ctx;
  };
  const abre = async (ctx, ruta = 'tema/demo') => {
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => errores.push(e.message)); p.on('dialog', (d) => d.accept());
    await p.goto(pv.base + '/portfolio/area-privada.html#/estudio/' + ruta, { waitUntil: 'domcontentloaded' });
    await p.locator(ruta === 'temas' ? '#tcards .card' : '#sbody p').first().waitFor(); return p;
  };
  try { await fn({ pv, equipo, abre }); for (const c of abiertos) for (const p of c.pages()) assert.deepEqual(await p.evaluate(() => window.__csp || []), [], 'CSP'); assert.deepEqual(errores, []); bien++; console.log('OK · ' + nombre); }
  catch (e) { mal++; console.log('FALLO · ' + nombre + '\n  ' + e.message.split('\n').slice(0, 8).join('\n  ')); }
  finally { for (const c of abiertos) await c.close(); await new Promise((r) => { pv.server.close(r); pv.server.closeAllConnections(); }); }
}
const elige = (p, i, f) => p.locator('#sbody .libro p').evaluate((n, [i, f]) => {   // selecciona letras del párrafo, estén o no ya marcadas
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), r = document.createRange(); let x, a = 0;
  while ((x = w.nextNode())) { const L = x.nodeValue.length; if (i >= a && i < a + L) r.setStart(x, i - a); if (f > a && f <= a + L) r.setEnd(x, f - a); a += L; }
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}, [i, f]);
const anota = async (p, i, f, texto) => { await elige(p, i, f); await p.locator('.est-card [data-act="note"]').click(); await p.locator('.est-note').pressSequentially(texto); await p.keyboard.press('Escape'); await p.locator('.est-card').waitFor({ state: 'hidden' }); };
const panel = async (p) => { await p.locator('#notesBtn').click(); await p.locator('.est-panel').waitFor(); };
const estado = (p, re) => p.locator('[data-estado]', { hasText: re }).waitFor();
const hay = (p, n) => p.waitForFunction((n) => (document.querySelector('.me-host')?.shadowRoot.querySelector('#notesN')?.textContent || '0') === String(n), n);
const activa = (p) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // volver a la pestaña

await paso('una nota y «Entendido» aparecen en otro dispositivo, y quitarla la quita', async ({ pv, equipo, abre }) => {
  const p = await abre(await equipo()); await anota(p, 0, 5, 'ancho ibérico'); await p.locator('#tocBtn').click(); await p.locator('#progBtn').click(); await p.locator('#tocBtn').click(); await panel(p); await estado(p, /^Guardado en tu cuenta\.$/);
  assert.equal(pv.notas.size, 2); if (out) await p.screenshot({ path: resolve(out, 'notas.png') });
  const q = await abre(await equipo({ ancho: 390, alto: 780 })); await hay(q, 1); assert.match(await q.locator('#progLbl').textContent(), /entendido/i); await panel(q); await q.locator('.est-nt', { hasText: 'ancho ibérico' }).waitFor();
  assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'desbordamiento'); if (out) await q.screenshot({ path: resolve(out, 'notas-movil.png') });
  await q.locator('[data-pa="del"]').click(); await hay(q, 0); await estado(q, /^Guardado en tu cuenta\.$/);
  await p.reload(); await p.locator('#sbody p').first().waitFor(); await hay(p, 0);
});
await paso('lo que ya estaba en el navegador sube solo, y Capítulos enseña el progreso de la cuenta', async ({ pv, equipo, abre }) => {
  const nota = { id: 'mvieja', s: 0, q: 'Texto', p: '', n: ' para', hl: 1, b: 0, i: 0, u: 0, note: 'de antes', t: 1700000000000 };
  const p = await abre(await equipo({ guardado: { bm_me_marcas: { demo: [nota] }, bm_me_prog: { demo: 2 } } })); await panel(p); await estado(p, /^Guardado en tu cuenta\.$/);
  assert.equal(pv.notas.get('marca:demo:mvieja').data.note, 'de antes');
  const q = await abre(await equipo(), 'temas'); await q.locator('[data-td="demo"][title="Entendido"]').waitFor();
});
await paso('dos pestañas del mismo navegador no se borran las notas', async ({ pv, equipo, abre }) => {
  const c = await equipo(), p = await abre(c), q = await abre(c); await anota(p, 0, 5, 'una'); await hay(q, 1); await anota(q, 11, 20, 'otra'); await hay(p, 2);
  await panel(q); await estado(q, /^Guardado en tu cuenta\.$/); assert.equal([...pv.notas.values()].filter((r) => r.data?.note).length, 2);
});
await paso('una nota que llega mientras se escribe otra no interrumpe', async ({ pv, equipo, abre }) => {
  const p = await abre(await equipo()); await elige(p, 0, 5); await p.locator('.est-card [data-act="note"]').click(); await p.locator('.est-note').pressSequentially('empiezo');
  pv.notas.set('marca:demo:mfuera', { id: 'marca:demo:mfuera', mod: Date.now(), data: { id: 'mfuera', s: 11, q: 'verificar', p: 'Texto para ', n: ' la', hl: 1, note: 'del móvil<img src=x onerror="window.__xss=1"><b>ojo</b>' } });
  await hay(p, 2); await p.locator('.est-note').pressSequentially(' y sigo'); await p.keyboard.press('Escape');
  await panel(p); assert.deepEqual((await p.locator('.est-nt').allInnerTexts()).sort(), ['del móvilojo', 'empiezo y sigo']); assert.equal(await p.evaluate(() => window.__xss), undefined); assert.equal(await p.locator('.est-nt img').count(), 0);
});
await paso('sin conexión se guarda aquí y sube al volver; sin la tabla lo dice', async ({ pv, equipo, abre }) => {
  const c = await equipo(), p = await abre(c); pv.notasFallo = 503; await anota(p, 0, 5, 'en el tren'); await panel(p); await estado(p, /Aún no se ha podido subir/); pv.notasFallo = 0;
  await activa(p); await estado(p, /^Guardado en tu cuenta\.$/); assert.ok([...pv.notas.values()].some((r) => r.data?.note === 'en el tren'));
  pv.notasFallo = 404; const q = await abre(await equipo()); await anota(q, 0, 5, 'local'); await panel(q); await estado(q, /manual-estudio-notas\.sql/); await q.reload(); await q.locator('#sbody p').first().waitFor(); await hay(q, 1);
});
for (const tema of ['light', 'dark']) await paso('descargar y recuperar la copia, y axe en el panel · ' + tema, async ({ pv, equipo, abre }) => {
  const p = await abre(await equipo({ tema })); await anota(p, 0, 5, 'en la copia'); await panel(p);
  const [f] = await Promise.all([p.waitForEvent('download'), p.locator('[data-pa="baja"]').click()]); assert.match(f.suggestedFilename(), /^notas-manual-\d{4}-\d\d-\d\d\.json$/);
  const copia = readFileSync(await f.path()); assert.equal(JSON.parse(copia).marcas.demo[0].note, 'en la copia');
  await p.locator('[data-pa="del"]').click(); await hay(p, 0); const sube = (b) => p.locator('[data-copia]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(b) });
  await sube('esto no es una copia'); await p.locator('[data-aviso]', { hasText: 'no es una copia' }).waitFor(); await hay(p, 0);
  await sube(copia); await p.locator('[data-aviso]', { hasText: 'Recuperado: 1 nota o marca' }).waitFor(); await hay(p, 1); await estado(p, /^Guardado en tu cuenta\.$/); assert.equal([...pv.notas.values()].find((r) => r.id.startsWith('marca')).data.note, 'en la copia');
  if (out) await p.screenshot({ path: resolve(out, 'copia-' + tema + '.png') });
  assert.deepEqual(await p.evaluate(() => window.__csp || []), []); await p.addScriptTag({ url: pv.base + '/__inicio_axe.js' });
  const v = await p.evaluate(() => axe.run({ include: [['.me-host', '.est-panel']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })); await p.evaluate(() => { window.__csp = []; });
  assert.deepEqual(v.violations.map((x) => [x.id, x.nodes.map((n) => n.target.flat().join(' '))]), []);
});
await browser.close(); console.log(bien + '/' + (bien + mal) + ' comprobaciones correctas.'); if (mal) process.exitCode = 1;
