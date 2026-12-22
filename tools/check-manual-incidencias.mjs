/* ═══════════════════════════════════════════════
   tools/check-manual-incidencias.mjs: prueba de la página «Incidencias» del Manual de ferrocarriles (#/estudio/incidencias)
   ─────────────────────────────────────────────────
     node tools/check-manual-incidencias.mjs     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)
     CLAUDE_SHOTS=<carpeta> → guarda capturas

   1) Con los índices reales de avisos y trenes: las cifras de la página se comparan con un recálculo hecho aquí sobre los
      índices (no con avisos-calc.js ni retrasos-calc.js).
   2) Con un índice de trenes sintético (rutas reales, vectores deterministas y un día no válido).
   3) Con un índice que no carga, sin ningún día válido y en móvil.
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

const leer = (...p) => JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', ...p), 'utf8'));
const I = leer('avisos', 'indice.json'), REAL = leer('retrasos', 'indice.json'), RUTAS = leer('rutas.json');
const fmt = (n) => new Intl.NumberFormat('es-ES').format(n);
const pct = (x) => new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }).format(x);
const entero = (t) => +t.replace(/\./g, '');

/* ── recálculo propio de los avisos: inicio = publicado si es anterior a la primera captura; mes en hora peninsular ── */
const CI = Object.fromEntries(I.cols.map((k, i) => [k, i])), N = I.filas.length;
const madrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const ini = (f) => { const d = Date.parse(f[CI.desde]), p = f[CI.publicado] ? Date.parse(f[CI.publicado]) : NaN; return isFinite(p) && p < d ? p : d; };
const mesDe = (f) => madrid.format(ini(f)).slice(0, 7);
const porMes = (fs) => fs.reduce((o, f) => (o[mesDe(f)] = (o[mesDe(f)] || 0) + 1, o), {});
const cerradas = I.filas.filter((f) => madrid.format(ini(f)) <= I.seguimiento.hasta);   // los del día sin cerrar no entran en los periodos
const nuevosMes = porMes(cerradas);
const tipoTop = Object.entries(cerradas.reduce((o, f) => (o[f[CI.tipo]] = (o[f[CI.tipo]] || 0) + 1, o), {})).sort((a, b) => b[1] - a[1])[0];
// nombre corto de provincia: el de las rutas; el INE usa el doble
const provA = (f) => f[CI.provincias].map((i) => I.dic.provincias[i]);
const VLC = I.filas.filter((f) => provA(f).some((p) => p.startsWith('Valencia')));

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
// Avisos cerrados el mismo día que los trenes sintéticos: así la última semana es la 47 en los dos
const IFX = { ...I, seguimiento: { desde: '2026-11-02', hasta: '2026-11-22' } };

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
const shot = async (page, name, fullPage) => { if (process.env.CLAUDE_SHOTS) await page.screenshot({ path: join(process.env.CLAUDE_SHOTS, name + '.png'), fullPage: !!fullPage }); };
async function open({ viewport, avisos, trenes, ruta = 'incidencias', dark } = {}) {
  const ctx = await browser.newContext({ viewport: viewport || { width: 1440, height: 950 }, acceptDownloads: true, reducedMotion: 'reduce', colorScheme: dark ? 'dark' : 'light', hasTouch: !!(viewport && viewport.width < 600) });
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, route);
  await ctx.addInitScript(() => {
    try { sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, email: 'x@ejemplo.org' })); } catch (e) { /* noop */ }
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); });
  });
  const serve = (re, x) => x && ctx.route(re, (r) => (x === 'falla' ? r.fulfill({ status: 500, body: '' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) })));
  await serve(/capas\/avisos\/indice\.json/, avisos); await serve(/capas\/retrasos\/indice\.json/, trenes);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + '#/estudio/' + ruta);
  await page.waitForSelector('.in-blk', { timeout: 15000 });
  return { ctx, page, errors };
}
const PAN = { av: '#inpan-avisos', rt: '#inpan-trenes' };
const rows = (page, id) => page.$$eval(PAN[id] + ' .xt tbody tr', (t) => t.length);
const kp = (page, id) => page.$$eval(`#in-${id} .in-kp`, (ks) => Object.fromEntries(ks.map((k) => [k.dataset.metric.split('|')[1], [k.querySelector('.in-kp-n').textContent, k.querySelector('.in-kp-s').textContent]])));
const bars = (page, id) => page.$$eval(`#in-${id} .in-bar`, (bs) => bs.map((b) => ({ k: b.dataset.per, v: b.querySelector('.in-bv').textContent, on: b.getAttribute('aria-checked') === 'true', part: b.classList.contains('part'), x: Math.round(b.getBoundingClientRect().left) })));
const cob = (page, id) => page.textContent(`#in-${id} .in-cob`);
const colSum = (page, k) => page.$eval(PAN.rt, (p, key) => { const i = [...p.querySelectorAll('thead th[data-k]')].findIndex((t) => t.dataset.k === key) + 1; return [...p.querySelectorAll('.xt tbody tr')].reduce((t, tr) => t + +tr.children[i].textContent.replace(/\./g, ''), 0); }, k);
const tab = (page, t) => page.click(`[data-tab="${t}"]`);
async function filter(page, id, k, only) {
  await page.click(`${PAN[id]} th[data-k="${k}"] .xh-f`); await page.waitForSelector('.xf');
  const v = only || await page.$eval('.xf-list label:not(.xf-all) .xf-v', (x) => x.textContent);
  await page.click('.xf [data-all]'); if (await page.isChecked('.xf [data-all]')) await page.click('.xf [data-all]');
  await page.click(`.xf-list label:has(.xf-v:text-is("${v}")) input`); await page.click('.xf [data-ok]');
  return v;
}
// solo: selector dentro del manual (Shadow DOM). La ventana de filtro se mira sola: tapa a medias botones de la tabla, que ya se comprueba sin ella.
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


