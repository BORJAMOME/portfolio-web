/* Accesibilidad (axe, WCAG 2.2 AA) de Inicio, los listados y los capítulos del Manual, en claro y oscuro, y tema según el sistema.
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
const docs = await (await fetch(pv.base + '/__inicio_docs')).json();
const tipos = [...readFileSync(new URL('../../manual-estudio/simuladores.js', import.meta.url), 'utf8').match(/var KINDS = \{(.*)\};/)[1].matchAll(/(\w+):(?=\w)/g)].map((m) => m[1]);
/* Cifras y nombres inventados: solo sirven para que estos simuladores arranquen. */
const modelo = { population: 10000, rate: 0.5, beta: 0.05, valueTime: 10, lambda: 0.1, theta: 0.1, origin: 'A', note: 'Datos inventados.',
  destinations: [{ id: 'B', attraction: 60, resistance: 10 }, { id: 'C', attraction: 40, resistance: 20 }],
  modes: ['train', 'car', 'bus', 'plane'].map((id, i) => ({ id, name: 'Modo ' + (i + 1), available: true, price: 10 + 5 * i, other: 1, board: 60 + 10 * i, access: 10, wait: 5, purchase: 2 })),
  routes: ['direct', 'transfer'].map((id, i) => ({ id, name: 'Ruta ' + (i + 1), available: true, board: 60, link: 10 * i, penalty: 5 * i, extra: 0 })) };
const datos = { generacion: { ...modelo, reference: modelo }, organigrama: { tipos: [{ id: 'tutela', l: 'Tutela' }], niveles: [{ id: 'uno', l: 'Nivel uno' }, { id: 'dos', l: 'Nivel dos' }], nota: 'Datos inventados.',
  nodos: [{ id: 'a', nivel: 'uno', nombre: 'Entidad A', corto: 'A', funciones: ['Función'] }, { id: 'b', nivel: 'dos', nombre: 'Entidad B', corto: 'B', depende: '', funciones: ['Función'] }], rel: [{ a: 'a', b: 'b', t: 'tutela', l: 'depende de' }], preguntas: [{ q: '¿Quién hace qué?', r: ['a'], ids: ['a'] }] } };
if (!manual) docs.find((d) => d.kind === 'chunk').data.html += '<div class="rcards">' + ['naranja', 'verde', 'azul', 'ambar'].map((c) => `<article class="rcard rc-${c}"><header><span class="rsig">ABC</span><div><h5>Red de prueba</h5><p class="rter">Territorio</p></div></header><dl><div><dt>Dato</dt><dd>Texto</dd></div></dl></article>`).join('') + '</div>'
  + tipos.map((k) => `<figure class="sim-fig"><div class="sim sim-${k} est-skip">${datos[k] ? `<div class="sim-data">${JSON.stringify(datos[k])}</div>` : ''}<p class="sim-ns">Simulador</p></div></figure>`).join('');
const rutas = ['', 'temas', 'indicadores', 'glosario', ...docs.filter((d) => d.kind === 'topic').map((d) => 'tema/' + d.data.id)];
const browser = await chromium.launch(); let bien = 0, mal = 0;

async function paso(nombre, tema, ruta, fn) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: 850 }, reducedMotion: 'reduce', colorScheme: tema }), errores = [];
  try {
    await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await ctx.route('**/__inicio_docs', (r) => r.fulfill({ json: docs }));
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
await browser.close(); pv.server.close(); pv.server.closeAllConnections();
console.log(bien + '/' + (bien + mal) + ' comprobaciones correctas.'); if (mal) process.exitCode = 1;
