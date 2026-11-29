/* Conciliación del anexo A de la especificación v3: 482 recorridos por categoría y sentido y 1.602 números,
   tal como se aportaron (anexo-a-original.md). Genera:
   - anexo-a.json: el listado original como datos (números como TEXTO, sin completar ceros).
   - registro.json y REGISTRO.md: un registro por recorrido con fuente, fecha, IDs canónicos y estado.
   Regla de cotejo (documentada, no altera el dato de origen): un número aportado coincide con un tren del GTFS si
   son iguales tras quitar los ceros a la izquierda. Una coincidencia numérica no prueba ruta, sentido ni vigencia:
   el estado «Verificado» exige además extremos y familia coherentes. Una ausencia NO acredita retirada.
       node tools/visor/conciliacion/conciliar.mjs [--gtfs <renfe-avld.zip>] [--check] */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readGtfs} from '../../rutas/gtfs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const GTFS = opt('--gtfs', path.resolve(ROOT, '../manual-ferrocarriles/mapa/gtfs/2026-11-28/renfe-avld.zip'));
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const key = n => String(n).trim().replace(/^0+(?=\d)/, '');

/* 1. Listado original */
const md = fs.readFileSync(path.join(HERE, 'anexo-a-original.md'), 'utf8').split(/\r?\n/);
const routes = []; let group = null;
for (const line of md) {
  const h = /^## (AVE|AVLO|Intercity|Avant|Regional)\s*$/.exec(line); if (h) { group = h[1]; continue; }
  const m = /^\| (.+?) → (.+?) \| (.+?) \|$/.exec(line);
  if (m && group) routes.push({grupo: group, origen: m[1].trim(), destino: m[2].trim(), numeros: m[3].split(',').map(x => x.trim()).filter(Boolean)});
}
const totals = {}; for (const r of routes) { totals[r.grupo] ??= {recorridos: 0, numeros: 0}; totals[r.grupo].recorridos++; totals[r.grupo].numeros += r.numeros.length; }
const EXPECTED = {AVE: [57, 235], AVLO: [16, 29], Intercity: [69, 127], Avant: [39, 273], Regional: [301, 938]};
for (const [g, [r, n]] of Object.entries(EXPECTED)) if (totals[g]?.recorridos !== r || totals[g]?.numeros !== n) throw new Error('El anexo no cuadra en ' + g + ': ' + JSON.stringify(totals[g]));
const allNumbers = routes.flatMap(r => r.numeros);
if (routes.length !== 482 || allNumbers.length !== 1602) throw new Error('Se esperaban 482 recorridos y 1.602 números');
fs.writeFileSync(path.join(HERE, 'anexo-a.json'), JSON.stringify({fuente: 'Especificación v3, anexo A (28-11-2026)', recorridos: routes.length, numeros: allNumbers.length, totales: totals, routes}, null, 1));

/* 2. GTFS oficial: trenes por número */
const g = readGtfs(GTFS);
const sha = crypto.createHash('sha256').update(fs.readFileSync(GTFS)).digest('hex');
const stopName = new Map(g.stops.map(s => [s.stop_id.trim(), s.stop_name.trim()]));
const routeName = new Map(g.routes.map(r => [r.route_id.trim(), r.route_short_name.trim()]));
const first = new Map(), last = new Map();
{ const st = g.stop_times; const ord = new Map();
  for (let i = 0; i < st.trip_id.length; i++) { const t = st.trip_id[i], q = +st.stop_sequence[i], s = st.stop_id[i].trim();
    const o = ord.get(t) || {min: Infinity, max: -Infinity}; if (q < o.min) { o.min = q; first.set(t, s); } if (q > o.max) { o.max = q; last.set(t, s); } ord.set(t, o); } }
const byNumber = new Map();
for (const t of g.trips) { const n = key(t.trip_short_name || ''); if (!n) continue;
  if (!byNumber.has(n)) byNumber.set(n, []);
  byNumber.get(n).push({brand: routeName.get(t.route_id.trim()), origin: stopName.get(first.get(t.trip_id)), destination: stopName.get(last.get(t.trip_id))}); }
const dates = [...g.calendar.map(c => c.start_date), ...g.calendar.map(c => c.end_date)].filter(Boolean).sort();