/* ══ 1. Índices reales ══ */
let c = await open(), p = c.page;
await step('carga: una sola entrada «Incidencias» en el menú, dos bloques y dos pestañas', async () => {
  eq(await p.$$eval('.tnb', (as) => as.map((a) => a.dataset.v).filter((v) => /avisos|retrasos|incidencias/.test(v))), ['incidencias'], 'menú');
  eq(await p.$eval('.tnb[data-v="incidencias"]', (a) => a.getAttribute('aria-current')), 'page', 'sección activa');
  eq(await p.$$eval('.in-blk', (b) => b.length), 2, 'bloques'); ok(await p.isVisible(PAN.av) && !await p.isVisible(PAN.rt), 'una tabla a la vista');
  await shot(p, 'incidencias', true);
});
await step('eje común: los dos gráficos tienen los mismos periodos, alineados, en las cuatro agrupaciones', async () => {
  for (const g of ['dia', 'semana', 'mes', 'anio']) {
    await p.click(`[data-gran="${g}"]`); const a = await bars(p, 'av'), b = await bars(p, 'rt');
    ok(a.length > 0, 'sin barras en ' + g); eq(b.map((x) => x.k), a.map((x) => x.k), 'periodos en ' + g); eq(b.map((x) => x.x), a.map((x) => x.x), 'posición en ' + g);
    if (g === 'dia') await shot(p, 'incidencias-dia');
  }
});
await step('sin seguimiento no es cero: las semanas anteriores a la captura de trenes dicen «s. d.»', async () => {
  await p.click('[data-gran="semana"]'); const b = await bars(p, 'rt'), prim = b[0];
  if (prim.v !== 's. d.') { ok(b.length === 26, 'primera semana con datos sin estar lleno el eje'); return; }   // con más de 26 semanas de histórico, ese hueco ya no sale
  await p.click(`#in-rt [data-per="${prim.k}"]`); ok((await cob(p, 'rt')).startsWith('Sin datos'), 'texto'); eq((await kp(p, 'rt')).ret5[0], '—');
});
await step('avisos nuevos por mes = recálculo propio, y suman el total', async () => {
  await p.click('[data-gran="mes"]'); const b = await bars(p, 'av');
  for (const x of b) eq(x.v, fmt(nuevosMes[x.k] || 0), 'mes ' + x.k);
  const fuera = Object.entries(nuevosMes).filter(([m]) => !b.some((x) => x.k === m)).reduce((t, [, n]) => t + n, 0);
  eq(b.reduce((t, x) => t + entero(x.v), 0) + fuera, cerradas.length, 'total');
});
await step('la semana en curso suma lo mismo que sus días', async () => {
  await p.click('[data-gran="semana"]'); const s = (await bars(p, 'av')).at(-1); await p.click('[data-gran="dia"]');
  const d = await bars(p, 'av'), lunes = new Date(I.seguimiento.hasta + 'T12:00Z'); lunes.setUTCDate(lunes.getUTCDate() - (lunes.getUTCDay() + 6) % 7);
  eq(d.filter((x) => x.k >= lunes.toISOString().slice(0, 10)).reduce((t, x) => t + entero(x.v), 0), entero(s.v)); await p.click('[data-gran="mes"]');
});
await step('un clic en un bloque cambia el periodo en los dos y en la tabla', async () => {
  const k = (await bars(p, 'av'))[0].k; await p.click(`#in-rt [data-per="${k}"]`);
  eq([(await bars(p, 'av')).find((x) => x.on).k, (await bars(p, 'rt')).find((x) => x.on).k], [k, k], 'elegido');
  eq((await kp(p, 'av')).nuevos[0], fmt(nuevosMes[k]), 'indicador'); eq(await rows(p, 'av'), nuevosMes[k], 'filas');
  await p.click('[data-todo="1"]'); eq(await rows(p, 'av'), N, 'todas las fechas'); await p.click('[data-todo="0"]'); eq(await rows(p, 'av'), nuevosMes[k]);
});
await step('teclado: las flechas recorren periodos y pestañas', async () => {
  const b = await bars(p, 'av'); await p.focus(`#in-av [data-per="${b[0].k}"]`); await p.keyboard.press('End');
  eq((await bars(p, 'rt')).find((x) => x.on).k, b.at(-1).k, 'Fin'); await p.keyboard.press('ArrowLeft'); eq((await bars(p, 'av')).find((x) => x.on).k, b.at(-2).k, 'flecha');
  await p.focus('[data-tab="avisos"]'); await p.keyboard.press('ArrowRight'); ok(await p.isVisible(PAN.rt), 'pestaña de trenes');
  ok((await p.evaluate(() => location.hash)).endsWith('/incidencias/trenes'), 'la dirección lleva la pestaña'); await tab(p, 'avisos');
});
await step('territorio común: Valencia filtra avisos (nombre doble del INE) y trenes a la vez', async () => {
  ok(VLC.length > 0, 'sin avisos de Valencia en el índice'); await p.click('[data-todo="1"]'); await p.selectOption('#interr', 'provincias|Valencia');
  eq(await rows(p, 'av'), VLC.length, 'avisos'); await tab(p, 'trenes');
  const conDatos = new Set(Object.values(REAL.series).flat().map((f) => f[0]));
  eq(await rows(p, 'rt'), REAL.rutas.filter((r, i) => conDatos.has(i) && r.provincias.includes('Valencia')).length, 'rutas');
  ok((await cob(p, 'av')).includes(fmt(VLC.length) + ' de ' + fmt(N)) && (await cob(p, 'rt')).includes('Con los filtros'), 'los dos bloques lo dicen');
  await p.click(PAN.rt + ' [data-unf="provincias"]'); await tab(p, 'avisos'); eq(await rows(p, 'av'), N, 'quitarlo en una tabla lo quita en la otra'); eq(await p.inputValue('#interr'), '');
});
await step('nombres de provincia unificados: ninguno doble en el filtro', async () => {
  const v = await p.$$eval('#interr optgroup[label="Provincias"] option', (o) => o.map((x) => x.textContent));
  eq(v.filter((x) => x.includes('/')), [], 'dobles'); eq(new Set(v).size, v.length, 'repetidos'); ok(v.length <= 52, 'más de 52 provincias');
});
await step('filtro de columna: el de Tipo solo toca los avisos', async () => {
  const antes = await kp(p, 'rt'); await filter(p, 'av', 'tipo', I.tipos[tipoTop[0]]);
  eq(await rows(p, 'av'), I.filas.filter((f) => f[CI.tipo] === tipoTop[0]).length, 'filas'); eq(await kp(p, 'rt'), antes, 'los trenes no cambian'); await p.click(PAN.av + ' [data-unf="tipo"]');
});
await step('desglose por tipo: el más frecuente encabeza con su total', async () => {
  await p.click('[data-gran="anio"]'); await p.selectOption('#indim', 'tipo');
  const f = await p.$eval('.in-pt tbody tr', (tr) => [tr.querySelector('th').textContent, tr.querySelector('.tot').textContent]); eq(f, [I.tipos[tipoTop[0]] || tipoTop[0], fmt(tipoTop[1])]);
});
await step('búsqueda, orden y Excel de avisos', async () => {
  await p.click('[data-todo="1"]'); await p.fill(PAN.av + ' .in-q', 'ascensor'); const n = await rows(p, 'av'); ok(n > 0 && n < N, 'la búsqueda acota'); await p.fill(PAN.av + ' .in-q', '');
  await p.click(PAN.av + ' [data-sort="duracion"]'); eq(await p.$eval(PAN.av + ' th[data-k="duracion"]', (t) => t.getAttribute('aria-sort')), 'ascending');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click(PAN.av + ' .in-xl')]), x = readXlsx(readFileSync(await dl.path()));
  eq(x.s1.length, N + 1, 'filas + cabecera'); eq(x.s1[0][0], 'Inicio'); eq(x.s2[0][0], 'Fuente'); ok(x.s1[0].includes('Duración (horas)'), 'duración en horas');
});
await step('trenes reales: los programados de todas las fechas suman lo del índice', async () => {
  await tab(p, 'trenes'); eq(await colSum(p, 'prog'), Object.values(REAL.series).flat().reduce((t, f) => t + f[1], 0)); await shot(p, 'incidencias-trenes'); await tab(p, 'avisos');
});
await step('CSP y errores JS (antes de inyectar axe, que añade estilos)', async () => { eq(await p.evaluate(() => window.__csp || []), [], 'CSP'); eq(c.errors, [], 'errores JS'); });
await step('accesibilidad (axe): avisos, trenes, ventana de filtro y vista por días', async () => {
  await axe(p, 'avisos'); await p.click(PAN.av + ' th[data-k="provincias"] .xh-f'); await axe(p, 'filtro', '.xf'); await p.keyboard.press('Escape');
  await p.click('[data-gran="dia"]'); await tab(p, 'trenes'); await p.click('.in-met summary'); await axe(p, 'trenes');
});
await c.ctx.close();

