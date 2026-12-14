/* ═══════════════════════════════════════════════
   tools/check-retrasos.mjs: prueba de la tabla «Retrasos» del Manual de ferrocarriles (#/estudio/retrasos)
   ─────────────────────────────────────────────────
     node tools/check-retrasos.mjs     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)

   1) Con el índice real: si aún no hay días válidos, la página lo dice y no enseña cifras.
   2) Con un índice sintético (rutas reales de rutas.json, vectores de un generador determinista, un día no válido) servido en
      lugar del real: las cifras de la página se comparan con un recálculo hecho aquí sobre los mismos vectores.
   Supabase simulado (solo la ficha meta) y la CSP real.
   ═══════════════════════════════════════════════ */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdtempSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateRawSync } from 'node:zlib';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const f = join(ROOT, p);
  if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/area-privada.html`;


import { construir } from './rutas/retrasos-indice.mjs';
const fmt = (n) => new Intl.NumberFormat('es-ES').format(n);
const pct = (x) => new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }).format(x);
const REAL = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'retrasos', 'indice.json'), 'utf8'));
const RUTAS = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'rutas.json'), 'utf8'));

/* índice sintético: 40 rutas reales, del lunes 2026-11-02 al 2026-11-22 (3 semanas), el 2026-11-11 no válido */
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const ids = RUTAS.rutas.filter((r) => r.src === 'renfe').map((r) => r.id).slice(0, 40);
const dias = {};
for (let d = 2; d <= 22; d++) {
  const day = '2026-11-' + String(d).padStart(2, '0'), rutas = {};
  for (const id of ids) { const prog = 2 + rnd(9), vistos = rnd(prog + 1), canc = rnd(2), ret5 = rnd(vistos + 1), ret15 = rnd(ret5 + 1); rutas[id] = [prog, vistos, canc, rnd(2), ret5, ret15, 0, rnd(2)]; }
  dias[day] = { validez: { ld: { n: day === '2026-11-11' ? 120 : 240, valido: day !== '2026-11-11' } }, rutas };
}
const FX = JSON.parse(JSON.stringify(construir([{ dias }], RUTAS)));
const sum = (pred) => { const v = [0, 0, 0, 0, 0, 0, 0, 0]; for (const [day, D] of Object.entries(dias)) { if (!D.validez.ld.valido || !pred(day)) continue; for (const [id, x] of Object.entries(D.rutas)) x.forEach((n, i) => v[i] += n); } return v; };
const W3 = sum((d) => d >= '2026-11-16'), W2 = sum((d) => d >= '2026-11-09' && d < '2026-11-16'), TODO = sum(() => true);

const META = { slug: 'ferro', title: 'Manual de ferrocarriles', edition: 'prueba' };
async function route(r) {
  const req = r.request(), url = new URL(req.url());
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = (status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  if (/\/auth\/v1\/token/.test(url.pathname)) return json(200, { access_token: 'x', refresh_token: 'y', expires_in: 3600 });
  if (/\/auth\/v1\/user$/.test(url.pathname)) return json(200, { id: 'u', email: 'x@ejemplo.org' });
  if (/\/rest\/v1\/me_docs/.test(url.pathname)) return json(200, url.searchParams.get('kind') === 'eq.meta' ? [{ data: META }] : [{ kind: 'meta', pos: 0, data: META }]);
  return json(200, []);
}

const browser = await chromium.launch();
let failed = 0;
const results = [];
async function step(name, fn) { try { await fn(); results.push(['✔', name]); } catch (e) { failed++; results.push(['✖', name + ' → ' + e.message.split('\n')[0]]); } }
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || 'distinto') + ': esperado ' + JSON.stringify(b) + ', recibido ' + JSON.stringify(a)); };
const ok = (c, msg) => { if (!c) throw new Error(msg); };
const shot = async (page, name) => { if (process.env.CLAUDE_SHOTS) await page.screenshot({ path: join(process.env.CLAUDE_SHOTS, name + '.png') }); };
async function open(viewport, fixture) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 950 }, acceptDownloads: true, reducedMotion: 'reduce', hasTouch: !!(viewport && viewport.width < 600) });
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, route);
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, email: 'x@ejemplo.org' })); } catch (e) { /* noop */ }
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); });
  });
  if (fixture) await ctx.route(/capas\/retrasos\/indice\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/estudio/retrasos');
  await page.waitForSelector(fixture || REAL.seguimiento.validos ? '.xt tbody tr' : '.xr-empty', { timeout: 15000 });
  return { ctx, page, errors };
}
const rows = (page) => page.$$eval('.xt tbody tr', (trs) => trs.length);
const kp = (page) => page.$$eval('.xa-kp', (ks) => ks.map((k) => [k.querySelector('.xa-kp-n').textContent, k.querySelector('.xa-kp-s').textContent]));
/* XLSX → filas (lector mínimo: zip stored/deflate + inlineStr / sharedStrings) */
function readXlsx(buf) {
  const files = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8), csize = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
    const name = buf.slice(p + 30, p + 30 + nlen).toString('utf8'), start = p + 30 + nlen + xlen, raw = buf.slice(start, start + csize);
    files[name] = (method === 8 ? inflateRawSync(raw) : raw).toString('utf8');
    p = start + csize;
  }
  const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const sheet = (x) => [...x.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map((m) => {
    const out = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(.*?)<\/c>/g)) {
      const col = [...c[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3]), v = /<v>(.*?)<\/v>/.exec(c[3]);
      out[col] = t ? un(t[1]) : v ? Number(v[1]) : '';
    }
    return out;
  });
  return { files, s1: sheet(files['xl/worksheets/sheet1.xml']), s2: sheet(files['xl/worksheets/sheet2.xml']) };
}



/* ══ Índice real ══ */
let c = await open();
await step('índice real: ' + (REAL.seguimiento.validos ? REAL.seguimiento.validos + ' días válidos' : 'sin días válidos → aviso y ninguna cifra'), async () => {
  eq(await c.page.$eval('.tnb[data-v="retrasos"]', (a) => a.getAttribute('aria-current')), 'page', 'pestaña activa');
  if (!REAL.seguimiento.validos) { ok(await c.page.isVisible('.xr-empty'), 'aviso de sin días válidos'); eq(await c.page.$$eval('.xt', (t) => t.length), 0, 'sin tabla'); }
  else {   // programados de «Todo el seguimiento» = suma de las series del índice publicado
    await c.page.click('#xrall');
    const col = (await c.page.$$eval('thead th[data-k]', (ths) => ths.map((t) => t.dataset.k))).indexOf('prog') + 1;
    const shown = (await c.page.$$eval('.xt tbody tr', (trs, i) => trs.map((tr) => +tr.children[i].textContent.replace(/\./g, '')), col)).reduce((a, b) => a + b, 0);
    eq(shown, Object.values(REAL.series).flat().reduce((t, f) => t + f[1], 0), 'programados reales');
    await shot(c.page, 'retrasos-real');
  }
  eq(c.errors, [], 'errores JS');
});
await c.ctx.close();

/* ══ Índice sintético ══ */
c = await open(null, FX);
await step('semana en curso: indicadores = recálculo propio (el día no válido no suma)', async () => {
  const k = await kp(c.page);
  eq(k[0][0], fmt(W3[0]), 'programados'); eq(k[1][0], fmt(W3[1]), 'vistos'); eq(k[2][0], fmt(W3[2]), 'cancelados');
  eq(k[3][0], pct(W3[4] / W3[1]), '% ≥ 5'); eq(k[4][0], pct(W3[5] / W3[1]), '% ≥ 15'); eq(k[5][0], '7 de 7 días', 'cobertura');
  ok(k[2][1].startsWith(pct(W3[2] / (W3[1] + W3[2]))), '% cancelados sobre trenes con dato');
});
await step('semana con un día no válido: 6 de 7 días y barra con trama', async () => {
  const b = await c.page.$$eval('.xa-bar', (bs) => bs.map((x) => x.dataset.per)); eq(b.length, 3, 'tres semanas');
  await c.page.click(`.xa-bar[data-per="${b[1]}"]`);
  const k = await kp(c.page); eq(k[0][0], fmt(W2[0]), 'programados'); eq(k[5][0], '6 de 7 días');
  ok(await c.page.$eval(`.xa-bar[data-per="${b[1]}"]`, (x) => x.classList.contains('part')), 'trama');
});
await step('tabla por ruta: la suma de programados = indicador; «Todo el seguimiento» = total', async () => {
  const col = (await c.page.$$eval('thead th[data-k]', (ths) => ths.map((t) => t.dataset.k))).indexOf('prog') + 1;
  const tot = async () => (await c.page.$$eval('.xt tbody tr', (trs, i) => trs.map((tr) => +tr.children[i].textContent.replace(/\./g, '')), col)).reduce((a, b) => a + b, 0);
  eq(await tot(), W2[0], 'semana elegida'); eq(await rows(c.page), 40);
  await c.page.click('#xrall'); eq(await tot(), TODO[0], 'todo');
});
await step('filtro por Corredor (multivalor) y las cuentas lo siguen', async () => {
  await c.page.click('th[data-k="corredores"] .xh-f'); await c.page.waitForSelector('.xf');
  const v = await c.page.$eval('.xf-list label:not(.xf-all) .xf-v', (x) => x.textContent);
  await c.page.click('.xf [data-all]'); if (await c.page.isChecked('.xf [data-all]')) await c.page.click('.xf [data-all]');
  await c.page.click(`.xf-list label:has(.xf-v:text-is("${v}")) input`); await c.page.click('.xf [data-ok]');
  const keep = new Set(FX.rutas.filter((r) => r.corredores.includes(v)).map((r) => r.id));
  eq(await rows(c.page), keep.size, 'rutas del corredor ' + v);
  const W = [0, 0, 0, 0, 0, 0, 0, 0]; for (const [day, D] of Object.entries(dias)) if (D.validez.ld.valido && day >= '2026-11-09' && day < '2026-11-16') for (const [id, x] of Object.entries(D.rutas)) if (keep.has(id)) x.forEach((n, i) => W[i] += n);
  eq((await kp(c.page))[0][0], fmt(W[0]), 'programados filtrados');
  await c.page.click('[data-unf="corredores"]'); eq(await rows(c.page), 40);
});
await step('mes y año con la misma cifra total', async () => {
  for (const g of ['mes', 'anio']) { await c.page.click(`[data-gran="${g}"]`); eq((await kp(c.page))[0][0], fmt(TODO[0]), g); }
  await c.page.click('[data-gran="dia"]'); ok(await c.page.$$eval('.xa-bar', (b) => b.length) === 21, '21 días');
});
await step('Excel: 40 rutas, cifras numéricas y hoja «Fuente»', async () => {
  const [dl] = await Promise.all([c.page.waitForEvent('download'), c.page.click('#xrxl')]);
  const x = readXlsx(readFileSync(await dl.path()));
  eq(x.s1.length, 41); eq(x.s1[0][0], 'Servicio'); eq(x.s2[0][0], 'Fuente');
  const i = x.s1[0].indexOf('Programados'); eq(x.s1.slice(1).reduce((t, r) => t + r[i], 0), TODO[0], 'suma de programados');
});
await step('CSP y errores JS (antes de inyectar axe)', async () => { eq(await c.page.evaluate(() => window.__csp || []), [], 'CSP'); eq(c.errors, [], 'errores JS'); });
await step('accesibilidad (axe) con y sin la ventana de filtro', async () => {
  for (const withPop of [false, true]) {
    if (withPop) await c.page.click('th[data-k="provincias"] .xh-f');
    await c.page.evaluate(AXE);
    const r = await c.page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    const v = r.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || (n.all[0] && n.all[0].message) || '')).join(' | '));
    if (v.length) throw new Error((withPop ? 'con filtro: ' : '') + v.join('; '));
  }
  await shot(c.page, 'retrasos');
});
await c.ctx.close();
c = await open({ width: 390, height: 844 }, FX);
await step('móvil: sin desbordar la página', async () => {
  eq(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'desborde horizontal');
  await shot(c.page, 'retrasos-movil'); eq(c.errors, []);
});
await c.ctx.close();

await browser.close(); server.close();
for (const r of results) console.log(r.join(' '));
console.log(failed ? `\n✖ ${failed} comprobación(es) fallida(s)` : '\n✓ tabla de retrasos correcta');
process.exit(failed ? 1 : 0);
