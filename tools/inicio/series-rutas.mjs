/* Qué rutas hace cada serie de Renfe, a partir del tiempo real oficial.
   flotaLD.json publica la unidad de cada tren en circulación («mat», p. ej. 103008 → serie 103), su origen y su
   destino. Cada ejecución suma lo que circula en ese momento a series-rutas.json, que guarda los últimos 90 días.
   La tarea .github/workflows/series-rutas.yml lo hace sola cada hora.
     node tools/inicio/series-rutas.mjs                      una captura
     node tools/inicio/series-rutas.mjs --cada=5 --veces=12  una cada 5 minutos, 12 veces
     node tools/inicio/series-rutas.mjs --fichero=x.json     suma una captura guardada
     node tools/inicio/series-rutas.mjs --acumular=x.json    tarea horaria: captura en x.json y publica los días terminados
     node tools/inicio/series-rutas.mjs --pintar             solo reescribe el bloque de ferro-home.js
   Límites: Cercanías no publica la unidad, y una ruta no vista no significa que la serie no la haga. */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..');
const URL_LD = 'https://tiempo-real.largorecorrido.renfe.com/renfe-visor/flotaLD.json';
const ledgerPath = resolve(here, 'series-rutas.json'), homePath = resolve(root, 'ferro-home.js');
const arg = n => process.argv.find(a => a.startsWith('--' + n + '='))?.slice(n.length + 3);