/* ══ 2. Trenes sintéticos ══ */
c = await open({ avisos: IFX, trenes: FX, ruta: 'retrasos' }); p = c.page;
await step('la ruta antigua #/estudio/retrasos abre la pestaña de trenes; la semana = recálculo propio', async () => {
  ok(await p.isVisible(PAN.rt), 'pestaña'); ok((await p.evaluate(() => location.hash)).endsWith('/incidencias/trenes'), 'dirección');
  const k = await kp(p, 'rt'), w = suma(s47); eq([k.ret5[0], k.ret15[0], k.canc[0], k.vistos[0]], [pct(w[4] / w[1]), pct(w[5] / w[1]), pct(w[2] / (w[1] + w[2])), fmt(w[1])]);
  eq(k.vistos[1], pct(w[1] / w[0]) + ' de ' + fmt(w[0]) + ' programados'); eq(await colSum(p, 'prog'), w[0], 'tabla'); ok((await cob(p, 'rt')).includes('7 de 7'), 'cobertura');
});
await step('semana con un día no válido: 6 de 7, trama, y ese día no suma', async () => {
  const b = await bars(p, 'rt'), x = b.at(-2); ok(x.part, 'trama'); await p.click(`#in-rt [data-per="${x.k}"]`);
  const w = suma(s46); eq((await kp(p, 'rt')).vistos[0], fmt(w[1])); ok((await cob(p, 'rt')).includes('6 de 7'), 'cobertura'); eq(await colSum(p, 'prog'), w[0]); eq(await rows(p, 'rt'), 40);
});
await step('filtro por Corredor: las cuentas de los trenes lo siguen', async () => {
  const v = await filter(p, 'rt', 'corredores'), keep = new Set(FX.rutas.filter((r) => r.corredores.includes(v)).map((r) => r.id));
  eq(await rows(p, 'rt'), keep.size, 'rutas de ' + v); eq((await kp(p, 'rt')).vistos[0], fmt(suma(s46, keep)[1])); await p.click(PAN.rt + ' [data-unf="corredores"]');
});
await step('Excel de trenes: 40 rutas y los programados de todas las fechas', async () => {
  await p.click('[data-todo="1"]'); eq(await colSum(p, 'prog'), TODO[0]);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click(PAN.rt + ' .in-xl')]), x = readXlsx(readFileSync(await dl.path())), i = x.s1[0].indexOf('Programados');
  eq(x.s1.length, 41); eq(x.s1.slice(1).reduce((t, r) => t + r[i], 0), TODO[0]); eq(c.errors, [], 'errores JS');
});
await c.ctx.close();

