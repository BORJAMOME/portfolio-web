#!/usr/bin/env node
/* Descarga de OpenStreetMap (Overpass) las vías férreas con `maxspeed` en España y su borde, y las guarda en la caché
   local .cache/velocidades/osm.json (no versionada). © colaboradores de OpenStreetMap, ODbL.
   Va por recuadros, con dos peticiones a la vez y reintentos: la consulta nacional entera agota el servidor. Lo que cae
   en Francia o Portugal se descarta después, porque el generador solo usa lo que coincide con un tramo del IGN.

   Uso: node tools/visor/velocidades/descargar-osm.mjs   (con red; reanuda los recuadros que falten)
*/
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", ".cache", "velocidades");
mkdirSync(join(dir, "recuadros"), {recursive: true});
const cajas = [[27.5, -18.3, 29.5, -13.3], [38.5, 1.1, 40.2, 4.5]];
for (let lat = 35.8; lat < 43.9; lat += 1.4) for (let lon = -9.4; lon < 3.4; lon += 2.2) cajas.push([lat, lon, lat + 1.4, lon + 2.2]);
const SERVIDORES = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const CAMPOS = ["railway", "maxspeed", "maxspeed:forward", "maxspeed:backward", "service", "gauge"];
const espera = ms => new Promise(r => setTimeout(r, ms));

async function caja(c, turno) {
  const nombre = c.map(x => x.toFixed(1)).join("_"), f = join(dir, "recuadros", nombre + ".json");
  if (existsSync(f)) return;
  const q = `[out:json][timeout:60];way["railway"~"^(rail|narrow_gauge|light_rail|subway|tram)$"]["maxspeed"](${c.map(x => x.toFixed(2)).join(",")});out tags geom qt;`;
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(SERVIDORES[(turno + i) % SERVIDORES.length], {method: "POST", body: new URLSearchParams({data: q}),
        headers: {"User-Agent": "visor-ferroviario-datos/1.0"}, signal: AbortSignal.timeout(70000)});
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (j.remark) throw new Error(j.remark);
      writeFileSync(f, JSON.stringify({fecha: j.osm3s?.timestamp_osm_base ?? null, vias: j.elements.filter(e => e.geometry).map(e => ({
        id: e.id, t: Object.fromEntries(CAMPOS.filter(k => e.tags[k]).map(k => [k, e.tags[k]])), g: e.geometry.map(p => [p.lon, p.lat])}))}));
      return;
    } catch (e) { if (i === 5) throw new Error(nombre + ": " + e.message); await espera(3000 * (i + 1)); }
  }
}
const cola = [...cajas], fallos = [];
await Promise.all([0, 1].map(async turno => { while (cola.length) await caja(cola.shift(), turno).catch(e => fallos.push(e.message)); }));
if (fallos.length) { console.error("Recuadros sin descargar (vuelve a ejecutar):\n" + fallos.join("\n")); process.exitCode = 1; }
else {
  const vias = new Map(), fechas = [];
  for (const c of cajas) {
    const j = JSON.parse(readFileSync(join(dir, "recuadros", c.map(x => x.toFixed(1)).join("_") + ".json"), "utf8"));
    fechas.push(j.fecha); for (const v of j.vias) vias.set(v.id, v);
  }
  writeFileSync(join(dir, "osm.json"), JSON.stringify({fecha: fechas.sort()[0], vias: [...vias.values()]}));
  console.log(`${vias.size} vías con maxspeed · base OSM ${fechas[0]}`);
}
