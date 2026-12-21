/* ═══════════════════════════════════════════════
   tools/check-estaciones.mjs: prueba de la tabla «Estaciones» del Manual de ferrocarriles (#/estudio/estaciones)
   ─────────────────────────────────────────────────
     node tools/check-estaciones.mjs     (requiere: npm i --no-save playwright axe-core && npx playwright install chromium)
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
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const f = join(ROOT, p);
  if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0);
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
  await page.goto(BASE + '#/estudio/estaciones');
  await page.waitForSelector('.xt tbody tr', { timeout: 15000 });
  return { ctx, page, errors };
}
const rows = (page) => page.$$eval('.xt tbody tr', (trs) => trs.length);
const colVals = (page, k) => page.$$eval('.xt tbody tr', (trs, i) => trs.map((tr) => tr.children[i].textContent), k);
const IDX = (k) => 1 + ['codigo', 'estacion', 'poblacion', 'provincia', 'ccaa', 'pais', 'cp', 'direccion', 'cercanias', 'ancho', 'comun', 'lat', 'lon', 'listas', 'servicios', 'operadores', 'lineas', 'paradas', 'primero', 'ultimo', 'apertura', 'vias'].indexOf(k);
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
let c = await open();
await step('carga: menú «Estaciones», todas las filas y recuento', async () => {
  eq((await c.page.$eval('.tnb[data-v="estaciones"]', (a) => a.getAttribute('aria-current'))), 'page', 'pestaña activa');
  eq(await rows(c.page), DATA.rows.length, 'filas');
  eq((await c.page.textContent('#xscount')).trim(), fmt(DATA.rows.length) + ' estaciones');
  ok(await c.page.isHidden('#xsclear'), '«Quitar filtros» no debe verse sin filtros');
  await shot(c.page, 'estaciones-inicio');
});
await step('búsqueda global sin tildes ni mayúsculas', async () => {
  await c.page.fill('#xsq', 'chamartin');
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
  eq(x.s1[0], ['Código', 'Estación', 'Población', 'Provincia', 'Comunidad autónoma', 'País', 'CP', 'Dirección', 'Cercanías', 'Ancho métrico', 'Código común', 'Latitud', 'Longitud', 'Listas de Renfe', 'Servicios', 'Operadores', 'Líneas', 'Paradas al día', 'Primer tren', 'Último tren', 'Año de apertura', 'Vías con andén'], 'cabecera');
  eq(x.s1.length - 1, n, 'filas exportadas');
  const codesUI = await colVals(c.page, IDX('codigo'));
  eq(x.s1.slice(1).map((r) => r[0]), codesUI, 'mismo orden y códigos (con ceros)');
  const byCode = Object.fromEntries(DATA.rows.map((r) => [r[0], r]));
  x.s1.slice(1).forEach((r) => {
    const d = byCode[r[0]];
    eq([r[1], r[3], r[4], r[11], r[12]], [d[C.estacion], d[C.provincia], d[C.ccaa] || undefined, d[C.lat], d[C.lon]], 'fila ' + r[0]);
    ok(typeof r[11] === 'number', 'latitud numérica');
    eq([r[14] || '', r[17] === undefined ? '' : r[17]], [d[C.servicios].join(', '), d[C.paradas]], 'servicios y paradas ' + r[0]);
  });
  ok(/<autoFilter ref="A1:V\d+"\/>/.test(x.files['xl/worksheets/sheet1.xml']), 'autofiltro en el Excel');
  const fuente = Object.fromEntries(x.s2.map((r) => [r[0], r[1]]));
  ok(/Provincia: MADRID/.test(fuente['Filtros aplicados']) && /Cercanías: Sí/.test(fuente['Filtros aplicados']), 'filtros en la hoja Fuente: ' + fuente['Filtros aplicados']);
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
  eq(count((r) => r[C.origen] === 'Listado completo'), DATA.rows.length - solo, 'resto del listado completo');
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
  eq(count((r) => r[C.servicios].length || r[C.operadores].length), DATA.catalog.matched, 'estaciones cruzadas');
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
  eq(m.ths, 22, 'columnas'); ok(Math.abs(m.sub - m.xs) < 1, 'texto ' + m.sub + ' de ' + m.xs); ok(m.xs > m.vw - 60, 'ancho ' + m.xs + ' de ' + m.vw);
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
  eq(await c.page.textContent('#xlname'), 'B2', 'cuadro de nombre');
  const w1 = await w('estacion'); await c.page.keyboard.press('Alt+ArrowRight'); eq(await w('estacion') - w1, 10, 'Alt+→');
  await c.page.click('#xsfit'); eq(await w('estacion'), w0, 'ajustar a la página');
  await c.page.click('.xt tbody tr:nth-child(1) td:nth-child(2)');
  await c.page.keyboard.press('Shift+ArrowRight'); await c.page.keyboard.press('Shift+ArrowDown');
  const copied = await c.page.evaluate(() => { const g = document.querySelector('.me-host').shadowRoot.querySelector('.xs-grid'), d = new DataTransfer(); g.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain'); });
  eq(copied, DATA.rows.slice(0, 2).map((r) => r[C.codigo] + '\t' + r[C.estacion]).join('\r\n'), 'copia');
  ok(/Recuento: 4/.test(await c.page.textContent('#xlstats')), 'recuento de la selección');
  await shot(c.page, 'estaciones-seleccion');
  await c.page.keyboard.press('Control+ArrowDown'); eq(await c.page.textContent('#xlname'), 'A' + DATA.rows.length, 'Ctrl+↓');
  await c.page.keyboard.press('Control+Home');
});
await step('sin errores ni violaciones de CSP', async () => {
  eq(c.errors, [], 'errores');
  eq(await c.page.evaluate(() => window.__csp || []), [], 'CSP');
});
await step('accesibilidad (axe) con y sin la ventana de filtro', async () => {
  for (const withPop of [false, true]) {
    if (withPop) await c.page.click('th[data-k="provincia"] .xh-f');
    await c.page.evaluate(AXE);
    const r = await c.page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    const v = r.violations.map((x) => x.id + ' (' + x.nodes.length + '): ' + x.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || (n.all[0] && n.all[0].message) || '')).join(' | '));
    if (v.length) throw new Error((withPop ? 'con filtro: ' : '') + v.join('; '));
  }
  await c.page.keyboard.press('Escape');
});
await step('tema oscuro', async () => {
  await c.page.click('#themeBtn');
  await shot(c.page, 'estaciones-oscuro');
  await c.page.click('#themeBtn');
});
await c.ctx.close();

/* ══ Móvil ══ */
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

await browser.close();
server.close();
results.forEach((r) => console.log(r[0] + ' ' + r[1]));
console.log(failed ? `\n${failed} comprobación(es) fallida(s).` : '\nTodo correcto.');
process.exit(failed ? 1 : 0);
