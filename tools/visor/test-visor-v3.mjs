#!/usr/bin/env node
/* Pruebas de integración T01–T16 de la especificación v3 en Chromium (Playwright), con peticiones externas bloqueadas.
   Sirve antes el repositorio:  python -m http.server 8765 --bind 127.0.0.1   (desde la raíz)
       node tools/visor/test-visor-v3.mjs [--base http://127.0.0.1:8765/visor-ferroviario/] [--only T05] [--out <carpeta de evidencias>]
   Cada prueba devuelve Ejecutado conforme o Ejecutado con fallo, con sus datos; nada bloqueado cuenta como aprobado. */
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire(path.resolve(fileURLToPath(import.meta.url), '../../../../portfolio-web/package.json'))('playwright'); }
const {chromium} = pw;
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = opt('--base', 'http://127.0.0.1:8765/visor-ferroviario/'), ONLY = opt('--only', null);
const OUT = opt('--out', path.resolve(fileURLToPath(import.meta.url), '../evidencia-v3')); fs.mkdirSync(OUT, {recursive: true});
const h = o => '#' + encodeURIComponent(JSON.stringify(o));
const results = [];
const CHANNEL=opt('--channel',process.env.VISOR_BROWSER_CHANNEL);
const browser = await chromium.launch(CHANNEL?{channel:CHANNEL}:{});
const browserVersion=browser.version();
async function open(hash = '', {viewport = {width: 1440, height: 1000}, block, mobile} = {}) {
  const ctx = await browser.newContext({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {}), acceptDownloads: true, bypassCSP: Boolean(globalThis.__axe)});
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|ERR_NAME|net::|Failed to load resource|Failed to fetch/.test(m.text())) page.errors.push(m.text()); });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  if (block) await block(page);
  await page.goto(BASE + hash);
  await page.waitForFunction(() => document.querySelector('#map')?.dataset.readyMs, null, {timeout: 120000});
  await idle(page);
  return {page, ctx};
}
const idle = page => page.evaluate(() => new Promise(r => { const done = () => setTimeout(r, 400); AtlasVisor.map.once('idle', done); AtlasVisor.map.triggerRepaint(); setTimeout(r, 25000); }));
const R = page => page.evaluate(() => AtlasCapas.result());
const setState = (page, fn) => page.evaluate(fn);
async function run(id, title, fn) {
  if (ONLY && !ONLY.split(',').includes(id)) return;
  const t0 = Date.now();
  try { const data = await fn(); results.push({id, title, estado: data?.fallo ? 'Ejecutado con fallo' : 'Ejecutado conforme', data, ms: Date.now() - t0}); }
  catch (e) {
    const diagnostics=[];
    for(const ctx of browser.contexts())for(const page of ctx.pages())diagnostics.push({errors:page.errors?.slice(-8)||[],loading:await page.locator('#loading').textContent({timeout:2000}).catch(()=>null)});
    results.push({id, title, estado: 'Ejecutado con fallo', error: e.message.slice(0, 500), diagnostics, ms: Date.now() - t0});
  }
  finally {await Promise.allSettled(browser.contexts().map(ctx=>ctx.close()));}
  console.log(id, results.at(-1).estado, results.at(-1).error || '');
  if(results.at(-1).diagnostics)console.log(JSON.stringify(results.at(-1).diagnostics));
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const shot = (page, name) => page.screenshot({path: path.join(OUT, name + '.png')});
// Evaluador de la expresión de MapLibre (all/in/coalesce/get/literal/==) para comparar mapa y selector.
const EVAL = `(e,p)=>{const ev=x=>{if(!Array.isArray(x))return x;const [op,...a]=x;switch(op){case 'all':return a.every(ev);case 'any':return a.some(ev);case 'in':{const h=ev(a[1]);return h==null?false:h.includes(ev(a[0]));}case 'coalesce':for(const y of a){const v=ev(y);if(v!==undefined&&v!==null)return v;}return null;case 'get':return p[a[0]];case 'literal':return a[0];case '==':return ev(a[0])===ev(a[1]);default:throw new Error(op);}};return ev(e);}`;

await run('T01', 'Navegación y persistencia', async () => {
  const {page, ctx} = await open();
  await page.click('#rail button[data-cat="tren"]');
  await page.click('#tren-panel input[data-capa="tren"]');
  await page.click('#tren-panel fieldset[data-group="tren:familia"] button:has-text("Ninguna")');
  await page.check('#tren-panel fieldset[data-group="tren:familia"] input[value="alta"]');
  await page.check('#tren-panel fieldset[data-group="tren:familia"] input[value="regional"]');
  await page.evaluate(() => document.querySelectorAll('#tren-panel details').forEach(d => d.open = true));
  await page.click('#tren-panel fieldset[data-group="tren:marca"] button:has-text("Ninguna")');
  await page.check('#tren-panel fieldset[data-group="tren:marca"] input[value="ave"]');
  await page.click('#rail button[data-cat="vias"]');
  await page.click('#vias-panel fieldset[data-group="vias:ancho"] button:has-text("Ninguna")');
  await page.check('#vias-panel fieldset[data-group="vias:ancho"] input[value="1000"]');
  const before = JSON.stringify((await R(page)).state);
  const order = await page.$$eval('#rail button[data-cat]', b => b.map(x => x.dataset.cat));
  assert(order.join('>') === 'activas>tren>vias>estaciones>infraestructuras>demografia>territorio>relieve>exportar', 'orden ' + order);
  const titles = [];
  for (const cat of order) { await page.click(`#rail button[data-cat="${cat}"]`); titles.push(await page.textContent('#tools-title')); if (cat !== 'activas' && cat !== order.at(-1)) continue; }
  await page.click('#rail button[data-cat="activas"]');
  assert(JSON.stringify((await R(page)).state) === before, 'el estado cambió al recorrer secciones');
  const act = await page.$$eval('#active-list .active-canon', l => l.map(x => x.textContent));
  assert(act.length === 2 && /Familias: Alta velocidad, Regional/.test(act[0]) && /Ancho de vía: Métrico/.test(act[1]), 'Activas: ' + act.join(' | '));
  await page.click('#active-list li[data-capa="tren"] input[role=switch]');
  const off = await R(page); assert(!off.tren.on && off.vias.ids.length > 0, 'apagar Tren no conserva Vías');
  await page.click('#active-list li[data-capa="tren"] input[role=switch]');
  const on = await R(page); assert(on.tren.on && JSON.stringify(on.state) === before, 'al encender Tren no recupera sus filtros');
  await shot(page, 'T01-activas'); await ctx.close();
  return {orden: order, titulos: titles, tren: on.tren.relations, vias: on.vias.tramos};
});

await run('T02', 'Cruce e independencia', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta', 'regional'], marca: ['ave']}}, vi: {on: 1, g: {ancho: ['1000']}}}));
  const tren0 = (await R(page)).tren.ids.slice().sort().join();
  const check = async label => page.evaluate(([ev, label]) => {
    const evalExpr = eval(ev), r = AtlasCapas.result(), expr = AtlasCapas.viasExpression(AtlasEstado.deserialize(r.state));
    const ids = new Set(r.vias.ids); let diff = 0;
    for (const f of AtlasCapas.filteredFeatures().concat([])) if (!ids.has(f.properties.id)) diff++;
    let n = 0, mism = 0; const map0 = new Map();
    for (const f of window.AtlasVisor.dataset.rail.features) { const pass = evalExpr(expr, f.properties); if (pass) n++; if (pass !== ids.has(f.properties.id)) mism++; }
    return {label, tramos: r.vias.tramos, expr_igns: n, discrepancias: mism, tren: r.tren.ids.length};
  }, [EVAL, label]);
  const out = [await check('Métrico')];
  await setState(page, () => { let s = AtlasCapas.getCanonical(); s = AtlasEstado.setGroup(s, 'vias', 'ancho', AtlasEstado.sel(['1435', '1668'])); AtlasCapas.setState(s); });
  out.push(await check('Estándar o Ibérico'));
  await setState(page, () => { let s = AtlasCapas.getCanonical(); s = AtlasEstado.setGroup(s, 'vias', 'entidad', AtlasEstado.sel(['adif'])); s = AtlasEstado.setGroup(s, 'vias', 'prestaciones', AtlasEstado.sel(['conv'])); AtlasCapas.setState(s); });
  out.push(await check('+ Adif + Convencional'));
  const idsA = (await R(page)).vias.ids.slice().sort().join();
  for (const c of ['entidad', 'ancho', 'tipo', 'estado', 'prestaciones']) await setState(page, c => AtlasCapas.setState(AtlasEstado.setColor(AtlasCapas.getCanonical(), c)), c);
  assert((await R(page)).vias.ids.slice().sort().join() === idsA, 'cambiar el color altera los IDs');
  await setState(page, () => { let s = AtlasCapas.getCanonical(); s = AtlasEstado.setGroup(s, 'vias', 'tipo', AtlasEstado.sel(['metro'])); AtlasCapas.setState(s); });
  const empty = await R(page); assert(empty.vias.ids.length === 0 && empty.vias.reason === 'no-match', 'intersección vacía');
  await setState(page, () => AtlasCapas.setState(AtlasEstado.setGroup(AtlasCapas.getCanonical(), 'vias', 'tipo', AtlasEstado.sel([]))));
  const sel0 = await R(page); assert(sel0.vias.reason === 'empty-group', 'Selección vacía');
  const msg = await page.textContent('#vias-panel'); assert(/Selección vacía/.test(msg), 'falta la explicación del estado vacío');
  await setState(page, () => { let s = AtlasCapas.getCanonical(); for (const g of Object.keys(s.vias.groups)) s = AtlasEstado.clearGroup(s, 'vias', g); AtlasCapas.setState(s); });
  const all = await R(page); const esperados = await page.evaluate(async () => {   // red del IGN menos los tramos sin abrir, más las obras y proyectos
    const [o, c] = await Promise.all(['en-obras.json', 'corredores.geojson'].map(f => fetch('capas/' + f).then(r => r.json())));
    return window.AtlasVisor.dataset.rail.features.length - [o.hermes, ...o.obras].reduce((n, l) => n + l.tramos.length, 0) + o.obras.length + c.features.filter(f => f.properties.status !== 'service').length;
  });
  assert(esperados > 59000 && all.vias.ids.length === esperados, 'Limpiar → Todos: ' + all.vias.ids.length + ' de ' + esperados);
  assert(all.tren.ids.slice().sort().join() === tren0, 'Tren cambió con los filtros de Vías');
  for (const o of out) assert(o.discrepancias === 0, 'mapa y selector discrepan en ' + o.label);
  await ctx.close();
  return {pasos: out, todos: all.vias.tramos, tren_constante: true};
});

