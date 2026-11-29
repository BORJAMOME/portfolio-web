/* Patrones de paradas de OUIGO para el mapa, con la MISMA reconstrucción que la tabla Rutas (build-rutas.mjs ·
   ouigoFromAtlas, desde el horario oficial «Horarios OUIGO 2026-2027» integrado en capas/horarios.json).
   Así el mapa y la tabla salen de una sola cadena y conservan los dos sentidos (especificación v3, A18).
       node tools/visor/servicios/ouigo-patrones.mjs   → tools/visor/servicios/fuentes/ouigo-patrones.json */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ouigoFromAtlas} from '../../build-rutas.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const {trains, source} = ouigoFromAtlas();
const by = new Map();
for (const t of trains) {
  const k = t.stops.join('>');
  const x = by.get(k) || {stops: t.stops, days: new Set(), trains: 0};
  for (const d of t.days) x.days.add(d);
  x.trains++;
  by.set(k, x);
}
const patterns = [...by.values()].map(x => { const d = [...x.days].sort(); return {stops: x.stops, from: d[0], to: d.at(-1), days: d.length, weekdays: new Set(d.map(s => new Date(s + 'T12:00:00Z').getUTCDay())).size, trains: x.trains}; })
  .sort((a, b) => a.stops.join().localeCompare(b.stops.join()));
const out = {source: {...source, method: 'build-rutas.mjs · ouigoFromAtlas (misma reconstrucción que la tabla Rutas)'}, patterns};
const file = path.join(HERE, 'fuentes', 'ouigo-patrones.json');
fs.writeFileSync(file + '.tmp', JSON.stringify(out, null, 1));
fs.renameSync(file + '.tmp', file);
console.log(patterns.length, 'patrones OUIGO;', trains.length, 'trenes reconstruidos');
