#!/usr/bin/env node
/* Velocidad máxima por tramo del IGN, para «Colorear por → Velocidad máxima» del visor.

   Fuentes, en este orden:
   1. RINF (registro europeo de infraestructura, ERA): velocidad máxima permitida que declara Adif en cada sección de
      línea (entre dos puntos de explotación). Instantánea en tools/visor/velocidades/rinf-es.json (descargar-rinf.mjs).
      Si las vías de una sección tienen velocidades distintas, se toma la mayor.
   2. OpenStreetMap (`maxspeed`, comunitario): solo donde el RINF no da el dato (Adif lo declara «aún no disponible»
      en parte de la red) y en las redes que no son de Adif. Caché local (descargar-osm.mjs).

   Cómo se lleva una sección del RINF a los tramos IGN: camino más corto por la red IGN entre sus dos extremos, con
   preferencia por los tramos de su misma línea. Solo se acepta si mide lo que declara el RINF (±8 % o ±600 m), o
   ±25 % si todo el camino va por su línea (la coordenada de algún punto del RINF está desplazada).
   OSM: el valor que cubre más longitud del tramo, con la vía a menos de 15 m, paralela y del mismo ancho.

   Salida: visor-ferroviario/capas/velocidades.json   ·   node tools/visor/build-velocidades.mjs [--solo-rinf] [--check] [--informe]
   --solo-rinf deja en «Sin dato» lo que el RINF no trae, sin usar OSM.
   --check no necesita la caché de OSM: comprueba la coherencia del archivo publicado. */
import {existsSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url)), V = join(AQUI, "..", "..", "visor-ferroviario");
const OUT = join(V, "capas", "velocidades.json"), OSM = join(AQUI, "..", "..", ".cache", "velocidades", "osm.json");
const leer = f => JSON.parse(readFileSync(f, "utf8"));
const rail = leer(join(V, "datos.json")).rail.features;
const rinf = leer(join(AQUI, "velocidades", "rinf-es.json"));
const km = m => Math.round(m / 1000);

if (process.argv.includes("--check")) {
  const j = leer(OUT), vistos = new Set(), suma = {rinf: 0, osm: 0};
  const mal = [];
  for (const [fuente, grupos] of Object.entries(j.tramos)) for (const [v, saltos] of Object.entries(grupos)) {
    if (!(+v >= 5 && +v <= 350)) mal.push("velocidad fuera de rango: " + v);
    let fid = 0;
    for (const s of saltos) {
      fid += s;
      if (!rail[fid]) mal.push("tramo inexistente: " + fid);
      if (vistos.has(fid)) mal.push("tramo repetido: " + fid);
      vistos.add(fid); suma[fuente] += rail[fid]?.properties.length_m || 0;
    }
  }
  if (j.red !== rail.length) mal.push(`hecho con ${j.red} tramos IGN y ahora hay ${rail.length}: regenerar`);
  if (j.fuentes.rinf.consultado !== rinf.consultado) mal.push("el RINF guardado es más reciente: regenerar");
  for (const f of ["rinf", "osm"]) if (km(suma[f]) !== j.cobertura[f + "_km"]) mal.push(`cobertura ${f}: ${km(suma[f])} ≠ ${j.cobertura[f + "_km"]} km`);
  if (mal.length) { console.error(mal.slice(0, 20).join("\n")); process.exit(1); }
  console.log(`capas/velocidades.json coherente: ${vistos.size} tramos.`);
  process.exit(0);
}

/* ── geometría ── */
const M = 111195, rad = Math.PI / 180;
const dist = (a, b) => Math.hypot((a[0] - b[0]) * M * Math.cos((a[1] + b[1]) / 2 * rad), (a[1] - b[1]) * M);
const clave = p => p[0].toFixed(5) + "," + p[1].toFixed(5);

