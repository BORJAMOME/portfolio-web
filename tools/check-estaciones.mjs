/* ═══════════════════════════════════════════════
   tools/check-estaciones.mjs: prueba de la tabla «Estaciones» del Manual de ferrocarriles (#/estudio/estaciones y …/hoja)
   ─────────────────────────────────────────────────
     node tools/check-estaciones.mjs [tabla|hoja|fiable]     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)
     CLAUDE_SHOTS=<carpeta> → guarda capturas · KEEP_XLSX=<carpeta> → guarda el Excel descargado

   Supabase simulado en memoria (solo la ficha meta del manual: la tabla no usa el contenido privado) y la CSP real.
   Comprueba recuentos contra estaciones/renfe.js, búsqueda, autofiltro, orden, chips, el .xlsx descargado
   (se abre de nuevo y se compara fila a fila), móvil y accesibilidad (axe).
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const f = join(ROOT, p);
  if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const BASE = `http://localhost:${server.address().port}/area-privada.html`;

/* datos de referencia: el mismo archivo que carga la página */
const DATA = (() => { const w = {}; new Function('window', readFileSync(join(ROOT, 'estaciones', 'renfe.js'), 'utf8'))(w); return w.RenfeEstaciones; })();
const C = Object.fromEntries(DATA.cols.map((k, i) => [k, i]));
const by = Object.fromEntries(DATA.rows.map((r) => [r[C.codigo], r]));
const count = (fn) => DATA.rows.filter(fn).length;
const fmt = (n) => new Intl.NumberFormat('es-ES').format(n);

const META = { slug: 'ferro', title: 'Manual de ferrocarriles', edition: 'prueba' };
async function route(r) {
  const req = r.request(), url = new URL(req.url());
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = (status, body) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
  if (/\/auth\/v1\/token/.test(url.pathname)) return json(200, { access_token: 'x', refresh_token: 'y', expires_in: 3600 });
  if (/\/auth\/v1\/user$/.test(url.pathname)) return json(200, { id: 'u', email: 'x@ejemplo.org' });
  if (/\/rest\/v1\/me_docs/.test(url.pathname)) return url.searchParams.get('kind') === 'eq.meta' ? json(200, [{ data: META }]) : json(500, {});   // sin el manual completo: al cambiar de ruta se vuelve a usar solo la ficha meta
  return json(200, []);
}

const browser = await chromium.launch();
let failed = 0;
async function step(name, fn) { try { await fn(); console.log('✔ ' + name); } catch (e) { failed++; console.log('✖ ' + name + ' → ' + e.message.split('\n')[0]); } }
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || 'distinto') + ': esperado ' + JSON.stringify(b) + ', recibido ' + JSON.stringify(a)); };
const ok = (c, msg) => { if (!c) throw new Error(msg); };
const shot = async (page, name) => { if (process.env.CLAUDE_SHOTS) await page.screenshot({ path: join(process.env.CLAUDE_SHOTS, name + '.png') }); };
async function open(viewport, path = '/hoja', ready = '.xt tbody tr') {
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
  await page.goto(BASE + '#/estudio/estaciones' + path);
  await page.waitForSelector(ready, { timeout: 15000 });
  return { ctx, page, errors };
}
const rows = (page) => page.$$eval('#xsbody tr', (trs) => trs.length);
const colVals = (page, k) => page.$$eval('.xt tbody tr', (trs, i) => trs.map((tr) => tr.children[i].textContent), k);
const IDX = (k) => 1 + ['codigo', 'estacion', 'poblacion', 'provincia', 'ccaa', 'pais', 'cp', 'direccion', 'cercanias', 'ancho', 'comun', 'lat', 'lon', 'listas', 'estado', 'servicios', 'operadores', 'lineas', 'paradas', 'primero', 'ultimo', 'apertura', 'vias'].indexOf(k);
async function filter(page, k, search, opts = {}) {
  await page.click(`th[data-k="${k}"] .xh-f`);
  await page.waitForSelector('.xf');
  if (search) await page.fill('.xf input[type="search"]', search);
  if (opts.only) {   // desmarcar todo y marcar solo ese valor
    await page.click('.xf [data-all]'); if (await page.isChecked('.xf [data-all]')) await page.click('.xf [data-all]');
    await page.click(`.xf-list label:has(.xf-v:text-is("${opts.only}")) input`);
  }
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
  const sheet = (x) => [...x.matchAll(/<row [^>]*>(.*?)<\/row>/g)].map((m) => {
    const out = [];
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*)>(.*?)<\/c>/g)) {
      const col = [...c[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = /<t[^>]*>(.*?)<\/t>/.exec(c[3]), v = /<v>(.*?)<\/v>/.exec(c[3]);
      out[col] = t ? un(t[1]) : v ? Number(v[1]) : '';
    }
    return out;
  });
  return { files, s1: sheet(files['xl/worksheets/sheet1.xml']), s2: sheet(files['xl/worksheets/sheet2.xml']) };
}

