#!/usr/bin/env node
/* visor-ferroviario/red.json: la red de datos.json en el formato compacto que descarga el visor (visor-ferroviario/red.js).
   datos.json sigue siendo la fuente y lo que leen los generadores: al cambiarlo hay que volver a ejecutar esto.
   Antes de escribir comprueba que, al abrirlo, sale datos.json: los mismos valores, atributos y tramos, en el mismo orden.
     node tools/visor/build-red.mjs           escribe red.json
     node tools/visor/build-red.mjs --check   falla si no corresponde a datos.json */
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

const V = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../visor-ferroviario');
const OUT = path.join(V, 'red.json'), {VERSION, decode} = createRequire(import.meta.url)(path.join(V, 'red.js'));
const ESCALA = 1e5;                       // datos.json lleva 5 decimales
const DICCIONARIO = 5000;                 // con más valores distintos, uno a uno

const seguidos = l => { const r = []; for (const x of l) if (r.length && r.at(-2) === x) r[r.length - 1]++; else r.push(x, 1); return r; };
const indices = l => { const pos = new Map(), i = l.map(x => { const k = JSON.stringify(x); if (!pos.has(k)) pos.set(k, [pos.size, x]); return pos.get(k)[0]; }); return [[...pos.values()].map(x => x[1]), seguidos(i)]; };
function columna(clave, l) {
  if (clave === 'id') {
    const prefijo = l[0].replace(/\d+$/, ''), num = l.map(x => Number(x.slice(prefijo.length)));
    if (l.every((x, i) => x === prefijo + num[i])) return {prefijo, v: num.map((x, i) => i ? x - num[i - 1] : x)};
  }
  const [d, r] = indices(l);
  return d.length <= DICCIONARIO && JSON.stringify({d, r}).length < JSON.stringify(l).length ? {d, r} : {v: l};
}
export function encode(datos) {
  const {rail, ...resto} = datos, F = rail.features, [formas, forma] = indices(F.map(f => Object.keys(f.properties))), columnas = {}, puntos = [], xy = [];
  for (const k of new Set(formas.flat())) columnas[k] = columna(k, F.filter(f => k in f.properties).map(f => f.properties[k]));
  let x = 0, y = 0;
  for (const f of F) { puntos.push(f.geometry.coordinates.length); for (const [lon, lat] of f.geometry.coordinates) { const a = Math.round(lon * ESCALA), b = Math.round(lat * ESCALA); xy.push(a - x, b - y); x = a; y = b; } }
  return {version: VERSION, generado_con: 'tools/visor/build-red.mjs', n: F.length, formas, forma, columnas, escala: ESCALA, puntos, xy, resto};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fuente = fs.readFileSync(path.join(V, 'datos.json'), 'utf8'), datos = JSON.parse(fuente), txt = JSON.stringify(encode(datos)) + '\n';
  if (JSON.stringify(decode(JSON.parse(txt))) !== JSON.stringify(datos)) { console.error('✖ El formato compacto no reproduce datos.json: revisar tools/visor/build-red.mjs y visor-ferroviario/red.js'); process.exit(1); }
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') !== txt) { console.error('✖ visor-ferroviario/red.json no corresponde a datos.json: node tools/visor/build-red.mjs'); process.exit(1); }
    console.log('✓ red.json reproduce datos.json: mismos valores, atributos y orden');
  } else { fs.writeFileSync(OUT, txt); console.log('red.json:', (txt.length / 1e6).toFixed(2), 'MB; datos.json:', (fuente.length / 1e6).toFixed(2), 'MB'); }
}
