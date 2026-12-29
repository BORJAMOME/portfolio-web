#!/usr/bin/env node
/* Electrificación de los tramos donde el registro europeo RINF contradice o completa al IGN.

   El IGN da sin electrificar vías que ya tienen catenaria (la alta velocidad de Extremadura, por ejemplo). El RINF, que
   declara Adif, tampoco basta solo: declara catenaria en tramos donde ni el IGN ni OpenStreetMap la dan
   (Torralba–Adradas, Ávila–Cardeñosa). Por eso un tramo solo cambia cuando el RINF y OpenStreetMap coinciden contra el
   IGN, o donde el IGN no da el dato:
   - RINF: era:contactLineSystemType de todas las vías de la sección (10 catenaria, 40 sin electrificar). Se lleva a los
     tramos como en build-velocidades.mjs. Si la longitud declarada es errónea (Montijo–Bif. San Nicolás figura con
     333 km), vale el camino que va por su línea en un 90 % y mide como mucho un 25 % más que la recta.
   - OSM: `electrified` = contact_line o no, en al menos el 80 % del tramo.
   Donde OSM no lo confirma se conserva el IGN, y el tramo queda en `discrepan` para decirlo en la ficha.

   Salida: visor-ferroviario/capas/electrificacion.json   ·   node tools/visor/build-electrificacion.mjs [--descargar] [--check]
   --descargar baja el RINF (versionado en electrificacion/rinf-es.json) y las vías de OSM de los tramos en duda (caché local).
   --check no necesita red ni caché: comprueba el archivo publicado contra el RINF guardado. */
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {comprobarRed, huella} from "../rutas/huella-red.mjs";
import {loadRed} from "../rutas/red.mjs";
import {casador, dist, indiceOsm} from "./velocidades/casar.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url)), V = join(AQUI, "..", "..", "visor-ferroviario");
const OUT = join(V, "capas", "electrificacion.json"), RINF = join(AQUI, "electrificacion", "rinf-es.json");
const CACHE = join(AQUI, "..", "..", ".cache", "electrificacion"), OSM = join(CACHE, "osm.json");
const leer = f => JSON.parse(readFileSync(f, "utf8"));
const km = m => Math.round(m / 100) / 10;
const bajar = process.argv.includes("--descargar");

async function descargarRinf() {
  const q = `PREFIX era: <http://data.europa.eu/949/> SELECT ?uri ?t ?c WHERE {?s a era:SectionOfLine;
    era:inCountry <http://publications.europa.eu/resource/authority/country/ESP>; era:canonicalURI ?uri; era:hasPart ?t.
    ?t era:contactLineSystem/era:contactLineSystemType ?c}`;
  const r = await fetch("https://graph.data.era.europa.eu/repositories/rinf-plus?query=" + encodeURIComponent(q), {
    headers: {accept: "application/sparql-results+json"}, signal: AbortSignal.timeout(90000)});
  if (!r.ok) throw new Error("RINF: HTTP " + r.status);
  const sec = new Map();
  for (const b of (await r.json()).results.bindings) {
    const id = b.uri.value.split("/").at(-1), vias = sec.get(id) ?? sec.set(id, new Map()).get(id), c = b.c.value.split("/").at(-1);
    if (vias.get(b.t.value) !== "10") vias.set(b.t.value, c);      // unas pocas vías constan con los dos códigos: vale 10 y OSM decide
  }
  const secciones = {};
  for (const id of [...sec.keys()].sort()) secciones[id] = [...new Set(sec.get(id).values())].sort().join(" ");
  mkdirSync(dirname(RINF), {recursive: true});
  writeFileSync(RINF, JSON.stringify({fuente: "ERA · RINF (Register of Infrastructure), EU Rail Infrastructure Knowledge Graph",
    propiedad: "http://data.europa.eu/949/contactLineSystemType", codigos: {10: "catenaria", 40: "sin electrificar"},
    administrador: "0071 (Adif)", consultado: new Date().toISOString().slice(0, 10), secciones}).replace(/","/g, '",\n"') + "\n");
}
if (bajar) await descargarRinf();

