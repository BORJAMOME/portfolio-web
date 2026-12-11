/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/cartociudad.mjs: contraste de las estaciones con CartoCiudad (IGN)
   ─────────────────────────────────────────────────
     node tools/estaciones-renfe/cartociudad.mjs          → consulta solo las estaciones nuevas o con coordenadas cambiadas
     node tools/estaciones-renfe/cartociudad.mjs --all    → vuelve a consultarlas todas

   Geocodificación inversa (coordenadas → código postal, municipio y provincia) con el servicio público del IGN.
   Guarda las respuestas en tools/estaciones-renfe/cartociudad.json (caché versionada): así build.mjs es
   reproducible y no depende de la red. Solo estaciones con país ESPAÑA (CartoCiudad cubre España).
   ═══════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const CACHE = join(HERE, 'cartociudad.json');
const ALL = process.argv.includes('--all');

const w = {}; new Function('window', readFileSync(join(ROOT, 'estaciones', 'renfe.js'), 'utf8'))(w);
const D = w.RenfeEstaciones, C = Object.fromEntries(D.cols.map((k, i) => [k, i]));
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : { source: 'CartoCiudad (IGN), reverseGeocode', stations: {} };

const todo = D.rows.filter((r) => r[C.pais] === 'ESPAÑA').filter((r) => {
  const c = cache.stations[r[C.codigo]];
  return ALL || !c || c.lat !== r[C.lat] || c.lon !== r[C.lon];
});
console.log(todo.length + ' estaciones por consultar');
let done = 0, fails = 0;
async function one(r) {
  const url = 'https://www.cartociudad.es/geocoder/api/geocoder/reverseGeocode?lon=' + r[C.lon] + '&lat=' + r[C.lat];
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 204) { cache.stations[r[C.codigo]] = { lat: r[C.lat], lon: r[C.lon], found: false, date: new Date().toISOString().slice(0, 10) }; return; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      cache.stations[r[C.codigo]] = { lat: r[C.lat], lon: r[C.lon], found: true, cp: j.postalCode || '', muni: j.muni || '', prov: j.province || '', date: new Date().toISOString().slice(0, 10) };
      return;
    } catch (e) { if (i === 2) { fails++; console.error('  ' + r[C.codigo] + ': ' + e.message); } await new Promise((s) => setTimeout(s, 800)); }
  }
}
const queue = todo.slice();
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { await one(queue.shift()); if (++done % 100 === 0) console.log('  ' + done); } }));
cache.updated = new Date().toISOString().slice(0, 10);
cache.stations = Object.fromEntries(Object.entries(cache.stations).sort());
writeFileSync(CACHE, JSON.stringify(cache, null, 1) + '\n');
console.log('Hecho: ' + done + ' consultadas, ' + fails + ' fallidas. Caché: tools/estaciones-renfe/cartociudad.json');
if (fails) process.exit(1);
