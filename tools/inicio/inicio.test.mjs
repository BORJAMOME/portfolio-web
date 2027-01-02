import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const home = require('../../ferro-home.js');
const options = {viewerUrl:'visor-ferroviario/index.html',routesUrl:'visor-ferroviario/cabina-rutas.html',supplyUrl:'visor-ferroviario/analisis-oferta.html',demandUrl:'visor-ferroviario/analisis-demanda.html'};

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

test('Plazas por coche: todas las series con viajeros y los trenes turísticos llevan su plano, y cada uno suma y dibuja su total', () => {
  const html = home.renderTrains();
  const totals = [...html.matchAll(/Plazas por coche · (\d+)/g)].map(m => +m[1]);
  assert.deepEqual(totals, [347, 316, 365, 404, 507, // AVE
    438, 507, // Avlo
    237, 237, 281, // Avant
    238, 299, 265, // Intercity
    237, 261, 220, 200, 127, 189, 185, // Regional
    252, 126, 169, 223, 277, 204, 234, 1008, 498, 200, 88, 64, 99, 80, 34, 76, 120, 99, 124, // Cercanías
    28, 48, 56, 64]); // turísticos
  // La configuración por coche solo está en las tarjetas de serie, no repetida en el servicio.
  assert.ok(!html.includes('Cómo se configura cada coche'));
  assert.equal((html.match(/class="ferro-home__plan"/g) || []).length, 0);
  // Cada cuadro dibujado es una plaza; en los turísticos se dibujan suites.
  const plans = html.split('ferro-home__seatplan"').slice(1).map(p => p.slice(0, p.indexOf('</details>')));
  const drawn = plans.map(p => [...p.matchAll(/class="is-(?:seat|pmr)" d="([^"]*)"/g)].reduce((a, m) => a + m[1].split('M').length - 1, 0));
  assert.deepEqual(drawn.slice(0, 39), totals.slice(0, 39));
  assert.deepEqual(plans.slice(39).map(p => (p.match(/class="is-room"/g) || []).length), [14, 24, 28, 32]);
  // Lo que no está publicado coche a coche se rotula en el propio plegable y en el texto.
  for (const p of plans) {
    if (/reparto estimado/.test(p)) assert.match(p, /Estimado: /);
    if (/reparto deducido/.test(p)) assert.match(p, /Deducido: /);
  }
  assert.equal(plans.filter(p => /· reparto estimado</.test(p)).length, 6);
  assert.equal(plans.filter(p => /· reparto deducido</.test(p)).length, 8);
  for (const t of totals) assert.match(html, new RegExp('Suma ' + t + ' '));
  assert.equal((html.match(/class="ferro-home__series-full ferro-home__seatplan"/g) || []).length, 43);
});

test('Perfiles de las series AVE: vehículos en orden, plazas del plano y longitudes que cuadran con el total', () => {
  const html = home.renderTrains();
  const blocks = html.split('<div class="ferro-home__profile">').slice(1).map(b => b.slice(0, b.indexOf('</dialog></div>')));
  // S-100, S-102, S-112, S-103 y S-106 en AVE; S-112 y S-106 en Avlo; S-104, S-114 y S-121 en Avant; S-120, S-130 y S-730 en Intercity; siete series en Regional; diecinueve en Cercanías (la 592 repite el perfil de Regional) las dos locomotoras de Mercancías y los cuatro trenes turísticos.
  assert.equal(blocks.length, 45);
  const expected = [
    {n: 10, heads: 2, seats: [41, 39, 54, 0, 56, 56, 56, 45], total: '200,15'},
    {n: 14, heads: 2, seats: [24, 21, 26, 26, 24, 0, 21, 36, 36, 36, 36, 30], total: '200'},
    {n: 14, heads: 2, seats: [24, 21, 26, 40, 34, 0, 24, 40, 40, 40, 40, 36], total: '200,24'},
    {n: 8, heads: 0, seats: [37, 50, 53, 0, 66, 70, 72, 56], total: '200'},
    {n: 14, heads: 2, seats: [44, 36, 49, 49, 30, 0, 49, 49, 49, 49, 49, 54], total: '202'},
    {n: 14, heads: 2, seats: [36, 32, 40, 40, 34, 36, 24, 40, 40, 40, 40, 36], total: '200,24'},
    null,
    {n: 4, heads: 0, seats: [31, 68, 74, 64], total: '107,1'},
    {n: 4, heads: 0, seats: [31, 68, 74, 64], total: '107,9'},
    {n: 4, heads: 0, seats: [76, 49, 80, 76], total: '107,36'},
    {n: 4, heads: 0, seats: [55, 27, 76, 80], total: '107,36'},
    {n: 13, heads: 2, seats: [14, 23, 26, 0, 36, 36, 36, 36, 36, 36, 20], total: '184,158'},
    {n: 13, heads: 2, vans: 2, seats: [23, 26, 0, 36, 36, 36, 36, 36, 36], total: '185,6'},
    {n: 3, heads: 0, seats: [78, 80, 79], total: '78,53'},
    {n: 5, heads: 0, seats: [60, 56, 29, 56, 60], total: '98,97'},
    {n: 3, heads: 0, seats: [60, 80, 80], total: '79,59'},
    {n: 3, heads: 0, seats: [62, 76, 62], total: '70,214'},
    {n: 2, heads: 0, seats: [63, 64], total: '47,348'},
    {n: 3, heads: 0, seats: [63, 64, 62], total: '75,93'},
    {n: 3, heads: 0, seats: [68, 53, 64], total: '75,93'},
    {n: 4, heads: 0, seats: [63, 63, 63, 63], total: '97,72'},
    {n: 2, heads: 0, seats: [63, 63], total: '44,8'},
    {n: 3, heads: 0, seats: [63, 43, 63], total: '65,55'},
    {n: 4, heads: 0, seats: [63, 54, 43, 63], total: '80,3'},
    {n: 5, heads: 0, seats: [63, 54, 43, 54, 63], total: '98,05'},
    {n: 3, heads: 0, seats: [66, 72, 66], total: '75,993'},
    {n: 3, heads: 0, seats: [78, 78, 78], total: '75,993'},
    {n: 6, heads: 0, seats: [128, 188, 188, 188, 188, 128], total: '159,4'},
    {n: 3, heads: 0, seats: [128, 188, 182], total: '80,58'},
    {n: 3, heads: 0, seats: [62, 76, 62], total: '70,214'},
    {n: 2, heads: 0, seats: [40, 48], total: '36,14'},
    {n: 2, heads: 0, seats: [30, 34], total: '34,3'},
    {n: 2, heads: 0, seats: [51, 48], total: '35,29'},
    {n: 2, heads: 0, seats: [40, 40], total: '35'},
    {n: 1, heads: 0, seats: [34], total: '17'},
    {n: 2, heads: 0, seats: [38, 38], total: '30,48'},
    {n: 3, heads: 0, seats: [38, 44, 38], total: '45,72'},
    {n: 2, heads: 0, seats: [48, 51], total: '35,3'},
    {n: 3, heads: 0, seats: [46, 39, 39], total: '48'},
    {n: 1, heads: 0, loco: 1, seats: [0], total: '18,9'},
    {n: 1, heads: 0, loco: 1, seats: [0], total: '20,7'},
    {n: 14, heads: 0, ends: 1, seats: [0, 0, 4, 4, 4, 4, 4, 4, 4, 0, 0, 0, 0, 0], total: null},
    {n: 10, heads: 0, ends: 1, seats: [8, 8, 8, 8, 8, 8, 0, 0, 0, 0], total: null},
    {n: 7, heads: 0, ends: 1, seats: [0, 0, 0, 14, 14, 14, 14], total: null},
    {n: 14, heads: 0, ends: 1, seats: [0, 0, 12, 12, 8, 8, 8, 8, 8, 0, 0, 0, 0, 0], total: null}];
  blocks.forEach((block, j) => {
    const e = expected[j];
    if (!e) return;
    const units = [...block.matchAll(/data-prof-unit="(\d+)"[^>]*aria-label="([^"]+)"/g)];
    assert.deepEqual(units.map(u => +u[1]), Array.from({length: e.n}, (_, i) => i));
    const heads = units.filter(u => /^Cabeza motriz/.test(u[2]));
    assert.equal(heads.length, e.heads);
    if (e.heads) { assert.match(units[0][2], /^Cabeza motriz 1/); assert.match(units[e.n - 1][2], /^Cabeza motriz 2/); }
    else if (e.ends) assert.ok(!units.some(u => /con cabina/.test(u[2])), 'Coches remolcados, sin cabina');
    else if (e.loco) assert.match(units[0][2], /^Locomotora\. Eléctrica, /);
    else { assert.match(units[0][2], /con cabina/); assert.match(units[e.n - 1][2], /con cabina/); }
    assert.equal(units.filter(u => /^Furgón generador/.test(u[2])).length, e.vans || 0);
    const seats = units.filter(u => !/^(Cabeza|Furgón)/.test(u[2])).map(u => { const m = u[2].match(/\. (\d+)(?: \+ (\d+) PMR)? plazas/); return m ? +m[1] + (+m[2] || 0) : 0; });
    assert.deepEqual(seats, e.seats);
    if (e.total === null) {
      // Sin longitudes publicadas: dibujo esquemático, que lo dice en cada coche y en la cota.
      assert.equal(units.filter(u => /Longitud no publicada/.test(u[2])).length, e.n);
      assert.match(block, new RegExp(e.n + ' vehículos · sin escala'));
    } else {
    const len = units.reduce((a, u) => a + parseFloat(u[2].match(/Longitud ([\d,]+) m/)[1].replace(',', '.')), 0);
    const total = parseFloat(e.total.replace(',', '.'));
    assert.ok(Math.abs(len - total) < 1.5, 'Suma de longitudes ' + len + ' frente a ' + total);
    assert.match(block, new RegExp((e.n === 1 ? 'vehículo · ' : 'vehículos · ') + e.total + ' m'));
    }
    // Cada vehículo tiene su ficha (oculta hasta señalarlo) y la nota separa lo verificado de lo estimado o supuesto.
    assert.equal((block.match(/data-prof-detail="\d+" hidden/g) || []).length, e.n);
    assert.match(block, /Verificado: /);
    assert.match(block, /Estimado: |Supuesto: /);
    assert.ok(!/style=/.test(block), 'Sin estilos en línea (CSP)');
  });
  assert.equal(blocks[6], blocks[4]);
  assert.equal(blocks[29], blocks[16]);
  // Sin reparto publicado, cada coche dice que sus plazas son estimadas o deducidas.
  assert.match(blocks[13], /78 plazas · filas 2\+2 · estimado/);
  assert.match(blocks[13], /estimadas a partir del total del tren/);
  assert.match(blocks[21], /63 plazas · filas 2\+2 · deducido/);
  assert.ok(!/(estimado|deducido)[.<]/.test(blocks[8]));
});
