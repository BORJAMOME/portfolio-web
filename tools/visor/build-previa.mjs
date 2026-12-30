#!/usr/bin/env node
/* visor-ferroviario/previa.json: dibujo aproximado de las vías que el visor enseña mientras descarga y prepara la red
   completa (T-05 de la auditoría). Solo es una imagen: sale de datos.json, no se consulta, no cuenta y se quita al terminar.
     · une los tramos seguidos del mismo tipo de línea y quita los puntos que se apartan menos de 0,004° (unos 400 m);
     · redondea a 3 decimales y descarta las piezas sueltas más cortas que esa tolerancia;
     · deja fuera las vías sin abrir (capas/en-obras.json), que el visor no enseña como vía en servicio.
     node tools/visor/build-previa.mjs           escribe previa.json
     node tools/visor/build-previa.mjs --check   falla si no corresponde a datos.json */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const V = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../visor-ferroviario'), OUT = path.join(V, 'previa.json');
export const TOLERANCIA = .004;
const J = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8')), clave = p => p.join();
const tipo = p => p.perf === 'hs' || p.perf === 'conv' ? p.perf : 'unknown';   // como f_p en capas.js

/** Distancia (en grados) de un punto a un segmento. */
export function aparta([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0, x = px - ax - t * dx, y = py - ay - t * dy;
  return Math.sqrt(x * x + y * y);
}
function simplifica(c) {
  const quedan = new Set([0, c.length - 1]), pila = [[0, c.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop(); let max = TOLERANCIA, j = -1;
    for (let i = a + 1; i < b; i++) { const e = aparta(c[i], c[a], c[b]); if (e > max) { max = e; j = i; } }
    if (j > 0) { quedan.add(j); pila.push([a, j], [j, b]); }
  }
  return c.filter((_, i) => quedan.has(i));
}
/** Une las líneas que se tocan en un punto al que solo llegan dos. */
function cadenas(lineas) {
  const en = new Map(), usada = new Uint8Array(lineas.length), out = [];
  lineas.forEach((c, i) => { for (const e of [c[0], c.at(-1)]) { const k = clave(e); if (!en.has(k)) en.set(k, []); en.get(k).push(i); } });
  const sigue = c => { for (;;) {
    const k = clave(c.at(-1)), l = en.get(k), n = l.length === 2 ? l.find(i => !usada[i]) : undefined;
    if (n === undefined) return c;
    usada[n] = 1; const o = lineas[n]; c = c.concat((clave(o[0]) === k ? o : [...o].reverse()).slice(1));
  } };
  lineas.forEach((c, i) => { if (!usada[i]) { usada[i] = 1; out.push(sigue(sigue(c).reverse())); } });
  return out;
}
export function construir(rail, obras) {
  const fuera = new Set(); for (const l of [obras.hermes, ...obras.obras]) { let a = 0; for (const d of l.tramos) fuera.add(a += d); }
  const features = ['unknown', 'conv', 'hs'].map(t => {   // la alta velocidad, encima
    const c = cadenas(rail.filter((f, i) => !fuera.has(i) && tipo(f.properties) === t).map(f => f.geometry.coordinates)).map(simplifica)
      .filter(l => l.length > 2 || aparta(l[0], l[1], l[1]) > TOLERANCIA).map(l => l.map(p => p.map(x => Number(x.toFixed(3)))));
    return {type: 'Feature', properties: {tipo: t}, geometry: {type: 'MultiLineString', coordinates: c}};
  });
  return {type: 'FeatureCollection', generado_con: 'tools/visor/build-previa.mjs', nota: 'Dibujo aproximado para la carga del visor: no usar como dato. La red está en datos.json.', features};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = construir(J('datos.json').rail.features, J('capas/en-obras.json')), txt = JSON.stringify(r) + '\n';
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') !== txt) { console.error('✖ visor-ferroviario/previa.json no corresponde a datos.json: node tools/visor/build-previa.mjs'); process.exit(1); }
    console.log('✓ previa.json al día');
  } else { fs.writeFileSync(OUT, txt); console.log('previa.json:', Math.round(txt.length / 1e3), 'kB ·', r.features.map(f => f.properties.tipo + ' ' + f.geometry.coordinates.length + ' líneas').join(' · ')); }
}