await run('T03', 'Corredores críticos (MAP 01–03)', async () => {
  const {page, ctx} = await open(h({v: 2, vi: {on: 1, g: {corredor: ['sur', 'levante']}}, c: [-4.2, 38.2, 6.4, 0, 0]}));
  const data = await page.evaluate(() => {
    const F = AtlasVisor.dataset.rail.features, m = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(a[1] * Math.PI / 180), a[1] - b[1]) * 111320;
    const inCor = c => F.filter(f => (f.properties.cor || '').split(',').includes(c));
    // Componente conexa (extremos a ≤ 10 m) de los tramos de una lista de líneas, desde el tramo más próximo a un punto.
    const reach = (cor, from, to) => { const segs = inCor(cor), ends = segs.map(f => [f.geometry.coordinates[0], f.geometry.coordinates.at(-1)]);
      const near = p => segs.map((f, i) => [Math.min(...ends[i].map(e => m(e, p))), i]).sort((a, b) => a[0] - b[0])[0];
      const [d0, s0] = near(from), [d1, s1] = near(to); const seen = new Set([s0]), q = [s0];
      while (q.length) { const i = q.pop(); for (let j = 0; j < segs.length; j++) if (!seen.has(j) && ends[i].some(a => ends[j].some(b => m(a, b) <= 10))) { seen.add(j); q.push(j); } }
      return {tramos: segs.length, km: Math.round(segs.reduce((a, f) => a + (f.properties.attr ? f.properties.length_m : 0), 0) / 1000), desde_m: Math.round(d0), hasta_m: Math.round(d1), conectado: seen.has(s1), corredor: [...new Set(segs.map(f => f.properties.cor))]}; };
    return {
      MAP01_Cordoba_Malaga: reach('sur', [-4.7895, 37.8883], [-4.4325, 36.7116]),
      MAP02_Madrid_Toledo: reach('sur', [-3.6908, 40.4066], [-4.0112, 39.8623]),
      MAP03_Madrid_Albacete_Alicante: reach('levante', [-3.6820, 40.4720], [-0.4955, 38.3447]),
      MAP03_Albacete_Alicante: reach('levante', [-1.8484, 38.9994], [-0.4955, 38.3447])
    };
  });
  await idle(page); await shot(page, 'T03-corredores-sur-levante'); await ctx.close();
  const fallo = Object.values(data).some(x => !x.conectado || x.hasta_m > 250 || x.desde_m > 250);
  return {...data, criterio: 'extremos ≤ 10 m entre tramos; estación ≤ 250 m', fallo};
});

