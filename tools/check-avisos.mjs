/* ═══════════════════════════════════════════════
   tools/check-avisos.mjs: prueba de la tabla «Avisos» del Manual de ferrocarriles (#/estudio/avisos)
   ─────────────────────────────────────────────────
     node tools/check-avisos.mjs     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)
     CLAUDE_SHOTS=<carpeta> → guarda capturas

   Supabase simulado (solo la ficha meta), CSP real e índice real (visor-ferroviario/capas/avisos/indice.json).
   Las cifras de la página se comparan con un recálculo independiente hecho aquí sobre el índice (no con avisos-calc.js).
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


const I = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'avisos', 'indice.json'), 'utf8'));
const CI = Object.fromEntries(I.cols.map((k, i) => [k, i]));
const fmt = (n) => new Intl.NumberFormat('es-ES').format(n);
const N = I.filas.length;
// recálculo propio: inicio = publicado si es anterior a la primera captura; mes en hora peninsular
const madrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const ini = (f) => { const d = Date.parse(f[CI.desde]), p = f[CI.publicado] ? Date.parse(f[CI.publicado]) : NaN; return isFinite(p) && p < d ? p : d; };
const mesDe = (f) => madrid.format(ini(f)).slice(0, 7);
const nuevosMes = {}; I.filas.forEach((f) => { const m = mesDe(f); nuevosMes[m] = (nuevosMes[m] || 0) + 1; });
const conProv = (p) => I.filas.filter((f) => f[CI.provincias].some((i) => I.dic.provincias[i] === p)).length;
const provTop = I.dic.provincias.map((p) => [p, conProv(p)]).sort((a, b) => b[1] - a[1])[0];
const tipoTop = Object.entries(I.filas.reduce((o, f) => (o[f[CI.tipo]] = (o[f[CI.tipo]] || 0) + 1, o), {})).sort((a, b) => b[1] - a[1])[0];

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
async function open(viewport) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 950 }, acceptDownloads: true, reducedMotion: 'reduce', hasTouch: !!(viewport && viewport.width < 600) });
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, route);
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, email: 'x@ejemplo.org' })); } catch (e) { /* noop */ }
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/estudio/avisos');
  await page.waitForSelector('.xt tbody tr', { timeout: 15000 });
  return { ctx, page, errors };
}
const rows = (page) => page.$$eval('.xt tbody tr', (trs) => trs.length);
async function filter(page, k, only) {
  await page.click(`th[data-k="${k}"] .xh-f`);
  await page.waitForSelector('.xf');
  await page.click('.xf [data-all]'); if (await page.isChecked('.xf [data-all]')) await page.click('.xf [data-all]');
  await page.click(`.xf-list label:has(.xf-v:text-is("${only}")) input`);
  await page.click('.xf [data-ok]');
}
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