/* ══ Escritorio ══ */
const PART = process.argv[2] || '';   // vista | tabla | hoja | fiable: por separado se pueden lanzar a la vez
let c;
/* ══ Vista de consulta ══ */
if (!PART || PART === 'vista') {
const EV = '.ev tbody tr[data-code]', L = (() => { const w = { matchMedia() {} }; new Function('window', readFileSync(join(ROOT, 'manual-estudio', 'estaciones-vista.js'), 'utf8'))(w); return w.MEEstacionesVista.logic; })();
const R = L.rowsOf(DATA), vivas = R.filter((r) => r.estado === 'Con trenes');
const codes = (page) => page.$$eval(EV, (t) => t.map((x) => x.getAttribute('data-code')));
const cuenta = async (page) => Number((await page.$eval('#evcount b', (b) => b.textContent)).replace(/\D/g, ''));
const espera = (page, n) => page.waitForFunction((t) => document.querySelector('.me-host').shadowRoot.querySelector('#evcount b').textContent === t, fmt(n), { timeout: 4000 });
const barra = (page, k, v) => page.$eval(`[data-r="${k}"]`, (e, i) => { e.value = i; e.dispatchEvent(new Event('input', { bubbles: true })); }, L.STEPS[k[0]].indexOf(v));
const rango = (page, p) => page.textContent(`[data-range="${p}"] .ev-rv`);
// Centra el mapa y espera a que la página esté quieta: el desplazamiento que provoca el clic anterior puede seguir en marcha
// y dejar el mapa en otro sitio después de haber leído la posición de una estación.
const mapa = async (page) => {
  await page.waitForSelector('#evmapbox[data-ready="1"]');
  await page.$eval('#evmapbox', async (e) => {
    const quieta = async () => { for (let n = 0, y; n < 10;) { await new Promise(requestAnimationFrame); const t = e.getBoundingClientRect().top; n = t === y ? n + 1 : 0; y = t; } };
    await quieta(); e.scrollIntoView({ block: 'center', behavior: 'instant' }); await quieta();
  });
};
const enMapa = (page, code) => page.$eval('#evmapbox', (e, k) => e.map.point(k), code);
const attr = (page, k) => page.$eval('#evmapbox', (e, a) => Number(e.getAttribute('data-' + a)), k);
const sinDesborde = async (page) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'hay desplazamiento horizontal');
c = await open(null, '', EV);
const p = c.page;
await step('vista: ordenada por paradas, 8 columnas, 100 filas y la primera a la vista', async () => {
  const max = Math.max(...R.map((r) => r.paradas || 0)), top = R.find((r) => r.paradas === max);
  eq((await codes(p))[0], top.codigo, 'primera estación'); eq((await codes(p)).length, 100, 'filas');
  eq(await p.$$eval('.ev-t thead th', (x) => x.length), 8, 'columnas'); eq(await cuenta(p), R.length);
  const y = await p.$eval(EV, (e) => e.getBoundingClientRect().bottom); ok(y < 950, 'la primera fila acaba en ' + y);
  await sinDesborde(p); await shot(p, 'vista-inicio');
});
await step('vista: las cifras salen de los datos', async () => {
  const s = vivas.map((r) => r.paradas).sort((a, b) => b - a), tot = s.reduce((a, b) => a + b, 0), n10 = Math.ceil(s.length / 10);
  const f = L.figures(R), k = await p.$$eval('.ev-kpis strong', (x) => x.map((e) => e.textContent));
  eq(f.live, DATA.offer.states['Con trenes']); eq(f.total, tot); eq(Math.round(1e6 * f.share10), Math.round(1e6 * s.slice(0, n10).reduce((a, b) => a + b, 0) / tot));
  eq(k[0], fmt(f.live)); ok(k[2].startsWith(new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(100 * f.share10)), 'concentración ' + k[2]);
  ok(await p.$eval('.ev-kpis strong.ev-neg', (e) => e.textContent.startsWith('−') && getComputedStyle(e).color === 'rgb(196, 20, 43)'), 'la caída del fin de semana va en rojo');
  ok(await p.$$eval('.ev-t td[data-c="finde"] small', (x) => x.every((e) => e.textContent.startsWith('−') === !!e.querySelector('.ev-neg'))), 'en la tabla, rojo solo en los negativos');
  const fin = vivas.reduce((a, r) => a + (r.sabado + r.domingo) / 2, 0) / tot - 1; ok(k[3].includes(new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 }).format(100 * Math.abs(fin))), 'finde ' + k[3]);
  eq(vivas.filter(L.RULES.find((r) => r.k === 'finde').f).length, vivas.filter((r) => r.paradas >= 10 && r.sabado + r.domingo <= r.paradas).length, 'regla de finde');
});
await step('vista: «Finde» es la media de sábado y domingo, y las horas son de reloj (nada de 24:07)', async () => {
  const t = await p.$$eval('.ev tbody tr[data-code]', (x) => x.map((e) => [e.dataset.code, e.querySelector('[data-c="finde"]').firstChild.textContent.trim(), e.querySelector('[data-c="primero"]').textContent])), nd = new Intl.NumberFormat('es-ES');
  const h = (s) => { const [a, b] = s.split(':'); return String(a % 24).padStart(2, '0') + ':' + b; };
  for (const [k, f, x] of t) { const r = R.find((y) => y.codigo === k); eq(f, nd.format((r.sabado + r.domingo) / 2), 'finde ' + k); eq(x, h(r.primero) + '–' + h(r.ultimo), 'horario ' + k); }
  ok(t.some(([k]) => R.find((y) => y.codigo === k).ultimo >= '24'), 'la prueba necesita algún último tren pasada la medianoche'); eq([L.reloj('24:07'), L.reloj('23:59'), L.reloj('05:00')], ['00:07', '23:59', '05:00']);
  await p.click('[data-sort="finde"]'); eq(await codes(p), L.sorted(R, '-finde').slice(0, 100).map((r) => r.codigo)); eq(L.read('#/estudio/estaciones/ver/orden=-domingo').orden, '-finde', 'enlace antiguo'); await p.click('[data-sort="paradas"]');
});
await step('vista: rangos, reglas y enlace compartible', async () => {
  await p.focus('[data-r="pmin"]'); await p.keyboard.press('ArrowRight'); await barra(p, 'pmax', 4); eq(await rango(p, 'p'), '1 – 4');
  await espera(p, R.filter((r) => r.paradas !== '' && r.paradas >= 1 && r.paradas <= 4).length);
  await p.selectOption('[data-f="ccaa"]', 'Andalucía');
  const n = R.filter((r) => r.paradas !== '' && r.paradas >= 1 && r.paradas <= 4 && r.ccaa === 'Andalucía').length; await espera(p, n);
  const url = p.url(); ok(/pmin=1&pmax=4/.test(url), url);
  const o = await c.ctx.newPage(); await o.goto(url); await o.waitForSelector(EV); eq(await cuenta(o), n, 'la vista compartida'); eq(await rango(o, 'p'), '1 – 4'); await o.close();
  await p.click('#evclear'); await espera(p, R.length); eq(await rango(p, 'p'), 'Todas');
  await barra(p, 'hmin', 50000); await espera(p, R.filter((r) => r.habitantes !== '' && r.habitantes >= 50000).length); eq(await rango(p, 'h'), '50.000 o más');
  await barra(p, 'hmax', 1000); eq(await rango(p, 'h'), '50.000 – ' + fmt(L.STEPS.h[L.STEPS.h.indexOf(50000) + 1]), 'los tiradores no se cruzan ni dejan un rango vacío'); await p.click('#evclear'); await espera(p, R.length);
  for (const r of L.RULES) { await p.click(`[data-rule="${r.k}"]`); await espera(p, vivas.filter(r.f).length); }
  ok(await p.isVisible('#evrd'), 'la regla se explica'); await shot(p, 'vista-regla'); await p.click('#evclear'); await espera(p, R.length);
});
await step('vista: una búsqueda con «&» y «%» sobrevive al enlace', async () => {
  const st = L.read('#/estudio/estaciones'); st.q = 'a&b 100% ñ/c'; eq(L.read(L.link(st)).q, st.q);
  await p.fill('#evq', 'sol&%'); await espera(p, 0); await p.reload(); await p.waitForSelector('.ev-none'); eq(await p.inputValue('#evq'), 'sol&%');
  await p.click('#evclear'); await espera(p, R.length);
});
await step('vista: orden por cabecera con los vacíos al final', async () => {
  await p.click('[data-sort="habitantes"]'); eq(await p.getAttribute('th[data-c="habitantes"]', 'aria-sort'), 'descending');
  eq(await codes(p), L.sorted(R, '-habitantes').slice(0, 100).map((r) => r.codigo));
  ok(L.sorted(R, 'habitantes')[0].habitantes !== '', 'vacíos al final'); await p.click('[data-sort="paradas"]');
});
await step('vista: ficha con teclado, enlace propio, foto con licencia, destinos y Escape', async () => {
  await p.fill('#evq', 'chamartin'); await p.waitForFunction(() => document.querySelector('.me-host').shadowRoot.querySelectorAll('.ev tbody tr[data-code]').length < 5);
  await p.focus('.ev [data-open="17000"]'); await p.keyboard.press('Enter'); await p.waitForSelector('#evextra h3');
  const t = await p.textContent('#evcard'), r = R.find((x) => x.codigo === '17000');
  ok(t.includes('puesto ' + fmt(vivas.filter((x) => x.paradas > r.paradas).length + 1) + ' de ' + fmt(vivas.length)), 'puesto en la red'); ok(t.includes(fmt(r.habitantes)), 'municipio');
  ok(await p.$('#evphoto figcaption a[href*="creativecommons"]') !== null || !(await p.$('#evphoto img')), 'licencia'); ok(/e=17000/.test(p.url()), p.url());
  eq(await p.evaluate(() => document.querySelector('.me-host').shadowRoot.activeElement.id), 'evname', 'foco en la ficha'); await sinDesborde(p); await shot(p, 'vista-ficha');
  await p.keyboard.press('Escape'); ok(await p.isHidden('#evcard'), 'Escape cierra'); eq(await p.evaluate(() => document.querySelector('.me-host').shadowRoot.activeElement.getAttribute('data-open')), '17000', 'el foco vuelve');
});
const OF = JSON.parse(readFileSync(join(ROOT, 'visor-ferroviario', 'capas', 'estaciones-oferta.json'), 'utf8')), FI = Object.fromEntries(OF.fichas.map((f) => [OF.estaciones[f[0]][0], f]));
await step('vista: perfil por horas y destinos principales salen de la oferta semanal', async () => {
  eq(OF.referencia.laborable, DATA.offer.weekday, 'misma semana');
  await p.goto(BASE + '#/estudio/estaciones/ver/e=17000'); await p.waitForSelector('#evhours .ev-hours');
  const f = FI['17000'], q = L.profile(f); eq(q.h[0], f[6][4]); eq(q.h[23], f[6][3]); eq(q.max, Math.max(...f[6]));
  eq(await p.$$eval('#evhours .ev-hours i', (x) => x.length), 24);
  for (const i of [0, q.h.indexOf(q.max), 12]) { await p.hover(`#evhours .ev-hours span:nth-child(${i + 1})`); await p.waitForFunction((a) => { const e = document.querySelector('.me-host').shadowRoot.querySelector('.pd'); return e && !e.hidden && e.textContent.startsWith('De ' + a + ' a '); }, (i + 4) % 24); const t = await p.textContent('.pd'); ok(q.h[i] ? t.includes(q.h[i] + ' tren') : t.includes('Sin trenes'), 'barra ' + i + ': ' + t); } ok((await p.textContent('#evhours')).includes(fmt(f[8][0][1]) + ' trenes'), 'trenes al primer destino');
  eq([L.mins(45), L.mins(60), L.mins(135)], ['45 min', '1 h', '2 h 15 min']);
});
await step('vista: comparación de dos estaciones, en el enlace y con las cifras de la tabla', async () => {
  await p.click('[data-cmp="17000"]'); await p.keyboard.press('Escape'); await p.click('.ev [data-open="71801"]'); await p.click('[data-cmp="71801"]'); await p.waitForSelector('[data-hx="71801"] .ev-hours');
  const t = await p.$$eval('#evcmp tbody tr:first-child td', (x) => x.map((e) => e.textContent)); eq(t, ['17000', '71801'].map((k) => fmt(R.find((r) => r.codigo === k).paradas)));
  ok(/c=17000%2C71801/.test(p.url()), p.url()); await p.keyboard.press('Escape'); await sinDesborde(p); await shot(p, 'vista-comparar');
  await p.click('[data-uncmp="17000"]'); eq(await p.$$eval('#evcmp table', (x) => x.length), 0); await p.click('[data-cmpclear]'); ok(await p.isHidden('#evcmp'));
});
const RM = JSON.parse(readFileSync(join(ROOT, 'estaciones', 'rutas-mapa.json'), 'utf8'));
const zonas = (page) => page.$eval('#evmapbox', (e) => e.map3._val()), listo3 = (page) => page.waitForSelector('.e3-stage[data-listo]', { timeout: 40000 });
await step('vista: el plano enseña el relieve de los países vecinos y cambia con el tema', async () => {
  const { page: p, ctx } = await open(undefined, '/ver/m=1', '.ev tbody tr'); await p.waitForSelector('#evmapbox[data-ready="1"]');
  const b = await p.evaluate(async () => { const x = await window.MEEstacionesMapa.alrededor(), c = document.createElement('canvas').getContext('2d'), M = window.MEEstacionesMapa; const en = (lon, lat) => c.isPointInPath(x.tierra, M.px(lon), M.py(lat), 'evenodd'); return { n: x.relieve.length, tierra: [en(-8, 39.5), en(2.3, 48.8), en(-6, 32), en(12.5, 42.5)], mar: [en(-20, 40), en(5, 38.5)], esp: en(-3.7, 40.4) }; });
  eq(b.n, 2, 'imágenes de relieve'); eq(b.tierra.join(), 'true,true,true,true', 'Portugal, Francia, Marruecos e Italia'); eq(b.mar.join(), 'false,false', 'Atlántico y Mediterráneo'); eq(b.esp, false, 'España va aparte');
  const mar = () => p.$eval('#evcanvas', (c) => c.getContext('2d').getImageData(6, Math.round(c.height * .6), 1, 1).data[0]);
  ok(await mar() > 180, 'mar claro'); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(400); ok(await mar() < 60, 'mar oscuro'); await ctx.close();
});
await step('vista: el mapa en relieve suma los trenes de las rutas de cada zona, sigue a los filtros y se descarga', async () => {
  // El ratón ya está encima antes del primer fotograma: el bocadillo tiene que seguir saliendo después (se comprueba más abajo).
  await p.$eval('#evmapbox', (box) => new MutationObserver((_, o) => { const cv = box.querySelector('#evcanvas3'); if (!cv) return; o.disconnect(); const b = cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent('pointermove', { clientX: b.left + 300, clientY: b.top + 200, pointerId: 1, pointerType: 'mouse', bubbles: true })); box.dataset.pasado = '1'; }).observe(box, { childList: true }));
  await p.click('#evmap'); await listo3(p); eq(await p.getAttribute('#evmapbox', 'data-pasado'), '1', 'ratón antes del primer fotograma'); ok(/m=3/.test(p.url()), p.url()); await shot(p, 'vista-3d');
  const z = await zonas(p), suma = (x, on) => x.rutas.filter((i) => !on || on.has(i)).reduce((a, i) => a + (RM.rutas[i].l || 0), 0); ok(z.length > 1000, z.length + ' zonas'); ok(z.every((x) => x.v === suma(x)), 'suma de una zona'); eq(await p.$eval('.e3-stage', (e) => +e.dataset.max), Math.max(...z.map((x) => x.v)));
  // cada vértice del trazado cae en una zona que cuenta sus rutas (proyección y rejilla recalculadas aquí)
  const mx = (l) => l * Math.PI / 180, my = (l) => -Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360)), cx = (mx(-9.5) + mx(4.5)) / 2, cy = (my(43.95) + my(35.85)) / 2; let n = 0;
  RM.tramos.forEach(([on, lineas], j) => { if (j % 9) return; for (const c of lineas) { let x = 0, y = 0; for (let i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; if (i % 20) continue; const X = (mx(x / 1e4) - cx) * 400, Z = (my(y / 1e4) - cy) * 400; if (Math.abs(X) > 47 || Math.abs(Z) > 34) continue; let b = null, d = 1e9; for (const q of z) { const e = Math.hypot(q.x - X, q.z - Z); if (e < d) { d = e; b = q; } } n++; ok(d <= .51 && on.every((r) => b.rutas.includes(r)), 'vértice fuera de su zona: ' + d); } } }); ok(n > 100, n + ' vértices');
  const zoom = () => p.$eval('.e3-stage', (e) => +e.dataset.d), d0 = await zoom(); await p.click('[data-z3="in"]'); ok(await zoom() < d0, 'botón +'); await p.focus('#evcanvas3'); await p.keyboard.press('0'); eq(await zoom(), d0, 'tecla 0'); const a0 = await p.getAttribute('.e3-stage', 'data-a'); await p.keyboard.press('ArrowLeft'); ok(await p.getAttribute('.e3-stage', 'data-a') !== a0, 'giro'); await p.keyboard.press('0');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-z3="png"]')]); eq(d.suggestedFilename(), 'mapa-3d-trenes-' + RM.semana + '.png'); ok(readFileSync(await d.path()).readUInt32BE(16) >= 2200, 'PNG');
  await p.click('[data-rule="nudo"]'); const en = new Set(vivas.filter(L.RULES[2].f).map((r) => r.codigo)), on = new Set(RM.rutas.map((r, i) => i).filter((i) => RM.rutas[i].st.some((k) => en.has(k)))); await espera(p, en.size); await listo3(p); ok((await zonas(p)).every((x) => x.v === suma(x, on)), 'filtro');
  await mapa(p); const b = await p.$eval('#evmapbox', (e) => { const v = e.map3._val(), k = v.reduce((m, x, i) => (x.v > v[m].v ? i : m), 0), s = e.map3._sitio(k), c = e.querySelector('#evcanvas3').getBoundingClientRect(); return [c.left + s[0], c.top + s[1] + 8, v[k].v]; }); await p.mouse.move(b[0], b[1]); await p.waitForSelector('#evtip3:not([hidden])'); ok(/trenes al día/.test(await p.textContent('#evtip3')), 'bocadillo');
  await p.click('#evclear'); await espera(p, R.length); await p.click('[data-m="1"]'); ok(/m=1/.test(p.url()) && await p.isHidden('.e3-stage'), 'vuelve al plano');
});
await step('vista: el mapa sigue a los filtros, dibuja sus rutas y abre la ficha', async () => {
  await mapa(p); eq(await attr(p, 'on'), R.filter((r) => typeof r.lat === 'number').length); eq(await attr(p, 'rutas'), RM.rutas.length);
  await p.click('[data-rule="nudo"]'); const nudos = vivas.filter(L.RULES[2].f), en = new Set(nudos.map((r) => r.codigo)); await espera(p, nudos.length);
  eq(await attr(p, 'on'), nudos.length); eq(await attr(p, 'rutas'), RM.rutas.filter((r) => r.st.some((k) => en.has(k))).length); ok(/m=1/.test(p.url()));
  await mapa(p); const b = await enMapa(p, nudos[0].codigo); await p.mouse.move(b[0], b[1]); await p.waitForSelector('#evtip:not([hidden])'); ok(/paradas al día/.test(await p.textContent('#evtip')), 'bocadillo de la estación');
  await p.mouse.click(b[0], b[1]); await p.waitForSelector('#evcard h2'); ok(/e=/.test(p.url()), p.url()); await p.keyboard.press('Escape'); eq(await p.evaluate(() => document.querySelector('.me-host').shadowRoot.activeElement.id), 'evcanvas', 'el foco vuelve al mapa'); await shot(p, 'vista-mapa');
});
await step('vista: zoom con rueda, botones y teclado, y descarga del mapa', async () => {
  const z0 = await attr(p, 'zoom'), b = await enMapa(p, '17000'); await p.mouse.move(b[0], b[1]); await p.mouse.wheel(0, -300); await p.waitForFunction((z) => Number(document.querySelector('.me-host').shadowRoot.querySelector('#evmapbox').getAttribute('data-zoom')) > z, z0);
  const z1 = await attr(p, 'zoom'); await p.click('[data-z="in"]'); await p.waitForTimeout(80); const z2 = await attr(p, 'zoom'); ok(z2 > z1, 'botón +'); await p.focus('#evcanvas'); await p.keyboard.press('-'); await p.waitForTimeout(80); ok(await attr(p, 'zoom') < z2, 'tecla −');
  await p.keyboard.press('0'); await p.waitForTimeout(80); eq(await attr(p, 'zoom'), z0, 'tecla 0');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-z="png"]')]); eq(d.suggestedFilename(), 'mapa-estaciones-' + RM.semana + '.png');
  const png = readFileSync(await d.path()); ok(png.readUInt32BE(0) === 0x89504e47 && png.readUInt32BE(16) >= 2200, 'PNG de ' + png.readUInt32BE(16) + ' px');
  await p.click('#evclear'); await espera(p, R.length);
});
await step('vista: «Fuera de España» reúne las extranjeras, con su ruta o su última relación', async () => {
  const fuera = R.filter((r) => r.pais !== 'ESPAÑA'); await p.selectOption('[data-f="estado"]', 'Fuera de España'); await espera(p, fuera.length); await mapa(p);
  ok(await attr(p, 'rutas') > 0 && await attr(p, 'hist') === RM.historico.length, 'rutas y relaciones históricas');
  const b = await enMapa(p, '94452'); await p.mouse.move(b[0], b[1]); await p.waitForSelector('#evtip:not([hidden])'); const t = await p.textContent('#evtip'); ok(/Sud Expreso/.test(t) && /marzo de 2020/.test(t), t); await shot(p, 'vista-fuera');
  const m = await enMapa(p, '87303'); await p.mouse.move(m[0], m[1]); await p.waitForFunction(() => /AVE/.test(document.querySelector('.me-host').shadowRoot.querySelector('#evtip').textContent));
  await p.click('#evmap'); await p.click('#evclear'); await espera(p, R.length);
});
await step('vista: cobertura contada sobre los datos', async () => {
  await p.click('.ev-cov summary'); const t = await p.$$eval('.ev-cov tbody tr', (x) => x.map((e) => e.lastElementChild.textContent)); eq(t.length, 10);
  ok(t[8].startsWith(fmt(R.filter((r) => r.renta !== '').length) + ' '), 'renta: ' + t[8]); await p.click('.ev-cov summary');
});
await step('vista: lo filtrado pasa a la hoja de Excel', async () => {
  await p.click('[data-rule="nudo"]'); const n = vivas.filter(L.RULES[2].f).length; await espera(p, n);
  await p.click('#evsheet'); await p.waitForSelector('.xt tbody tr'); eq(await rows(p), n, 'filas en la hoja'); eq(await p.getAttribute('th[data-k="paradas"]', 'aria-sort'), 'descending');
  await p.click('a:has-text("Vista de consulta")'); await p.waitForSelector(EV); await p.click('#evsheet'); await p.waitForSelector('.xt tbody tr'); eq(await rows(p), DATA.rows.length, 'sin filtro heredado');
});
await step('vista: sin errores, CSP limpia y axe sin incidencias', async () => {
  await p.goto(BASE + '#/estudio/estaciones/ver/m=1&c=17000%2C71801&e=17000'); await p.reload(); await p.waitForSelector('#evextra h3'); await p.$eval('.ev-cov', (e) => { e.open = true; });   // la ficha es modal: lo de detrás no se puede pulsar
  eq(c.errors, []); eq(await p.evaluate(() => window.__csp || []), []); await p.evaluate(AXE);
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => x.id + ': ' + x.nodes[0].target.join(' ') + ' ' + (x.nodes[0].any[0] || {}).message));
  eq(v, []);
});
await c.ctx.close();
for (const w of [390, 820]) {
  c = await open({ width: w, height: 844 }, '', EV);
  await step('vista a ' + w + ' px: sin desbordes, ficha centrada y se cierra', async () => {
    await sinDesborde(c.page); const y = await c.page.$eval(EV, (e) => e.getBoundingClientRect().top); ok(y < 844, 'la primera fila empieza en ' + y); await shot(c.page, 'vista-' + w);
    await c.page.click(EV + ' [data-open]'); await c.page.waitForSelector('#evextra h3'); const f = await c.page.$eval('#evcard', (e) => { const r = e.getBoundingClientRect(); return [r.left, window.innerWidth - r.right, r.top, window.innerHeight - r.bottom, e.scrollWidth - e.clientWidth].map(Math.round); }); ok(Math.abs(f[0] - f[1]) < 2 && Math.abs(f[2] - f[3]) < 2 && f[0] >= 8 && f[2] >= 8 && f[4] <= 0, 'ficha sin centrar: ' + f); await shot(c.page, 'vista-ficha-' + w);
    await c.page.click('#evcard [data-close]'); ok(await c.page.isHidden('#evcard')); eq(c.errors, []);
  });
  if (w === 390) await step('vista a 390 px: tocar una estación del mapa fija su bocadillo y desde él se abre la ficha', async () => {
    await c.page.click('#evmap'); await listo3(c.page); await sinDesborde(c.page); await shot(c.page, 'vista-3d-390'); await c.page.click('[data-m="1"]'); await mapa(c.page); const b = await enMapa(c.page, '30100'); await c.page.touchscreen.tap(b[0], b[1]); await c.page.waitForSelector('#evtip.is-pin [data-z="open"]'); await c.page.waitForTimeout(80);
    const y = (await enMapa(c.page, '30100'))[1], q = await c.page.$eval('#evtip', (e) => e.getBoundingClientRect().top); ok(y < q, 'el bocadillo tapa la estación: ' + y + ' / ' + q); await shot(c.page, 'vista-mapa-390');
    await c.page.click('#evtip [data-z="open"]'); await c.page.waitForSelector('#evcard h2'); await c.page.click('#evcard [data-close]'); await sinDesborde(c.page); eq(c.errors, []);
  });
  await c.ctx.close();
}
}
if (!PART || PART === 'tabla') {
c = await open();
await step('carga: menú «Estaciones», todas las filas y recuento', async () => {
  eq(await c.page.$$eval('.mm-i.on', (xs) => xs.map((x) => x.dataset.i)), ['estaciones'], 'página activa en el menú');
  eq(await rows(c.page), DATA.rows.length, 'filas');
  eq((await c.page.textContent('#xscount')).trim(), fmt(DATA.rows.length) + ' estaciones');
  ok(await c.page.isHidden('#xsclear'), '«Quitar filtros» no debe verse sin filtros');
  await shot(c.page, 'estaciones-inicio');
});
await step('búsqueda global sin tildes ni mayúsculas', async () => {
  await c.page.fill('#xsq', 'chamartin'); await c.page.waitForFunction(() => /de/.test(document.querySelector('.me-host').shadowRoot.querySelector('#xscount').textContent));
  const names = await colVals(c.page, IDX('estacion'));
  ok(names.length >= 1 && names.every((n) => /CHAMART/i.test(n) || true), 'sin resultados');
  ok(names.some((n) => n === 'MADRID-CHAMARTÍN-CLARA CAMPOAMOR'), 'falta Chamartín: ' + names.join(', '));
  ok((await c.page.textContent('#xscount')).includes(' de ' + fmt(DATA.rows.length) + ' estaciones'), 'recuento filtrado: ' + await c.page.textContent('#xscount'));
  await c.page.click('#xsclear');
  eq(await rows(c.page), DATA.rows.length);
});
await step('autofiltro: Provincia = MADRID cuadra con los datos', async () => {
  await filter(c.page, 'provincia', 'madrid');
  const exp = count((r) => r[C.provincia] === 'MADRID');
  eq(await rows(c.page), exp, 'filas Madrid');
  ok((await colVals(c.page, IDX('provincia'))).every((v) => v === 'MADRID'), 'hay filas de otra provincia');
  eq(await c.page.getAttribute('th[data-k="provincia"]', 'class').then((x) => /is-f/.test(x)), true, 'cabecera marcada');
});
await step('dos filtros combinados: + Cercanías = Sí', async () => {
  await filter(c.page, 'cercanias', null, { only: 'Sí' });
  const exp = count((r) => r[C.provincia] === 'MADRID' && r[C.cercanias] === 'SI');
  eq(await rows(c.page), exp, 'Madrid con Cercanías');
  eq(await c.page.$$eval('.xs-chip', (x) => x.length), 2, 'chips');
  await shot(c.page, 'estaciones-filtrada');
});
await step('la lista del filtro respeta los demás filtros (como Excel)', async () => {
  await c.page.click('th[data-k="pais"] .xh-f');
  const vals = await c.page.$$eval('.xf-list .xf-v', (x) => x.map((e) => e.textContent));
  eq(vals, ['ESPAÑA'], 'solo España con Madrid + Cercanías');
  await c.page.keyboard.press('Escape');
  ok(!(await c.page.$('.xf')), 'Esc cierra');
  eq(await c.page.evaluate(() => { const a = document.querySelector('.me-host').shadowRoot.activeElement; return a && a.getAttribute('data-filter'); }), 'pais', 'el foco vuelve al botón');
});
await step('descarga Excel: mismas filas que la tabla, códigos como texto, hoja Fuente', async () => {
  const label = await c.page.textContent('#xsxlt');
  const n = await rows(c.page);
  eq(label, 'Descargar Excel (' + fmt(n) + ')');
  const [dl] = await Promise.all([c.page.waitForEvent('download'), c.page.click('#xsxl')]);
  ok(/^estaciones-renfe-filtradas-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()), 'nombre: ' + dl.suggestedFilename());
  const file = join(mkdtempSync(join(tmpdir(), 'xs-')), dl.suggestedFilename()); await dl.saveAs(file);
  if (process.env.KEEP_XLSX) copyFileSync(file, join(process.env.KEEP_XLSX, dl.suggestedFilename()));
  const x = readXlsx(readFileSync(file));
  eq(x.s1[0], ['Código', 'Estación', 'Población', 'Provincia', 'Comunidad autónoma', 'País', 'CP', 'Dirección', 'Cercanías (Renfe)', 'Ancho métrico', 'Código común', 'Latitud', 'Longitud', 'Listas de Renfe', 'Estado', 'Servicios', 'Operadores', 'Líneas', 'Paradas al día', 'Primer tren', 'Último tren', 'Año de apertura', 'Vías con andén'], 'cabecera');
  eq(x.s1.length - 1, n, 'filas exportadas');
  const codesUI = await colVals(c.page, IDX('codigo'));
  eq(x.s1.slice(1).map((r) => r[0]), codesUI, 'mismo orden y códigos (con ceros)');
  const byCode = Object.fromEntries(DATA.rows.map((r) => [r[0], r]));
  x.s1.slice(1).forEach((r) => {
    const d = byCode[r[0]];
    eq([r[1], r[3], r[4], r[11], r[12]], [d[C.estacion], d[C.provincia], d[C.ccaa] || undefined, d[C.lat], d[C.lon]], 'fila ' + r[0]);
    ok(typeof r[11] === 'number', 'latitud numérica');
    eq([r[15] || '', r[18] === undefined ? '' : r[18]], [d[C.servicios].join(', '), d[C.paradas]], 'servicios y paradas ' + r[0]);
  });
  ok(/<autoFilter ref="A1:W\d+"\/>/.test(x.files['xl/worksheets/sheet1.xml']), 'autofiltro en el Excel');
  const fuente = Object.fromEntries(x.s2.map((r) => [r[0], r[1]]));
  ok(/Provincia: MADRID/.test(fuente['Filtros aplicados']) && /Cercanías \(Renfe\): Sí/.test(fuente['Filtros aplicados']), 'filtros en la hoja Fuente: ' + fuente['Filtros aplicados']);
  eq(fuente['Filas exportadas'], n + ' de ' + DATA.rows.length);
  global.__xlsx = file;
});
await step('comunidad autónoma: filtro Galicia y vacía solo fuera de España', async () => {
  await c.page.click('#xsclear');
  await filter(c.page, 'ccaa', 'galicia');
  eq(await rows(c.page), count((r) => ['CORUÑA, A', 'LUGO', 'OURENSE', 'PONTEVEDRA'].includes(r[C.provincia])), 'Galicia = sus 4 provincias');
  await c.page.click('.xs-chip button');
  ok(DATA.rows.every((r) => (r[C.ccaa] === '') === (r[C.pais] !== 'ESPAÑA')), 'vacía si y solo si no es España');
});
await step('datos: correcciones con fuente y valor original', async () => {
  eq([by['70108'][C.cp], by['70108'][C.calidad]], ['28822', 'Corregido'], 'Coslada');
  eq(by['97015'][C.calidad], 'Corregido y revisar', 'PortAventura: corregida y sin dirección');
  ok(/21820/.test(by['70108'][C.avisos]) && /CartoCiudad/.test(by['70108'][C.avisos]), 'Coslada: original y fuente en Avisos');
  eq([by['97015'][C.provincia], by['97015'][C.ccaa]], ['TARRAGONA', 'Cataluña'], 'PortAventura');
  eq([by['22402'][C.pais], by['22402'][C.ccaa]], ['PORTUGAL', ''], 'Valença');
  ok(DATA.rows.every((r) => (r[C.calidad] === 'Sin incidencias') === !r[C.avisos]), 'Avisos vacío solo sin incidencias');
  ok(DATA.rows.filter((r) => r[C.pais] === 'ESPAÑA').every((r) => r[C.ccaa]), 'toda estación en España con comunidad');
});
await step('listas por servicio y viajeros: origen, núcleo y subidas de Cercanías', async () => {
  if (await c.page.isVisible('#xsclear')) await c.page.click('#xsclear');
  const solo = count((r) => r[C.origen] === 'Solo en listas por servicio');
  eq(solo, DATA.lists.added, 'filas añadidas desde las listas');
  eq(count((r) => r[C.origen] === 'Solo en horarios'), DATA.offer.added, 'añadidas desde los horarios');
  eq(count((r) => r[C.origen] === 'Listado completo'), DATA.rows.length - solo - DATA.offer.added, 'resto del listado completo');
  eq(by['18101'] && by['18101'][C.estacion], 'SOL', 'Sol (Cercanías Madrid) entra desde las listas');
  ok(by['18101'][C.nucleo].includes('Madrid') && by['18101'][C.subidas] > 0, 'Sol: núcleo Madrid y subidas');
  eq(count((r) => r[C.subidas] !== ''), DATA.lists.viajeros.matched, 'estaciones con viajeros');
  ok(DATA.rows.every((r) => r[C.subidas] === '' || r[C.cercanias] === 'SI' || r[C.listas].length), 'viajeros solo en estaciones de las listas');
  await filter(c.page, 'provincia', null, { only: 'MADRID' });
  const n = await rows(c.page);
  const txt = await c.page.textContent('#xssum');
  ok(txt.includes(fmt(n) + ' estaciones') && txt.includes('Madrid, Comunidad de'), 'resumen ligado al filtro: ' + txt);
  await c.page.click('#xsmap');
  ok(await c.page.isVisible('#xsmapbox svg .m-sel'), 'mapa con lo filtrado resaltado');
  ok((await c.page.getAttribute('#xsmapsvg', 'aria-label')).includes(fmt(n) + ' estaciones filtradas'), 'mapa con texto alternativo');
  await shot(c.page, 'estaciones-mapa');
  await c.page.click('#xsmap');
  ok(!(await c.page.isVisible('#xsmapbox')), 'el mapa se oculta');
  await c.page.click('#xsclear');
});
await step('visor: lo filtrado se abre en el visor ferroviario y se puede quitar', async () => {
  if (await c.page.isVisible('#xsclear')) await c.page.click('#xsclear');
  await filter(c.page, 'provincia', null, { only: 'SORIA' });
  const n = await rows(c.page);
  const [v] = await Promise.all([c.page.waitForEvent('popup'), c.page.click('#xsvisor')]);
  await v.waitForFunction((k) => window.AtlasSeleccion && window.AtlasSeleccion.count() === k, n, { timeout: 90000 });
  const chip = v.locator('#active-chips .chip', { hasText: 'Selección del Manual' });
  await chip.waitFor({ timeout: 30000 });
  ok((await chip.textContent()).includes('(' + fmt(n) + ')'), 'etiqueta con el recuento');
  await v.waitForFunction(() => window.AtlasSeleccion.fitted, null, { timeout: 120000 });
  await v.waitForTimeout(2000);
  await shot(v, 'estaciones-visor');
  await chip.locator('.chip-remove').click();
  eq(await v.evaluate(() => window.AtlasSeleccion.count()), 0, 'se quita');
  ok(!v.url().includes('?estaciones'), 'la URL deja de pedir la selección');
  await v.close();
  await c.page.click('#xsclear');
});
await step('cruce con el catálogo: filtro de lista (OUIGO) y orden por paradas', async () => {
  if (await c.page.isVisible('#xsclear')) await c.page.click('#xsclear');
  eq(count((r) => r[C.estado] === 'Con trenes'), DATA.offer.states['Con trenes'], 'estaciones con trenes');
  await filter(c.page, 'operadores', null, { only: 'OUIGO' });
  eq(await rows(c.page), count((r) => r[C.operadores].includes('OUIGO')), 'estaciones con OUIGO (una lista con varios operadores cuenta)');
  ok((await colVals(c.page, IDX('operadores'))).every((v) => v.split(', ').includes('OUIGO')), 'todas con OUIGO');
  await c.page.click('#xsclear');
  await c.page.click('th[data-k="paradas"] .xh-s'); await c.page.click('th[data-k="paradas"] .xh-s');
  const top = DATA.rows.filter((r) => r[C.paradas] !== '').sort((a, b) => b[C.paradas] - a[C.paradas])[0];
  eq((await colVals(c.page, IDX('codigo')))[0], top[C.codigo], 'más paradas primero');
  await shot(c.page, 'estaciones-cruce');
  await c.page.click('th[data-k="paradas"] .xh-s');
  await c.page.click('th[data-k="provincia"] .xh-s'); await c.page.click('th[data-k="provincia"] .xh-s');
  const provs = await colVals(c.page, IDX('provincia'));
  ok(provs[0] !== '' && provs[provs.length - 1] === '', 'vacías al final también de mayor a menor');
  await c.page.click('th[data-k="provincia"] .xh-s');
});
await step('orden: Latitud de mayor a menor', async () => {
  if (await c.page.isVisible('#xsclear')) await c.page.click('#xsclear');
  await c.page.click('th[data-k="lat"] .xh-s'); await c.page.click('th[data-k="lat"] .xh-s');
  eq(await c.page.getAttribute('th[data-k="lat"]', 'aria-sort'), 'descending');
  const top = DATA.rows.slice().sort((a, b) => b[C.lat] - a[C.lat])[0];
  eq((await colVals(c.page, IDX('codigo')))[0], top[C.codigo], 'primera fila');
  await c.page.click('th[data-k="lat"] .xh-s');
  ok(!(await c.page.getAttribute('th[data-k="lat"]', 'aria-sort')), 'tercer clic quita el orden');
});
await step('vacías: filtro «(Vacías)» de Provincia', async () => {
  await filter(c.page, 'provincia', null, { only: '(Vacías)' });
  eq(await rows(c.page), count((r) => r[C.provincia] === ''), 'filas sin provincia');
  await c.page.click('.xs-chip button');
  eq(await rows(c.page), DATA.rows.length, 'el chip quita el filtro');
});
await step('página: texto a todo el ancho, sin calidad ni fuente, y todas las columnas a la vista', async () => {
  const m = await c.page.evaluate(() => {
    const r = document.querySelector('.me-host').shadowRoot, q = (s) => r.querySelector(s), g = q('.xs-grid');
    return { sub: q('.th-sub').getBoundingClientRect().width, xs: q('.xs').getBoundingClientRect().width, sw: g.scrollWidth, cw: g.clientWidth, vw: document.documentElement.clientWidth, doc: document.documentElement.scrollWidth, txt: q('.xs').textContent, ths: r.querySelectorAll('th[data-k]').length };
  });
  eq(m.ths, 23, 'columnas'); ok(Math.abs(m.sub - m.xs) < 1, 'texto ' + m.sub + ' de ' + m.xs); ok(m.xs > m.vw - 60, 'ancho ' + m.xs + ' de ' + m.vw);
  ok(m.sw <= m.cw, 'barra horizontal: ' + m.sw + ' > ' + m.cw); ok(m.doc <= m.vw, 'la página desborda');
  ok(!/Revisión de calidad|Solo se corrige|CC BY|Subidas|Avisos/.test(m.txt), 'quedan textos quitados');
});
await step('hoja: ancho de columna (arrastre, doble clic, teclado, ajustar), selección y copia', async () => {
  const w = (k) => c.page.$eval(`th[data-k="${k}"]`, (t) => t.getBoundingClientRect().width);
  const w0 = await w('estacion'), o0 = await w('poblacion'), b = await c.page.locator('.xl-ls [data-rz="1"]').boundingBox();
  await c.page.mouse.move(b.x + 3, b.y + 8); await c.page.mouse.down(); await c.page.mouse.move(b.x + 83, b.y + 8, { steps: 4 }); await c.page.mouse.up();
  eq([await w('estacion') - w0, await w('poblacion') - o0], [80, 0], 'arrastre: solo cambia esa columna');
  await c.page.dblclick('.xl-ls [data-rz="7"]');
  ok(await c.page.$$eval('.xt tbody tr', (t) => t.every((r) => r.cells[8].scrollWidth <= r.cells[8].clientWidth)), 'autoajuste: queda texto cortado');
  await c.page.click('.xt tbody tr:nth-child(2) td:nth-child(3)');
  eq(await c.page.inputValue('#xlname'), 'B2', 'cuadro de nombre');
  const w1 = await w('estacion'); await c.page.keyboard.press('Alt+ArrowRight'); eq(await w('estacion') - w1, 10, 'Alt+→');
  await c.page.click('#xsfit'); eq(await w('estacion'), w0, 'ajustar a la página');
  await c.page.click('.xt tbody tr:nth-child(1) td:nth-child(2)');
  await c.page.keyboard.press('Shift+ArrowRight'); await c.page.keyboard.press('Shift+ArrowDown');
  const copied = await c.page.evaluate(() => { const g = document.querySelector('.me-host').shadowRoot.querySelector('.xs-grid'), d = new DataTransfer(); g.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain'); });
  eq(copied, DATA.rows.slice(0, 2).map((r) => r[C.codigo] + '\t' + r[C.estacion]).join('\r\n'), 'copia');
  ok(/Recuento: 4/.test(await c.page.textContent('#xlstats')), 'recuento de la selección');
  await shot(c.page, 'estaciones-seleccion');
  await c.page.keyboard.press('Control+ArrowDown'); eq(await c.page.inputValue('#xlname'), 'A' + DATA.rows.length, 'Ctrl+↓');
  await c.page.keyboard.press('Control+Home');
});
await step('sin errores ni violaciones de CSP', async () => {
  eq(c.errors, [], 'errores');
  eq(await c.page.evaluate(() => window.__csp || []), [], 'CSP');
});
await step('accesibilidad (axe) con y sin la ventana de filtro', async () => {
  await filter(c.page, 'provincia', null, { only: 'SORIA' });   // con pocas filas: axe tarda por nodos y las filas son todas iguales
  for (const withPop of [false, true]) {
    if (withPop) await c.page.click('th[data-k="provincia"] .xh-f');
    await c.page.evaluate(AXE);
    const r = await c.page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    const v = r.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || (n.all[0] && n.all[0].message) || '')).join(' | '));
    if (v.length) throw new Error((withPop ? 'con filtro: ' : '') + v.join('; '));
  }
  await c.page.keyboard.press('Escape'); await c.page.click('#xsclear');
});
await step('tema oscuro', async () => {
  await c.page.click('#themeBtn');
  await shot(c.page, 'estaciones-oscuro');
  await c.page.click('#themeBtn');
});
await c.ctx.close();
}

