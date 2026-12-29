/* ═══════════════════════════════════════════════
   tools/check-manual-incidencias.mjs: prueba de la página «Incidencias» del Manual de ferrocarriles (#/estudio/incidencias)
   ─────────────────────────────────────────────────
     node tools/check-manual-incidencias.mjs     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)
     CLAUDE_SHOTS=<carpeta> → guarda capturas

   1) Directo simulado (más de 1.000 filas, para probar la paginación) sobre el horario real: KPI, mapa, leyenda, ficha y refresco.
   2) Histórico real y sintético: las cifras se comparan con un recálculo hecho aquí sobre el índice (no con retrasos-calc.js).
   3) Fallos del directo, del horario y del histórico; tema oscuro y móvil.
   Supabase simulado y la CSP real. El reloj se fija en el primer día del horario guardado: el mapa necesita WebGL (SwiftShader).
   ═══════════════════════════════════════════════ */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const f = join(ROOT, p);
  if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const BASE = `http://localhost:${server.address().port}/area-privada.html`;
import { construir } from './rutas/retrasos-indice.mjs';
const { valor } = require('../manual-estudio/incidencias-zonas.js');
const L = require('../manual-estudio/incidencias-vivo.js');

const leer = (...p) => JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', ...p), 'utf8'));
const REAL = leer('retrasos', 'indice.json'), RUTAS = leer('rutas.json'), MAPA = leer('retrasos', 'mapa.json');
const fmt = (n) => new Intl.NumberFormat('es-ES').format(n);
const pct = (x) => new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }).format(x);

/* ── índice sintético de trenes: 40 rutas reales, del lunes 2026-11-02 al 2026-11-22 (3 semanas), el 2026-11-11 no válido ── */
let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const ids = RUTAS.rutas.filter((r) => r.src === 'renfe').map((r) => r.id).slice(0, 40), dias = {};
for (let d = 2; d <= 22; d++) {
  const day = '2026-11-' + String(d).padStart(2, '0'), rutas = {};
  for (const id of ids) { const prog = 2 + rnd(9), vistos = rnd(prog + 1), canc = rnd(2), ret5 = rnd(vistos + 1), ret15 = rnd(ret5 + 1); rutas[id] = [prog, vistos, canc, rnd(2), ret5, ret15, 0, rnd(2)]; }
  dias[day] = { validez: { ld: { n: day === '2026-11-11' ? 120 : 240, valido: day !== '2026-11-11' } }, rutas };
}
const FX = JSON.parse(JSON.stringify(construir([{ dias }], RUTAS)));
const suma = (pred, keep) => { const v = [0, 0, 0, 0, 0, 0, 0, 0]; for (const [day, D] of Object.entries(dias)) { if (!D.validez.ld.valido || !pred(day)) continue; for (const [id, x] of Object.entries(D.rutas)) if (!keep || keep.has(id)) x.forEach((n, i) => { v[i] += n; }); } return v; };
const s47 = (d) => d >= '2026-11-16', s46 = (d) => d >= '2026-11-09' && d < '2026-11-16', TODO = suma(() => true);
const conDato = (v) => v[1] + v[2], afect = (v) => v[5] + v[2];   // vistos + cancelados; 15 min o más + cancelados
const realRuta = (i) => Object.values(REAL.series).flat().filter((f) => f[0] === i).reduce((a, f) => f.slice(1).map((n, k) => n + (a[k] || 0)), [0, 0, 0, 0, 0, 0, 0, 0]);

/* ── directo simulado: el día con más trenes del horario, a las 12:00 (Renfe retira del fichero los días pasados y el primero puede quedar vacío) ── */
const DIA = Array.from({ length: MAPA.dias }, (_, i) => new Date(Date.parse(MAPA.desde) + i * 864e5).toISOString().slice(0, 10))
  .map((d) => [d, Object.keys(L.programa(MAPA, d)).length]).reduce((a, b) => (b[1] > a[1] ? b : a))[0], CERO = L.medianoche(DIA), AHORA = CERO + 12 * 36e5, iso = (ms) => new Date(ms).toISOString();