/* ── RINF → tramos ── */
const {datos} = loadRed(V, {electrificacion: false}), rail = datos.rail.features;
const base = leer(join(AQUI, "velocidades", "rinf-es.json")), rinf = leer(RINF), {camino} = casador(rail);
const rutas = [];
for (const s of base.secciones) {
  const c = rinf.secciones[s.id];
  if (c !== "10" && c !== "40") continue;        // vías distintas entre sí, u otro sistema
  const A = base.puntos[s.a]?.xy, B = base.puntos[s.b]?.xy, m = s.km * 1000, linea = s.linea.slice(3, 6), r = A && B && camino(A, B, linea, m);
  if (!r) continue;
  const desvio = Math.abs(r.largo - m), propia = r.propia / r.largo;
  if ((desvio <= Math.max(600, m * 0.08) && propia >= 0.5) || (desvio <= m * 0.25 && propia >= 0.98) || (r.largo <= dist(A, B) * 1.25 && propia >= 0.9))
    rutas.push({linea, largo: r.largo, v: c === "10" ? "yes" : "no", fids: r.fids});
}
// Tramo de dos secciones: manda la de su línea y, a igualdad, la más corta.
const oficial = new Map();
rutas.sort((a, b) => b.largo - a.largo);
for (const propias of [false, true]) for (const {linea, v, fids} of rutas) for (const f of fids)
  if ((rail[f].properties.line === linea) === propias) oficial.set(f, v);
// Segunda vía: el camino solo recorre una. Si el IGN da sin electrificar otra de la misma línea, toda ella a menos de
// 60 m de una sección con catenaria, también está en duda. Las vías sin dato (estaciones) no se tocan.
const pasos = function* (c, cada) {
  for (let i = 1; i < c.length; i++) for (let n = Math.max(1, Math.ceil(dist(c[i - 1], c[i]) / cada)), s = 0; s <= n; s++)
    yield [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * s / n, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * s / n];
};
const CELDA = 0.001, celda = ([x, y]) => [Math.floor(x / CELDA), Math.floor(y / CELDA)], ejes = new Map();
for (const {linea, v, fids} of rutas) if (v === "yes") for (const f of fids) for (const p of pasos(rail[f].geometry.coordinates, 20)) {
  const k = linea + "," + celda(p); (ejes.get(k) ?? ejes.set(k, []).get(k)).push(p);
}
const junto = (p, linea) => {
  const [x, y] = celda(p);
  for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) if (ejes.get(linea + "," + i + "," + j)?.some(q => dist(p, q) <= 60)) return true;
  return false;
};
rail.forEach((f, i) => {
  const p = f.properties;
  if (!oficial.has(i) && p.line && p.filter_electric === "no" && [...pasos(f.geometry.coordinates, 40)].every(q => junto(q, p.line))) oficial.set(i, "yes");
});
const duda = [...oficial].filter(([f, v]) => rail[f].properties.filter_electric !== v).sort((a, b) => a[0] - b[0]);

if (process.argv.includes("--check")) {
  const j = leer(OUT), mal = [], vistos = new Map(), largo = {};
  for (const k of ["tramos", "discrepan"]) for (const v of ["yes", "no"]) {
    let f = 0, t = 0;
    for (const s of j[k][v]) { f += s; if (vistos.has(f)) mal.push("tramo repetido: " + f); vistos.set(f, v); t += rail[f]?.properties.length_m || 0; }
    largo[k + "_" + v + "_km"] = km(t);
  }
  try { comprobarRed(j, rail, "electrificacion.json"); } catch (e) { mal.push(e.message); }
  if (j.fuentes.rinf.consultado !== rinf.consultado) mal.push("el RINF guardado es de otra fecha: regenerar");
  for (const [f, v] of duda) if (vistos.get(f) !== v) mal.push(`tramo ${f}: el RINF declara ${v} y no consta`);
  if (vistos.size !== duda.length) mal.push(`${vistos.size} tramos publicados y ${duda.length} en duda: regenerar`);
  for (const k in largo) if (largo[k] !== j.cobertura[k]) mal.push(`cobertura ${k}: ${largo[k]} ≠ ${j.cobertura[k]}`);
  if (mal.length) { console.error(mal.slice(0, 20).join("\n")); process.exit(1); }
  console.log(`capas/electrificacion.json coherente: ${vistos.size} tramos.`);
  process.exit(0);
}

