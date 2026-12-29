/* Accesibilidad (axe, WCAG 2.2 AA) de Inicio, los listados y los capítulos del Manual, en claro y oscuro, tema según el sistema
   y carga por partes: un capítulo se lee sin esperar al resto del manual.
   El capítulo de prueba monta todos los simuladores de manual-estudio/simuladores.js, también los que se añadan.
   Con el contenido real, solo en local: --manual=<carpeta del manual>. Opcionales: --tema=light|dark y --ancho=390. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createPreview } from './preview.mjs';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const arg = (n) => process.argv.find((a) => a.startsWith('--' + n + '='))?.slice(n.length + 3);
const manual = arg('manual'), ancho = +(arg('ancho') || 1280);
const pv = await createPreview({ manual, axePath: require.resolve('axe-core/axe.min.js') });
const docs = pv.rows;
const tipos = [...readFileSync(new URL('../../manual-estudio/simuladores.js', import.meta.url), 'utf8').match(/var KINDS = \{(.*)\};/)[1].matchAll(/(\w+):(?=\w)/g)].map((m) => m[1]);
/* Cifras y nombres inventados: solo sirven para que estos simuladores arranquen. */
const modelo = { population: 10000, rate: 0.5, beta: 0.05, valueTime: 10, lambda: 0.1, theta: 0.1, origin: 'A', note: 'Datos inventados.',
  destinations: [{ id: 'B', attraction: 60, resistance: 10 }, { id: 'C', attraction: 40, resistance: 20 }],
  modes: ['train', 'car', 'bus', 'plane'].map((id, i) => ({ id, name: 'Modo ' + (i + 1), available: true, price: 10 + 5 * i, other: 1, board: 60 + 10 * i, access: 10, wait: 5, purchase: 2 })),
  routes: ['direct', 'transfer'].map((id, i) => ({ id, name: 'Ruta ' + (i + 1), available: true, board: 60, link: 10 * i, penalty: 5 * i, extra: 0 })) };
const datos = { generacion: { ...modelo, reference: modelo }, organigrama: { tipos: [{ id: 'tutela', l: 'Tutela' }], niveles: [{ id: 'uno', l: 'Nivel uno' }, { id: 'dos', l: 'Nivel dos' }], nota: 'Datos inventados.',
  nodos: [{ id: 'a', nivel: 'uno', nombre: 'Entidad A', corto: 'A', funciones: ['Función'] }, { id: 'b', nivel: 'dos', nombre: 'Entidad B', corto: 'B', depende: '', funciones: ['Función'] }], rel: [{ a: 'a', b: 'b', t: 'tutela', l: 'depende de' }], preguntas: [{ q: '¿Quién hace qué?', r: ['a'], ids: ['a'] }] } };
if (!manual) docs.find((d) => d.kind === 'chunk').data.html += '<div class="rcards">' + ['naranja', 'verde', 'azul', 'ambar'].map((c) => `<article class="rcard rc-${c}"><header><span class="rsig">ABC</span><div><h5>Red de prueba</h5><p class="rter">Territorio</p></div></header><dl><div><dt>Dato</dt><dd>Texto</dd></div></dl></article>`).join('') + '</div>'
  + tipos.map((k) => `<figure class="sim-fig"><div class="sim sim-${k} est-skip">${datos[k] ? `<div class="sim-data">${JSON.stringify(datos[k])}</div>` : ''}<p class="sim-ns">Simulador</p></div></figure>`).join('') + '<h3 class="s1" id="s8">Tras los simuladores</h3>' + '<p>Texto final.</p>'.repeat(40);
const rutas = ['', 'temas', 'indicadores', 'glosario', ...docs.filter((d) => d.kind === 'topic').map((d) => 'tema/' + d.data.id)];
const browser = await chromium.launch(); let bien = 0, mal = 0;