export function seriesOf(mat) {
  // «334003,334025,6B3»: locomotora y coches; cuenta cada serie de tres cifras una vez.
  return [...new Set(String(mat || '').split(',').map(m => m.trim()).filter(m => /^\d{6}$/.test(m)).map(m => m.slice(0, 3)))];
}
export function addCapture(ledger, capture) {
  const day = String(capture.fechaActualizacion).slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Array.isArray(capture.trenes)) throw new Error('Captura sin fecha o sin trenes');
  const push = (list, v) => { if (v && !list.includes(v)) { list.push(v); list.sort(); } };
  push(ledger.dias, day);
  for (const t of capture.trenes) for (const serie of seriesOf(t.mat)) {
    if (!t.codOrigen || !t.codDestino) continue;
    const r = ledger.rutas[[serie, t.codOrigen, t.codDestino, t.codProduct].join('|')] ||= { trenes: [], via: [] };
    push(r.trenes, day + ' ' + t.codComercial);
    push(r.via, t.codEstAnt); push(r.via, t.codEstSig);
  }
  return ledger;
}
// Une dos registros sin repetir trenes.
export function merge(a, b) {
  const union = (x, y) => [...new Set([...x, ...y])].sort(), out = { ...a, dias: union(a.dias, b.dias), rutas: { ...a.rutas } };
  for (const [k, r] of Object.entries(b.rutas)) {
    const q = out.rutas[k] || { trenes: [], via: [] };
    out.rutas[k] = { trenes: union(q.trenes, r.trenes), via: union(q.via, r.via) };
  }
  return out;
}
// Solo los días de [desde, hasta]; las rutas que se quedan sin trenes desaparecen.
export function between(ledger, from, to) {
  const ok = d => d >= from && d <= to, rutas = {};
  for (const [k, r] of Object.entries(ledger.rutas)) {
    const trenes = r.trenes.filter(t => ok(t.slice(0, 10)));
    if (trenes.length) rutas[k] = { trenes, via: r.via };
  }
  return { ...ledger, dias: ledger.dias.filter(ok), rutas };
}
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const KEEP_DAYS = 90;
// Con dos semanas de datos, una ruta vista un solo día suele ser un tren cortado por una incidencia.
export const minDays = ledger => ledger.dias.length >= 14 ? 2 : 1;
// La ficha habla de ciudades: las estaciones de una misma ciudad cuentan como un único extremo.
const CITY = [[/^Madrid/, 'Madrid'], [/^Barcelona/, 'Barcelona'], [/^Sevilla/, 'Sevilla'], [/^Val[eè]ncia-/, 'Valencia'], [/^M[aá]laga/, 'Málaga'], [/^Alicante/, 'Alicante'], [/^Bilbao/, 'Bilbao'], [/^Gij[oó]n/, 'Gijón'], [/^C[oó]rdoba/, 'Córdoba'], [/^Valladolid/, 'Valladolid'], [/^Zaragoza/, 'Zaragoza'], [/^Vigo/, 'Vigo'], [/^Salamanca/, 'Salamanca'], [/^Murcia/, 'Murcia'], [/^Albacete/, 'Albacete'], [/^San Sebasti[aá]n/, 'San Sebastián'], [/^Marseille/, 'Marsella'], [/^Lyon/, 'Lyon'], [/^Figueres/, 'Figueres'], [/^Huercal/, 'Almería (Huércal-Viator)']];
const city = n => CITY.find(([re]) => re.test(n))?.[1] || n;
// Resumen para la ficha: por serie (y «serie·avlo»), relaciones sin sentido ordenadas por trenes vistos.
export function summarize(ledger, stations) {
  const min = minDays(ledger), at = new Map(stations.map(s => [s.k, { ...s, n: city(s.n), ca: s.ca === 'Fuera de España' ? 'Francia' : s.ca }])), out = {}, missing = new Set();
  for (const [key, r] of Object.entries(ledger.rutas)) {
    const [serie, o, d, prod] = key.split('|'), a = at.get(o), b = at.get(d);
    if (!a || !b) { if (!a) missing.add(o); if (!b) missing.add(d); continue; }
    const id = serie + (prod === '28' && (serie === '106' || serie === '112') ? '·avlo' : '');
    const s = out[id] ||= { rel: new Map(), ca: new Set(), trenes: new Set() };
    const [x, y] = [a, b].sort((p, q) => p.n.localeCompare(q.n, 'es')), k = x.n + '|' + y.n;
    const rel = s.rel.get(k) || { x, y, n: new Set(), ca: new Set() };
    r.trenes.forEach(t => rel.n.add(t));
    s.rel.set(k, rel);
    for (const c of [o, d, ...r.via]) { const st = at.get(c); if (st?.ca) rel.ca.add(st.ca); }
  }
  for (const [id, s] of Object.entries(out)) {
    for (const [k, rel] of s.rel) {
      if (new Set([...rel.n].map(t => t.slice(0, 10))).size < min) { s.rel.delete(k); continue; }
      rel.n.forEach(t => s.trenes.add(t)); rel.ca.forEach(c => s.ca.add(c));
    }
    if (!s.rel.size) delete out[id];
  }
  const pt = s => s.c.map(v => Math.round(v * 100) / 100);
  return { missing: [...missing], series: Object.fromEntries(Object.entries(out).sort().map(([id, s]) => [id, {
    n: s.trenes.size, ca: [...s.ca].sort((a, b) => a.localeCompare(b, 'es')),
    r: [...s.rel.values()].sort((a, b) => b.n.size - a.n.size || a.x.n.localeCompare(b.x.n, 'es')).map(q => [q.x.n, q.y.n, q.n.size, pt(q.x), pt(q.y)])
  }])) };
}
function paint(ledger) {
  const { series, missing } = summarize(ledger, JSON.parse(readFileSync(resolve(root, 'visor-ferroviario/capas/rutas.json'), 'utf8')).estaciones);
  const block = '/* series-rutas:inicio */ {dias: ' + JSON.stringify([ledger.dias[0], ledger.dias.at(-1), ledger.dias.length]) + ', min: ' + minDays(ledger) + ', series: {\n' +
    Object.entries(series).map(([k, v]) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n  }} /* series-rutas:fin */';
  const src = readFileSync(homePath, 'utf8'), re = /\/\* series-rutas:inicio \*\/[\s\S]*?\/\* series-rutas:fin \*\//;
  if (!re.test(src)) { console.log('ferro-home.js aún no tiene el bloque series-rutas.'); return; }
  writeFileSync(homePath, src.replace(re, () => block));
  console.log(Object.keys(series).length + ' series pintadas.' + (missing.length ? ' Estaciones sin catálogo: ' + missing.join(', ') : ''));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const load = () => existsSync(ledgerPath) ? JSON.parse(readFileSync(ledgerPath, 'utf8')) : { fuente: URL_LD, dias: [], rutas: {} };
  const save = l => { l.rutas = Object.fromEntries(Object.entries(l.rutas).sort(([a], [b]) => a < b ? -1 : 1)); writeFileSync(ledgerPath, JSON.stringify(l, null, 1) + '\n'); };
  if (arg('acumular')) {
    // Tarea horaria: lo publicado + lo acumulado en la caché + la captura de ahora.
    const path = resolve(arg('acumular')), published = load();
    let all = existsSync(path) ? merge(published, JSON.parse(readFileSync(path, 'utf8'))) : published;
    try {
      const r = await fetch(URL_LD, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      all = addCapture(all, await r.json());
    } catch (e) {
      console.log('::warning::Captura fallida: ' + e.message);
      // Un fallo suelto no importa; dos días sin datos, sí.
      if (addDays(all.dias.at(-1), 2) < new Date().toISOString().slice(0, 10)) process.exitCode = 1;
    }
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }), from = addDays(today, -KEEP_DAYS);
    all = between(all, from, '9999-12-31');
    mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(all));
    const done = between(all, from, addDays(today, -1)), fresh = done.dias.filter(d => !published.dias.includes(d));
    console.log(all.dias.length + ' días acumulados · ' + (fresh.length ? 'se publican ' + fresh.join(', ') : 'sin días terminados por publicar'));
    if (fresh.length) { save(done); paint(done); }
  } else if (arg('fichero')) save(addCapture(load(), JSON.parse(readFileSync(arg('fichero'), 'utf8'))));
  else if (!process.argv.includes('--pintar')) {
    const times = Number(arg('veces') || 1), every = Number(arg('cada') || 5) * 60000;
    for (let i = 0; i < times; i++) {
      if (i) await new Promise(r => setTimeout(r, every));
      try {
        const r = await fetch(URL_LD, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const l = addCapture(load(), await r.json()); save(l);
        console.log('Captura ' + (i + 1) + '/' + times + ' · ' + Object.keys(l.rutas).length + ' relaciones por sentido');
      } catch (e) { console.error('Captura fallida: ' + e.message); if (times === 1) process.exitCode = 1; }
    }
  }
  if (!arg('acumular') && times1()) paint(load());
}
// Con varias capturas en marcha no se toca ferro-home.js: se pinta después con --pintar.
function times1() { return !(Number(arg('veces')) > 1); }
