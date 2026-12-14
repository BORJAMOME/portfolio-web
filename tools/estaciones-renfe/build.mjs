/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/build.mjs: tabla «Estaciones» del Manual de ferrocarriles
   ─────────────────────────────────────────────────
     node tools/estaciones-renfe/build.mjs               → descarga el CSV oficial de Renfe y escribe estaciones/renfe.js
     node tools/estaciones-renfe/build.mjs --csv <ruta>  → usa un CSV ya descargado (mismo formato)
     node tools/estaciones-renfe/build.mjs --check       → no escribe: falla si estaciones/renfe.js no coincide con el CSV

   Fuente: data.renfe.com, conjunto «estaciones-listado-completo» (CC BY 4.0). El CSV viene en Latin-1, separado por «;».
   Solo se recortan espacios; las correcciones las hace calidad.mjs y quedan documentadas fila a fila.
   Códigos y CP se guardan como texto (llevan ceros a la izquierda); latitud y longitud como número.
   «ccaa» (comunidad autónoma) NO viene en el fichero: se calcula aquí a partir de la provincia (tabla CCAA, nombres
   oficiales del INE). Solo para estaciones en España; si aparece una provincia española sin comunidad, el script falla.
   Calidad (calidad.mjs): correcciones demostrables con la caché de CartoCiudad (cartociudad.mjs) y correcciones.json;
   el valor original de Renfe queda en la columna «avisos».
   Listas por servicio y viajeros (listas.json, de listas.mjs): el listado completo no trae todas las estaciones; las que
   solo están en las listas AV/LD/MD, FEVE o de Cercanías se añaden como filas («origen»), con lista, núcleo y viajeros 2018.
   Orden al actualizar: listas.mjs → build.mjs → cartociudad.mjs (contrasta las nuevas) → build.mjs.
   Sin dependencias. Después: node tools/version-assets.mjs
   ═══════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { revisar } from './calidad.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'estaciones', 'renfe.js');
const URL_CSV = 'https://ssl.renfe.com/ftransit/Fichero_estaciones/estaciones.csv';
const URL_PKG = 'https://data.renfe.com/api/3/action/package_show?id=estaciones-listado-completo';
const HEAD = ['CODIGO', 'DESCRIPCION', 'LATITUD', 'LONGITUD', 'DIRECION', 'CP', 'POBLACION', 'PROVINCIA', 'PAIS', 'CERCANIAS', 'ANCHO MÉTRICO', 'COMUN'];
// orden de la tabla: [índice en el CSV, clave]
const COLS = [[0, 'codigo'], [1, 'estacion'], [6, 'poblacion'], [7, 'provincia'], [-1, 'ccaa'], [8, 'pais'], [5, 'cp'], [4, 'direccion'], [9, 'cercanias'], [10, 'ancho'], [11, 'comun'], [2, 'lat'], [3, 'lon'], [-1, 'calidad'], [-1, 'avisos'],
  // listas por servicio y viajeros de Cercanías de data.renfe.com (listas.json, de listas.mjs)
  [-1, 'origen'], [-1, 'listas'], [-1, 'nucleo'], [-1, 'subidas'], [-1, 'bajadas'],
  // cruce con el catálogo del manual (estaciones/catalogo.js), por código de estación
  [-1, 'servicios'], [-1, 'operadores'], [-1, 'lineas'], [-1, 'paradas'], [-1, 'primero'], [-1, 'ultimo'], [-1, 'apertura'], [-1, 'vias']];
const HERE = dirname(fileURLToPath(import.meta.url));
const LIST_CSV = new Set();   // códigos del listado completo (para la columna «origen»)