/* 3. Mapa: variantes de servicios.json por número */
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'visor-ferroviario/capas/servicios.json'), 'utf8'));
const varByNumber = new Map();
for (const v of S.variants) for (const n of v.numbers || []) { const k = key(n); if (!varByNumber.has(k)) varByNumber.set(k, []); varByNumber.get(k).push(v); }
const FAMILY = {AVE: ['AVE', 'AVE EUROMED'], AVLO: ['AVLO'], Intercity: ['INTERCITY'], Avant: ['AVANT', 'AVANT EXP'], Regional: ['REGIONAL']};
const ALIAS = [['madrid atocha', 'madrid puerta de atocha'], ['figueres vilafant', 'figueres vilafant'], ['alicante', 'alicante alacant'], ['valencia estacio del nord', 'valencia estacio del nord'], ['valencia joaquin sorolla', 'valencia joaquin sorolla'], ['marseille st charles', 'marseille st charles'], ['lyon part dieu', 'lyon part dieu']];
const sameStation = (a, b) => { const x = norm(a), y = norm(b || ''); if (!y) return false; if (y.includes(x) || x.includes(y)) return true;
  const xs = x.split(' ').filter(w => w.length > 2), ys = new Set(y.split(' ')); return xs.length && xs.filter(w => ys.has(w)).length >= Math.min(2, xs.length); };

// Renumeraciones comprobadas (no es una regla de cotejo: cada caso se coteja a mano con dos ediciones del GTFS).
const RENUMERADOS = {
  '35035': {actual: '13035', evidencia: 'GTFS Renfe AV/LD del 16-11-2026 (renfe-avld-2026-11-16.zip): 35035 Jaén 16:44 → Cádiz 22:30, 17 paradas, diario hasta el 24-01-2027; en el del 28-11-2026 ese mismo horario y paradas son el 13035'},
  '35083': {actual: '13083', evidencia: 'GTFS Renfe AV/LD del 16-11-2026: 35083 Jaén 14:23 → Cádiz 20:18, 20 paradas, diario hasta el 24-01-2027; en el del 28-11-2026 ese mismo horario y paradas son el 13083'}};
const registro = routes.map((r, i) => {
  const found = r.numeros.filter(n => byNumber.has(key(n)));
  const renum = r.numeros.filter(n => !byNumber.has(key(n)) && RENUMERADOS[n] && byNumber.has(key(RENUMERADOS[n].actual)));
  const missing = r.numeros.filter(n => !byNumber.has(key(n)) && !renum.includes(n));
  const trains = found.flatMap(n => byNumber.get(key(n)));
  // Cada número debe tener al menos una circulación con los extremos aportados; las demás son variantes parciales de fecha.
  const endsOk = n => byNumber.get(key(n)).some(t => sameStation(r.origen, t.origin) && sameStation(r.destino, t.destination));
  const ends = found.length && found.every(endsOk);
  const partial = [...new Set(trains.filter(t => !(sameStation(r.origen, t.origin) && sameStation(r.destino, t.destination))).map(t => t.origin + ' → ' + t.destination))];
  const fam = trains.length && trains.every(t => FAMILY[r.grupo].includes(String(t.brand).toUpperCase()));
  const variants = [...new Set(r.numeros.flatMap(n => (varByNumber.get(key(n)) || []).map(v => v.id)))];
  const vs = variants.map(id => S.variants.find(v => v.id === id));
  const pend = vs.reduce((a, v) => a + (v.pending_segments || 0), 0), segs = vs.reduce((a, v) => a + (v.segments || 0), 0);
  let estado, correccion = null;
  if (missing.length) estado = 'Pendiente de verificación';
  else if (renum.length && ends && fam) { estado = 'Corregido'; correccion = 'Renumerado en el GTFS: ' + renum.map(n => n + ' → ' + RENUMERADOS[n].actual + ' (' + RENUMERADOS[n].evidencia + ')').join('; '); }
  else if (ends && fam) estado = 'Verificado';
  else { estado = 'Corregido'; correccion = !fam ? 'Marca publicada en el GTFS: ' + [...new Set(trains.map(t => t.brand))].join(', ') : 'Números sin circulación con esos extremos: ' + found.filter(n => !endsOk(n)).join(', ') + ' · extremos en el GTFS: ' + [...new Set(trains.map(t => t.origin + ' → ' + t.destination))].join(' | '); }
  return {n: i + 1, grupo: r.grupo, origen: r.origen, destino: r.destino, numeros: r.numeros, encontrados_gtfs: found.length, sin_coincidencia: missing,
    marcas_gtfs: [...new Set(trains.map(t => t.brand))], ids_canonicos: variants, operadores: [...new Set(vs.map(v => v.operator))],
    categoria_visor: [...new Set(vs.map(v => v.categories.join('+')))], alias: [...new Set(vs.flatMap(v => v.aliases || []))],
    cobertura_geometrica: vs.length ? (pend ? pend + ' de ' + segs + ' etapas pendientes' : 'completa en España' + (vs.some(v => v.international) ? '; tramo exterior pendiente' : '')) : 'sin variante en el mapa',
    vigencia: vs.length ? [...new Set(vs.map(v => v.validity ? v.validity.from + '…' + v.validity.to : 'sin calendario'))] : [],
    variantes_parciales: partial, aviso: vs.find(v => v.notice)?.notice?.text || null, fuente: 'Renfe GTFS AV/LD/MD · sha256 ' + sha.slice(0, 12), fecha: '2026-11-28', estado, correccion};
});
const count = k => registro.filter(r => r.estado === k).length;
const resumen = {recorridos: registro.length, numeros: allNumbers.length, numeros_en_gtfs: allNumbers.filter(n => byNumber.has(key(n))).length,
  numeros_en_mapa: allNumbers.filter(n => varByNumber.has(key(n))).length, sin_coincidencia_gtfs: allNumbers.filter(n => !byNumber.has(key(n))),
  estados: {Verificado: count('Verificado'), Corregido: count('Corregido'), 'Histórico o retirado': count('Histórico o retirado'), 'Pendiente de verificación': count('Pendiente de verificación')},
  gtfs: {archivo: path.basename(GTFS), sha256: sha, calendario: dates[0] + '…' + dates.at(-1)}, regla: 'coincidencia por número sin ceros a la izquierda; Verificado exige extremos y marca coherentes'};