await run('T04', 'Málaga y Gijón comerciales', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta'], marca: ['ave', 'avlo']}}, vi: {on: 1, g: {prestaciones: ['conv']}}}));
  const d = await page.evaluate(() => {
    const r = AtlasCapas.result(), ids = new Set(r.tren.ids), S = AtlasCapas.routes().filter(x => ids.has(x.id) && x.kind === 'variant');
    const vs = S.map(x => AtlasCapas.variant(x.id));
    const to = re => vs.filter(v => re.test(v.destination) || re.test(v.origin));
    const sum = list => ({variantes: list.length, completas: list.filter(v => !v.pending_segments).length, pendientes: list.filter(v => v.pending_segments).map(v => v.origin + '→' + v.destination + ' ' + v.pending_segments)});
    return {malaga: sum(to(/Málaga/)), gijon: sum(to(/Gijón/)), vias_conv: r.vias.tramos};
  });
  await shot(page, 'T04-ave-avlo-conv'); await ctx.close();
  assert(d.malaga.variantes > 0 && d.gijon.variantes > 0, 'sin variantes a Málaga o Gijón');
  return {...d, fallo: d.malaga.completas < d.malaga.variantes || d.gijon.completas < d.gijon.variantes};
});

await run('T05', 'Francia y fronteras', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta'], marca: ['ave']}}, vi: {on: 0}, c: [0.8, 43.2, 5.6, 0, 0]}));
  const d = await page.evaluate(() => {
    const vs = AtlasCapas.routes().filter(r => r.kind === 'variant').map(r => AtlasCapas.variant(r.id)).filter(v => v.numbers?.some(n => ['09725', '09730', '09737', '09742'].includes(n)));
    return vs.map(v => ({numeros: v.numbers, de: v.origin, a: v.destination, paradas_fr: v.international, etapas: v.segments, pendientes: v.pending_segments, km_sncf: Math.round((v.legs_ext||[]).filter(x => x?.src === 'sncf-rfn').reduce((s, x) => s + x.km, 0)), km_osm_comunitario: Math.round((v.legs_ext||[]).filter(x => x?.comunitario).reduce((s, x) => s + x.km, 0))}));
  });
  await idle(page); await shot(page, 'T05-francia');
  const pintadas = await page.evaluate(() => AtlasVisor.map.queryRenderedFeatures({layers: ['rail']}).length);
  assert(pintadas === 0, 'Vías apagada sigue dibujando ' + pintadas + ' tramos');
  await ctx.close();
  assert(new Set(d.flatMap(v => v.numeros)).size >= 4, 'faltan variantes Francia: ' + d.length);
  return {variantes: d, fallo: d.some(v => v.pendientes > 0), nota: 'Etapa frontera–Perpignan (LFP Perthus) con geometría COMUNITARIA de OpenStreetMap: no hay geometría oficial abierta.'};
});