// provincia tal como la escribe Renfe → comunidad autónoma (denominación del INE)
const CCAA = {
  'Andalucía': ['ALMERÍA', 'CÁDIZ', 'CÓRDOBA', 'GRANADA', 'HUELVA', 'JAÉN', 'MÁLAGA', 'SEVILLA'],
  'Aragón': ['HUESCA', 'TERUEL', 'ZARAGOZA'],
  'Asturias, Principado de': ['ASTURIAS'],
  'Balears, Illes': ['BALEARS, ILLES', 'ILLES BALEARS'],
  'Canarias': ['PALMAS, LAS', 'SANTA CRUZ DE TENERIFE'],
  'Cantabria': ['CANTABRIA'],
  'Castilla y León': ['ÁVILA', 'BURGOS', 'LEÓN', 'PALENCIA', 'SALAMANCA', 'SEGOVIA', 'SORIA', 'VALLADOLID', 'ZAMORA'],
  'Castilla-La Mancha': ['ALBACETE', 'CIUDAD REAL', 'CUENCA', 'GUADALAJARA', 'TOLEDO'],
  'Cataluña': ['BARCELONA', 'GIRONA', 'LLEIDA', 'TARRAGONA'],
  'Comunitat Valenciana': ['ALICANTE/ALACANT', 'CASTELLÓN/CASTELLÓ', 'VALENCIA/VALÈNCIA'],
  'Extremadura': ['BADAJOZ', 'CÁCERES'],
  'Galicia': ['CORUÑA, A', 'LUGO', 'OURENSE', 'PONTEVEDRA'],
  'Madrid, Comunidad de': ['MADRID'],
  'Murcia, Región de': ['MURCIA'],
  'Navarra, Comunidad Foral de': ['NAVARRA'],
  'País Vasco': ['ARABA/ÁLAVA', 'BIZKAIA', 'GIPUZKOA'],
  'Rioja, La': ['RIOJA, LA'],
};
const PROV_CCAA = {};
for (const [c, ps] of Object.entries(CCAA)) for (const p of ps) PROV_CCAA[p] = c;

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

  // 1. valores de Renfe (solo se recortan espacios)
  const objs = all.map((r) => {
    const o = {};
    COLS.forEach(([i, k]) => {
      if (i < 0) { o[k] = ''; return; }
      const v = r[i].trim();
      if (k === 'lat' || k === 'lon') { const n = Number(v); if (!Number.isFinite(n)) throw new Error('Coordenada no numérica en ' + r[0] + ': ' + v); o[k] = n; }
      else o[k] = v;
    });
    return o;
  });
  const LIST_CSV_ = new Set(objs.map((o) => o.codigo)); LIST_CSV.clear(); LIST_CSV_.forEach((c) => LIST_CSV.add(c));
  // 1b. listas por servicio: en qué listas sale cada estación, las que faltan en el listado completo y viajeros 2018
  const listas = unirListas(objs);
  // 2. calidad: correcciones demostrables y avisos (calidad.mjs)
  const cartoFile = join(HERE, 'cartociudad.json');
  const carto = existsSync(cartoFile) ? JSON.parse(readFileSync(cartoFile, 'utf8')).stations : {};
  const manual = JSON.parse(readFileSync(join(HERE, 'correcciones.json'), 'utf8'));
  const sinCarto = objs.filter((o) => o.pais === 'ESPAÑA' && (!carto[o.codigo] || carto[o.codigo].lat !== o.lat || carto[o.codigo].lon !== o.lon)).length;
  if (sinCarto) console.warn('Aviso: ' + sinCarto + ' estaciones sin contrastar con CartoCiudad. Ejecuta node tools/estaciones-renfe/cartociudad.mjs y vuelve a generar.');
  const resumen = revisar(objs, carto, manual);
  // 3. comunidad autónoma (derivada, con la provincia ya corregida; solo España)
  const sinCcaa = new Set();
  objs.forEach((o) => {
    if (o.pais !== 'ESPAÑA' || !o.provincia) return;   // sin provincia: lo avisa calidad.mjs
    o.ccaa = PROV_CCAA[o.provincia] || '';
    if (!o.ccaa) sinCcaa.add(o.provincia || '(vacía)');
  });
  if (sinCcaa.size) throw new Error('Provincias españolas sin comunidad autónoma en la tabla CCAA: ' + [...sinCcaa].join(', '));
  // 4. cruce con el catálogo del manual: oferta de la semana de referencia y ficha física
  const cruce = cruzarCatalogo(objs);
  const rows = objs.map((o) => COLS.map(([, k]) => o[k]));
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
    derived: {
      ccaa: 'Comunidad autónoma calculada a partir de la provincia (no viene en el fichero de Renfe)',
      calidad: 'Revisión propia: correcciones demostrables con CartoCiudad (IGN) o con el propio fichero, y avisos de lo que queda por resolver',
    },
    quality: { corrected: resumen.corregidas, review: resumen.revisar, byType: resumen.porTipo },
    catalog: cruce.meta,
    lists: listas.meta,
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
  console.log('  Listas por servicio: ' + listas.meta.added + ' estaciones añadidas (no están en el listado completo) · viajeros ' + listas.meta.viajeros.matched + ' estaciones (' + listas.meta.viajeros.year + ')');
  console.log('  Catálogo del manual: ' + cruce.meta.matched + ' estaciones cruzadas · ' + cruce.meta.missing + ' en España sin entrada');
  console.log('  Calidad: ' + resumen.corregidas + ' con correcciones · ' + resumen.revisar + ' para revisar · ' + JSON.stringify(resumen.porTipo));
  console.log('  España ' + n('pais', 'ESPAÑA') + ' · Francia ' + n('pais', 'FRANCIA') + ' · Portugal ' + n('pais', 'PORTUGAL') + ' · Cercanías ' + n('cercanias', 'SI') + ' · Ancho métrico ' + n('ancho', 'SI'));
}
/* ── listas por servicio de data.renfe.com (listas.json): unión por código ── */
const sinTilde = (s) => String(s).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function provinciaRenfe(p) {   // «Valencia/Valéncia», «Coruña, A», «Madrid» → forma del listado completo
  if (!p) return '';
  const k = sinTilde(p);
  for (const name of Object.keys(PROV_CCAA)) if (sinTilde(name) === k || sinTilde(name).split('/').includes(k)) return name;
  throw new Error('listas.json: provincia sin equivalencia en la tabla CCAA: «' + p + '»');
}
function unirListas(objs) {
  const file = join(HERE, 'listas.json');
  const blank = (o) => { o.origen = 'Listado completo'; o.listas = []; o.nucleo = []; o.subidas = ''; o.bajadas = ''; };
  if (!existsSync(file)) { console.warn('Aviso: falta listas.json (node tools/estaciones-renfe/listas.mjs): sin listas por servicio ni viajeros.'); objs.forEach(blank); return { meta: null }; }
  const L = JSON.parse(readFileSync(file, 'utf8'));
  const by = Object.fromEntries(objs.map((o) => [o.codigo, o]));
  let added = 0;
  for (const [c, s] of Object.entries(L.stations)) {
    if (by[c]) continue;
    const f = s.fila;
    if (f.lat == null || f.lon == null) throw new Error('listas.json: ' + c + ' sin coordenadas');
    const o = {};
    COLS.forEach(([, k]) => { o[k] = ''; });
    Object.assign(o, {
      codigo: c, estacion: f.estacion.toUpperCase(), poblacion: f.poblacion.toUpperCase(), provincia: provinciaRenfe(f.provincia), pais: sinTilde(f.pais) === 'ESPANA' ? 'ESPAÑA' : f.pais.toUpperCase(),
      cp: f.cp, direccion: f.direccion, lat: f.lat, lon: f.lon,
      cercanias: s.listas.includes('Cercanías') ? 'SI' : 'NO', ancho: s.listas.some((x) => /FEVE/.test(x)) ? 'SI' : 'NO',
    });
    if (o.pais !== 'ESPAÑA') o.provincia = '';
    objs.push(o); by[c] = o; added++;
  }
  const V = L.viajeros.stations;
  let vm = 0;
  objs.forEach((o) => {
    const s = L.stations[o.codigo];
    blank(o);
    if (s) { o.listas = s.listas.slice().sort(coll.compare); o.nucleo = s.nucleos.slice().sort(coll.compare); }
    const v = V[o.codigo];
    if (v) { o.subidas = v.subidas; o.bajadas = v.bajadas; vm++; }
  });
  objs.forEach((o) => { if (L.stations[o.codigo] && !LIST_CSV.has(o.codigo)) o.origen = 'Solo en listas por servicio'; });
  return { meta: { generated: L.generated, added, sources: L.sources.map((x) => ({ title: x.title, url: x.url, updated: x.updated, count: x.count })), viajeros: { title: L.viajeros.title, url: L.viajeros.url, year: L.viajeros.year, notes: L.viajeros.notes, matched: vm } } };
}