async function paso(nombre, tema, ruta, fn) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 850 }, reducedMotion: 'reduce', colorScheme: tema }), errores = [];
  try {
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', (e) => errores.push(e.message));
    await p.goto(pv.base + '/portfolio/area-privada.html#/estudio' + (ruta && '/' + ruta), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction((r) => { const h = document.querySelector('.me-host'); return h && !h.hidden && (r.startsWith('tema/') ? h.shadowRoot.querySelector('#sbody p') && [...h.shadowRoot.querySelectorAll('.sim')].every((s) => s.dataset.ok) : h.shadowRoot.querySelector(r ? '#detail h1, main h1, h1' : '.ferro-home h1, .ferro-home h2')); }, ruta);
    if (!ruta) await p.locator('.tl-board').waitFor();
    await fn(p); assert.deepEqual(errores, []); bien++; console.log('OK · ' + nombre);
  } catch (e) { mal++; console.log('FALLO · ' + nombre + '\n  ' + e.message.split('\n').slice(0, 24).join('\n  ')); }
  finally { await ctx.close(); }
}
async function axe(p) {
  await p.evaluate(() => { for (const d of document.querySelector('.me-host').shadowRoot.querySelectorAll('details')) d.open = true; }); await p.waitForTimeout(500);
  await p.addScriptTag({ url: pv.base + '/__inicio_axe.js' });
  assert.deepEqual(await p.evaluate(async () => (await axe.run({ include: [['.me-host']] }, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, rules: { 'label-content-name-mismatch': { enabled: true } } }))
    .violations.flatMap((x) => x.nodes.map((n) => x.id + ' · ' + n.target.flat().slice(1).join(' ') + ' · ' + (n.any[0]?.data?.contrastRatio || '')))), []);
}
const cola = [];
for (const tema of ['light', 'dark']) if (!arg('tema') || arg('tema') === tema) for (const r of rutas) cola.push([(r || 'inicio') + ' · axe · ' + tema, tema, r, async (p) => {
  if (r.startsWith('tema/')) assert.deepEqual(await p.locator('.sim > .sim-ns').allInnerTexts(), [], 'simulador sin cargar');
  if (!manual && r.startsWith('tema/')) assert.equal(await p.locator('.sim[data-ok]').count(), tipos.length);
  await axe(p);
}]);
const puesto = (p, t) => p.waitForFunction((t) => document.querySelector('.me-host').getAttribute('data-theme') === t, t);
if (!manual) cola.push(['el tema sigue al sistema hasta que se elige uno', 'light', 'tema/demo', async (p) => {
  await puesto(p, 'light'); await p.emulateMedia({ colorScheme: 'dark' }); await puesto(p, 'dark'); assert.match(await p.locator('#themeBtn').getAttribute('aria-label'), /claro/);
  await p.locator('#themeBtn').click(); await puesto(p, 'light'); await p.emulateMedia({ colorScheme: 'light' }); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(100); await puesto(p, 'light');
}]);
await Promise.all([0, 1].map(async () => { while (cola.length) await paso(...cola.shift()); }));