/* ══ Escritorio ══ */
let c = await open();
await step('carga: pestaña «Avisos», todas las filas y recuento', async () => {
  eq(await c.page.$eval('.tnb[data-v="avisos"]', (a) => a.getAttribute('aria-current')), 'page', 'pestaña activa');
  eq(await rows(c.page), N, 'filas');
  eq((await c.page.textContent('#xacount')).trim(), fmt(N) + ' avisos');
  await shot(c.page, 'avisos-inicio');
});
await step('periodo mensual: avisos nuevos por mes = recálculo propio', async () => {
  await c.page.click('[data-gran="mes"]'); await c.page.click('[data-metric="nuevos"]');
  const bars = await c.page.$$eval('.xa-bar', (bs) => bs.map((b) => [b.dataset.per, b.querySelector('.xa-bv').textContent]));
  for (const [k, v] of bars) eq(v.replace(/\./g, ''), String(nuevosMes[k] || ''), 'mes ' + k);
  const shown = bars.reduce((t, [, v]) => t + (+v.replace(/\./g, '') || 0), 0);
  const fuera = Object.entries(nuevosMes).filter(([m]) => !bars.some(([k]) => k === m)).reduce((t, [, n]) => t + n, 0);
  eq(shown + fuera, N, 'los nuevos de todos los meses suman el total');
});
await step('día, semana y año se pintan sin errores; la barra elegida cambia los indicadores', async () => {
  for (const g of ['dia', 'semana', 'anio']) { await c.page.click(`[data-gran="${g}"]`); ok(await c.page.$$eval('.xa-bar', (b) => b.length) > 0, 'sin barras en ' + g); }
  await c.page.click('[data-gran="mes"]');
  const first = await c.page.$eval('.xa-bar', (b) => b.dataset.per);
  await c.page.click(`.xa-bar[data-per="${first}"]`);
  eq(await c.page.$eval(`.xa-bar[data-per="${first}"]`, (b) => b.getAttribute('aria-pressed')), 'true');
  eq((await c.page.textContent('.xa-kp-n')).replace(/\./g, ''), String(nuevosMes[first]), 'indicador «Avisos nuevos»');
});
await step('«Ver estos avisos en la tabla» filtra por el periodo y se quita con el chip', async () => {
  const k = await c.page.$eval('.xa-bar[aria-pressed="true"]', (b) => b.dataset.per);
  await c.page.click('#xatotable');
  eq(await rows(c.page), nuevosMes[k], 'filas del periodo');
  await c.page.click('[data-unper]'); eq(await rows(c.page), N, 'sin periodo');
});
await step('filtro de columna multivalor (Provincias) y las cuentas lo siguen', async () => {
  await filter(c.page, 'provincias', provTop[0]);
  eq(await rows(c.page), provTop[1], 'filas con ' + provTop[0]);
  ok((await c.page.textContent('#xanote')).includes(fmt(provTop[1]) + ' de ' + fmt(N)), 'nota de cuentas filtradas');
  ok(await c.page.isVisible('[data-unf="provincias"]'), 'chip');
  await c.page.click('[data-unf="provincias"]'); eq(await rows(c.page), N);
});
await step('tabla dinámica por tipo: el tipo más frecuente encabeza con su total', async () => {
  await c.page.click('[data-gran="anio"]'); await c.page.selectOption('#xadim', 'tipo');
  const first = await c.page.$eval('.xa-pt tbody tr', (tr) => [tr.querySelector('th').textContent, tr.querySelector('.tot').textContent]);
  eq(first[0], I.tipos[tipoTop[0]] || tipoTop[0], 'tipo'); eq(first[1].replace(/\./g, ''), String(tipoTop[1]), 'total');
});
await step('búsqueda y orden por Duración', async () => {
  await c.page.fill('#xaq', 'ascensor'); ok(await rows(c.page) > 0 && await rows(c.page) < N, 'la búsqueda acota');
  await c.page.fill('#xaq', ''); await c.page.click('[data-sort="duracion"]');
  eq(await c.page.$eval('th[data-k="duracion"]', (t) => t.getAttribute('aria-sort')), 'ascending');
});
await step('Excel: todas las filas, cabecera y hoja «Fuente»', async () => {
  const [dl] = await Promise.all([c.page.waitForEvent('download'), c.page.click('#xaxl')]);
  const x = readXlsx(readFileSync(await dl.path()));
  eq(x.s1.length, N + 1, 'filas + cabecera'); eq(x.s1[0][0], 'Inicio'); eq(x.s2[0][0], 'Fuente');
  ok(x.s1.slice(1).some((r) => r.includes('Activo') || r.includes('Terminado')), 'estado');
});
await step('CSP y errores JS (antes de inyectar axe, que añade estilos y pide hojas externas)', async () => { eq(await c.page.evaluate(() => window.__csp || []), [], 'CSP'); eq(c.errors, [], 'errores JS'); });
await step('accesibilidad (axe) con y sin la ventana de filtro', async () => {
  for (const withPop of [false, true]) {
    if (withPop) await c.page.click('th[data-k="provincias"] .xh-f');
    await c.page.evaluate(AXE);
    const r = await c.page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    const v = r.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || (n.all[0] && n.all[0].message) || '')).join(' | '));
    if (v.length) throw new Error((withPop ? 'con filtro: ' : '') + v.join('; '));
  }
  await c.page.keyboard.press('Escape');
});
await c.ctx.close();

/* ══ Móvil ══ */
c = await open({ width: 390, height: 844 });
await step('móvil: carga, sin desbordar la página y filtro como hoja', async () => {
  eq(await rows(c.page), N);
  eq(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'desborde horizontal');
  await c.page.click('th[data-k="tipo"] .xh-f'); ok(await c.page.$eval('.xf', (p) => p.classList.contains('sheet')), 'hoja');
  await shot(c.page, 'avisos-movil'); eq(c.errors, []);
});
await c.ctx.close();

await browser.close(); server.close();
for (const r of results) console.log(r.join(' '));
console.log(failed ? `\n✖ ${failed} comprobación(es) fallida(s)` : '\n✓ tabla de avisos correcta');
process.exit(failed ? 1 : 0);