const byGroup = Object.fromEntries(Object.keys(EXPECTED).map(gr => [gr, {aportados: routes.filter(r => r.grupo === gr).flatMap(r => r.numeros).length, gtfs: routes.filter(r => r.grupo === gr).flatMap(r => r.numeros).filter(n => byNumber.has(key(n))).length, mapa: routes.filter(r => r.grupo === gr).flatMap(r => r.numeros).filter(n => varByNumber.has(key(n))).length}]));
const out = {resumen: {...resumen, por_grupo: byGroup}, registro};
if (args.includes('--check')) { const prev = JSON.parse(fs.readFileSync(path.join(HERE, 'registro.json'), 'utf8')); if (prev.registro.length !== 482) process.exit(1); console.log('registro ok'); process.exit(0); }
fs.writeFileSync(path.join(HERE, 'registro.json'), JSON.stringify(out, null, 1));
const lines = ['# Conciliación del anexo A (482 recorridos, 1.602 números)', '', 'Generado por `node tools/visor/conciliacion/conciliar.mjs`. GTFS: ' + resumen.gtfs.archivo + ' (sha256 ' + sha.slice(0, 16) + '…, calendario ' + resumen.gtfs.calendario + ').', '',
  '| Grupo | Aportados | En el GTFS | En el mapa |', '|---|---:|---:|---:|', ...Object.entries(byGroup).map(([k, v]) => `| ${k} | ${v.aportados} | ${v.gtfs} | ${v.mapa} |`),
  `| Total | ${resumen.numeros} | ${resumen.numeros_en_gtfs} | ${resumen.numeros_en_mapa} |`, '',
  'Estados: ' + Object.entries(resumen.estados).map(([k, v]) => k + ' ' + v).join(' · ') + '.', '',
  'Sin coincidencia en el GTFS (no prueba retirada): ' + resumen.sin_coincidencia_gtfs.join(', ') + '.', '',
  '| # | Grupo | Recorrido | Números | Estado | Cobertura | Nota |', '|---:|---|---|---|---|---|---|',
  ...registro.map(r => `| ${r.n} | ${r.grupo} | ${r.origen} → ${r.destino} | ${r.numeros.join(', ')} | ${r.estado} | ${r.cobertura_geometrica} | ${[r.correccion, r.sin_coincidencia.length ? 'sin coincidencia: ' + r.sin_coincidencia.join(', ') : '', r.aviso ? 'aviso CP' : ''].filter(Boolean).join('; ')} |`)];
fs.writeFileSync(path.join(HERE, 'REGISTRO.md'), lines.join('\n') + '\n');
console.log(JSON.stringify({...resumen, por_grupo: byGroup}, null, 1));
