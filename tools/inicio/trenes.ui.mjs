/* Comprueba las fichas en los dos motores reales y con la CSP de producción.
   Solo simula autenticación y datos en memoria; no escribe en Supabase.
   node tools/inicio/trenes.ui.mjs --manual=../manual-ferrocarriles --out=../manual-ferrocarriles/validacion/trenes
   INICIO_PLAYWRIGHT, INICIO_AXE e INICIO_BROWSER permiten reutilizar instalaciones. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPreview } from './preview.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.INICIO_PLAYWRIGHT || 'playwright');
const axePath = process.env.INICIO_AXE || require.resolve('axe-core/axe.min.js');
const arg = name => process.argv.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3);
const manual = arg('manual'), out = arg('out');
if (out) mkdirSync(out, { recursive: true });
const preview = await createPreview({ manual, axePath });
const browser = await chromium.launch({ executablePath: process.env.INICIO_BROWSER || undefined, headless: true });
const results = [];
async function check(name, run) {
  if (process.env.INICIO_ONLY && !new RegExp(process.env.INICIO_ONLY).test(name)) return;
  try { await run(); results.push({ name, ok: true }); console.log('OK · ' + name); }
  catch (error) { results.push({ name, ok: false, error: error.stack }); console.log('FALLO · ' + name + ' · ' + error.message.slice(0, 1000)); }
}
const modes = manual ? ['local', 'privado'] : ['privado'];
try {
  for (const mode of modes) {
    for (const width of [1440, 768, 390, 320]) {
      for (const theme of ['light', 'dark']) {
        await check(mode + ' · ' + width + ' px · ' + theme, async () => {
          const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
          const errors = [], failed = [];
          await context.addInitScript(theme => {
            localStorage.setItem('ferro_theme', theme);
            localStorage.setItem('bm_me_theme', JSON.stringify(theme));
            document.addEventListener('securitypolicyviolation', e => (window.__trainCsp ||= []).push(e.violatedDirective + ' ' + e.blockedURI));
          }, theme);
          await context.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics/, r => r.abort());
          const page = await context.newPage();
          page.on('pageerror', e => errors.push(e.message));
          page.on('response', r => { if (r.url().startsWith(preview.base) && r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
          try {
            await page.goto(preview.base + (mode === 'local' ? '/index.html' : '/portfolio/area-privada.html#/estudio'));
            const fleet = page.locator('.ferro-home__fleet');
            await fleet.waitFor();
            assert.deepEqual(await fleet.locator('.ferro-home__train h3').allTextContents(), ['AVE', 'Avlo', 'Avant', 'Intercity', 'Regional', 'Cercanías', 'Mercancías', 'Trenes turísticos']);
            // Series de la flota: las filas del conjunto abierto, una vez cada una, más las series nuevas.
            // Trenhotel (_id 37) no se muestra: sin servicio desde 2020.
            const apiIds = await fleet.locator('.ferro-home__series-id').allTextContents();
            const ids = apiIds.map(t => t.match(/_id (\d+)/)?.[1]).filter(Boolean).map(Number);
            assert.deepEqual([...ids].sort((a, b) => a - b), Array.from({ length: 38 }, (_, i) => i + 1).filter(i => i !== 37));
            // Línea de flota en las seis comerciales y en Mercancías; Turísticos no tiene series del conjunto abierto.
            assert.equal(await fleet.locator('.ferro-home__train-fleetline').count(), 7);
            assert.equal(await fleet.evaluate(e => e.nextElementSibling.classList.contains('ferro-home__stations')), true, 'El catálogo de estaciones debe seguir a los trenes');
            assert.equal(await fleet.evaluate(e => e.previousElementSibling.classList.contains('ferro-home__metrics')), true);
            assert.equal(await fleet.locator('.ferro-home__train-sources').count(), 0);
            assert.ok(!(await fleet.innerText()).includes('Fuentes de esta ficha'));
            // Las ocho tarjetas, con portada y la misma medida cuando están cerradas.
            assert.equal(await fleet.locator('.ferro-home__train-image img').count(), 8);
            const sizes = await fleet.locator('.ferro-home__train').evaluateAll(n => n.map(e => e.offsetWidth + '×' + e.offsetHeight));
            assert.equal(new Set(sizes).size, 1, 'Tarjetas de distinta medida: ' + sizes.join(', '));
            for (const card of await fleet.locator('.ferro-home__train').all()) {
              await card.scrollIntoViewIfNeeded();
              // Ilustraciones (> 2000 px) en las comerciales; en Turísticos, recortes de unos 950 px de las de Renfe y Mercancías.
              const art = card.locator('.ferro-home__train-image img');
              if (await art.count()) {
                await art.evaluate(img => img.decode());
                const small = await card.locator('[data-train-art="turisticos"],[data-train-art="mercancias"]').count();
                assert.equal(await art.evaluate((img, min) => img.complete && img.naturalWidth > min, small ? 900 : 2000), true);
              }
              const logo = card.locator('.ferro-home__train-logo');
              if (await logo.count()) {
              await logo.evaluate(img => img.decode());
              assert.ok(await logo.evaluate(img => img.complete && img.naturalWidth > 0));
              assert.ok(await card.locator('.ferro-home__train-heading').evaluate(e => {
                const title = e.querySelector('h3').getBoundingClientRect();
                const logo = e.querySelector('img').getBoundingClientRect();
                return logo.left >= title.right + 8 && logo.right <= e.getBoundingClientRect().right + 1;
              }), 'El logotipo debe quedar a la derecha del título sin solaparse');
              }
              // La apertura y el cierre funcionan con teclado sin perder el foco.
              const summary = card.locator('.ferro-home__train-details > summary');
              await summary.focus();
              await summary.press('Enter');
              assert.equal(await card.locator('.ferro-home__train-details').evaluate(e => e.open), true);
              assert.ok(await card.locator('.ferro-home__train-details table:not(.ferro-home__fares)').isVisible());
              assert.ok(await card.locator('.ferro-home__train-details table:not(.ferro-home__fares) caption').isVisible());
              assert.ok(await card.locator('.ferro-home__train-details table:not(.ferro-home__fares) tbody th[scope="row"]').count() >= 2);
              assert.equal(await summary.evaluate(e => e.getRootNode().activeElement === e), true);
              assert.notEqual(await summary.evaluate(e => getComputedStyle(e).outlineStyle), 'none');
              const overflow = await card.evaluate(e => [e, ...e.querySelectorAll('p,dl,table,summary')].filter(n => n.scrollWidth > n.clientWidth + 2).map(n => n.className || n.tagName));
              assert.deepEqual(overflow, [], 'Desbordamiento dentro de una ficha');
              await summary.press('Enter');
              assert.equal(await card.locator('.ferro-home__train-details').evaluate(e => e.open), false);
            }
            // Todas abiertas: verifica la lectura de la tabla y los enlaces en la anchura real.
            await fleet.locator('details').evaluateAll(nodes => nodes.forEach(e => { e.open = true; }));
            assert.equal(await fleet.locator('.ferro-home__train-details table:not(.ferro-home__fares):visible').count(), 8);
            // Planta de los coches en las ocho; en las que publican plazas, el dibujo suma lo mismo que la ficha.
            assert.equal(await fleet.locator('.ferro-home__plan:not(.is-series)').count(), 8);
            const seatsDrawn = n => n.map(p => [...p.querySelectorAll('.is-seat,.is-pmr')].reduce((a, e) => a + e.getAttribute('d').split('M').length - 1, 0));
            // Plazas por coche de las series AVE: cada cuadro, una plaza física (S-106 también en Avlo; S-104 en Avant).
            assert.deepEqual(await fleet.locator('.ferro-home__plan.is-series').evaluateAll(seatsDrawn), [347, 316, 365, 404, 507, 507, 237]);
            assert.deepEqual(await fleet.locator('.ferro-home__plan:not(.is-series)').evaluateAll(n => n.slice(0, 6).map(p => [...p.querySelectorAll('.is-seat,.is-pmr')].reduce((a, e) => a + e.getAttribute('d').split('M').length - 1, 0))), [404, 581, 237, 299, 261, 277]);
            // Cinco perfiles en AVE (S-100, S-102, S-112, S-103, S-106), el del S-106 en Avlo tres en Avant (S-104, S-114, S-121) tres en Intercity (S-120, S-130, S-730) siete en Regional, diecinueve en Cercanías, dos en Mercancías y cuatro turísticos.
            assert.equal(await fleet.locator('.ferro-home__profile').count(), 44);
            // Perfil del S-106: se abre en un diálogo; el coche señalado (ratón, teclado) enseña su ficha y la tecla Esc cierra.
            const prof = fleet.locator('.ferro-home__profile').nth(4);
            await prof.locator('[data-prof-open]').click();
            const dlg = prof.locator('dialog');
            assert.equal(await dlg.evaluate(d => d.open), true);
            // El diálogo queda centrado en la ventana (no pegado arriba a la izquierda).
            const off = await dlg.evaluate(d => { const r = d.getBoundingClientRect(); return [Math.abs(r.left - (innerWidth - r.right)), Math.abs(r.top - (innerHeight - r.bottom))]; });
            assert.ok(off[0] <= 2 && off[1] <= 2, 'Diálogo descentrado: ' + off);
            assert.ok(await dlg.locator('[data-prof-detail] .ferro-home__cplan').count() > 0, 'Sin plano en planta en el panel');
            await dlg.locator('[data-prof-unit="5"]').hover();
            assert.match(await dlg.locator('[data-prof-detail]:visible').innerText(), /Coche 5 · Estándar · accesible\s+28 \+ 2 PMR/);
            assert.equal(await dlg.locator('[data-prof-detail]:visible .is-pmr').count(), 2, 'Una plaza PMR dibujada por cada PMR publicada');
            await dlg.locator('.ferro-home__prof-head').hover();
            await dlg.locator('[data-prof-unit="1"]').focus();
            await page.keyboard.press('ArrowRight');
            assert.match(await dlg.locator('[data-prof-detail]:visible').innerText(), /Coche 2 · Confort/);
            await page.keyboard.press('Escape');
            assert.equal(await dlg.evaluate(d => d.open), false);
            // Rutas y zonas en todas las series; los textos retirados no vuelven.
            assert.equal(await fleet.locator('.ferro-home__routes').count(), await fleet.locator('.ferro-home__series-card').count());
            assert.ok(!/Cifras que no cuadran|Revisada 2026|Actualizada 2026|datos abiertos \(2020\)/.test(await fleet.textContent()));
            // Qué incluye cada tipo de plaza: solo en las fichas de alta velocidad (AVE, Avlo y Avant).
            assert.equal(await fleet.locator('table.ferro-home__fares:visible').count(), 3);
            // Flashcards: 29 fichas de serie con ilustración de Renfe; cargan y giran con el botón.
            const flips = fleet.locator('.ferro-home__series-card.has-art');
            assert.equal(await flips.count(), 29);
            assert.ok(await fleet.locator('.ferro-home__flip-art img').evaluateAll(imgs => Promise.all(imgs.map(i => { i.loading = 'eager'; return i.decode().then(() => i.naturalWidth > 800); })).then(r => r.every(Boolean))), 'Ilustraciones de serie');
            // Turísticos: los cuatro trenes con la misma flashcard.
            assert.equal(await fleet.locator('.ferro-home__member [data-series-flip]').count(), 4);
            const flipToggle = flips.first().locator('[data-series-flip-toggle]');
            await flipToggle.click();
            assert.equal(await flips.first().locator('[data-series-flip]').evaluate(e => e.classList.contains('is-flipped')), true);
            assert.equal(await flipToggle.textContent(), '↻ Ver los datos');
            await flipToggle.click();
            assert.equal(await flips.first().locator('[data-series-flip]').evaluate(e => e.classList.contains('is-flipped')), false);
            const badLinks = await fleet.locator('a').evaluateAll(nodes => nodes.filter(a => a.protocol !== 'https:' || !a.rel.includes('noopener')).map(a => a.href));
            assert.deepEqual(badLinks, []);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'Desbordamiento de página');
            assert.deepEqual(await page.evaluate(() => window.__trainCsp || []), []);
            assert.deepEqual(errors, []);
            assert.deepEqual(failed, []);
            await page.addScriptTag({ url: preview.base + '/__inicio_axe.js' });
            const violations = await page.evaluate(async mode => {
              const result = await axe.run({ include: mode === 'local' ? ['.ferro-home__fleet'] : [['.me-host', '.ferro-home__fleet']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
              return result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }));
            }, mode);
            assert.deepEqual(violations, []);
            if (out && [1440, 390].includes(width)) {
              await fleet.locator('details').evaluateAll(nodes => nodes.forEach(e => { e.open = false; }));
              await fleet.scrollIntoViewIfNeeded();
              await fleet.screenshot({ path: resolve(out, mode + '-' + width + '-' + theme + '.png') });
              await fleet.locator('details').first().evaluate(e => { e.open = true; });
              if (width === 390) await fleet.locator('.ferro-home__train').first().screenshot({ path: resolve(out, mode + '-' + width + '-' + theme + '-detalle.png') });
            }
          } finally { await context.close(); }
        });
      }
    }
  }
  if (manual) await check('Manual local · imágenes y fichas desde file://', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(resolve(manual, 'index.html')).href);
      assert.equal(await page.locator('.ferro-home__train').count(), 8);
      for (const img of await page.locator('.ferro-home__train-image img').all()) {
        await img.scrollIntoViewIfNeeded();
        await img.evaluate(e => e.decode());
        assert.ok(await img.evaluate(e => e.naturalWidth > (e.closest('[data-train-art="turisticos"],[data-train-art="mercancias"]') ? 900 : 2000)));
      }
      for (const logo of await page.locator('.ferro-home__train-logo').all()) {
        await logo.scrollIntoViewIfNeeded();
        await logo.evaluate(e => e.decode());
        assert.ok(await logo.evaluate(e => e.naturalWidth > 0));
      }
    } finally { await page.close(); }
  });
  await check('Fallo de indicadores · las ocho fichas siguen disponibles', async () => {
    const context = await browser.newContext();
    await context.route(/inicio-resumen\.json/, r => r.fulfill({ status: 503, body: 'Error de prueba' }));
    const page = await context.newPage();
    try {
      await page.goto(preview.base + '/portfolio/area-privada.html#/estudio');
      await page.getByRole('button', { name: 'Reintentar', exact: true }).waitFor();
      assert.equal(await page.locator('.ferro-home__train').count(), 8);
      await page.locator('.ferro-home__train summary').first().click();
      assert.ok(await page.locator('.ferro-home__train table').first().isVisible());
    } finally { await context.close(); }
  });
} finally {
  await browser.close();
  await new Promise(resolve => preview.server.close(resolve));
  if (out) writeFileSync(resolve(out, 'resultados.json'), JSON.stringify(results, null, 2));
  console.log(results.filter(r => r.ok).length + '/' + results.length + ' comprobaciones correctas.');
  if (results.some(r => !r.ok)) process.exitCode = 1;
}
