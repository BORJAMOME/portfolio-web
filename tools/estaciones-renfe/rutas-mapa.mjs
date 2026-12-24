#!/usr/bin/env node
/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/rutas-mapa.mjs: rutas y trazados del mapa de «Estaciones» → estaciones/rutas-mapa.json
   ─────────────────────────────────────────────────
     node tools/estaciones-renfe/rutas-mapa.mjs           escribe el archivo
     node tools/estaciones-renfe/rutas-mapa.mjs --check   falla si no está al día

   Sale de lo que el visor regenera cada semana (rutas.json, rutas-actividad.json, servicios.json) y de la red IGN (datos.json):
   · rutas: una por relación, con los dos sentidos juntos (trenes del laborable sumados) y las estaciones donde para;
   · tramos: vía compartida por las mismas rutas, simplificada (~100 m). En Francia y Portugal, SNCF Réseau y OpenStreetMap;
   · historico: relaciones-historicas.json, con sus fuentes. Se dibuja en discontinua: une paradas, no es un trazado.
   Líneas codificadas: [lon, lat, Δlon, Δlat, …] en diezmilésimas de grado.
   ═══════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)), OUT = join(ROOT, 'estaciones', 'rutas-mapa.json');
const read = (...f) => JSON.parse(readFileSync(join(ROOT, ...f), 'utf8')), capa = (f) => read('visor-ferroviario', 'capas', f);
const R = capa('rutas.json'), A = capa('rutas-actividad.json'), S = capa('servicios.json'), D = read('visor-ferroviario', 'datos.json'), H = read('tools', 'estaciones-renfe', 'relaciones-historicas.json');
if (A.referencia[0] !== R.referencia.semana) throw new Error('rutas.json y rutas-actividad.json no son de la misma semana');
const FEAT = D.rail.features, VAR = new Map(S.variants.map((v) => [v.id, v])), E = R.estaciones;
const TOL = 0.001, Q = 1e4;

// Sin trazado: paradas seguidas del tren o, si el horario no las trae, las estaciones unidas a la más cercana con la que hay tren directo.
function seguidas(act) {
  if (act.pasos) return act.pasos;
  const pares = act.links.filter(([a, b]) => E[a].c && E[b].c).map(([a, b]) => [a, b, Math.hypot(E[a].c[0] - E[b].c[0], E[a].c[1] - E[b].c[1])]).sort((x, y) => x[2] - y[2]), raiz = {}, fin = (i) => { while ((raiz[i] ?? i) !== i) i = raiz[i]; return i; };
  return pares.filter(([a, b]) => { const p = fin(a), q = fin(b); if (p === q) return false; raiz[p] = q; return true; });
}

/* ── rutas: ida y vuelta juntas ── */
const corto = (n) => n.replace(/-(Clara Campoamor|Almudena Grandes)$/, '').replace(/^Porto Campanha - .*/, 'Porto Campanha');
const rutas = [], byKey = new Map(), trazos = new Map();   // trazos: id de geometría → { pts, rutas }
const add = (id, pts, r) => { if (!pts || pts.length < 2) return; const t = trazos.get(id) || trazos.set(id, { pts, on: new Set() }).get(id); t.on.add(r); };
for (const x of R.rutas) {
  if (!x.sem) continue;   // en el horario, pero sin trenes esa semana
  const act = A.rutas[x.id], cer = x.id.startsWith('cer|') && x.linea, ends = [x.o, x.d].filter((i) => i != null).sort((a, b) => a - b);
  const key = cer ? x.id : [x.op, x.fam, x.marca, ...ends].join('|');
  let i = byKey.get(key);
  if (i === undefined) {
    i = rutas.length; byKey.set(key, i);
    rutas.push({ m: x.marca, f: x.fam, op: x.op, n: cer ? x.linea : ends.length === 2 ? corto(E[x.o].n) + ' – ' + corto(E[x.d].n) : x.linea.replace(/^[\s–-]+|[\s–-]+$/g, '') || x.marca, u: x.nuc || '', l: 0, s: 0, t: null, st: new Set(), ids: [] });
  }
  const r = rutas[i];
  r.l += x.lab; r.s += x.sem; if (x.durMin && (r.t === null || x.durMin < r.t)) r.t = x.durMin; r.ids.push(x.id);
  act.calls.forEach(([e, dias]) => { if (dias.some(Boolean)) r.st.add(E[e].k); });
  // trazado: el publicado; si falta, el de su variante en la red IGN; y siempre las etapas fuera de ella (Francia, Portugal)
  const ids = A.traces.routes[x.id] || [], v = x.via && VAR.get(x.via.variante); let n = 0;
  ids.filter((id) => !(id.endsWith('_INV') && ids.includes(id.slice(0, -4)))).forEach((id) => { if (A.traces.geometries[id]) { add(id, A.traces.geometries[id], i); n++; } });
  if (v) {
    if (!n) new Set(v.edges).forEach((k) => { if (FEAT[k]) { add('ign:' + k, FEAT[k].geometry.coordinates, i); n++; } });
    (v.legs_ext || []).forEach((l) => { if (l) { add(l.g, S.geometries[l.g], i); n++; } });
  }
  if (!n) { r.e = 1; seguidas(act).forEach(([a, b]) => { const [p, q] = a < b ? [a, b] : [b, a]; if (E[p].c && E[q].c) add('recta:' + p + ':' + q, [E[p].c, E[q].c], i); }); }
}