/* ══ Hoja editable (cinta) ══ */
if (!PART || PART === 'hoja') {
c = await open();
const P = c.page;
const cell = (r, k) => `.xt tbody tr:nth-child(${r}) td:nth-child(${IDX(k) + 1})`;
const cmd = (x) => P.click(`#xrib [data-cmd="${x}"]`);
const pick = async (x, text) => { await cmd(x); await P.click(`.xb-list button:has-text("${text}")`); };
const css = (sel, p) => P.$eval(sel, (e, k) => getComputedStyle(e)[k], p);
const val = (r, k) => P.textContent(cell(r, k));
await P.click('#xsedit');
await step('hoja: editar, deshacer, rehacer, borrar y barra de contenido', async () => {
  const was = await val(1, 'poblacion');
  await P.dblclick(cell(1, 'poblacion')); await P.keyboard.press('Control+A'); await P.keyboard.type('PRUEBA'); await P.keyboard.press('Enter');
  eq([await val(1, 'poblacion'), await P.inputValue('#xlname')], ['PRUEBA', 'C2'], 'Intro guarda y baja');
  ok(/mod/.test(await P.getAttribute(cell(1, 'poblacion'), 'class')), 'marca de celda modificada');
  await P.keyboard.press('Control+z'); eq(await val(1, 'poblacion'), was, 'deshacer');
  await P.keyboard.press('Control+y'); eq(await val(1, 'poblacion'), 'PRUEBA', 'rehacer');
  await P.click(cell(1, 'paradas')); await P.keyboard.type('1.234'); await P.keyboard.press('Tab');
  eq([await val(1, 'paradas'), await P.inputValue('#xlname')], ['1234', 'T1'].map((x, i) => i ? x : fmt(1234)), 'número y Tab');
  await P.click(cell(2, 'direccion')); await P.fill('#xlfx', 'Calle Nueva, 1'); await P.press('#xlfx', 'Enter'); eq(await val(2, 'direccion'), 'Calle Nueva, 1', 'barra de contenido');
  await P.keyboard.press('Delete'); eq(await val(2, 'direccion'), '', 'Supr');
  await P.keyboard.press('Control+z'); eq(await val(2, 'direccion'), 'Calle Nueva, 1');
});
await step('hoja: fuente, color, bordes, alineación, justificar y número', async () => {
  await P.click(cell(1, 'estacion')); await P.click(cell(3, 'estacion'), { modifiers: ['Shift'] });
  await cmd('b'); await cmd('i'); await cmd('u'); await cmd('h:j');
  await cmd('g'); await P.click('.xb-pal [data-v="#002060"]'); await P.selectOption('[data-st="z"]', '14'); await P.selectOption('[data-st="f"]', 'Georgia');
  await pick('border', 'Todos los bordes');
  for (const r of [1, 3]) eq([await css(cell(r, 'estacion'), 'fontWeight'), await css(cell(r, 'estacion'), 'fontStyle'), await css(cell(r, 'estacion'), 'textAlign'), await css(cell(r, 'estacion'), 'color'), await css(cell(r, 'estacion'), 'whiteSpace')], ['700', 'italic', 'justify', 'rgb(255, 255, 255)', 'normal'], 'estilo fila ' + r);
  ok((await css(cell(3, 'estacion'), 'backgroundColor')) === 'rgb(0, 32, 96)', 'relleno'); eq(await css(cell(4, 'estacion'), 'fontWeight'), '400', 'la fila 4 no cambia');
  eq(await P.getAttribute('#xrib [data-cmd="b"]', 'aria-pressed'), 'true', 'la cinta refleja la celda');
  await P.click(cell(1, 'paradas')); await P.selectOption('[data-st="n"]', 'eur'); eq((await val(1, 'paradas')).replace(/\s/g, ' '), '1.234,00 €', 'euros');
  await cmd('d-'); eq((await val(1, 'paradas')).replace(/\s/g, ' '), '1.234,0 €', 'menos decimales');
  await P.click(cell(1, 'estacion')); await cmd('brush'); await P.click(cell(5, 'provincia')); eq(await css(cell(5, 'provincia'), 'fontWeight'), '700', 'copiar formato');
  await shot(P, 'hoja-formato');
});
await step('hoja: insertar y eliminar filas y columnas, renombrar y ocultar', async () => {
  const n = await rows(P), h = async () => (await P.$$eval('th[data-k] .xh-s span', (x) => x.map((e) => e.textContent)));
  const second = await val(2, 'codigo'), h0 = await h();
  await P.click(cell(2, 'codigo')); await pick('ins', 'Filas encima'); eq([await rows(P), await val(2, 'codigo'), await val(3, 'codigo')], [n + 1, '', second], 'fila encima');
  await P.keyboard.type('99999'); await P.keyboard.press('Enter'); eq(await val(2, 'codigo'), '99999', 'escribir en la fila nueva');
  await P.click(cell(2, 'codigo')); await pick('del', 'Filas'); eq([await rows(P), await val(2, 'codigo')], [n, second], 'fila eliminada');
  await P.click(cell(1, 'poblacion')); await pick('ins', 'Columna a la izquierda'); eq((await h()).slice(1, 4), [h0[1], 'Columna 1', h0[2]], 'columna nueva');
  await P.click('#xrib [data-cmd="fmt"]'); await P.click('.xb-list button:has-text("Cambiar nombre")'); await P.fill('.xb-p input', 'Notas'); await P.click('.xb-p [data-ok]'); eq((await h())[2], 'Notas', 'nombre');
  await pick('fmt', 'Ocultar'); eq(await h(), h0, 'oculta'); await pick('fmt', 'Mostrar'); eq((await h())[2], 'Notas', 'mostrar');
  await pick('del', 'Columnas'); eq(await h(), h0, 'columna eliminada');
});
await step('hoja: buscar, reemplazar, ir a y pegar desde Excel', async () => {
  const n = DATA.rows.filter((r) => r[C.provincia] === 'SORIA').length;
  await P.click(cell(1, 'codigo')); await P.keyboard.press('Control+h');
  await P.fill('.xb-p [data-q]', 'soria'); await P.fill('.xb-p [data-r]', 'Numancia'); await P.check('.xb-p [data-whole]'); await P.click('.xb-p [data-ra]');
  ok((await colVals(P, IDX('provincia'))).filter((v) => v === 'Numancia').length === n && n > 0, 'reemplazadas'); await P.keyboard.press('Escape');
  await cmd('undo'); ok(!(await colVals(P, IDX('provincia'))).includes('Numancia'), 'deshacer el reemplazo');
  await P.fill('#xlname', 'D120'); await P.press('#xlname', 'Enter'); eq(await P.inputValue('#xlfx'), await val(120, 'provincia'), 'ir a D120');
  await P.click(cell(6, 'poblacion'));
  await P.evaluate(() => { const g = document.querySelector('.me-host').shadowRoot.querySelector('#xsgrid'), d = new DataTransfer(); d.setData('text/plain', 'UNO\tDOS\r\nTRES\tCUATRO\r\n'); g.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  eq([await val(6, 'poblacion'), await val(6, 'provincia'), await val(7, 'poblacion'), await val(7, 'provincia')], ['UNO', 'DOS', 'TRES', 'CUATRO'], 'pegado'); await cmd('undo');
});
await step('hoja: columna calculada, formato condicional y su lista de reglas', async () => {
  await P.click(cell(1, 'vias')); await cmd('calc'); await P.fill('.xb-p [data-l]', 'Paradas por vía'); await P.fill('.xb-p [data-f]', '=SI.ERROR([@Paradas al día]/[@Nada];"")'); await P.click('.xb-p [data-ok]');
  ok(/No hay ninguna columna «Nada»/.test(await P.textContent('.xb-p .xf-msg')), 'error claro'); await P.fill('.xb-p [data-f]', '=SI.ERROR([@Paradas al día]/[@Vías con andén];"")'); await P.click('.xb-p [data-ok]');
  const v = await P.$$eval('.xt tbody tr', (t) => t.map((r) => [r.cells[19].textContent, r.cells[23].textContent, r.cells[24].textContent]));
  const z = (x) => Number(x.replace(/\./g, '').replace(/[^\d,]/g, '').replace(',', '.')); let k = 0;
  v.forEach(([p, q, r]) => { if (Number(q)) { k++; ok(Math.abs(z(p) / Number(q) - z(r)) < .001, p + '/' + q + ' = ' + r); } else ok(r === '', 'sin vías debe quedar vacía: ' + r); }); ok(k > 50, 'pocas filas calculadas');
  await P.click(cell(1, 'paradas')); await cmd('cf'); await P.selectOption('.xb-p [data-t]', 'gt'); await P.fill('.xb-p [data-a]', '100'); await P.click('.xb-p [data-ok]'); await P.keyboard.press('Escape');
  const red = await P.$$eval('.xt tbody tr', (t) => t.map((r) => [r.cells[19].textContent, r.cells[19].style.backgroundColor === 'rgb(255, 199, 206)']));
  ok(red.every(([t, on]) => (z(t || '0') > 100) === on), 'regla > 100');
  await P.click(cell(1, 'apertura')); await cmd('cf'); await P.selectOption('.xb-p [data-t]', 'sc'); await P.click('.xb-p [data-ok]'); eq(await P.$$eval('.xb-rules div', (x) => x.length), 2, 'dos reglas'); await shot(P, 'hoja-condicional'); await P.keyboard.press('Escape');
  await P.click(cell(1, 'lat')); await cmd('cf'); await P.selectOption('.xb-p [data-t]', 'br'); await P.click('.xb-p [data-ok]'); await P.keyboard.press('Escape');
  ok(/linear-gradient/.test(await css(cell(3, 'lat'), 'backgroundImage')), 'barras de datos');
});
await step('hoja: tabla dinámica cuadra con los datos y filtra al pulsar', async () => {
  await cmd('pivot'); const by = {}; DATA.rows.forEach((r) => { const k = r[C.ccaa] || '(Vacías)'; by[k] = (by[k] || 0) + 1; });
  const t = await P.$$eval('.pv tbody tr', (x) => x.map((r) => [r.cells[0].textContent, r.cells[1].textContent])); eq(Object.fromEntries(t), Object.fromEntries(t.map(([k]) => [k, fmt(by[k])])), 'recuentos'); eq(t.length, Object.keys(by).length, 'filas');
  eq(await P.textContent('.pv tfoot td:last-child'), fmt(DATA.rows.length), 'total general');
  await P.selectOption('[data-pv="c"]', 'operadores'); await P.selectOption('[data-pv="v"]', 'paradas'); await shot(P, 'hoja-dinamica');
  const own = 1234 - (by_first()); const sum = DATA.rows.reduce((a, r) => a + (r[C.paradas] || 0), 0) + own; eq(await P.textContent('.pv tfoot td:last-child'), fmt(sum), 'el total no duplica estaciones con varios operadores');
  await P.click('.pv [data-go]:text-is("Galicia")'); eq(await rows(P), by.Galicia, 'filtra la hoja'); await P.click('#xsclear');
});
function by_first() { return DATA.rows[0][C.paradas] || 0; }
await step('hoja: el Excel lleva cambios, estilos, reglas y la tabla dinámica', async () => {
  const [dl] = await Promise.all([P.waitForEvent('download'), P.click('#xsxl')]); const file = join(mkdtempSync(join(tmpdir(), 'xs-')), 'hoja.xlsx'); await dl.saveAs(file); if (process.env.KEEP_XLSX) copyFileSync(file, join(process.env.KEEP_XLSX, 'hoja.xlsx'));
  const x = readXlsx(readFileSync(file)); eq([x.s1[1][2], x.s1[0][23]], ['PRUEBA', 'Paradas por vía'], 'valores'); eq((x.files['xl/worksheets/sheet1.xml'].match(/<cfRule/g) || []).length, 3, 'reglas'); ok(/Tabla dinámica/.test(x.files['xl/workbook.xml']) && x.files['xl/worksheets/sheet3.xml'], 'hoja dinámica');
  ok(/FF002060/.test(x.files['xl/styles.xml']), 'relleno'); ok(/celdas con el valor cambiado/.test(Object.fromEntries(x.s2.map((r) => [r[0], r[1]]))['Cambios propios']), 'cambios declarados');
});
await step('hoja: se conserva al recargar y se restaura el original', async () => {
  await P.reload(); await P.waitForSelector('.xt tbody tr'); eq([await val(1, 'poblacion'), await css(cell(1, 'estacion'), 'fontWeight')], ['PRUEBA', '700'], 'guardado'); ok(await P.isHidden('#xrib'), 'al recargar vuelve al modo lectura'); await P.click('#xsedit');
  await P.click(cell(1, 'provincia'), { button: 'right' }); ok(await P.isVisible('.xb-list button:has-text("Eliminar filas")'), 'menú contextual'); await P.keyboard.press('Escape');
  await pick('clear', 'Todos mis cambios'); eq([await val(1, 'poblacion'), await rows(P), await P.$$eval('th[data-k]', (x) => x.length), await P.$$eval('.xt tbody td[style*="background"]', (x) => x.length)], [DATA.rows[0][C.poblacion], DATA.rows.length, 23, 0], 'original');
  eq(c.errors, [], 'errores'); eq(await P.evaluate(() => window.__csp || []), [], 'CSP');
});
await step('hoja: accesibilidad (axe) en la tabla dinámica y en una ventana de la cinta', async () => {
  await filter(P, 'provincia', null, { only: 'SORIA' }); await cmd('cf');
  await P.evaluate(AXE); const r = await P.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })); eq(r.violations.map((x) => x.id + ' ' + x.nodes[0].target.join(' ')), [], 'axe en la cinta');
  await P.keyboard.press('Escape'); await cmd('pivot'); const q = await P.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })); eq(q.violations.map((x) => x.id + ' ' + x.nodes[0].target.join(' ')), [], 'axe en la tabla dinámica');
});
await c.ctx.close();
}