/* ── cruce con estaciones/catalogo.js (catálogo del inicio del manual; id «adif:<código>») ── */
const SERVICIOS = ['Alta velocidad', 'Avant', 'Intercity', 'Regional', 'Regional autonómico', 'Cercanías'];   // OUIGO e iryo van en Operadores
const coll = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
function hhmm(min) { return min == null ? '' : String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
function cruzarCatalogo(objs) {
  const w = {}; new Function('window', readFileSync(join(ROOT, 'estaciones', 'catalogo.js'), 'utf8'))(w);
  const F = w.FerroStationsData, ref = (F.sources.find((x) => x.id === 'red-estatal') || {}).reference || {};
  const by = {}; F.stations.forEach((s) => { const m = /^adif:(\d{5})$/.exec(s.id); if (m) by[m[1]] = s; });
  let matched = 0;
  objs.forEach((o) => {
    const s = by[o.codigo];
    o.servicios = []; o.operadores = []; o.lineas = []; o.paradas = ''; o.primero = ''; o.ultimo = ''; o.apertura = ''; o.vias = '';
    if (!s) return;
    matched++;
    o.servicios = SERVICIOS.filter((x) => s.services.includes(x));
    o.operadores = s.operators.slice().sort(coll.compare);
    o.lineas = [...new Set(s.lines.map((l) => l.split(' · ')[0]))].sort(coll.compare);
    const of = s.schedules.find((x) => x.operator === 'Renfe / OUIGO / iryo');
    if (of) { o.paradas = of.calls; o.primero = hhmm(of.first); o.ultimo = hhmm(of.last); }
    const fact = (k) => { const f = s.facts.find((x) => x[0] === k); return f ? Number(f[1]) : ''; };
    o.apertura = fact('Año de apertura documentado'); o.vias = fact('Vías con andén documentadas');
  });
  const missing = objs.filter((o) => o.pais === 'ESPAÑA' && !by[o.codigo]).length;
  return { meta: { label: 'Catálogo de estaciones del Manual de ferrocarriles (estaciones/catalogo.js)', updated: F.updated, weekday: ref.laborable || '', week: ref.semana || '', matched, missing } };
}

main().catch((e) => { console.error(e.message); process.exit(1); });