/* ── tramos: se encadenan los trozos de vía que comparten exactamente las mismas rutas ── */
const grupos = new Map(), nudo = (p) => p[0].toFixed(5) + ',' + p[1].toFixed(5);
[...trazos].sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach(([, t]) => { const k = [...t.on].sort((a, b) => a - b).join(','); (grupos.get(k) || grupos.set(k, []).get(k)).push(t.pts); });
function encadenar(list) {
  const at = new Map(), libre = new Set(list.map((_, i) => i)), out = [];
  list.forEach((g, i) => [g[0], g.at(-1)].forEach((p) => { const k = nudo(p); (at.get(k) || at.set(k, []).get(k)).push(i); }));
  const sigue = (p) => { const c = (at.get(nudo(p)) || []); return c.length === 2 ? c.find((i) => libre.has(i)) : undefined; };
  for (const i of list.keys()) {
    if (!libre.delete(i)) continue;
    let line = list[i].slice();
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      for (let j; (j = sigue(line.at(-1))) !== undefined;) { libre.delete(j); const g = list[j]; line = line.concat((nudo(g[0]) === nudo(line.at(-1)) ? g : g.slice().reverse()).slice(1)); }
      line.reverse();
    }
    out.push(line);
  }
  return out;
}
function simplificar(pts, tol) {
  const keep = new Uint8Array(pts.length), pila = [[0, pts.length - 1]], kx = Math.cos(40 * Math.PI / 180); keep[0] = keep[pts.length - 1] = 1;
  while (pila.length) {
    const [a, b] = pila.pop(), ax = pts[a][0] * kx, ay = pts[a][1], dx = pts[b][0] * kx - ax, dy = pts[b][1] - ay, L = dx * dx + dy * dy; let m = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const px = pts[i][0] * kx - ax, py = pts[i][1] - ay, u = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / L)) : 0, d = Math.hypot(px - u * dx, py - u * dy); if (d > m) { m = d; at = i; } }
    if (m > tol) { keep[at] = 1; pila.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function codificar(pts) {
  const out = []; let x = 0, y = 0;
  pts.forEach((p, i) => { const a = Math.round(p[0] * Q), b = Math.round(p[1] * Q); if (i && a === x && b === y) return; out.push(a - x, b - y); x = a; y = b; });
  return out;
}
const tramos = [];
for (const [k, list] of grupos) { const L = encadenar(list).map((g) => codificar(simplificar(g, TOL))).filter((c) => c.length > 3); if (L.length) tramos.push([k.split(',').map(Number), L]); }

/* ── contorno de España (NUTS 2 de Eurostat/GISCO, el del visor) ── */
const area = (r) => Math.abs(r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const tierra = D.regions.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p[0]))
  .filter((r) => area(r) > 0.002 && r[0][1] > 35.7).map((r) => codificar(simplificar(r, 0.004)));

const data = {
  version: 1, generado_con: 'tools/estaciones-renfe/rutas-mapa.mjs', semana: R.referencia.semana, laborable: R.referencia.laborable,
  fuentes: 'Trazado: red ferroviaria del IGN y GTFS de Renfe (CC BY 4.0); en Francia, SNCF Réseau (ODbL); en Portugal y la frontera, © colaboradores de OpenStreetMap (ODbL). Contorno: Eurostat/GISCO.',
  rutas: rutas.map(({ ids, st, ...r }) => ({ ...r, st: [...st].sort() })), tramos, tierra,
  historico: H.relaciones.map((h) => ({ n: h.nombre, r: h.entre, h: h.hasta, st: h.paradas, src: h.fuente })), mismo: H.mismo_lugar
};
const txt = JSON.stringify(data) + '\n';
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') !== txt) { console.error('estaciones/rutas-mapa.json no está al día: node tools/estaciones-renfe/rutas-mapa.mjs'); process.exit(1); }
  console.log('estaciones/rutas-mapa.json al día');
} else {
  writeFileSync(OUT, txt);
  console.log('Escrito estaciones/rutas-mapa.json', (txt.length / 1024).toFixed(0) + ' KB ·', rutas.length, 'rutas ·', tramos.length, 'grupos ·', tramos.reduce((t, x) => t + x[1].length, 0), 'líneas ·', rutas.filter((r) => r.e).map((r) => r.n).join(' / ') || 'ninguna', 'sin trazado');
}