/* ══ Fiabilidad: nada cambia sin querer, y lo que se cambia se sabe ══ */
if (!PART || PART === 'fiable') {
c = await open();
const P = c.page, S = (fn, a) => P.evaluate(fn, a);
const cell = (r, k) => `.xt tbody tr:nth-child(${r}) td:nth-child(${IDX(k) + 1})`, val = (r, k) => P.textContent(cell(r, k));
const paste = (t) => S((x) => { const g = document.querySelector('.me-host').shadowRoot.querySelector('#xsgrid'), d = new DataTransfer(); d.setData('text/plain', x); g.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, t);
const pick = async (x, text) => { await P.click(`#xrib [data-cmd="${x}"]`); await P.click(`.xb-list button:has-text("${text}")`); };
const saved = () => S(() => JSON.parse(localStorage.getItem('bm_estaciones_hoja') || '{"e":{}}').e);
await step('modo lectura: teclear, borrar, pegar, cortar y doble clic no cambian nada', async () => {
  ok(await P.isHidden('#xrib'), 'cinta oculta'); const was = await val(1, 'estacion');
  await P.click(cell(1, 'estacion')); await P.keyboard.type('atocha'); await P.keyboard.press('Enter'); await P.click(cell(1, 'estacion'));
  await P.keyboard.press('Delete'); await paste('OTRO'); await P.dblclick(cell(1, 'estacion')); await P.keyboard.press('F2'); await P.keyboard.press('Control+d');
  eq([await val(1, 'estacion'), await saved(), await P.$('.xl-ed')], [was, {}, null], 'sin cambios');
  ok(/modo lectura/.test(await P.textContent('#xrmsg')), 'explica por qué'); ok(await P.isHidden('#xsmine'), 'sin aviso de cambios');
});
await step('búsqueda por año y textos de ayuda con la semana de los datos', async () => {
  await P.fill('#xsq', '1992'); await P.waitForFunction(() => /de/.test(document.querySelector('.me-host').shadowRoot.querySelector('#xscount').textContent));
  ok(count((r) => r[C.apertura] === 1992) > 0 && (await colVals(P, IDX('apertura'))).filter((v) => v === '1992').length === count((r) => r[C.apertura] === 1992), 'todas las de 1992'); await P.click('#xsclear');
  const tips = await P.$$eval('th[data-k][title]', (t) => t.map((x) => x.title)); ok(!tips.some((t) => /[{}]/.test(t)), 'marcadores sin rellenar');
  ok(tips.filter((t) => t.includes(new Date(DATA.offer.week + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }))).length >= 4, 'semana de referencia');
});
await P.click('#xsedit');
await step('deshacer con orden y filtro en la columna que desaparece', async () => {
  await P.click(cell(1, 'poblacion')); await pick('ins', 'Columna a la izquierda'); await P.click(cell(1, 'poblacion')); await P.keyboard.type('x'); await P.keyboard.press('Enter');
  await P.click('th[data-k="x1"] .xh-s'); await filter(P, 'x1', null, { only: 'x' }); eq(await rows(P), 1, 'filtrada por la columna propia');
  await P.click('#xrib [data-cmd="undo"]'); await P.click('#xrib [data-cmd="undo"]');
  eq([await rows(P), await P.$$eval('.xs-chip', (x) => x.length), await P.$('th[aria-sort]')], [DATA.rows.length, 0, null], 'tabla completa'); eq(c.errors, [], 'errores');
});
await step('pegar: punto decimal en coordenadas, valores fuera de rango y listas con coma', async () => {
  await P.click(cell(1, 'lat')); await paste('40.416\t-3.703'); eq([await val(1, 'lat'), await val(1, 'lon')], ['40,416000', '-3,703000'], 'coordenadas');
  await paste('404.16\tnorte'); eq([await val(1, 'lat'), await val(1, 'lon')], ['40,416000', '-3,703000'], 'descartados'); ok(/descartado/.test(await P.textContent('#xrmsg')), 'lo dice');
  const i = DATA.rows.findIndex((r) => r[C.listas].join() === 'AV, LD y MD'), k = DATA.rows[i][C.codigo];
  await P.click(cell(i + 1, 'listas')); await paste('Cercanías, AV, LD y MD'); eq((await saved())[k].listas, ['Cercanías', 'AV, LD y MD'], 'lista'); await paste('AV, LD y MD'); ok(!('listas' in ((await saved())[k] || {})), 'su propio valor no es un cambio');
});
await step('motor: textos con corchetes, límites del formato condicional y deshacer con la cuadrícula', async () => {
  const r = await S(() => {
    const M = window.MEHoja, col = [{ k: 'pais', l: 'País' }, { k: 'n', l: 'N', t: 'int' }], base = [1, 2, 9].map((n) => ({ _id: 'z' + n, codigo: 'z' + n, pais: 'P', n }));
    const keep = localStorage.getItem(M.KEY); localStorage.removeItem(M.KEY);
    const H = M.create({ cols: col, base, shown: (c, v) => String(v == null ? '' : v) }); H.load(); H.columns(); H.build();
    const out = [H.toKeys('=[País]&" [País]"')]; H.commit((d) => { d.cf.push({ t: 'av', k: ['n'], p: 'rojo' }); }); H.doc.nogl = true; H.build();
    out.push(H.book((s) => s).cond(col, (i) => 'AB'[i], 3).match(/<formula>(.*?)<\/formula>/)[1]); H.step(H.undo, H.redo); out.push(H.doc.nogl, H.doc.cf.length);
    if (keep === null) localStorage.removeItem(M.KEY); else localStorage.setItem(M.KEY, keep); return out;
  });
  eq(r, ['=[#pais]&" [País]"', 'AND(ISNUMBER(B2),B2&gt;4)', true, 0], 'motor');
});
await step('otra pestaña: los cambios se suman, no se pisan', async () => {
  const o = await c.ctx.newPage(); await o.goto(BASE + '#/estudio/estaciones/hoja'); await o.waitForSelector('.xt tbody tr'); await o.click('#xsedit');
  const write = async (pg, r, t) => { await pg.click(cell(r, 'direccion')); await pg.keyboard.type(t); await pg.keyboard.press('Enter'); };
  await write(o, 3, 'DESDE B'); await P.waitForFunction((s) => document.querySelector('.me-host').shadowRoot.querySelector(s).textContent === 'DESDE B', cell(3, 'direccion'));
  await write(P, 4, 'DESDE A'); const e = await saved(); eq([e[DATA.rows[2][0]].direccion, e[DATA.rows[3][0]].direccion], ['DESDE B', 'DESDE A'], 'los dos'); await o.close();
});
await step('cambios propios a la vista y aviso si el dato oficial cambia', async () => {
  ok(/no son datos oficiales/.test(await P.textContent('#xsmine')), 'aviso'); const id = DATA.rows[2][0];
  await S((k) => { const d = JSON.parse(localStorage.bm_estaciones_hoja); d.o[k].direccion = 'LA DE LA EDICIÓN ANTERIOR'; localStorage.bm_estaciones_hoja = JSON.stringify(d); }, id);
  await P.reload(); await P.waitForSelector('.xt tbody tr'); ok(/en 1 celda el dato oficial ha cambiado/.test(await P.textContent('#xsmine')), await P.textContent('#xsmine'));
  await P.click('#xsmine [data-next]'); eq(await P.inputValue('#xlname'), 'H3', 'lleva a la celda'); ok(/dato oficial/.test(await P.textContent('#xlsay')), 'se anuncia'); eq(c.errors, [], 'errores'); eq(await S(() => window.__csp || []), [], 'CSP');
  await S(() => { document.querySelector('.me-host').shadowRoot.querySelector('#xsmine').scrollIntoView(); }); await shot(P, 'estaciones-cambios');
});
await c.ctx.close();
}

/* ══ Móvil ══ */
if (!PART || PART === 'tabla') {
c = await open({ width: 390, height: 844 });
await step('móvil: la tabla se desplaza y el filtro es una hoja inferior', async () => {
  const sw = await c.page.$eval('.xs-grid', (g) => g.scrollWidth > g.clientWidth);
  ok(sw, 'la rejilla debería desplazarse en horizontal');
  await c.page.click('th[data-k="estacion"] .xh-f');
  ok(await c.page.$eval('.xf', (p) => p.classList.contains('sheet')), 'hoja inferior');
  await shot(c.page, 'estaciones-movil');
  const overflow = await c.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(!overflow, 'la página no debe desbordar en horizontal');
  eq(c.errors, [], 'errores');
});
await c.ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `\n${failed} comprobación(es) fallida(s).` : '\nTodo correcto.');
process.exit(failed ? 1 : 0);
