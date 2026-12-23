#!/usr/bin/env node
/* Descarga del RINF (registro europeo de infraestructura ferroviaria, ERA) las secciones de línea españolas con la
   velocidad máxima de cada vía, y las guarda en tools/visor/velocidades/rinf-es.json.

   era:maximumPermittedSpeed = parámetro 1.1.1.1.2.5 «Maximum permitted speed»: velocidad máxima nominal de explotación
   de la línea. Lo declara el administrador de la infraestructura (0071 = Adif). No recoge limitaciones temporales.

   Uso: node tools/visor/velocidades/descargar-rinf.mjs   (con red; unos segundos)
*/
import {writeFileSync} from "node:fs";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "rinf-es.json");
const EP = "https://graph.data.era.europa.eu/repositories/rinf-plus";
const PRE = "PREFIX era: <http://data.europa.eu/949/> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX geo: <http://www.opengis.net/ont/geosparql#> ";
const ES = "era:inCountry <http://publications.europa.eu/resource/authority/country/ESP>";

async function sparql(q) {
  const r = await fetch(EP + "?query=" + encodeURIComponent(PRE + q), {
    headers: {accept: "application/sparql-results+json"}, signal: AbortSignal.timeout(60000)});
  if (!r.ok) throw new Error("RINF: HTTP " + r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).results.bindings.map(b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}
const corto = uri => uri.split("/").at(-1);

const [secciones, vias, puntos] = await Promise.all([
  sparql(`SELECT ?s ?uri ?linea ?a ?b ?km ?nat WHERE {?s a era:SectionOfLine; ${ES}; era:canonicalURI ?uri; era:nationalLine/era:lineId ?linea;
    era:opStart ?a; era:opEnd ?b; era:lengthOfSectionOfLine ?km; era:solNature ?nat}`),
  sparql(`SELECT ?s ?t ?v ?dir ?falta WHERE {?s a era:SectionOfLine; ${ES}; era:hasPart ?t. OPTIONAL{?t era:maximumPermittedSpeed ?v}
    OPTIONAL{?t era:trackDirection ?dir} OPTIONAL{?t ?falta era:maximumPermittedSpeed}}`),
  sparql(`SELECT ?o ?id ?nombre ?wkt WHERE {?o a era:OperationalPoint; ${ES}; era:uopid ?id; era:opName ?nombre.
    OPTIONAL{?o era:netReference/(era:hasGeographicalPosition|geo:hasGeometry|era:hasLrsCoordinate)*/geo:asWKT ?wkt}}`)
]);

const op = {};
for (const p of puntos) {
  const m = p.wkt?.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)/i);
  op[corto(p.o)] ??= {id: p.id, nombre: p.nombre.trim(), ...(m && {xy: [+(+m[1]).toFixed(5), +(+m[2]).toFixed(5)]})};
}
const porSec = new Map();
for (const v of vias) {
  const s = porSec.get(v.s) ?? porSec.set(v.s, new Map()).get(v.s);
  const t = s.get(v.t) ?? s.set(v.t, {v: null}).get(v.t);
  if (v.v !== undefined) t.v = Math.max(t.v ?? 0, +v.v);
  if (v.dir) t.d = corto(v.dir);
  if (v.falta) t.falta = corto(v.falta);
}
const filas = new Map();
for (const s of secciones) filas.set(s.s, {
  id: corto(s.uri), linea: s.linea, a: op[corto(s.a)]?.id ?? null, b: op[corto(s.b)]?.id ?? null,
  km: +s.km, nat: corto(s.nat), vias: [...(porSec.get(s.s)?.values() ?? [])]
    .sort((x, y) => (y.v ?? 0) - (x.v ?? 0) || String(x.d).localeCompare(String(y.d)))
});
const lista = [...filas.values()].sort((x, y) => x.id < y.id ? -1 : 1);
const usados = new Set(lista.flatMap(s => [s.a, s.b]));
const res = {
  fuente: "ERA · RINF (Register of Infrastructure), EU Rail Infrastructure Knowledge Graph",
  url: EP, propiedad: "http://data.europa.eu/949/maximumPermittedSpeed", administrador: "0071 (Adif)",
  consultado: new Date().toISOString().slice(0, 10),
  puntos: Object.fromEntries(Object.values(op).filter(p => usados.has(p.id)).sort((x, y) => x.id < y.id ? -1 : 1).map(p => [p.id, {n: p.nombre, xy: p.xy ?? null}])),
  secciones: lista
};
writeFileSync(out, JSON.stringify(res).replace(/\},\{"id"/g, '},\n{"id"') + "\n");
console.log(`${lista.length} secciones · ${lista.filter(s => s.vias.some(v => v.v)).length} con velocidad · ${Object.keys(res.puntos).length} puntos (${Object.values(res.puntos).filter(p => !p.xy).length} sin coordenadas)`);