/* Carga por partes: pv.espera retiene la descarga completa y pv.docsFallo la hace fallar. Una a una, porque comparten el servidor. */
if (!manual && !arg('tema')) {
  docs.push({ kind: 'topic', pos: 1, data: { id: 'otro', num: 2, b: 'b1', t: 'Segundo capítulo', q: 'Otra pregunta', one: 'Otra idea', nsec: 1, clean: true, entries: [], vocab: [], rec: [] } },
    { kind: 'chunk', pos: 1, data: { t: 'otro', i: 0, html: '<h3 class="s1" id="s9">Apartado nueve</h3><p>Texto del segundo capítulo, con <a href="#glosario/apartadero">apartadero</a>.</p>', secs: [{ id: 's9', t: 'Apartado nueve', lvl: 1, txt: 'texto del segundo capítulo' }] } },
    { kind: 'gfam', pos: 0, data: { id: 'via', n: 'Vía' } }, { kind: 'gterm', pos: 0, data: { id: 'apartadero', k: 'Apartadero', fam: 'via', d: 'Ficha inventada para la prueba.', m: [['otro', 's9']] } });
  const retiene = () => { let suelta; pv.docs.length = 0; pv.docsFallo = 0; pv.espera = new Promise((r) => { suelta = r; }); return () => { pv.espera = null; suelta(); }; };
  const texto = (p, t) => p.locator('#sbody .libro p', { hasText: t }).waitFor(), completas = () => pv.docs.filter((q) => !q.includes('kind=')).length;
  let suelta = retiene();
  await paso('un capítulo se lee, y se pasa al siguiente, antes de que llegue el resto del manual', 'light', 'tema/demo', async (p) => {
    await texto(p, 'Texto para verificar'); assert.equal(completas(), 0); assert.ok(pv.docs.some((q) => /data-(>|%3E){2}t=eq\.demo/.test(q)));
    await p.locator('.dnav .nx').click(); await texto(p, 'Texto del segundo capítulo'); await p.goBack(); await texto(p, 'Texto para verificar'); await p.goForward(); await texto(p, 'Texto del segundo capítulo');
    await p.waitForFunction(() => document.querySelector('.me-host')); await p.locator('#sbody a', { hasText: 'apartadero' }).click(); assert.equal(await p.locator('.gmodal').count(), 0);
    suelta(); await p.locator('.gmodal', { hasText: 'Ficha inventada' }).waitFor(); await texto(p, 'Texto del segundo capítulo'); assert.equal(completas(), 1);
    await p.keyboard.press('Escape'); await p.locator('.gmodal').waitFor({ state: 'detached' }); await texto(p, 'Texto del segundo capítulo');
  });
  suelta = retiene();
  await paso('Ctrl K en un capítulo espera al manual y encuentra texto de otro capítulo', 'light', 'tema/demo', async (p) => {
    await p.keyboard.press('Control+k'); await p.waitForTimeout(200); assert.equal(await p.locator('.qk').count(), 0); suelta();
    await p.locator('.qk input').fill('segundo capítulo'); await p.locator('.qk-it', { hasText: 'Apartado nueve' }).click(); await texto(p, 'Texto del segundo capítulo'); assert.match(p.url(), /tema\/otro\/s9$/);
  });
  suelta = retiene(); suelta(); pv.docsFallo = 503;
  await paso('si falla el resto del manual, el capítulo se sigue leyendo', 'light', 'tema/otro/s9', async (p) => {
    await texto(p, 'Texto del segundo capítulo'); await p.waitForTimeout(1900); assert.ok(completas()); await texto(p, 'Texto del segundo capítulo'); pv.docsFallo = 0;
    await p.locator('.dback').click(); await p.locator('#tcards .card').nth(1).waitFor();
  });
  await paso('móvil: los simuladores se dibujan con su ancho también al volver a un capítulo, y no mueven el apartado ni «Atrás»', 'light', 'tema/demo', async (p) => {
    const montados = () => p.waitForFunction((n) => { const h = document.querySelector('.me-host'); return h && !h.hidden && h.shadowRoot.querySelectorAll('.sim[data-ok]').length === n; }, tipos.length);
    const anchos = () => p.locator('.sim-chart svg').evaluateAll((l) => l.map((x) => x.getAttribute('viewBox')));
    const base = pv.base + '/portfolio/area-privada.html';
    await p.setViewportSize({ width: 390, height: 850 }); await p.goto(base + '?m#/estudio/tema/demo'); await montados(); const primera = await anchos(); assert.ok(primera.length > 5);
    await p.locator('.dnav .nx').click(); await texto(p, 'Texto del segundo capítulo'); await p.locator('.dnav a').first().click(); await montados(); assert.deepEqual(await anchos(), primera);
    await p.goto(base + '?a#/estudio/tema/demo/s8'); await montados(); await p.waitForTimeout(300);
    const y = await p.locator('#s8').evaluate((e) => e.getBoundingClientRect().top); assert.ok(y > 40 && y < 200, 'apartado a ' + y);
    await p.mouse.move(200, 500); await p.mouse.wheel(0, 300); await p.waitForTimeout(300); const antes = await p.evaluate(() => scrollY);
    await p.evaluate(() => { location.hash = '#/estudio/tema/otro'; }); await texto(p, 'Texto del segundo capítulo'); await p.goBack(); await montados(); await p.waitForTimeout(300);
    assert.ok(Math.abs(await p.evaluate(() => scrollY) - antes) < 3, '«Atrás» no vuelve al punto de lectura');
  });
  await paso('un capítulo que no existe lleva a Capítulos', 'light', 'temas', async (p) => {
    await p.goto(pv.base + '/portfolio/area-privada.html?x#/estudio/tema/no-existe'); await p.locator('#tcards .card').first().waitFor(); assert.match(p.url(), /estudio\/temas$/);
  });
}
await browser.close(); pv.server.close(); pv.server.closeAllConnections();
console.log(bien + '/' + (bien + mal) + ' comprobaciones correctas.'); if (mal) process.exitCode = 1;