/* ── OSM alrededor de los tramos en duda ── */
async function descargarOsm() {
  const celdas = new Set(), vias = new Map(); let fecha = null;
  for (const [f] of duda) for (const [x, y] of rail[f].geometry.coordinates) celdas.add(Math.floor(x * 10) + "," + Math.floor(y * 10));
  const lista = [...celdas], servidores = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
  for (let i = 0; i < lista.length; i += 40) {
    const q = "[out:json][timeout:90];(" + lista.slice(i, i + 40).map(c => {
      const [x, y] = c.split(",").map(Number);
      return `way["railway"~"^(rail|narrow_gauge)$"](${y / 10},${x / 10},${(y + 1) / 10},${(x + 1) / 10});`;
    }).join("") + ");out tags geom qt;";
    for (let t = 0; ; t++) {
      try {
        const r = await fetch(servidores[t % 2], {method: "POST", body: new URLSearchParams({data: q}),
          headers: {"User-Agent": "visor-ferroviario-datos/1.0"}, signal: AbortSignal.timeout(95000)});
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        if (j.remark) throw new Error(j.remark);
        fecha ??= j.osm3s.timestamp_osm_base;
        for (const e of j.elements) if (e.geometry) vias.set(e.id, {t: {electrified: e.tags.electrified, gauge: e.tags.gauge, service: e.tags.service}, g: e.geometry.map(p => [p.lon, p.lat])});
        break;
      } catch (e) { if (t === 5) throw new Error("Overpass: " + e.message); await new Promise(ok => setTimeout(ok, 4000 * (t + 1))); }
    }
  }
  mkdirSync(CACHE, {recursive: true});
  writeFileSync(OSM, JSON.stringify({fecha, vias: [...vias.values()]}));
}
if (bajar) await descargarOsm();
if (!existsSync(OSM)) { console.error("Falta la caché de OSM: node tools/visor/build-electrificacion.mjs --descargar"); process.exit(1); }
const osm = leer(OSM), en = indiceOsm(osm.vias, t => t.electrified === "contact_line" ? "yes" : t.electrified === "no" ? "no" : "sin");
function osmDe(f) {
  const c = f.geometry.coordinates, peso = {yes: 0, no: 0}; let total = 0;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i], l = dist(a, b), n = Math.max(1, Math.ceil(l / 40));
    for (let s = 0; l && s < n; s++) {
      const t = (s + 0.5) / n, v = en([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b[0] - a[0], b[1] - a[1], f.properties.nominalgauge);
      total += l / n;
      if (v in peso) peso[v] += l / n;
    }
  }
  return ["yes", "no"].find(v => total && peso[v] >= total * 0.8) ?? null;
}

const res = {tramos: {yes: [], no: []}, discrepan: {yes: [], no: []}}, largo = {};
for (const [f, v] of duda) {
  const k = osmDe(rail[f]) === v ? "tramos" : "discrepan", id = k + "_" + v + "_km";
  res[k][v].push(f); largo[id] = (largo[id] || 0) + rail[f].properties.length_m;
}
for (const g of Object.values(res)) for (const v in g) g[v] = g[v].map((x, i, a) => i ? x - a[i - 1] : x);
const cobertura = {comparado_km: km([...oficial.keys()].reduce((t, f) => t + rail[f].properties.length_m, 0))};
for (const k of ["tramos", "discrepan"]) for (const v of ["yes", "no"]) cobertura[k + "_" + v + "_km"] = km(largo[k + "_" + v + "_km"] || 0);
writeFileSync(OUT, JSON.stringify({
  version: 1, generado_con: "tools/visor/build-electrificacion.mjs", red: rail.length, network: huella(rail),
  regla: "tramos: valor corregido, porque RINF y OpenStreetMap coinciden contra el IGN o donde el IGN no lo da. discrepan: el RINF declara este valor y OpenStreetMap no lo confirma; se conserva el anterior. Índices de tramo en saltos.",
  fuentes: {
    rinf: {nombre: "RINF · Agencia Ferroviaria de la UE (ERA), declarado por Adif", url: "https://rinf.era.europa.eu/", licencia: "sin licencia abierta expresa; los valores son de Adif, que los declara (ver tools/visor/procedencia.json)", propiedad: rinf.propiedad, consultado: rinf.consultado},
    osm: {nombre: "OpenStreetMap", licencia: "ODbL · © colaboradores de OpenStreetMap", url: "https://www.openstreetmap.org/copyright", consultado: osm.fecha?.slice(0, 10)}
  },
  cobertura, ...res}) + "\n");
console.log(cobertura);