const P = L.programa(MAPA, DIA), unicos = Object.keys(P).filter((n) => P[n].length === 1).sort(), usadas = new Set();
const elegir = (n, ok) => { const out = []; for (const k of unicos) { const t = P[k][0]; if (out.length < n && !usadas.has(t.ruta) && MAPA.rutas[t.ruta].t.length && ok(t)) { usadas.add(t.ruta); out.push(k); } } return out; };
const enRuta = elegir(40, (t) => t.dep < 660 && t.arr > 780), anulados = elegir(4, (t) => t.dep > 420 && t.dep < 660), llegado = elegir(1, (t) => t.arr < 600 && t.dep > 300)[0];
const N = String(enRuta.length), RET = enRuta.map((_, i) => (i < 3 ? 75 + i : i < 8 ? 45 : i < 18 ? 20 : 2));   // 3 de 1 h o más, 5 de 30 a 59 min, 10 de 15 a 29 min y el resto en hora
const fila = (viaje, sched, canc, ms, r) => ({ viaje, sched, canc, ult_sched: ms ? iso(ms) : null, ult_retraso: r });
const OBS = [...Array.from({ length: 1000 }, (_, i) => fila('0000' + (i % 10) + 'x' + i, 5, 0, AHORA, 9000)),   // números sin horario: llenan la primera página y no cuentan
  ...enRuta.map((n, i) => fila(n + '1x', 30, 0, AHORA, RET[i] * 60)), ...anulados.map((n) => fila(n + '1x', 0, 6, 0, null)), fila(llegado + '1x', 30, 0, CERO + P[llegado][0].arr * 6e4, 5400)];

