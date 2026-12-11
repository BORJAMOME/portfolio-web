/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/build.mjs: tabla «Estaciones» del Manual de ferrocarriles
   ─────────────────────────────────────────────────
     node tools/estaciones-renfe/build.mjs               → descarga el CSV oficial de Renfe y escribe estaciones/renfe.js
     node tools/estaciones-renfe/build.mjs --csv <ruta>  → usa un CSV ya descargado (mismo formato)
     node tools/estaciones-renfe/build.mjs --check       → no escribe: falla si estaciones/renfe.js no coincide con el CSV

   Fuente: data.renfe.com, conjunto «estaciones-listado-completo» (CC BY 4.0). El CSV viene en Latin-1, separado por «;».
   Solo se recortan espacios: ni se corrigen ni se completan valores (provincias vacías o «DESCONOCIDO» se dejan tal cual).
   Códigos y CP se guardan como texto (llevan ceros a la izquierda); latitud y longitud como número.
   Sin dependencias. Después: node tools/version-assets.mjs
   ═══════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'estaciones', 'renfe.js');
const URL_CSV = 'https://ssl.renfe.com/ftransit/Fichero_estaciones/estaciones.csv';
const URL_PKG = 'https://data.renfe.com/api/3/action/package_show?id=estaciones-listado-completo';
const HEAD = ['CODIGO', 'DESCRIPCION', 'LATITUD', 'LONGITUD', 'DIRECION', 'CP', 'POBLACION', 'PROVINCIA', 'PAIS', 'CERCANIAS', 'ANCHO MÉTRICO', 'COMUN'];
// orden de la tabla: [índice en el CSV, clave]
const COLS = [[0, 'codigo'], [1, 'estacion'], [6, 'poblacion'], [7, 'provincia'], [8, 'pais'], [5, 'cp'], [4, 'direccion'], [9, 'cercanias'], [10, 'ancho'], [11, 'comun'], [2, 'lat'], [3, 'lon']];

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const csvArg = args.includes('--csv') ? args[args.indexOf('--csv') + 1] : null;

function decode(buf) {
  const utf = buf.toString('utf8');
  return utf.includes('�') ? buf.toString('latin1') : utf;   // el fichero oficial es Latin-1
}
function parse(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ';') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some((x) => x !== '')) rows.push(row); }
  return rows;
}

async function main() {
  let buf, origen;
  if (csvArg) { buf = readFileSync(csvArg); origen = 'archivo local'; }
  else {
    const r = await fetch(URL_CSV);
    if (!r.ok) throw new Error('No se ha podido descargar el CSV de Renfe: HTTP ' + r.status);
    buf = Buffer.from(await r.arrayBuffer()); origen = URL_CSV;
  }
  const all = parse(decode(buf));
  const head = all.shift().map((h) => h.trim());
  if (head.join('|') !== HEAD.join('|')) throw new Error('Cabecera inesperada (¿ha cambiado el formato de Renfe?):\n  ' + head.join(' | '));
  const bad = all.filter((r) => r.length !== HEAD.length);
  if (bad.length) throw new Error(bad.length + ' filas con un número de columnas distinto de ' + HEAD.length);

  const rows = all.map((r) => COLS.map(([i, k]) => {
    const v = r[i].trim();
    if (k === 'lat' || k === 'lon') { const n = Number(v); if (!Number.isFinite(n)) throw new Error('Coordenada no numérica en ' + r[0] + ': ' + v); return n; }
    return v;
  }));
  const codes = new Set(rows.map((r) => r[0]));
  if (codes.size !== rows.length) throw new Error('Códigos de estación repetidos');
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  // fecha de la última modificación del recurso (si la API responde; si no, se conserva la anterior o la de hoy)
  let updated = null;
  try {
    const p = await (await fetch(URL_PKG)).json();
    const res = (p.result.resources || []).find((x) => /csv/i.test(x.format || ''));
    updated = (res && (res.last_modified || res.metadata_modified) || p.result.metadata_modified || '').slice(0, 10) || null;
  } catch (e) { /* sin conexión con la API: no es imprescindible */ }
  const prev = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (!updated) { const m = prev.match(/"updated":"(\d{4}-\d{2}-\d{2})"/); updated = m ? m[1] : new Date().toISOString().slice(0, 10); }

  const data = {
    version: 1,
    updated,
    source: { label: 'Renfe, datos abiertos: Estaciones. Listado completo', url: 'https://data.renfe.com/dataset/estaciones-listado-completo', file: URL_CSV, license: 'CC BY 4.0' },
    cols: COLS.map(([, k]) => k),
    rows,
  };
  const js = '/* Generado por tools/estaciones-renfe/build.mjs: no editar a mano. Fuente: Renfe, datos abiertos (CC BY 4.0). */\n' +
    'window.RenfeEstaciones=' + JSON.stringify(data) + ';\n';

  if (CHECK) {
    const strip = (s) => s.replace(/\r\n/g, '\n').replace(/"updated":"[^"]*"/, '');
    if (strip(prev) !== strip(js)) { console.error('estaciones/renfe.js no coincide con el CSV de Renfe (' + origen + '). Ejecuta node tools/estaciones-renfe/build.mjs'); process.exit(1); }
    console.log('estaciones/renfe.js al día: ' + rows.length + ' estaciones.');
    return;
  }
  writeFileSync(OUT, js);
  const n = (k, v) => rows.filter((r) => r[COLS.findIndex((c) => c[1] === k)] === v).length;
  console.log('estaciones/renfe.js: ' + rows.length + ' estaciones (' + origen + ', actualizado ' + updated + ')');
  console.log('  España ' + n('pais', 'ESPAÑA') + ' · Francia ' + n('pais', 'FRANCIA') + ' · Portugal ' + n('pais', 'PORTUGAL') + ' · Cercanías ' + n('cercanias', 'SI') + ' · Ancho métrico ' + n('ancho', 'SI'));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
