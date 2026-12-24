import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const home = require('../../ferro-home.js');
const options = {viewerUrl:'visor-ferroviario/index.html',routesUrl:'visor-ferroviario/cabina-rutas.html',cabinaUrl:'visor-ferroviario/cabina.html'};

test('Un cero real se conserva; ausentes, strings y números no finitos no se inventan', () => {
  assert.equal(home.formatMetric({value:0,unit:'km'}).value, '0');
  for (const value of [null,undefined,'0',NaN,Infinity]) assert.equal(home.formatMetric({value}).missing,true);
  assert.deepEqual(home.formatMetric({id:'viajeros',value:661639600}),{value:'661,6',unit:'millones de viajes',missing:false});
  assert.equal(home.formatMetric({id:'cuota',value:62.3}).value,'62,3');
});
test('El resumen usa etiquetas escapadas, no enlaza fuera y conserva los ceros', () => {
  const output = home.renderMetrics({version:1,metrics:[{id:'red',value:0,unit:'km',label:'<script>error</script>',destination:'javascript:alert(1)'}]},options);
  assert.ok(output.includes('&lt;script&gt;'));
  assert.ok(!output.includes('href='));
  assert.ok(output.includes('>0</span>'));
  assert.throws(() => home.renderMetrics({version:99,metrics:[]},options));
});
test('Cada indicador lleva su contexto en la ficha de la «i»', () => {
  const data = JSON.parse(readFileSync(resolve(root,'visor-ferroviario/capas/inicio-resumen.json')));
  const html = home.renderMetrics(data, options);
  assert.equal((html.match(/role="tooltip"/g) || []).length, data.metrics.length);
  // La red cartografiada no enseña fecha de referencia en la «i» (se sustituye por los km por ancho de vía).
  for (const m of data.metrics) if (m.id !== 'red') assert.ok(html.includes(m.referenceShort || m.reference));
});
test('La imagen publicada es exactamente la imagen original del manual', {skip:!process.env.INICIO_MANUAL}, () => {
  const local = resolve(process.env.INICIO_MANUAL);
  assert.ok(readFileSync(resolve(root,'img/manuales/portada-alta-velocidad.webp')).equals(readFileSync(resolve(local,'visuales/portada-alta-velocidad.webp'))));
});

test('Plazas por coche de las series AVE: cada plano suma su total y no aparece en otras series', () => {
  const html = home.renderTrains();
  const totals = [...html.matchAll(/Plazas por coche · (\d+)/g)].map(m => +m[1]);
  // S-100, S-102, S-112, S-103 y S-106 en AVE; la S-106 se repite en Avlo.
  assert.deepEqual(totals, [347, 316, 365, 404, 507, 507]);
  for (const t of totals) assert.match(html, new RegExp('Suma ' + t + ' '));
  assert.equal((html.match(/class="ferro-home__series-full ferro-home__seatplan"/g) || []).length, 6);
});