await run('T06', 'Categorías y alias', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta', 'regional'], marca: ['ave']}}}));
  const d = await page.evaluate(() => {
    const r = AtlasCapas.result(), ids = new Set(r.tren.ids), routes = AtlasCapas.routes();
    const euromed = routes.filter(x => x.kind === 'variant' && AtlasCapas.variant(x.id).categories.includes('euromed'));
    const reg = routes.filter(x => x.familia === 'regional');
    const cat = routes.filter(x => x.kind === 'line' && /^renfe-51-r1[1-7]$/.test(x.line));
    const T = AtlasTaxonomia, E = AtlasEstado;
    return {euromed: euromed.length, euromed_en_ave: euromed.every(x => ids.has(x.id)), regionales: reg.length, regionales_seleccionadas: reg.filter(x => ids.has(x.id)).length,
      rodalies_regional: cat.map(x => x.line + ':' + x.familia), alias_intercity: E.TREN.familias.find(f => f.id === 'intercity').alias, alias_regional: E.TREN.familias.find(f => f.id === 'regional').alias,
      taxonomia: T.regionalCatalunya.lineas};
  });
  const py = fs.readFileSync(path.resolve(fileURLToPath(import.meta.url), '../servicios/preparar_servicios.py'), 'utf8');
  const pyList = JSON.parse(py.match(/REGIONAL_CATALONIA = \{(.*?)\}/)[1].replace(/^/, '[').replace(/$/, ']'));
  await ctx.close();
  assert(d.euromed > 0 && d.euromed_en_ave, 'AVE Euromed fuera de AVE');
  assert(d.regionales_seleccionadas === d.regionales, 'se pierden regionales');
  assert(JSON.stringify(pyList.sort()) === JSON.stringify(d.taxonomia.slice().sort()), 'Python y taxonomía difieren');
  assert(d.rodalies_regional.length === 6 && d.rodalies_regional.every(x => x.endsWith(':regional')), 'R11–R17 incoherentes: ' + d.rodalies_regional);
  return {...d, python: pyList, nota: 'Clasificación R11–R17 coherente entre procesos; contraste oficial pendiente (rodalies.gencat.cat 404).'};
});