/* ── grafo IGN ── */
const nodos = new Map(), xy = [], ady = [];
const nodo = p => { const k = clave(p); let n = nodos.get(k); if (n === undefined) { n = xy.length; nodos.set(k, n); xy.push(p); ady.push([]); } return n; };
rail.forEach((f, fid) => {
  const c = f.geometry.coordinates, a = nodo(c[0]), b = nodo(c.at(-1));
  if (a === b) return;
  ady[a].push([b, fid]); ady[b].push([a, fid]);
});
const CELDA = 0.02, malla = new Map();
xy.forEach((p, n) => { const k = Math.floor(p[0] / CELDA) + "," + Math.floor(p[1] / CELDA); (malla.get(k) ?? malla.set(k, []).get(k)).push(n); });
const cerca = (p, radio) => {
  const out = [], x = Math.floor(p[0] / CELDA), y = Math.floor(p[1] / CELDA);
  for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const n of malla.get(i + "," + j) || []) { const d = dist(p, xy[n]); if (d <= radio) out.push([n, d]); }
  return out;
};
class Monticulo {
  constructor() { this.a = []; }
  mete(k, v) { const a = this.a; let i = a.push([k, v]) - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  saca() {
    const a = this.a, r = a[0], u = a.pop();
    if (a.length) { a[0] = u; for (let i = 0; ;) { let m = i; for (const h of [2 * i + 1, 2 * i + 2]) if (h < a.length && a[h][0] < a[m][0]) m = h; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return r;
  }
}
// Camino entre dos puntos: los tramos de la línea cuestan su longitud; los demás, el triple. El enganche cuenta ×2.
const RADIO = 900;
function camino(A, B, linea, maxM) {
  const fin = new Map(cerca(B, RADIO)), coste = new Map(), previo = new Map(), h = new Monticulo();
  for (const [n, d] of cerca(A, RADIO)) { coste.set(n, d * 2); h.mete(d * 2, n); }
  let mejor = Infinity, meta = null;
  while (h.a.length) {
    const [c, n] = h.saca();
    if (c >= mejor || c > maxM * 3 + 4 * RADIO) break;
    if (c > coste.get(n)) continue;
    if (fin.has(n) && c + fin.get(n) * 2 < mejor) { mejor = c + fin.get(n) * 2; meta = n; }
    for (const [m, fid] of ady[n]) {
      const p = rail[fid].properties, cc = c + p.length_m * (p.line === linea ? 1 : 3);
      if (cc < (coste.get(m) ?? Infinity)) { coste.set(m, cc); previo.set(m, [n, fid]); h.mete(cc, m); }
    }
  }
  if (meta === null) return null;
  const fids = []; let largo = 0, propia = 0;
  for (let n = meta; previo.has(n);) { const [a, fid] = previo.get(n), l = rail[fid].properties.length_m; fids.push(fid); largo += l; if (rail[fid].properties.line === linea) propia += l; n = a; }
  return {fids, largo, propia};
}

/* ── 1. RINF ── */
const oficial = new Map(), rutaSec = [], sinCasar = [];
for (const s of rinf.secciones) {
  const v = Math.max(0, ...s.vias.map(t => t.v ?? 0));
  if (!v) continue;
  const A = rinf.puntos[s.a]?.xy, B = rinf.puntos[s.b]?.xy, m = s.km * 1000;
  const linea = s.linea.slice(3, 6), r = A && B && camino(A, B, linea, m);
  const desvio = r && Math.abs(r.largo - m), exacta = r && desvio <= Math.max(600, m * 0.08) && r.propia >= r.largo * 0.5;
  if (!exacta && !(r && r.propia >= r.largo * 0.98 && desvio <= m * 0.25)) { sinCasar.push({s, v, r}); continue; }
  rutaSec.push({s, v, r});
}
// Un tramo compartido por dos secciones se queda con la de su línea y, a igualdad, con la más corta (más precisa).
rutaSec.sort((x, y) => y.s.km - x.s.km);
for (const propias of [false, true]) for (const {s, v, r} of rutaSec) for (const fid of r.fids)
  if ((rail[fid].properties.line === s.linea.slice(3, 6)) === propias) oficial.set(fid, v);

/* ── 2. OSM ── */
const SOLO_RINF = process.argv.includes("--solo-rinf");
if (!SOLO_RINF && !existsSync(OSM)) { console.error("Falta la caché de OSM: node tools/visor/velocidades/descargar-osm.mjs"); process.exit(1); }
const osm = SOLO_RINF ? {fecha: null, vias: []} : leer(OSM);
const num = t => { const m = /^(\d+)$/.exec(t ?? ""); return m ? +m[1] : 0; };
const G = 0.005, malOsm = new Map();
for (const w of osm.vias) {
  if (w.t.service) continue;                        // apartaderos, playas de vías y escapes
  const v = Math.max(num(w.t.maxspeed), num(w.t["maxspeed:forward"]), num(w.t["maxspeed:backward"]));
  if (v < 5 || v > 350) continue;
  const anchos = (w.t.gauge || "").split(/[;,]/).map(Number).filter(Boolean);
  for (let i = 1; i < w.g.length; i++) {
    const a = w.g[i - 1], b = w.g[i], e = {a, b, v, anchos};
    for (let x = Math.floor(Math.min(a[0], b[0]) / G); x <= Math.floor(Math.max(a[0], b[0]) / G); x++)
      for (let y = Math.floor(Math.min(a[1], b[1]) / G); y <= Math.floor(Math.max(a[1], b[1]) / G); y++) { const k = x + "," + y; (malOsm.get(k) ?? malOsm.set(k, []).get(k)).push(e); }
  }
}
function osmEn(p, dx, dy, ancho) {
  const sx = M * Math.cos(p[1] * rad), L = Math.hypot(dx * sx, dy * M); let mejor = 15, v = null;
  for (let x = Math.floor((p[0] - 15 / sx) / G); x <= Math.floor((p[0] + 15 / sx) / G); x++) for (let y = Math.floor((p[1] - 15 / M) / G); y <= Math.floor((p[1] + 15 / M) / G); y++)
    for (const e of malOsm.get(x + "," + y) || []) {
      if (ancho && e.anchos.length && !e.anchos.some(g => Math.abs(g - ancho) <= 10)) continue;
      const ax = (e.a[0] - p[0]) * sx, ay = (e.a[1] - p[1]) * M, ex = (e.b[0] - e.a[0]) * sx, ey = (e.b[1] - e.a[1]) * M, l2 = ex * ex + ey * ey;
      if (!l2 || Math.abs(dx * sx * ex + dy * M * ey) < 0.9 * L * Math.sqrt(l2)) continue;
      const t = Math.max(0, Math.min(1, -(ax * ex + ay * ey) / l2)), d = Math.hypot(ax + t * ex, ay + t * ey);
      if (d < mejor) { mejor = d; v = e.v; }
    }
  return v;
}
const comunitario = new Map();
rail.forEach((f, fid) => {
  const c = f.geometry.coordinates, peso = new Map(); let total = 0, con = 0;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i], l = dist(a, b); if (!l) continue;
    const n = Math.max(1, Math.ceil(l / 40));
    for (let s = 0; s < n; s++) {
      const t = (s + .5) / n, v = osmEn([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b[0] - a[0], b[1] - a[1], f.properties.nominalgauge);
      total += l / n; if (v) { con += l / n; peso.set(v, (peso.get(v) || 0) + l / n); }
    }
  }
  if (con >= total * 0.6 && con) comunitario.set(fid, [...peso].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0][0]);
});

/* ── salida: por fuente y velocidad, índices de tramo en saltos (delta) ── */
const tramos = {rinf: {}, osm: {}}, largo = {rinf: 0, osm: 0, sin: 0};
rail.forEach((f, fid) => {
  const fuente = oficial.has(fid) ? "rinf" : comunitario.has(fid) ? "osm" : "sin";
  largo[fuente] += f.properties.length_m;
  if (fuente === "sin") return;
  (tramos[fuente][(fuente === "rinf" ? oficial : comunitario).get(fid)] ??= []).push(fid);
});
for (const g of Object.values(tramos)) for (const v in g) g[v] = g[v].map((x, i, a) => i ? x - a[i - 1] : x);
const salida = {
  version: 1, generado_con: "tools/visor/build-velocidades.mjs", red: rail.length,
  unidad: "km/h, velocidad máxima de la vía (no la del tren ni la media del viaje)",
  fuentes: {
    rinf: {nombre: "RINF · Agencia Ferroviaria de la UE (ERA), declarado por Adif", url: "https://rinf.era.europa.eu/", propiedad: rinf.propiedad, consultado: rinf.consultado},
    ...(!SOLO_RINF && {osm: {nombre: "OpenStreetMap", licencia: "ODbL · © colaboradores de OpenStreetMap", url: "https://www.openstreetmap.org/copyright", consultado: osm.fecha?.slice(0, 10)}})
  },
  cobertura: {rinf_km: km(largo.rinf), osm_km: km(largo.osm), sin_dato_km: km(largo.sin),
    secciones_rinf: rinf.secciones.length, secciones_con_velocidad: rutaSec.length + sinCasar.length, secciones_situadas: rutaSec.length},
  tramos
};
writeFileSync(OUT, JSON.stringify(salida) + "\n");
console.log(salida.cobertura, (readFileSync(OUT).length / 1024).toFixed(0) + " KB");

if (process.argv.includes("--informe")) {
  const cat = {}; let n = 0, ig = 0, d10 = 0, d30 = 0; const dif = new Map();
  rail.forEach((f, fid) => {
    const p = f.properties, k = p.net + "/" + p.perf, l = p.length_m; cat[k] ??= {rinf: 0, osm: 0, sin: 0};
    cat[k][oficial.has(fid) ? "rinf" : comunitario.has(fid) ? "osm" : "sin"] += l / 1000;
    if (oficial.has(fid) && comunitario.has(fid)) { const a = oficial.get(fid), b = comunitario.get(fid), e = Math.abs(a - b); n += l; if (!e) ig += l; if (e <= 10) d10 += l; if (e <= 30) d30 += l;
      if (e > 30) { const q = `${p.line} ${a}/${b}`; dif.set(q, (dif.get(q) || 0) + l / 1000); } }
  });
  for (const k in cat) if (Object.values(cat[k]).reduce((a, b) => a + b) > 30) console.log(k.padEnd(18), Object.entries(cat[k]).map(([a, b]) => a + " " + Math.round(b)).join(" · "));
  console.log(`RINF frente a OSM en ${km(n)} km: iguales ${(ig / n * 100).toFixed(0)} %, ±10 ${(d10 / n * 100).toFixed(0)} %, ±30 ${(d30 / n * 100).toFixed(0)} %`);
  console.log("Mayores diferencias (línea RINF/OSM km):", [...dif].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([a, b]) => a + " " + b.toFixed(0)).join(" | "));
  console.log("Secciones sin situar:", sinCasar.length, km(sinCasar.reduce((t, x) => t + x.s.km * 1000, 0)), "km");
  for (const {s, v, r} of sinCasar.sort((a, b) => b.s.km - a.s.km).slice(0, 25)) console.log("  ", s.linea, rinf.puntos[s.a]?.n, "–", rinf.puntos[s.b]?.n, s.km, "km", v, r ? `→ ${(r.largo / 1000).toFixed(1)} km, propia ${(r.propia / 1000).toFixed(1)}` : "sin camino");
}