const META = { slug: 'ferro', title: 'Manual de ferrocarriles', edition: 'prueba' };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const results = [];
async function step(name, fn) { try { await fn(); results.push(['✔', name]); } catch (e) { failed++; results.push(['✖', name + ' → ' + e.message.split('\n')[0]]); } }
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || 'distinto') + ': esperado ' + JSON.stringify(b) + ', recibido ' + JSON.stringify(a)); };
const ok = (c, msg) => { if (!c) throw new Error(msg); };
const shot = async (page, name, fullPage) => { if (process.env.CLAUDE_SHOTS) await page.screenshot({ path: join(process.env.CLAUDE_SHOTS, name + '.png'), fullPage: !!fullPage }); };
async function open({ viewport, trenes, horario, ruta = 'incidencias', dark, mueve, vivo = {}, mapa = true } = {}) {
  const live = { ts: AHORA, obs: OBS, falla: false, ...vivo };
  const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 950 }, acceptDownloads: true, reducedMotion: mueve ? 'no-preference' : 'reduce', colorScheme: dark ? 'dark' : 'light', hasTouch: !!(viewport && viewport.width < 600) });
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => {
    const url = new URL(r.request().url()), q = url.searchParams, headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (status, body) => r.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (/\/auth\/v1\/token/.test(url.pathname)) return json(200, { access_token: 'x', refresh_token: 'y', expires_in: 3600 });
    if (/\/auth\/v1\/user$/.test(url.pathname)) return json(200, { id: 'u', email: 'x@ejemplo.org' });
    if (/me_docs/.test(url.pathname)) return json(200, q.get('kind') === 'eq.meta' ? [{ data: META }] : [{ kind: 'meta', pos: 0, data: META }]);
    if (/rt_/.test(url.pathname)) { if (live.falla) return json(500, { message: 'no' }); if (q.get('feed') !== 'eq.ld') return json(400, {}); }
    if (/rt_capturas/.test(url.pathname)) return json(200, [{ ts: iso(live.ts), dia: DIA }]);
    if (/rt_obs/.test(url.pathname)) { const d = +q.get('offset'); return d && d >= live.obs.length ? json(416, { code: 'PGRST103' }) : json(200, live.obs.slice(d, d + 1000)); }
    return json(200, []);
  });
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'x@ejemplo.org' })); } catch (e) { /* noop */ }
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); });
  });
  const serve = (re, x) => x && ctx.route(re, (r) => (x === 'falla' ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })));
  await serve(/capas\/retrasos\/indice\.json/, trenes); await serve(/capas\/retrasos\/mapa\.json/, horario);
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(15000); await page.clock.setFixedTime(new Date(AHORA + 6e4));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/estudio/' + ruta);
  await page.waitForSelector('.in-now');
  if (mapa) await page.waitForSelector('.im-stage[data-listo]', { timeout: 45000 });
  return { ctx, page, errors, live };
}
const ahora = (page) => page.$$eval('.in-now>div', (ds) => ds.map((d) => d.querySelector('b').textContent));
const leyenda = (page) => page.$$eval('[data-n]', (b) => Object.fromEntries(b.map((x) => [x.dataset.n, x.textContent])));
const puntos = (page) => page.$$eval('.im-pt', (e) => e.reduce((o, x) => { const k = x.className.match(/k-(\w+)/)[1]; o[k] = (o[k] || 0) + 1; return o; }, {}));
const kp = (page) => page.$$eval('.in-kp', (ks) => Object.fromEntries(ks.map((k) => [k.dataset.metric, [k.querySelector('.in-kp-n').textContent, k.querySelector('.in-kp-s').textContent]])));
const bars = (page) => page.$$eval('.in-bar', (bs) => bs.map((b) => ({ k: b.dataset.per, v: b.querySelector('.in-bv').textContent, on: b.getAttribute('aria-checked') === 'true', part: b.classList.contains('part') })));
const filas = (page) => page.$$eval('.it-r', (t) => t.map((r) => ({ id: r.querySelector('[data-ver]').dataset.ver, afect: (r.querySelector('.it-p') || {}).textContent || '', ahora: r.querySelector('.c-ahora').textContent, vs: r.querySelector('.c-vs').textContent })));
const cuenta = (page) => page.$eval('.xs-count b', (b) => +b.textContent.replace(/\./g, ''));
// El panel cabe entero en su sitio (a la derecha, sin pisar la leyenda; en móvil, bajo el mapa) y la ruta elegida queda en la parte libre.
// Se espera a que el mapa acabe de moverse (sin GPU tarda), no un tiempo fijo.
async function cabe(page, msg) {
  await page.waitForSelector('.im-globo');
  const fuera = () => page.$eval('.im-panel', (e) => {
    const R = e.getRootNode(), q = (s) => R.querySelector(s).getBoundingClientRect(), a = e.getBoundingClientRect(), b = q('.im-stage'), m = q('.im-map'), l = q('.im-ley'), corta = (x, y) => Math.min(Math.min(x.right, y.right) - Math.max(x.left, y.left), Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top));
    return Math.round(Math.max(b.top - a.top, a.bottom - b.bottom, b.left - a.left, a.right - b.right, corta(a, l), innerWidth < 640 ? corta(a, m) : 0));
  });
  let n = await fuera(); for (let i = 0; n > 1 && i < 50; i++) { await page.waitForTimeout(100); n = await fuera(); }
  ok(n <= 1, `el panel se sale o pisa ${n} px` + (msg ? ' en ' + msg : ''));
}
async function axe(page, msg, solo) {
  await page.evaluate(AXE);
  const r = await page.evaluate((s) => window.axe.run(s ? { include: [{ fromShadowDom: ['.me-host', s] }] } : document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }), solo);
  ok(r.passes.length > 0, msg + ': axe no ha mirado nada');
  const v = r.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || (n.all[0] && n.all[0].message) || '')).join(' | '));
  if (v.length) throw new Error(msg + ': ' + v.join('; '));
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