/* ══ 3. Fallos, sin días válidos, tema oscuro y móvil ══ */
c = await open({ avisos: 'falla' }); p = c.page;
await step('si fallan los avisos, los trenes siguen y se puede reintentar', async () => {
  ok(await p.isVisible('#in-av [data-retry]'), 'reintentar'); ok((await bars(p, 'rt')).length > 0, 'trenes');
  await c.ctx.unroute(/capas\/avisos\/indice\.json/); await p.click('#in-av [data-retry]'); await p.waitForSelector('#in-av .in-bar'); eq(c.errors, []);
});
await c.ctx.close();
c = await open({ trenes: { ...FX, seguimiento: { ...FX.seguimiento, validos: 0 }, series: {} }, ruta: 'avisos' }); p = c.page;
await step('sin ningún día válido de trenes: lo dice, sin cifras, y los avisos siguen (ruta antigua #/estudio/avisos)', async () => {
  ok(/ningún día válido/.test(await p.textContent('#in-rt')), 'aviso'); eq(await p.$$eval('#in-rt .in-kp', (k) => k.length), 0); ok(await rows(p, 'av') > 0, 'avisos'); eq(c.errors, []);
});
await c.ctx.close();
c = await open({ dark: true }); p = c.page;
await step('tema oscuro: axe', async () => { await shot(p, 'incidencias-oscuro'); await axe(p, 'oscuro'); });
await c.ctx.close();
c = await open({ viewport: { width: 390, height: 844 } }); p = c.page;
await step('móvil: sin desbordar la página, menú completo y filtro como hoja', async () => {
  for (const g of ['dia', 'semana']) { await p.click(`[data-gran="${g}"]`); eq(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'desborde en ' + g); }
  await shot(p, 'incidencias-movil', true);
  await p.click(PAN.av + ' th[data-k="tipo"] .xh-f'); ok(await p.$eval('.xf', (x) => x.classList.contains('sheet')), 'hoja'); eq(c.errors, []);
});
await c.ctx.close();

await browser.close(); server.close();
for (const r of results) console.log(r.join(' '));
console.log(failed ? `\n✖ ${failed} comprobación(es) fallida(s)` : '\n✓ página de incidencias correcta');
process.exit(failed ? 1 : 0);
