#!/usr/bin/env node
/* Control antes de que una tarea automática publique datos en main: compara los JSON cambiados con los del último commit
   y falla si uno está vacío o truncado, pierde un bloque o encoge de golpe (una fuente caída o que ha cambiado de formato).
   Reglas, por cada bloque de primer nivel: tiene que seguir ahí y ser del mismo tipo; si tenía datos, no puede quedar vacío;
   y si tenía 20 elementos o más, conserva al menos el 80 %. La tarea semanal tiene además su control propio (rutas/sanity.mjs).
     node tools/validar-datos.mjs <archivo o carpeta> [...]
   Prueba: node --test tools/validar-datos.test.mjs */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const tipo = v => Array.isArray(v) ? 'lista' : v === null ? 'nulo' : typeof v;
const cuantos = v => Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : null;

/** Problemas de `ahora` (texto) frente a `antes` (texto, o null si el archivo es nuevo). */
export function comparar(antes, ahora) {
  let b; try { b = JSON.parse(ahora); } catch { return ['no es un JSON válido (¿archivo truncado?)']; }
  if (!cuantos(b)) return ['no contiene datos'];
  if (antes === null) return [];
  const a = JSON.parse(antes), out = [];
  if (tipo(a) !== tipo(b)) return [`era ${tipo(a)} y ahora es ${tipo(b)}`];
  const bloques = Array.isArray(a) ? [['(lista)', a, b]] : Object.keys(a).map(k => [k, a[k], b[k]]);
  for (const [k, x, y] of bloques) {
    if (y === undefined) { out.push(`falta «${k}»`); continue; }
    const n = cuantos(x), m = cuantos(y);
    if (n === null) continue;
    if (tipo(x) !== tipo(y)) out.push(`«${k}» era ${tipo(x)} y ahora es ${tipo(y)}`);
    else if (n && !m) out.push(`«${k}» se ha quedado vacío (tenía ${n})`);
    else if (n >= 20 && m < n * .8) out.push(`«${k}» baja de ${n} a ${m}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rutas = process.argv.slice(2), git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 256 << 20 });
  if (!rutas.length) { console.error('Uso: node tools/validar-datos.mjs <archivo o carpeta> [...]'); process.exit(2); }
  const lista = s => s.split('\0').filter(f => f.endsWith('.json'));
  const borrados = lista(git('diff', '-z', '--name-only', '--diff-filter=D', 'HEAD', '--', ...rutas));
  const cambiados = lista(git('diff', '-z', '--name-only', '--diff-filter=d', 'HEAD', '--', ...rutas));
  const nuevos = lista(git('ls-files', '-z', '--others', '--exclude-standard', '--', ...rutas));
  const mal = [...borrados.map(f => `${f}: se borraría`),
    ...cambiados.flatMap(f => comparar(git('show', 'HEAD:' + f), readFileSync(f, 'utf8')).map(p => `${f}: ${p}`)),
    ...nuevos.flatMap(f => comparar(null, readFileSync(f, 'utf8')).map(p => `${f}: ${p}`))];
  for (const m of mal) console.log(`::error::${m}. No se publica: se conservan los datos anteriores.`);
  if (!mal.length) console.log(`✓ Datos validados: ${cambiados.length} cambiados y ${nuevos.length} nuevos.`);
  process.exitCode = mal.length ? 1 : 0;
}