await run('T07', 'Operadores y FGC', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta', 'regional'], marca: ['iryo']}}, c: [0.9, 42.0, 8, 0, 0]}));
  const d = await page.evaluate(() => {
    const r = AtlasCapas.result(), routes = AtlasCapas.routes();
    const iryo = routes.filter(x => x.familia === 'alta' && x.hijo === 'iryo');
    const rl = routes.filter(x => x.kind === 'line' && /^fgc-rl[12]$/.test(x.line));
    const st = AtlasThemes.urbanStations().filter(f => /Balaguer|Tremp|Pobla de Segur/i.test(f.properties.name)).map(f => f.properties.name + ' [' + f.properties.lines.join(',') + ']');
    const iv = iryo.map(x => AtlasCapas.variant(x.id));
    return {iryo_variantes: iryo.length, iryo_relaciones: new Set(iv.map(v => v.relation)).size, iryo_comunitarias: iv.every(v => v.verification?.level === 'comunitario'),
      iryo_paradas_en_destinos: iv.every(v => v.verification?.stops_in_official_destinations), iryo_completas: iv.filter(v => !v.pending_segments).length, rl: rl.map(x => x.line + ':' + x.familia), rl_dibujadas: r.tren.lines.filter(l => /^fgc-rl/.test(l)), estaciones: st};
  });
  await idle(page); await shot(page, 'T07-fgc-rl'); await ctx.close();
  return {...d, fallo: d.iryo_variantes === 0 || !d.iryo_comunitarias || !d.iryo_paradas_en_destinos || d.iryo_completas < d.iryo_variantes || d.rl.length !== 2, motivo: d.iryo_variantes === 0 ? 'iryo sin relaciones trazadas: MAP 08 pendiente (fuente comunitaria sin contrastar con iryo).' : null};
});

await run('T08', 'Cercanías y paradas', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['cercanias'], nucleo: ['renfe-32', 'renfe-40']}}}));
  const res = {};
  for (const [code, name] of [['54516', 'Fuengirola'], ['69110', 'Gandia']]) {
    await page.fill('#rb-origin', code); await page.waitForTimeout(400);
    const opts = await page.$$eval('#rb-list .rb-option', l => l.map(x => x.textContent));
    await page.fill('#rb-origin', name); await page.waitForTimeout(400);
    const byName = await page.$$eval('#rb-list .rb-option', l => l.map(x => x.textContent));
    res[code] = {por_codigo: opts.slice(0, 3), por_nombre: byName.slice(0, 3)};
    await page.evaluate(c => { const f = AtlasVisor.dataset.stations.features.find(x => String(x.properties.CODIGO) === c); return f && AtlasVisor.stationInfo(f); }, code);
    await page.waitForTimeout(1500);
    res[code].ficha = (await page.textContent('#name')) + ' · ' + ((await page.textContent('#attributes')) || '').slice(0, 160);
  }
  const lines = await page.evaluate(() => AtlasCapas.result().tren.lines.filter(l => /renfe-(32|40)-c1$/.test(l)));
  await idle(page); await shot(page, 'T08-c1'); await ctx.close();
  assert(lines.length === 2, 'C1 de Málaga y València no seleccionadas: ' + lines);
  return {lineas: lines, ...res, fallo: !res['54516'].por_codigo.length || !res['69110'].por_codigo.length};
});

await run('T09', 'Islas', async () => {
  const out = {};
  for (const [name, cam, net] of [['Tenerife', [-16.29, 28.47, 11, 0, 0], 'tenerife'], ['Palma', [2.66, 39.6, 10, 0, 0], 'sfm']]) {
    const hash = h({v: 2, tr: {on: 1, g: {familia: ['urbano', 'cercanias'], red: [net], nucleo: [net]}}, vi: {on: 1, g: {entidad: [net]}}, c: cam});
    const {page, ctx} = await open(hash);
    await page.reload(); await page.waitForFunction(() => document.querySelector('#map')?.dataset.readyMs, null, {timeout: 120000}); await idle(page);
    const d = await page.evaluate(n => ({camara: [AtlasVisor.map.getCenter().lng.toFixed(2), AtlasVisor.map.getCenter().lat.toFixed(2), AtlasVisor.map.getZoom().toFixed(1)], vias: AtlasCapas.result().vias.tramos,
      lineas: AtlasCapas.result().tren.lines, vias_render: AtlasVisor.map.queryRenderedFeatures({layers: ['rail']}).length, caducadas: AtlasCapas.routes().filter(r => r.kind === 'line' && r.hijo === n && r.expired).length}), net);
    await page.fill('#rb-origin', name === 'Palma' ? 'Palma' : 'La Laguna'); await page.waitForTimeout(500);
    d.busqueda = (await page.$$eval('#rb-list .rb-option', l => l.map(x => x.textContent))).slice(0, 3);
    await shot(page, 'T09-' + name); out[name] = d; await ctx.close();
  }
  assert(out.Tenerife.vias > 0 && out.Palma.vias > 0, 'sin vías insulares');
  assert(Math.abs(out.Tenerife.camara[1] - 28.47) < 0.05, 'cámara de Tenerife no restaurada');
  return {...out, fallo: !out.Tenerife.lineas.length || !out.Palma.lineas.length || !out.Palma.busqueda.length};
});

