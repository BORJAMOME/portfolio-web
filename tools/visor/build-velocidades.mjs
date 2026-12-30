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
import {comprobarRed, huella} from "../rutas/huella-red.mjs";
import {casador, dist, indiceOsm} from "./velocidades/casar.mjs";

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
  try { comprobarRed(j, rail, "velocidades.json"); } catch (e) { mal.push(e.message); }
  if (j.fuentes.rinf.consultado !== rinf.consultado) mal.push("el RINF guardado es más reciente: regenerar");
  for (const f of ["rinf", "osm"]) if (km(suma[f]) !== j.cobertura[f + "_km"]) mal.push(`cobertura ${f}: ${km(suma[f])} ≠ ${j.cobertura[f + "_km"]} km`);
  if (mal.length) { console.error(mal.slice(0, 20).join("\n")); process.exit(1); }
  console.log(`capas/velocidades.json coherente: ${vistos.size} tramos.`);
  process.exit(0);
}

const {camino} = casador(rail);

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
// Fuera apartaderos, playas de vías y escapes (service).
const osmEn = indiceOsm(osm.vias, t => {
  const v = Math.max(num(t.maxspeed), num(t["maxspeed:forward"]), num(t["maxspeed:backward"]));
  return v < 5 || v > 350 ? null : v;
});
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
  version: 1, generado_con: "tools/visor/build-velocidades.mjs", red: rail.length, network: huella(rail),
  unidad: "km/h, velocidad máxima de la vía (no la del tren ni la media del viaje)",
  fuentes: {
    rinf: {nombre: "RINF · Agencia Ferroviaria de la UE (ERA), declarado por Adif", url: "https://rinf.era.europa.eu/", licencia: "sin licencia abierta expresa; los valores son de Adif, que los declara (ver tools/visor/procedencia.json)", propiedad: rinf.propiedad, consultado: rinf.consultado},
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
