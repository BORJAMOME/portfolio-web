/* Análisis de la oferta y de la demanda en Chromium con los datos publicados: cada tarjeta está en su página y en ninguna más, los
   indicadores van en una línea, los textos caben en su caja en cuatro anchos y los mandos de cada gráfico cambian lo que dicen. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const TIPOS = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml'};
const srv = createServer(async (q, r) => {
  const f = resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname));
  try { if (!f.startsWith(root + sep)) throw 0; const b = await readFile(f); r.writeHead(200, {'Content-Type': TIPOS[extname(f)] || 'application/octet-stream'}).end(b); } catch { r.writeHead(404).end(); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${srv.address().port}/visor-ferroviario/`;
// El reparto: una tarjeta nueva se apunta aquí, en la página de lo que mide.
const REPARTO = {
  oferta: ['c-cobertura', 'c-familia', 'c-pareto', 'c-estaciones', 'c-competencia', 'c-densidad', 's1-chart', 'c-velocidad', 's2-chart', 's2-todas', 'c-rodeo', 'c-rodeo-tabla', 'c-paradas-fam', 'c-paradas-sim', 'c-punta', 'c-horas', 'c-tramos', 'c-tramos-top',
    'c-ancho', 'c-electrica', 'c-corredores', 'c-red-mas', 'c-seguridad', 'a-catalogos'],
  demanda: ['c-viajeros', 'c-meses', 'c-punta-dem', 'c-cuota', 'c-cuota-t', 'c-ocupacion', 'c-precio', 'c-palancas', 'c-paradas-vale', 'c-coche']};
const browser = await chromium.launch(), ok = t => console.log('  ✔ ' + t);

// No cuentan un fallo de un servidor de mapas ajeno ni el bloque de letras 7680-7935, que falta en fonts/ y piden algunos nombres del norte de África.
const ajeno = u => /^https?:/.test(u) && !u.startsWith(URL_) || u.endsWith('/7680-7935.pbf');
async function abrir(pag, ancho, tema = 'light') {
  const p = await browser.newPage({viewport: {width: ancho, height: 900}, colorScheme: tema}); p.errores = [];
  p.on('pageerror', e => p.errores.push(e.message)); p.on('console', m => { const u = m.location().url || ''; if (m.type() === 'error' && !ajeno(u)) p.errores.push(m.text() + ' ' + u); });
  await p.goto(URL_ + 'analisis-' + pag + '.html');
  // Las tarjetas que se pintan al acercarse necesitan que se recorra la página.
  for (const id of REPARTO[pag]) { await p.locator('#' + id).scrollIntoViewIfNeeded(); await p.waitForFunction(x => document.getElementById(x).childElementCount > 0, id); }
  await p.waitForLoadState('networkidle'); await p.evaluate(() => scrollTo(0, 0));
  return p;
}
// Textos que se salen de su caja o de la ventana. Las cifras ocultas de las barras estrechas (.sin) no se ven.
const desbordes = p => p.evaluate(() => {
  const o = new Set();
  for (const n of document.querySelectorAll('main *')) {
    if (n.closest('.maplibregl-map,[hidden],.visually-hidden,.tb-cab,.sin,.cb-toc,.cq-kpi-w')) continue;
    const r = n.getBoundingClientRect(); if (!r.width) continue;
    const quien = n.tagName + '.' + (n.getAttribute('class') || '') + ' «' + n.textContent.trim().slice(0, 40) + '»';
    if (n.tagName === 'text') { const s = n.ownerSVGElement.getBoundingClientRect(); if (r.left < s.left - 2 || r.right > s.right + 2) o.add('gráfico: ' + quien); continue; }
    if (n.closest('svg')) continue;
    if (r.right > innerWidth + 1) o.add('ventana: ' + quien);
    else if (n.clientWidth && getComputedStyle(n).display !== 'inline' && n.scrollWidth > n.clientWidth + 2 && !n.classList.contains('cq-kpi-h')) o.add('caja: ' + quien);
  }
  return [...o];
});

try {
  for (const pag of ['oferta', 'demanda']) await Promise.all([[1440, 'light'], [1280, 'dark'], [1024, 'light'], [390, 'light']].map(async ([w, tema]) => {
    const p = await abrir(pag, w, tema);
    assert.deepEqual(await desbordes(p), [], pag + ' · ' + w + ' px'); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w);
    const filas = await p.evaluate(() => new Set([...document.querySelectorAll('#kpis .cq-kpi')].map(x => Math.round(x.getBoundingClientRect().top))).size);
    assert.equal(await p.locator('#kpis .cq-kpi').count(), 4); if (w >= 1280) assert.equal(filas, 1, 'los cuatro indicadores van en una línea');
    assert.ok(await p.locator('#alert').isHidden(), pag + ': ' + await p.locator('#alert').innerText());
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main .cb-card:not(details,.an-lisa)')].map(x => x.id)), REPARTO[pag], 'tarjetas de ' + pag);
    assert.deepEqual(await p.evaluate(() => { const l = [...document.querySelectorAll('[id]')].map(x => x.id); return l.filter((x, i) => l.indexOf(x) !== i); }), [], 'identificadores repetidos');
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('main a[href^="#"],.cb-toc a')].map(x => x.getAttribute('href')).filter(h => !document.querySelector(h))), [], 'enlaces internos sin destino');
    assert.deepEqual(p.errores, []); await p.close();
  }));
  ok('Oferta y Demanda: cada tarjeta en su página, pintada, sin textos que se salgan en cuatro anchos');

  const d = await abrir('demanda', 1440), antesD = await d.locator('#c-viajeros .cq-result').innerText();
  await d.locator('#c-viajeros .cq-seg button', {hasText: 'Acumulado'}).click(); assert.notEqual(await d.locator('#c-viajeros .cq-result').innerText(), antesD);
  const parada = await d.locator('#c-paradas-vale .an-result').innerText(); await d.locator('#p-d').selectOption({label: await d.locator('#p-d option', {hasText: /^Sevilla/}).first().innerText()});
  await d.waitForFunction(x => document.querySelector('#c-paradas-vale .an-result').textContent !== x, parada); assert.deepEqual(d.errores, []); await d.close();
  ok('Demanda: los mandos de viajeros y de la parada nueva cambian la conclusión');

  const p = await abrir('oferta', 1440), txt = s => p.locator(s).innerText();
  assert.equal(await p.locator('main img').count(), 0, 'sin logos');
  assert.doesNotMatch(await txt('#kpis'), /Cercan/); assert.doesNotMatch(await txt('#c-familia'), /Cercan/); assert.equal(await p.locator('#incidencias').count(), 0);
  ok('Sin Cercanías en los indicadores ni en el servicio, sin logos y sin avisos');

  const cambia = async (tarjeta, boton, de = '.cq-result') => {
    const antes = await txt(`${tarjeta} ${de}`); await p.locator(`${tarjeta} .cq-seg button`, {hasText: boton}).first().click();
    assert.notEqual(await txt(`${tarjeta} ${de}`), antes, tarjeta + ' · ' + boton);
  };
  await cambia('#c-cobertura', '40 o más'); await cambia('#c-pareto', 'Avant'); await cambia('#c-estaciones', 'Avant');
  await p.locator('#c-pareto input[type=range]').fill('50'); assert.match(await txt('#c-pareto .cq-chips'), /50\s%/);
  await p.locator('#c-velocidad select').first().selectOption({label: 'Sevilla'}); assert.match(await txt('#c-velocidad .cq-result'), /Sevilla/);
  ok('Los mandos de cobertura, reparto, estaciones y velocidad cambian la conclusión');

  await p.locator('#a-catalogos input[type=search]').fill('jerez'); assert.equal(await p.locator('#a-catalogos tbody tr').count(), 1);
  const tab = p.locator('#a-catalogos [role=tab]'); await tab.first().focus(); await p.keyboard.press('ArrowRight');
  assert.equal(await tab.nth(1).getAttribute('aria-selected'), 'true'); await p.locator('#a-catalogos button', {hasText: /^Ver los \d+$/}).click();
  assert.ok(await p.locator('#a-catalogos tbody tr:visible').count() >= 45);
  const i = p.locator('#c-pareto .cq-i'); await i.click(); assert.equal(await i.getAttribute('aria-expanded'), 'true'); await p.keyboard.press('Escape'); assert.equal(await i.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(p.errores, []); ok('Catálogos con búsqueda y flechas; el botón «i» se cierra con Escape');
} finally { await browser.close(); srv.close(); }