await run('T10', 'Redes simultáneas', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['cercanias', 'urbano'], nucleo: ['renfe-10'], red: ['crtm-metro', 'metro', 'metro-bilbao', 'sfm']}}, c: [-3.7, 40.42, 10.5, 0, 0]}));
  const before = (await R(page)).tren.lines;
  for (const cat of ['vias', 'estaciones', 'demografia', 'activas', 'tren']) await page.click(`#rail button[data-cat="${cat}"]`);
  const after = (await R(page)).tren.lines;
  const legend = await page.textContent('#legend');
  await shot(page, 'T10-redes'); await ctx.close();
  assert(JSON.stringify(before) === JSON.stringify(after), 'las selecciones cambiaron al alternar paneles');
  const nets = [...new Set(after.map(l => l.split('-')[0]))];
  return {lineas: after.length, redes: nets, leyenda_lineas: /Líneas de Tren/.test(legend), fallo: nets.length < 3};
});

await run('T11', 'URL y consultas guardadas', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta']}}, vi: {on: 1, g: {ancho: ['1000'], entidad: ['ets', 'fgc']}}, col: 'entidad', c: [-2.9, 43.2, 8, 0, 0]}));
  await page.evaluate(() => document.querySelector('#demo-density-toggle').click());
  await page.waitForTimeout(1500);
  await page.click('#rail button[data-cat="exportar"]');
  await page.fill('#query-name', 'prueba-v3'); await page.evaluate(() => document.querySelector('#save-query').click());
  const hash1 = decodeURIComponent(await page.evaluate(() => location.hash));
  await page.reload(); await page.waitForFunction(() => document.querySelector('#map')?.dataset.readyMs, null, {timeout: 120000}); await idle(page);
  const s1 = await page.evaluate(() => ({st: AtlasCapas.result().state, dem: AtlasDemography?.state?.(), hash: decodeURIComponent(location.hash)}));
  await ctx.close();
  const parsed = JSON.parse(hash1.slice(1));
  assert(!('d' in parsed) && parsed.col === 'entidad' && parsed.dem, 'claves: ' + Object.keys(parsed));
  assert(s1.st.col === 'entidad' && s1.st.vi.g.ancho[0] === '1000' && s1.st.tr.g.familia[0] === 'alta', 'no se restauran grupos y color');
  const legacy = [];
  for (const [label, hash] of [['v1 all+net', h({t: 'all', d: 'net'})], ['v1 all+d objeto', h({t: 'all', d: {density: true}})], ['v1 gauge', h({t: 'gauge', gauge: ['1000']})], ['JSON inválido', '#%7Bmalformado'], ['valores desconocidos', h({v: 2, tr: {on: 1, g: {familia: ['x']}}, vi: {g: {ancho: ['9999']}}, col: 'zzz'})]]) {
    const o = await open(hash); const st = (await R(o.page)).state; legacy.push({label, col: st.col, tren: st.tr, vias: st.vi, errores: o.page.errors.length}); await o.ctx.close();
  }
  assert(legacy[0].col === 'entidad' && legacy[1].col === 'prestaciones' && legacy[2].vias.g.ancho?.[0] === '1000' && legacy.every(x => !x.errores), 'migración: ' + JSON.stringify(legacy));
  assert(JSON.stringify(legacy[4].tren.g.familia) === '[]', 'valor desconocido activó algo');
  return {hash_v2: Object.keys(parsed), restaurado: s1.st, demografia: s1.dem, migraciones: legacy};
});

