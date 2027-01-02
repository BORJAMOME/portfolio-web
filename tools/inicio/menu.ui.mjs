/* Menú principal común (manual-estudio/menu.js) en el Manual y en las páginas del visor: ratón, teclado, móvil, sesión y axe.
   Datos de prueba, sin contenido privado. --out=<carpeta de capturas> y --solo=<texto del nombre> son opcionales. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPreview } from './preview.mjs';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), axePath = require.resolve('axe-core/axe.min.js');
const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6); if (out) mkdirSync(out, { recursive: true });
const solo = process.argv.find((a) => a.startsWith('--solo='))?.slice(7);
const pv = await createPreview({ axePath }), otro = await createPreview({ title: 'Manual de prueba' });
const MANUAL = '/portfolio/area-privada.html#/estudio', VISOR = '/portfolio/visor-ferroviario/';
const browser = await chromium.launch();
let bien = 0, mal = 0;
const TODAS = ['temas', 'indicadores', 'glosario', 'repaso', 'visor', 'estaciones', 'rutas', 'oferta', 'demanda', 'incidencias'], PUBLICAS = ['visor', 'rutas', 'oferta', 'demanda'];

async function paso(nombre, url, { ancho = 1280, alto = 800, tema = 'light', sesion = false, base = pv.base, prepara } = {}, fn) {
  if (solo && !new RegExp(solo).test(nombre)) return;
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: 'reduce', colorScheme: tema });
  await ctx.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics|openfreemap/, (r) => r.abort());
  await ctx.addInitScript(({ sesion }) => {
    if (sesion) sessionStorage.setItem('bm_ap_session', JSON.stringify({ access_token: 'prueba', refresh_token: 'prueba', expires_at: 9e9 }));
    document.addEventListener('securitypolicyviolation', (e) => { (window.__csp ||= []).push(e.violatedDirective); });
  }, { sesion });
  if (prepara) await prepara(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(30000);
  try {
    await p.goto(base + url, { waitUntil: 'domcontentloaded' }); await p.locator('.mm').waitFor({ state: 'attached' }); await p.locator('.mm-bar,.mm-btn').first().waitFor({ state: 'attached' });
    await p.waitForFunction(() => { const r = (document.querySelector('.me-host') || document.getElementById('mm'))?.shadowRoot; return r && r.querySelector('.mm-panel') && getComputedStyle(r.querySelector('.mm-panel')).position === 'absolute'; });
    await fn(p); assert.deepEqual(await p.evaluate(() => window.__csp || []), [], 'CSP'); bien++; console.log('OK · ' + nombre);
  } catch (e) { mal++; console.log('FALLO · ' + nombre + '\n  ' + e.message.split('\n').slice(0, 6).join('\n  ')); } finally { await ctx.close(); }
}
const t = (p, g) => p.locator('.mm-t[data-g="' + g + '"]'), a = (p, id) => p.locator('.mm-p[data-v="' + id + '"]');
const abierto = (p) => p.$$eval('.mm-t[aria-expanded="true"]', (xs) => xs.map((x) => x.dataset.g));
const paginas = (p) => p.$$eval('.mm-p', (xs) => xs.map((x) => x.dataset.v));
const foco = (p) => p.evaluate(() => { let n = document.activeElement; while (n?.shadowRoot) n = n.shadowRoot.activeElement; return n?.dataset.v || n?.dataset.g || n?.className; });
async function axe(p, raiz) {
  assert.deepEqual(await p.evaluate(() => window.__csp || []), [], 'CSP');   // antes de axe, que provoca sus propios avisos
  await p.addScriptTag({ url: pv.base + '/__inicio_axe.js' });
  const v = await p.evaluate((raiz) => axe.run({ include: [[raiz, '.mm']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }), raiz);
  await p.evaluate(() => { window.__csp = []; });
  assert.deepEqual(v.violations.map((x) => [x.id, x.nodes.map((n) => n.target.flat().join(' '))]), []);
}

await paso('Manual · se despliega al pasar el ratón, cambia de grupo y se cierra al salir', MANUAL, {}, async (p) => {
  assert.deepEqual(await paginas(p), TODAS); assert.equal(await a(p, 'temas').isVisible(), false);
  await t(p, 'estudiar').hover(); await a(p, 'temas').waitFor(); assert.deepEqual(await abierto(p), ['estudiar']);
  await p.locator('.mm-caps a').first().waitFor(); assert.match(await p.locator('.mm-caps').innerText(), /Capítulo de prueba/);
  await t(p, 'analizar').hover(); await a(p, 'oferta').waitFor(); assert.deepEqual(await abierto(p), ['analizar']); assert.equal(await a(p, 'temas').isVisible(), false);
  await a(p, 'incidencias').hover(); await p.waitForTimeout(500); assert.deepEqual(await abierto(p), ['analizar'], 'sigue abierto dentro del panel');
  assert.match(await p.locator('.mm-panel').evaluate((e) => getComputedStyle(e).backdropFilter), /blur/);
  await p.mouse.move(640, 790); await a(p, 'oferta').waitFor({ state: 'hidden' }); assert.deepEqual(await abierto(p), []);
});
await paso('Manual · el clic fija el panel, el segundo lo cierra y fuera también', MANUAL, {}, async (p) => {
  await t(p, 'explorar').click(); await a(p, 'visor').waitFor(); await p.mouse.move(640, 790); await p.waitForTimeout(500); assert.deepEqual(await abierto(p), ['explorar']);
  await t(p, 'explorar').click(); assert.deepEqual(await abierto(p), []);
  await t(p, 'explorar').click(); await p.mouse.click(8, 790); assert.deepEqual(await abierto(p), []);
});
await paso('Manual · teclado: flechas, Escape y salida con el foco', MANUAL, {}, async (p) => {
  await t(p, 'estudiar').press('ArrowDown'); assert.equal(await foco(p), 'temas');
  await p.keyboard.press('Escape'); assert.equal(await foco(p), 'estudiar'); assert.deepEqual(await abierto(p), []);
  await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight'); assert.equal(await foco(p), 'explorar'); assert.deepEqual(await abierto(p), ['explorar']);
  await p.locator('#qkBtn').focus(); assert.deepEqual(await abierto(p), []);
});
await paso('Manual · la página actual queda marcada y el enlace cierra el panel', MANUAL + '/estaciones/hoja', {}, async (p) => {
  assert.equal(await p.locator('.mm-sl[aria-current="page"]').textContent(), 'Hoja de Excel'); assert.equal(await p.locator('.mm-i.on').getAttribute('data-i'), 'estaciones');
  await t(p, 'estudiar').press('ArrowDown'); await a(p, 'glosario').click(); await p.waitForFunction(() => location.hash === '#/estudio/glosario');
  await p.locator('.mm-i.on[data-i="glosario"]').waitFor({ state: 'attached' }); assert.deepEqual(await abierto(p), []);
});
for (const tema of ['light', 'dark']) await paso('Manual · axe con el panel abierto · ' + tema, MANUAL, { tema }, async (p) => {
  await t(p, 'analizar').click(); await a(p, 'oferta').waitFor(); await p.waitForTimeout(300); if (out) await p.screenshot({ path: resolve(out, 'menu-' + tema + '.png') }); await axe(p, '.me-host');
});
for (const ancho of [390, 320]) await paso('Manual · móvil de ' + ancho + ' px: todas las páginas tras «Menú»', MANUAL, { ancho, alto: 740 }, async (p) => {
  await p.locator('.mm-btn').click(); for (const id of TODAS) assert.ok(await a(p, id).isVisible(), id);
  await a(p, 'incidencias').scrollIntoViewIfNeeded(); if (out) await p.screenshot({ path: resolve(out, 'menu-' + ancho + '.png') });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'desbordamiento');
  await a(p, 'incidencias').click(); await p.waitForFunction(() => location.hash === '#/estudio/incidencias');
});
await paso('Otro manual · solo enseña sus tres páginas', MANUAL, { base: otro.base }, async (p) => { assert.deepEqual(await paginas(p), ['temas', 'indicadores', 'glosario']); });
for (const [pag, id] of [['index.html', 'visor'], ['analisis-oferta.html', 'oferta'], ['cabina-rutas.html', 'rutas'], ['analisis-demanda.html', 'demanda']]) {
  await paso(pag + ' · sin sesión solo las cuatro públicas y ningún enlace al Manual', VISOR + pag, {}, async (p) => {
    assert.deepEqual(await paginas(p), PUBLICAS); assert.equal(await p.locator('.mm a[href*="area-privada"],.mm-brand[href*="area-privada"]').count(), 0);
    assert.equal(await p.locator('.mm-i.on').getAttribute('data-i'), id);
  });
  await paso(pag + ' · con sesión, el menú completo y vuelta al Manual', VISOR + pag, { sesion: true }, async (p) => {
    assert.deepEqual(await paginas(p), TODAS); await t(p, 'estudiar').press('ArrowDown'); await a(p, 'glosario').waitFor();
    if (out) await p.screenshot({ path: resolve(out, 'menu-' + id + '.png') });
    await a(p, 'glosario').click(); await p.waitForURL(/area-privada\.html#\/estudio\/glosario$/);
  });
}
await paso('Manual · pantalla baja (móvil en horizontal): el panel cabe en la ventana', MANUAL, { ancho: 844, alto: 390 }, async (p) => {
  await p.locator('.mm-btn').click(); const b = await p.locator('.mm-panel').boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= 391, JSON.stringify(b));
});
await paso('cabina-rutas.html · un subenlace del menú elige la pestaña y lleva a la tabla estando ya en Rutas', VISOR + 'cabina-rutas.html', {}, async (p) => {
  await p.waitForFunction(() => window.RutasHeatmapSelection?.rows.length > 0); await t(p, 'explorar').click(); await p.locator('.mm-sl', { hasText: 'Viaje y vía' }).click();
  await p.waitForFunction(() => document.querySelector('[name=rt-tab]:checked').value === 'viaje' && document.querySelector('#rt-tabs').getBoundingClientRect().top < innerHeight);
});
await paso('analisis-oferta.html · abrir una sección la deja a la vista y no estropea «Volver al visor»', VISOR + 'analisis-oferta.html#cobertura', {}, async (p) => {
  await p.waitForFunction(() => Math.abs(document.getElementById('cobertura').getBoundingClientRect().top - 64) < 40); assert.equal(await p.getAttribute('#back', 'href'), 'index.html');
});
for (const [de, a] of [['cabina.html', 'analisis-oferta.html'], ['cabina.html#competencia', 'analisis-demanda.html#competencia'], ['cabina-analisis.html#demanda', 'analisis-demanda.html#demanda'], ['cabina-analisis.html#c-mapa', 'analisis-oferta.html#c-tramos']]) {
  await paso('Dirección antigua · ' + de + ' → ' + a, VISOR + de, {}, async (p) => { await p.waitForURL((u) => u.href.endsWith('/' + a)); });
}
await paso('analisis-oferta.html · «Visor» del menú vuelve con la vista del mapa', VISOR + 'analisis-oferta.html#' + encodeURIComponent('{"v":2}'), {}, async (p) => {
  await t(p, 'explorar').click(); await a(p, 'visor').click(); await p.waitForURL(/index\.html#%7B/);
});
/* Navegación del Manual: un capítulo largo con apartados y los estilos tardando en llegar. */
const LARGO = async (ctx) => {
  await ctx.route('**/__inicio_docs*', async (r) => {
    if (decodeURIComponent(r.request().url()).includes('kind=in.')) return r.continue();   // las fichas de los capítulos no cambian; su texto, sí
    const rows = await (await r.fetch()).json(), id = capitulo, ps = '<p>Texto de prueba.</p>'.repeat(40);
    const secs = [1, 2, 3, 4].map((n) => ({ id: 'ap-' + n, t: 'Apartado ' + n, txt: 'texto de prueba' }));
    await r.fulfill({ json: rows.filter((x) => x.kind !== 'chunk').concat({ kind: 'chunk', pos: 9000, data: { t: id, i: 0, html: secs.map((s) => '<h3 class="s1" id="' + s.id + '">' + s.t + '</h3>' + ps).join(''), secs } }) });
  });
  await ctx.route(/\/css\/manual-.*\.css/, async (r) => { await new Promise((z) => setTimeout(z, 300)); await r.continue(); });
};
const arriba = (p, id) => p.waitForFunction((id) => { const e = document.querySelector('.me-host')?.shadowRoot.getElementById(id); return e && !document.querySelector('.me-host').hidden && Math.abs(e.getBoundingClientRect().top - 120) < 60; }, id);
const capitulo = (await (await fetch(pv.base + '/__inicio_docs')).json()).find((x) => x.kind === 'topic').data.id;
await paso('Manual · un enlace directo a un apartado cae en su sitio aunque los estilos tarden', MANUAL + '/tema/' + capitulo + '/ap-3', { prepara: LARGO }, async (p) => {
  await arriba(p, 'ap-3'); await p.waitForTimeout(400); await arriba(p, 'ap-3');
});
await paso('Manual · «Atrás» y recargar vuelven al punto de lectura; una visita nueva empieza arriba', MANUAL + '/tema/' + capitulo, { prepara: LARGO }, async (p) => {
  const y = (n) => p.waitForFunction((n) => !document.querySelector('.me-host')?.hidden && Math.abs(scrollY - n) < 3, n);
  await p.mouse.move(640, 500); await p.mouse.wheel(0, 1400); await y(1400); await p.waitForTimeout(150);
  await t(p, 'estudiar').click(); await a(p, 'indicadores').click(); await p.waitForURL(/indicadores$/); await y(0);
  await p.goBack(); await y(1400); await p.reload(); await y(1400);
  await t(p, 'analizar').click(); await a(p, 'oferta').click(); await p.waitForURL(/analisis-oferta\.html/); await p.goBack(); await y(1400);
  await t(p, 'estudiar').click(); await a(p, 'temas').click(); await p.waitForURL(/temas$/); await p.locator('#tcards a.card').first().click(); await p.waitForURL(/tema\//); await y(0);
});
await paso('Manual · Ctrl K encuentra todas las páginas del menú y las abre', MANUAL + '/temas', {}, async (p) => {
  for (const q of ['Capítulos', 'Indicadores', 'Glosario', 'Siglas y abreviaturas', 'Repaso', 'Mis fallos', 'Exámenes', 'Visor', 'Estaciones', 'Hoja de Excel', 'Rutas', 'Análisis de la oferta', 'Análisis de la demanda', 'Incidencias']) {
    await p.keyboard.press('Control+k'); await p.locator('.qk input').fill(q); assert.match(await p.locator('.qk-it').first().innerText(), new RegExp('^Sección\\s+' + q, 'i')); await p.keyboard.press('Escape');
  }
  await p.keyboard.press('Control+k'); await p.locator('.qk input').fill('oferta'); await p.keyboard.press('Enter'); await p.waitForURL(/analisis-oferta\.html$/);
});
/* Volver, enlaces raros y buscador, con dos indicadores y un glosario de prueba. */
const LISTAS = (ctx) => ctx.route('**/__inicio_docs*', async (r) => {
  const rows = await (await r.fetch()).json(), g = (id, k) => ({ kind: 'gterm', pos: 0, data: { id, k, fam: 'f1', d: 'Definición de ' + k, m: [[capitulo, 's1']] } });
  await r.fulfill({ json: rows.concat({ kind: 'fam', pos: 0, data: { id: 'f1', n: 'Familia', s: 'De prueba' } }, { kind: 'gfam', pos: 0, data: { id: 'f1', n: 'Familia', s: 'De prueba' } }, g('retraso', 'Retraso'), g('via', 'Vía'),
    ...['uno', 'dos'].map((id) => ({ kind: 'indic', pos: 0, data: { id, fam: 'f1', n: 'Indicador ' + id, q: 'Pregunta', d: 'Texto', fx: 'a / b', u: '%', ej: 'Ejemplo', trap: 'Trampa', t: capitulo, a: 's1' } }))) });
});
await paso('Manual · «Atrás» recupera la Chuleta de Indicadores, también desde el visor', MANUAL + '/indicadores', { prepara: LISTAS }, async (p) => {
  const modo = (m) => p.locator('#imode [data-m="' + m + '"][aria-pressed="true"]').waitFor();
  await p.locator('#imode [data-m="chuleta"]').click(); await p.locator('.ichu a').first().click(); await p.waitForURL(/indicadores\/uno$/); await modo('fichas');
  await p.goBack(); await modo('chuleta');
  await t(p, 'analizar').click(); await a(p, 'oferta').click(); await p.waitForURL(/analisis-oferta\.html/); await p.goBack(); await modo('chuleta');
});
await paso('Manual · búsqueda del glosario → ficha → capítulo, y «Atrás» hasta la búsqueda', MANUAL + '/glosario', { prepara: LISTAS }, async (p) => {
  await p.locator('#gq').fill('retraso'); await p.locator('#gres .gent-a').click(); await p.locator('.gmodal .gm a').click(); await p.waitForURL(/tema\//); await p.locator('#detail h1').waitFor();
  await p.goBack(); await p.waitForURL(/glosario\/retraso$/); await p.locator('.gmodal').waitFor(); await p.goBack(); await p.waitForURL(/glosario$/);
  await p.waitForFunction(() => { const r = document.querySelector('.me-host').shadowRoot; return !r.querySelector('.gmodal') && r.querySelector('#gq').value === 'retraso'; });
});
await paso('Manual · un capítulo que no existe no atrapa «Atrás»', MANUAL + '/indicadores', {}, async (p) => {
  await p.evaluate(() => { location.hash = '#/estudio/tema/no-existe'; }); await p.waitForURL(/temas$/); await p.locator('#tcards').waitFor(); await p.goBack(); await p.waitForURL(/indicadores$/); await p.locator('#ibody').waitFor();
});
await paso('Manual · un enlace cortado a mitad abre la página igualmente', MANUAL + '/estaciones/ver/q=M%C3', {}, async (p) => { await p.locator('#evq').waitFor(); });
await paso('Manual · cada página pone su título y al salir vuelve el del área privada', MANUAL + '/estaciones/hoja', {}, async (p) => {
  const titulo = (x) => p.waitForFunction((x) => document.title === x, x), ir = (h) => p.evaluate((h) => { location.hash = h; }, h);
  await titulo('Hoja de Excel · Manual de ferrocarriles'); await ir('#/estudio/tema/' + capitulo); await titulo('Capítulo de prueba · Manual de ferrocarriles');
  await ir('#/estudio'); await titulo('Manual de ferrocarriles'); await ir('#/apps'); await titulo('Área privada · Borja Mora Méndez');
});
await paso('Manual · Ctrl K: el foco no sale, Escape cierra desde un resultado y «Atrás» no deja el botón muerto', MANUAL + '/temas', {}, async (p) => {
  const dentro = () => p.evaluate(() => !!document.querySelector('.me-host').shadowRoot.activeElement?.closest('.qk'));
  await p.keyboard.press('Control+k'); await p.keyboard.press('Shift+Tab'); assert.ok(await dentro()); await p.keyboard.press('Tab'); assert.ok(await dentro());
  await p.keyboard.press('Tab'); await p.keyboard.press('Escape'); assert.equal(await p.locator('.qk').count(), 0);
  await p.evaluate(() => { location.hash = '#/estudio/glosario'; }); await p.locator('#gq').waitFor(); await p.locator('#qkBtn').click(); await p.locator('.qk input').waitFor();
  await p.goBack(); await p.locator('#tcards').waitFor(); await p.locator('#qkBtn').click(); await p.locator('.qk input').waitFor();
});
await paso('cabina-rutas.html · otro enlace compartido en la misma pestaña aplica sus filtros', VISOR + 'cabina-rutas.html', {}, async (p) => {
  const lista = (op) => p.waitForFunction((op) => { const s = window.RutasHeatmapSelection; return s?.rows.length > 0 && s.filters.op === op; }, op);
  await lista(''); await p.evaluate(() => { location.hash = '#op=iryo&t=viaje'; }); await lista('iryo'); await p.goBack(); await lista('');
});
await paso('index.html · otro enlace compartido en la misma pestaña se abre', VISOR + 'index.html', {}, async (p) => {
  await p.evaluate(() => { window.__antes = 1; location.hash = '#' + encodeURIComponent('{"v":2}'); }); await p.waitForFunction(() => !window.__antes && document.readyState === 'complete');
});
await browser.close(); for (const s of [pv, otro]) await new Promise((r) => { s.server.close(r); s.server.closeAllConnections(); });
console.log(bien + '/' + (bien + mal) + ' comprobaciones correctas.'); if (mal) process.exitCode = 1;
