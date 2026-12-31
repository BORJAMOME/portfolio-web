/* Cabina en Chromium con los datos publicados: seis indicadores en una línea, nada de Cercanías ni de titulares, textos dentro de
   su caja en cuatro anchos, y los mandos de cada gráfico cambian lo que dicen. */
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
const URL_ = `http://127.0.0.1:${srv.address().port}/visor-ferroviario/cabina.html`;
const browser = await chromium.launch(), ok = t => console.log('  ✔ ' + t);

async function abrir(ancho, tema = 'light') {
  const p = await browser.newPage({viewport: {width: ancho, height: 900}, colorScheme: tema}); p.errores = [];
  p.on('pageerror', e => p.errores.push(e.message)); p.on('console', m => { if (m.type() === 'error') p.errores.push(m.text()); });
  await p.goto(URL_); await p.waitForSelector('#a-catalogos table');
  return p;
}
// Textos que se salen de su caja o de la ventana. Las cifras ocultas de las barras estrechas (.sin) no se ven.
const desbordes = p => p.evaluate(() => {
  const o = new Set();
  for (const n of document.querySelectorAll('main *')) {
    if (n.closest('[hidden],.visually-hidden,.tb-cab,.sin,.cb-toc,.cq-kpi-w')) continue;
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
  await Promise.all([[1440, 'light'], [1280, 'dark'], [1024, 'light'], [390, 'light']].map(async ([w, tema]) => {
    const p = await abrir(w, tema);
    assert.deepEqual(await desbordes(p), [], w + ' px'); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), w);
    const filas = await p.evaluate(() => new Set([...document.querySelectorAll('#kpis .cq-kpi')].map(x => Math.round(x.getBoundingClientRect().top))).size);
    assert.equal(await p.locator('#kpis .cq-kpi').count(), 6); if (w >= 1280) assert.equal(filas, 1, 'los seis indicadores van en una línea');
    assert.deepEqual(p.errores, []); await p.close();
  }));
  ok('Cuatro anchos: ningún texto se sale y los seis indicadores caben en una línea');

  const p = await abrir(1440), txt = s => p.locator(s).innerText();
  assert.equal(await p.locator('main img').count(), 0, 'sin logos');
  assert.doesNotMatch(await txt('#kpis'), /Cercan/); assert.doesNotMatch(await txt('#c-familia'), /Cercan/); assert.equal(await p.locator('#incidencias').count(), 0);
  ok('Sin Cercanías en los indicadores ni en el servicio, sin logos y sin avisos');

  const cambia = async (tarjeta, boton, de = '.cq-result') => {
    const antes = await txt(`${tarjeta} ${de}`); await p.locator(`${tarjeta} .cq-seg button`, {hasText: boton}).first().click();
    assert.notEqual(await txt(`${tarjeta} ${de}`), antes, tarjeta + ' · ' + boton);
  };
  await cambia('#c-mapa', '40 o más'); await cambia('#c-pareto', 'Avant'); await cambia('#c-estaciones', 'Avant'); await cambia('#c-demanda', 'Acumulado');
  await p.locator('#c-pareto input[type=range]').fill('50'); assert.match(await txt('#c-pareto .cq-chips'), /50\s%/);
  await p.locator('#c-velocidad select').first().selectOption({label: 'Sevilla'}); assert.match(await txt('#c-velocidad .cq-result'), /Sevilla/);
  ok('Los mandos de cobertura, reparto, estaciones, velocidad y viajeros cambian la conclusión');

  await p.locator('#a-catalogos input[type=search]').fill('jerez'); assert.equal(await p.locator('#a-catalogos tbody tr').count(), 1);
  const tab = p.locator('#a-catalogos [role=tab]'); await tab.first().focus(); await p.keyboard.press('ArrowRight');
  assert.equal(await tab.nth(1).getAttribute('aria-selected'), 'true'); await p.locator('#a-catalogos button', {hasText: /^Ver los \d+$/}).click();
  assert.ok(await p.locator('#a-catalogos tbody tr:visible').count() >= 45);
  const i = p.locator('#c-pareto .cq-i'); await i.click(); assert.equal(await i.getAttribute('aria-expanded'), 'true'); await p.keyboard.press('Escape'); assert.equal(await i.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(p.errores, []); ok('Catálogos con búsqueda y flechas; el botón «i» se cierra con Escape');
} finally { await browser.close(); srv.close(); }