await run('T12', 'Exportación', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta'], marca: ['ave']}}, vi: {on: 1, g: {entidad: ['adifav']}}, gr: 'traffic', c: [-3.7, 40.4, 7, 0, 0]}));
  await page.waitForTimeout(2000);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('#export').click())]);
  const file = path.join(OUT, 'T12-consulta.geojson'); await dl.saveAs(file);
  const gj = JSON.parse(fs.readFileSync(file, 'utf8'));
  const r = await R(page);
  const viasIds = gj.features.filter(f => f.properties.capa === 'vias').map(f => f.properties.id).sort();
  assert(JSON.stringify(viasIds) === JSON.stringify(r.vias.ids.slice().sort()), 'GeoJSON y consulta difieren');
  assert(gj.features.some(f => f.properties.capa === 'tren'), 'sin Tren en el GeoJSON');
  await page.click('#rail button[data-cat="exportar"]');
  await page.selectOption('#export-format', 'PNG'); await page.selectOption('#export-quality', '150');
  const [png] = await Promise.all([page.waitForEvent('download', {timeout: 120000}), page.evaluate(() => document.querySelector('#export-map').click())]);
  const pfile = path.join(OUT, 'T12-mapa.png'); await png.saveAs(pfile);
  const check = await page.evaluate(() => ({...AtlasExport.lastCheck, control: (() => { const f = AtlasVisor.dataset.rail.features.find(x => (AtlasVisor.map.getFeatureState({source: 'rail', id: x.id}).trains || 0) > 30); return f ? {id: f.properties.id, trains: AtlasVisor.map.getFeatureState({source: 'rail', id: f.id}).trains} : null; })()}));
  await ctx.close();
  assert(check.method === 'current-map' && check.mismatches === 0 && check.withTrains > 0, 'la captura altera trains o utiliza otro mapa');
  return {geojson_vias: viasIds.length, geojson_tren: gj.features.filter(f => f.properties.capa === 'tren').length, km_tren_unicos: gj.metadata.tren.km_fisicos_unicos, png_bytes: fs.statSync(pfile).size, clon: check};
});

await run('T13', 'Programación y Celta', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['intercity']}}, c: [-8.6, 42.0, 8, 0, 0]}));
  const d = await page.evaluate(() => { const v = AtlasCapas.routes().filter(r => r.kind === 'variant').map(r => AtlasCapas.variant(r.id)).filter(v => v.notice);
    return v.map(x => ({numeros: x.numbers, de: x.origin, a: x.destination, vigencia: x.validity, aviso: x.notice.text, fuente: x.notice.url, pendientes: x.pending_segments + '/' + x.segments})); });
  const id = await page.evaluate(() => AtlasCapas.routes().find(r => r.kind === 'variant' && AtlasCapas.variant(r.id).notice)?.id);
  if (id) await page.evaluate(i => AtlasCapas.select(i), id);
  await page.waitForTimeout(1200);
  const ficha = await page.textContent('#attributes');
  await shot(page, 'T13-celta'); await ctx.close();
  assert(d.length === 2 && /Aviso/.test(ficha) && /autobús/.test(ficha), 'Celta sin aviso en la ficha');
  return {celta: d, ficha_aviso: true, nota: 'G01–G03 en tools/visor/test-gtfs-reglas.mjs'};
});