/* ══ 1. Directo ══ */
let c = await open({ mueve: true }), p = c.page;
await step('cabecera: una entrada en el menú, hora de los datos y fuera Cercanías, el texto de entrada y «Fuentes»', async () => {
  eq(await p.$$eval('.mm-p', (as) => as.map((a) => a.dataset.v).filter((v) => /avisos|retrasos|incidencias/.test(v))), ['incidencias'], 'menú');
  ok((await p.textContent('#invivo')).includes('En directo · datos de las 12:00'), 'hora');
  const t = await p.textContent('.in'); for (const x of ['Cercanías', 'Fuentes y cómo', 'no se suman', 'Qué falla']) ok(!t.includes(x), 'sobra «' + x + '»');
});
await step('KPI en directo en una línea: los del día simulado', async () => {
  await p.waitForSelector('.im-pt.k-grave', { state: 'attached' }); eq(await ahora(p), [N, '18', '3', '+1 h 17 min', '4', String(MAPA.autobus.length)]);
  eq(await p.$$eval('.in-now>div', (d) => new Set(d.map((x) => Math.round(x.getBoundingClientRect().top))).size), 1, 'una sola fila'); await shot(p, 'incidencias', true);
});
await step('mapa: un punto por incidencia y la leyenda con las mismas cuentas', async () => {
  eq(await leyenda(p), { grave: '3', medio: '5', leve: '10', canc: '4', bus: String(MAPA.autobus.length) }); const n = await puntos(p); eq([n.grave, n.medio, n.leve, n.canc, n.bus], [3, 5, 10, 4, MAPA.autobus.length]);
});
await step('leyenda: apagar un tipo quita sus puntos y encenderlo los devuelve', async () => {
  await p.uncheck('[data-capa="leve"]'); await p.uncheck('[data-capa="bus"]'); let n = await puntos(p); eq([n.leve, n.bus, n.medio], [undefined, undefined, 5]);
  await p.check('[data-capa="leve"]'); await p.check('[data-capa="bus"]'); n = await puntos(p); eq([n.leve, n.bus], [10, MAPA.autobus.length]);
});
await step('parpadeo: late, y el botón lo para', async () => {
  const late = () => p.$eval('.im-pt', (e) => getComputedStyle(e, '::before').animationName);
  eq(await late(), 'im-late'); await p.click('[data-latido]'); eq(await late(), 'none'); eq(await p.getAttribute('[data-latido]', 'aria-pressed'), 'true');
});
const peor = MAPA.rutas[P[enRuta[2]][0].ruta], iPeor = REAL.rutas.findIndex((r) => r.id === peor.id);
await step('el mayor retraso abre su ruta en el mapa: tren, historial = recálculo propio', async () => {
  await p.click('.in-now [data-mapa]'); await p.waitForSelector('.im-globo .if-t'); const t = await p.textContent('.im-globo');
  ok(t.includes('Tren ' + enRuta[2]) && t.includes('+1 h 17 min'), 'tren: ' + t.slice(0, 200));
  if (iPeor >= 0) { const v = realRuta(iPeor); if (conDato(v)) ok(t.includes(`${fmt(afect(v))} de ${fmt(conDato(v))} trenes afectados`), 'historial: ' + t); }
  await cabe(p); await shot(p, 'incidencias-ficha');
});
await step('de la ficha a la tabla: la ruta sale la primera, abierta y con el foco', async () => {
  await p.click('.im-globo [data-gtabla]'); eq((await filas(p))[0].id, peor.id); eq(await p.$eval('.it-r button', (b) => b.getAttribute('aria-expanded')), 'true');
  eq(await p.evaluate(() => { const r = document.querySelector('.me-host').shadowRoot; return r.activeElement && r.activeElement.dataset.ver; }), peor.id, 'foco'); await shot(p, 'incidencias-detalle');
});
await step('pinchar un punto del mapa abre su ficha o la lista de las de ese punto', async () => {
  await p.click('[data-casa]'); await p.locator('.im-stage').scrollIntoViewIfNeeded();
  const donde = () => p.$eval('.im-pt.k-bus i', (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  let b = await donde(); for (let i = 0, q = 0; q < 5 && i < 60; i++) { await p.waitForTimeout(150); const n = await donde(); q = Math.hypot(n[0] - b[0], n[1] - b[1]) < 1 ? q + 1 : 0; b = n; }   // hasta que el mapa y la página paran
  await p.mouse.click(...b); await p.waitForSelector('.im-globo'); if (await p.locator('.im-globo [data-gbus]').count()) await p.locator('.im-globo [data-gbus]').first().click();
  const t = await p.textContent('.im-globo'); ok(/Sin trenes: servicio en autobús/.test(t) && /comprobado el/.test(t), 'ficha del autobús: ' + t.slice(0, 160)); ok(await p.$eval('.im-globo a', (a) => /^https:/.test(a.href) && a.rel === 'noopener'), 'fuente');
});
await step('tabla: vista «Con incidencia ahora» = rutas con tren tarde o cancelado; autobús = sus rutas', async () => {
  await p.click('[data-vista="ahora"]'); eq(await cuenta(p), 22); ok((await filas(p))[0].ahora.includes('+1 h 1'), 'primero lo más grave');
  await p.click('[data-vista="bus"]'); eq(await cuenta(p), new Set(MAPA.autobus.flatMap((b) => b.rutas)).size); await p.click('[data-vista="todas"]');
});
await step('se refresca sola cuando hay captura nueva', async () => {
  c.live.ts = AHORA + 3e5; c.live.obs = OBS.map((o) => (o.viaje.startsWith(enRuta[0]) ? { ...o, ult_retraso: 7200, ult_sched: iso(AHORA + 3e5) } : o));
  await p.clock.setFixedTime(new Date(AHORA + 36e4)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForFunction(() => /12:05/.test(document.querySelector('.me-host').shadowRoot.querySelector('#invivo').textContent)); eq((await ahora(p))[3], '+2 h');
});
await step('CSP y errores JS (antes de inyectar axe, que añade estilos)', async () => { eq(await p.evaluate(() => window.__csp || []), [], 'CSP'); eq(c.errors, [], 'errores JS'); });
await step('accesibilidad (axe): página con ficha abierta en el mapa y en la tabla', async () => { if (!(await p.locator('.it-f [data-mapa]').count())) await p.click('.it-r button'); await p.click('.it-f [data-mapa]'); await p.waitForSelector('.im-globo'); await axe(p, 'claro'); });
await c.ctx.close();

/* ══ 2. Histórico y tabla ══ */
c = await open({ mapa: false }); p = c.page;
await step('histórico real: las cifras y la primera fila = recálculo propio', async () => {
  const tot = REAL.rutas.map((r, i) => realRuta(i)), v = tot.reduce((a, x) => a.map((n, i) => n + x[i])), k = await kp(p);
  eq([k.afect[0], k.ret15[0], k.canc[0], k.vistos[0]], [pct(afect(v) / conDato(v)), pct(v[5] / v[1]), pct(v[2] / conDato(v)), fmt(v[1])]);
  const f = await filas(p), top = Math.max(...tot.map(afect)); eq(f.length, 25, 'filas'); ok(f[0].afect.startsWith(fmt(top) + ' de '), 'la primera es la que más falla: ' + f[0].afect);
  const mitad = (() => { let a = 0, n = 0; for (const x of tot.map(afect).sort((x, y) => y - x)) { a += x; n++; if (a >= afect(v) / 2) return n; } })(); ok((await p.textContent('#inidea')).startsWith(fmt(mitad) + ' de las'), 'la idea');
});
await step('barras: solo los días con captura completa; donde falta alguno, un salto y se dice cuántos', async () => {
  const dias = Object.keys(REAL.series).sort(), b = await bars(p); eq(b.map((x) => x.k), dias.slice(-31)); ok(b.every((x) => /%/.test(x.v)), 'una barra sin dato');
  const s = await p.$$eval('.in-bar.salto', (x) => x.map((y) => y.dataset.per)), un = (d) => Date.parse(d) / 864e5; eq(s, dias.filter((d, i) => i && un(d) - un(dias[i - 1]) > 1));
  for (const m of ['ret15', 'canc', 'vistos']) { await p.click(`[data-metric="${m}"]`); ok((await bars(p)).every((x) => x.v && x.v !== 's. d.'), 'hueco en ' + m); } await p.click('[data-metric="afect"]');
  await p.selectOption('#inpersel', dias.at(-1)); eq((await bars(p)).at(-1).on, true); await p.selectOption('#inpersel', '');
});
await step('dónde se concentran: provincias y rutas = recálculo propio, en cada medida, y el periodo las filtra', async () => {
  const rank = (s) => p.$$eval(s + ' li', (l) => l.map((x) => [x.querySelector('.iz-n').firstChild.textContent, x.querySelector('.iz-v').firstChild.textContent]));
  const cortes = REAL.rutas.map((r) => { const m = MAPA.rutas.findIndex((x) => x.id === r.id); return m < 0 ? [] : MAPA.autobus.filter((b) => b.rutas.includes(m)); });
  const cuenta1 = (dias) => { const o = REAL.rutas.map(() => ({ prog: 0, vistos: 0, canc: 0, ret: 0, bus: 0 })); for (const d of dias) for (const [i, g, v, c1, , , r15] of REAL.series[d]) { const x = o[i]; x.prog += g; x.vistos += v; x.canc += c1; x.ret += r15; if (cortes[i].some((b) => d >= b.desde && (!b.hasta || d <= b.hasta))) x.bus += Math.max(0, g - v - c1); } return o; };
  const espera = (o, k) => { const P = {}; REAL.rutas.forEach((r, i) => r.provincias.forEach((n) => { P[n] = (P[n] || 0) + valor(o[i], k)[0]; })); delete P['Fuera de España']; return Object.entries(P).filter((x) => x[1]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).slice(0, 10).map(([n, v]) => [n, fmt(v)]); };
  const todo = Object.keys(REAL.series), ult = todo.sort().at(-1);
  for (const k of ['ret', 'canc', 'bus', 'total']) { await p.click(`[data-zona="${k}"]`); eq(await rank('.iz-pro'), espera(cuenta1(todo), k), k); eq((await rank('.iz-rut')).map((x) => x[1]), cuenta1(todo).map((x) => valor(x, k)[0]).filter(Boolean).sort((a, b) => b - a).slice(0, 10).map(fmt), 'rutas ' + k); }
  await p.selectOption('#inpersel', ult); eq(await rank('.iz-pro'), espera(cuenta1([ult]), 'total'), 'un día'); await p.selectOption('#inpersel', '');
  await p.click('.iz-pro [data-zp="Zaragoza"]'); eq(await p.inputValue('#interr'), 'provincias|Zaragoza'); ok((await p.textContent('.iz-rut h4')).includes('en Zaragoza'), 'rutas del territorio'); await p.click('.iz-pro [data-zp="Zaragoza"]'); eq(await p.inputValue('#interr'), '');
  await p.click('[data-modo="p"]'); ok((await rank('.iz-pro')).every((x) => /%/.test(x[1])), 'porcentajes'); await p.click('[data-modo="n"]');
  await p.click('[data-zona="acc"]'); await p.waitForSelector('.iz-av li'); const av = leer('avisos', 'indice.json'), causa = av.cols.indexOf('causa'); eq(await p.locator('.iz-av li').count(), Math.min(10, av.filas.filter((f) => ['persona', 'descarrilamiento'].includes(f[causa])).length)); ok((await p.textContent('.iz-nota')).includes('no entran en el total'), 'nota'); await p.click('[data-zona="total"]');
  await p.hover('.iz-map [data-zp="Madrid"]'); ok((await p.textContent('.pd')).startsWith('Madrid'), 'bocadillo'); eq(await p.evaluate(() => window.__csp || []), [], 'CSP');
});
await step('búsqueda, orden, «Ver más» y territorio', async () => {
  await p.click('[data-mas]'); eq((await filas(p)).length, 50); await p.fill('.in-q', 'sevilla cadiz'); const n = await cuenta(p); ok(n > 0 && n < 30, 'búsqueda sin tildes: ' + n); await p.fill('.in-q', 'zzz'); ok(await p.isVisible('.it-none'), 'sin resultados'); await p.fill('.in-q', '');
  await p.click('[data-sort="nombre"]'); eq(await p.getAttribute('th[data-k="nombre"]', 'aria-sort'), 'ascending'); await p.click('[data-sort="afect"]');
  const antes = await kp(p); await p.selectOption('#interr', 'provincias|Valencia'); const keep = REAL.rutas.map((r, i) => (r.provincias.includes('Valencia') ? realRuta(i) : null)).filter(Boolean).reduce((a, x) => a.map((m, i) => m + x[i]));
  eq((await kp(p)).vistos[0], fmt(keep[1])); await p.selectOption('#interr', ''); eq(await kp(p), antes);
});
await c.ctx.close();
c = await open({ trenes: FX, ruta: 'retrasos', mapa: false }); p = c.page;
await step('ruta antigua #/estudio/retrasos → incidencias; la semana = recálculo propio', async () => {
  ok((await p.evaluate(() => location.hash)).endsWith('/incidencias'), 'dirección'); await p.click('[data-gran="semana"]'); await p.click('.in-bar:last-child');
  const w = suma(s47), k = await kp(p); eq([k.afect[0], k.ret15[0], k.canc[0], k.vistos[0]], [pct(afect(w) / conDato(w)), pct(w[5] / w[1]), pct(w[2] / conDato(w)), fmt(w[1])]); ok((await p.textContent('.in-cob')).startsWith('Todos los días'), 'cobertura');
});
await step('semana con un día no válido: 6 de 7, trama, y ese día no suma', async () => {
  const x = (await bars(p)).at(-2); ok(x.part, 'trama'); await p.click(`[data-per="${x.k}"]`); eq((await kp(p)).vistos[0], fmt(suma(s46)[1])); ok((await p.textContent('.in-cob')).includes('6 de 7'), 'cobertura');
});
await step('teclado en el gráfico: Fin y flecha', async () => { await p.focus('.in-bar[aria-checked="true"]'); await p.keyboard.press('End'); eq((await bars(p)).at(-1).on, true); await p.keyboard.press('ArrowLeft'); eq((await bars(p)).at(-2).on, true); });
await step('Excel: todas las rutas de la vista y los programados de todas las fechas', async () => {
  await p.selectOption('#inpersel', ''); const n = await cuenta(p), [dl] = await Promise.all([p.waitForEvent('download'), p.click('.in-xl')]), x = readXlsx(readFileSync(await dl.path())), i = x.s1[0].indexOf('Programados');
  eq(x.s1.length, n + 1); eq(x.s1.slice(1).reduce((t, r) => t + (r[i] || 0), 0), TODO[0]); eq(x.s2[0][0], 'Fuente'); eq(c.errors, []);
});
await c.ctx.close();

/* ══ 3. Fallos, tema oscuro y móvil ══ */
c = await open({ vivo: { falla: true }, mapa: false }); p = c.page;
await step('si falla el directo: rayas en vez de ceros, el histórico sigue y se puede reintentar', async () => {
  await p.waitForSelector('[data-vivo]'); eq((await ahora(p)).slice(0, 5), ['—', '—', '—', '—', '—']); ok((await filas(p)).length === 25, 'tabla');
  c.live.falla = false; await p.click('[data-vivo]'); await p.waitForSelector(`.in-now>div:first-child b:text-is("${N}")`); eq(c.errors, []);
});
await c.ctx.close();
c = await open({ vivo: { ts: AHORA - 36e5 }, horario: { ...MAPA }, mapa: false }); p = c.page;
await step('captura atrasada: lo dice en vez de llamarla «en directo»', async () => { await p.waitForSelector('.in-vivo.viejo'); ok((await p.textContent('#invivo')).includes('Sin datos nuevos desde las 11:00')); });
await c.ctx.close();
c = await open({ trenes: { ...FX, seguimiento: { ...FX.seguimiento, validos: 0 }, series: {} }, mapa: false }); p = c.page;
await step('sin ningún día válido: lo dice, sin cifras, y el directo sigue', async () => { ok(/ningún día válido/.test(await p.textContent('#in-rt')), 'aviso'); eq(await p.$$eval('.in-kp', (k) => k.length), 0); await p.waitForSelector(`.in-now>div:first-child b:text-is("${N}")`); eq(c.errors, []); });
await c.ctx.close();
c = await open({ horario: 'falla', mapa: false }); p = c.page;
await step('sin horario no hay directo ni mapa, pero sí histórico', async () => { ok((await p.textContent('#inmsg')).includes('No se ha podido cargar'), 'mapa'); eq((await ahora(p))[0], '—'); eq((await filas(p)).length, 25); eq(c.errors, []); });
await c.ctx.close();
c = await open({ dark: true }); p = c.page;
await step('tema oscuro: axe', async () => { await p.waitForSelector('.im-pt', { state: 'attached' }); await shot(p, 'incidencias-oscuro'); await axe(p, 'oscuro'); });
await c.ctx.close();
c = await open({ viewport: { width: 390, height: 844 } }); p = c.page;
await step('móvil: sin desbordar la página, ficha bajo el mapa y axe', async () => {
  await p.waitForSelector('.im-pt', { state: 'attached' }); eq(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'desborde'); await shot(p, 'incidencias-movil', true);
  await p.click('.in-now [data-mapa]'); await cabe(p); eq(c.errors, []); await axe(p, 'móvil');
});
await step('móvil: la ficha cabe entera en todas las rutas con incidencia', async () => {
  await p.click('[data-vista="ahora"]'); const ids = (await filas(p)).map((f) => f.id); ok(ids.length > 10, 'pocas rutas: ' + ids.length);
  for (const id of ids) { const b = p.locator(`.it-r [data-ver="${id}"]`); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); await p.click('.it-f [data-mapa]'); await cabe(p, id); }
  // Al cerrarla y al volver a toda España los puntos siguen sobre su sitio: si el mapa se recoloca sin avisar, se quedan atrás.
  const sitio = () => p.$$eval('.im-pt', (e) => e.map((x) => { const r = x.getBoundingClientRect(), m = x.getRootNode().querySelector('.im-map').getBoundingClientRect(); return [Math.round(r.left - m.left), Math.round(r.top - m.top)]; }));
  await p.click('.im-cerrar'); await p.waitForTimeout(300); const a = await sitio(); await p.click('.maplibregl-ctrl-zoom-in'); await p.click('.maplibregl-ctrl-zoom-out'); await p.waitForTimeout(300); const b = await sitio();
  ok(a.length === b.length && a.every((q, i) => Math.abs(q[0] - b[i][0]) <= 2 && Math.abs(q[1] - b[i][1]) <= 2), 'puntos descolocados al cerrar la ficha');
});
await c.ctx.close();

await browser.close(); server.close();
for (const r of results) console.log(r.join(' '));
console.log(failed ? `\n✖ ${failed} comprobación(es) fallida(s)` : '\n✓ página de incidencias correcta');
process.exit(failed ? 1 : 0);