await run('T14', 'Errores y reintento', async () => {
  const modes = [['HTTP 500', r => r.fulfill({status: 500, body: 'error'})], ['JSON malformado', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"variants":['})], ['fallo de red', r => r.abort()]];
  const out = [];
  for (const [label, handler] of modes) {
    let fail = true;
    const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta']}}, vi: {on: 1, g: {ancho: ['1000']}}}), {block: p => p.route('**/capas/servicios.json*', r => fail ? handler(r) : r.continue())});
    await page.click('#rail button[data-cat="tren"]');
    const txt = await page.textContent('#tren-panel'), r1 = await R(page);
    const hasRetry = await page.$('#tren-panel .load-error button');
    fail = false;
    if (hasRetry) await hasRetry.click();
    await page.waitForFunction(() => AtlasCapas.loadState('services') === 'ok', null, {timeout: 30000}).catch(() => {});
    const r2 = await R(page);
    out.push({label, error_visible: /No se ha podido|no es JSON|incompleto|Failed|HTTP/.test(txt), cargando_indefinido: /Cargando horarios/.test(txt) && !hasRetry, vias_durante_fallo: r1.vias.tramos, tras_reintento: r2.loads.services, tren_tras_reintento: r2.tren.relations, estado_conservado: JSON.stringify(r1.state) === JSON.stringify(r2.state)});
    if (label === 'HTTP 500') await shot(page, 'T14-error');
    await ctx.close();
  }
  return {casos: out, fallo: out.some(o => !o.error_visible || o.cargando_indefinido || o.tras_reintento !== 'ok' || !o.estado_conservado || !o.vias_durante_fallo)};
});

await run('T15', 'Accesibilidad y móvil', async () => {
  const axePath = (() => { try { return require.resolve('axe-core/axe.min.js'); } catch { return createRequire(path.resolve(fileURLToPath(import.meta.url), '../../../../portfolio-web/package.json')).resolve('axe-core/axe.min.js'); } })();
  const res = {}; globalThis.__axe = true;
  for (const [name, viewport, mobile] of [['escritorio', {width: 1440, height: 1000}, false], ['movil', {width: 390, height: 844}, true], ['horizontal', {width: 844, height: 390}, true]]) {
    const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta', 'regional']}}, vi: {on: 1, g: {ancho: ['1000']}}}), {viewport, mobile});
    if (mobile) { if (await page.isHidden('#tools')) await page.click('#toggle-panel'); await page.click('#rail button[data-cat="tren"]'); }
    // Una llave o un paréntesis sin cerrar hace que el navegador descarte el resto de la hoja sin avisar.
    assert(await page.evaluate(() => [...document.styleSheets].some(s => /\/atlas\.css/.test(s.href || '') && [...s.cssRules].some(r => r.selectorText === '.basemap-ctrl-grid'))), 'atlas.css no se ha cargado completa');
    await page.addScriptTag({path: axePath});
    const axe = await page.evaluate(async () => (await axe.run(document, {resultTypes: ['violations']})).violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ':' + v.nodes.length));
    const layout = await page.evaluate(() => ({scrollX: document.scrollingElement.scrollWidth - innerWidth, foco: (() => { document.querySelector('#tren-panel input,#vias-panel input')?.focus(); const e = document.activeElement; return e && getComputedStyle(e).outlineStyle; })()}));
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await shot(page, 'T15-' + name); res[name] = {axe, ...layout, errores: page.errors.slice(0, 3)}; await ctx.close();
  }
  globalThis.__axe = false;   // solo T15 omite la CSP para inyectar axe; las demás pruebas usan la CSP real
  return {...res, fallo: Object.values(res).some(r => r.axe.length || r.scrollX > 0 || r.errores.length)};
});

await run('T16', 'Dos renderizadores 3D', async () => {
  const {page, ctx} = await open(h({v: 2, tr: {on: 1, g: {familia: ['alta']}}, vi: {on: 1, g: {prestaciones: ['hs']}}, c: [-4.0, 40.77, 9, 0, 0]}));
  page.setDefaultTimeout(120000);   // sin tarjeta gráfica cada cuadro en 3D tarda de 1 a 3 s y un clic espera a unos diez: 30 s no bastan
  const r0 = await R(page);
  for (let i = 0; i < 4; i++) { await page.click('#mode'); await page.click('#flat'); }
  await page.click('#mode'); await page.waitForTimeout(3000);
  const incl = await page.evaluate(() => ({pitch: AtlasVisor.map.getPitch(), estado: AtlasCapas.result().state, nota: document.querySelector('#status').textContent, leyenda: document.querySelector('#legend').textContent.includes('Relieve')}));
  await shot(page, 'T16-inclinado');
  await page.click('#flat');
  await page.click('#rail button[data-cat="relieve"]'); await page.locator('#terrain-controls summary').filter({hasText:'Paisajes ferroviarios'}).click(); await page.click('#terrain-open-scene'); await page.waitForTimeout(6000);
  const exp = await page.evaluate(() => ({abierto: window.AtlasTerrainScene?.isOpen?.() ?? null, red: (() => { const n = window.AtlasVisor.terrainNetwork?.(); return n; })(), estado: AtlasCapas.result().state}));
  await shot(page, 'T16-explorador');
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  const r1 = await R(page);
  await ctx.close();
  assert(JSON.stringify(r0.state) === JSON.stringify(r1.state), 'el estado cambió al alternar 2D/3D');
  return {inclinado: {pitch: incl.pitch, nota: incl.nota}, explorador: exp.abierto, misma_consulta: JSON.stringify(incl.estado) === JSON.stringify(r0.state), vias: r0.vias.tramos, red_explorador: exp.red, fallo: exp.abierto === false};
});

await browser.close();
fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify({fecha: new Date().toISOString(), base: BASE, navegador: 'Chromium ' + browserVersion, results}, null, 1));
const ok = results.filter(r => r.estado === 'Ejecutado conforme').length;
console.log(`\n${ok}/${results.length} conformes · evidencias en ${OUT}`);
process.exit(ok === results.length ? 0 : 1);
