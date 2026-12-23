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
   Oferta (oferta.mjs): paradas, primer y último tren, servicios, operadores y líneas salen de los horarios de la semana de
   referencia del visor, por código. La tarea semanal (.github/workflows/rutas-semanal.yml) ejecuta este script después de
   build-rutas. Las estaciones con trenes que no están en ninguna lista de Renfe se añaden con origen «Solo en horarios».
   Pruebas: node --test tools/estaciones-renfe/datos.test.mjs
   Sin dependencias. Después: node tools/version-assets.mjs
   ═══════════════════════════════════════════════ */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { revisar, same } from './calidad.mjs';
import { leerOferta } from './oferta.mjs';
import { leerMunicipios } from './municipios.mjs';
import { distance } from '../visor/build-cruces.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'estaciones', 'renfe.js');
const URL_CSV = 'https://ssl.renfe.com/ftransit/Fichero_estaciones/estaciones.csv';
const URL_PKG = 'https://data.renfe.com/api/3/action/package_show?id=estaciones-listado-completo';
const HEAD = ['CODIGO', 'DESCRIPCION', 'LATITUD', 'LONGITUD', 'DIRECION', 'CP', 'POBLACION', 'PROVINCIA', 'PAIS', 'CERCANIAS', 'ANCHO MÉTRICO', 'COMUN'];
// orden de la tabla: [índice en el CSV, clave]
const COLS = [[0, 'codigo'], [1, 'estacion'], [6, 'poblacion'], [7, 'provincia'], [-1, 'ccaa'], [8, 'pais'], [5, 'cp'], [4, 'direccion'], [9, 'cercanias'], [10, 'ancho'], [11, 'comun'], [2, 'lat'], [3, 'lon'], [-1, 'calidad'], [-1, 'avisos'],
  // listas por servicio y viajeros de Cercanías de data.renfe.com (listas.json, de listas.mjs)
  [-1, 'origen'], [-1, 'listas'], [-1, 'nucleo'], [-1, 'subidas'], [-1, 'bajadas'],
  // oferta de la semana de referencia (oferta.mjs) y ficha física del catálogo del manual (estaciones/catalogo.js)
  [-1, 'estado'], [-1, 'servicios'], [-1, 'operadores'], [-1, 'lineas'], [-1, 'paradas'], [-1, 'primero'], [-1, 'ultimo'], [-1, 'apertura'], [-1, 'vias'],
  // solo en la vista de consulta: fin de semana, destinos directos y municipio (INE)
  [-1, 'sabado'], [-1, 'domingo'], [-1, 'destinos'], [-1, 'ine'], [-1, 'muni'], [-1, 'habitantes'], [-1, 'mayores'], [-1, 'renta'],];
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
  const oferta = leerOferta(ROOT), muni = leerMunicipios(ROOT);
  // 2. calidad: correcciones demostrables y avisos (calidad.mjs)
  const cartoFile = join(HERE, 'cartociudad.json');
  const carto = existsSync(cartoFile) ? JSON.parse(readFileSync(cartoFile, 'utf8')).stations : {};
  const soloHorarios = anadirDeHorarios(objs, oferta, muni, carto);
  const manual = JSON.parse(readFileSync(join(HERE, 'correcciones.json'), 'utf8'));
  // las coordenadas corregidas a mano van primero: CartoCiudad y el resto de la revisión parten de ellas
  objs.forEach((o) => { const m = manual[o.codigo]; if (m && 'lat' in m) { o._pub = { lat: o.lat, lon: o.lon }; o.lat = m.lat; o.lon = m.lon; } });
  const sinCarto = objs.filter((o) => o.pais === 'ESPAÑA' && (!carto[o.codigo] || carto[o.codigo].lat !== o.lat || carto[o.codigo].lon !== o.lon)).length;
  if (sinCarto) console.warn('Aviso: ' + sinCarto + ' estaciones sin contrastar con CartoCiudad. Ejecuta node tools/estaciones-renfe/cartociudad.mjs y vuelve a generar.');
  const resumen = revisar(objs, carto, manual, muni);
  // 3. comunidad autónoma (derivada, con la provincia ya corregida; solo España)
  const sinCcaa = new Set();
  objs.forEach((o) => {
    if (o.pais !== 'ESPAÑA' || !o.provincia) return;   // sin provincia: lo avisa calidad.mjs
    o.ccaa = PROV_CCAA[o.provincia] || '';
    if (!o.ccaa) sinCcaa.add(o.provincia || '(vacía)');
  });
  if (sinCcaa.size) throw new Error('Provincias españolas sin comunidad autónoma en la tabla CCAA: ' + [...sinCcaa].join(', '));
  // 4. oferta de la semana de referencia y ficha física del catálogo
  const cruce = cruzar(objs, oferta);
  objs.forEach((o) => { const d = o.pais === 'ESPAÑA' && muni.datos(o.lon, o.lat, o.poblacion); if (d) Object.assign(o, d); });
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
    offer: { label: 'Horarios publicados de Renfe, OUIGO e iryo', week: oferta.ref.semana, weekday: oferta.ref.laborable, saturday: oferta.ref.sabado, sunday: oferta.ref.domingo, added: soloHorarios, states: cruce.states },
    ine: muni.ine,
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
  console.log('  Catálogo del manual: ' + cruce.meta.matched + ' estaciones con ficha física');
  console.log('  Oferta (semana del ' + oferta.ref.semana + '): ' + JSON.stringify(cruce.states) + ' · ' + soloHorarios + ' añadidas desde los horarios');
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
  // Oviedo, Santander, Gijón…: el listado completo dice «NO» y la lista FEVE de la propia Renfe las incluye
  objs.forEach((o) => { if (o.listas.some((x) => /FEVE/.test(x))) o.ancho = 'SI'; });
  objs.forEach((o) => { if (L.stations[o.codigo] && !LIST_CSV.has(o.codigo)) o.origen = 'Solo en listas por servicio'; });
  return { meta: { generated: L.generated, added, sources: L.sources.map((x) => ({ title: x.title, url: x.url, updated: x.updated, count: x.count })), viajeros: { title: L.viajeros.title, url: L.viajeros.url, year: L.viajeros.year, notes: L.viajeros.notes, matched: vm } } };
}

/* ── estaciones con trenes que Renfe no publica en ninguna de sus listas (Trambahía de Cádiz, Albal…) ── */
function anadirDeHorarios(objs, oferta, muni, carto) {
  const have = new Set(objs.map((o) => o.codigo));
  let n = 0;
  for (const [c, s] of Object.entries(catalogo().by)) if (!have.has(c) && !oferta.by[c] && s.operators.some((x) => ESTATALES.includes(x))) sumar(c, s.name, s.location[0], s.location[1]);   // sin trenes esta semana, pero conocidas
  for (const [c, s] of Object.entries(oferta.by)) if (!have.has(c)) sumar(c, s.nombre, s.lon, s.lat);
  function sumar(codigo, nombre, lon, lat) {
    const m = muni.en(lon, lat), o = {};
    if (!m) { console.warn('Aviso: ' + codigo + ' ' + nombre + ' tiene trenes, no está en las listas de Renfe y sus coordenadas no caen en ningún municipio español: no se añade.'); return; }
    COLS.forEach(([, k]) => { o[k] = ''; });
    Object.assign(o, { codigo, estacion: nombre.toUpperCase(), poblacion: m.nombre.toUpperCase(), provincia: provinciaRenfe(m.provincia), pais: 'ESPAÑA', cp: (carto[codigo] && carto[codigo].cp) || '', lat, lon, origen: 'Solo en horarios', listas: [], nucleo: [] });
    objs.push(o); have.add(codigo); n++;
  }
  return n;
}

/* ── oferta de la semana (oferta.mjs) y ficha física de estaciones/catalogo.js (catálogo del inicio; id «adif:<código>») ── */
const SERVICIOS = ['Alta velocidad', 'Avant', 'Intercity', 'Regional', 'Regional autonómico', 'Cercanías'];   // OUIGO e iryo van en Operadores
const ESTATALES = ['Renfe', 'OUIGO', 'iryo'];
const CERCA = 0.3;   // km: a esa distancia dos códigos son el mismo lugar
const coll = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
let CAT = null;
function catalogo() {
  if (CAT) return CAT;
  const w = {}; new Function('window', readFileSync(join(ROOT, 'estaciones', 'catalogo.js'), 'utf8'))(w);
  const F = w.FerroStationsData, by = {};
  F.stations.forEach((s) => { const m = /^adif:(\d{5})$/.exec(s.id); if (m) by[m[1]] = s; });
  CAT = { F, by, otras: F.stations.filter((s) => s.operators.every((x) => !ESTATALES.includes(x))) };
  return CAT;
}
function cruzar(objs, oferta) {
  const { F, by, otras } = catalogo(), states = {};
  let matched = 0;
  const conTren = objs.filter((o) => oferta.by[o.codigo] && oferta.by[o.codigo].semana);
  objs.forEach((o) => {
    const t = oferta.by[o.codigo], s = by[o.codigo], xy = [o.lon, o.lat];
    const serv = new Set(t ? t.servicios : []), oper = new Set(t ? t.operadores : []), lin = new Set(t ? t.lineas : []);
    ['sabado', 'domingo', 'destinos'].forEach((k) => { o[k] = t ? t[k] : ''; });
    o.paradas = t ? t.paradas : ''; o.primero = t ? t.primero : ''; o.ultimo = t ? t.ultimo : ''; o.apertura = ''; o.vias = '';
    if (s) {
      matched++;
      const fact = (k) => { const f = s.facts.find((x) => x[0] === k); return f ? Number(f[1]) : ''; };
      o.apertura = fact('Año de apertura documentado'); o.vias = fact('Vías con andén documentadas');
      // redes autonómicas que comparten la estación (FGC, Euskotren): no están en los horarios estatales
      const ajenos = s.operators.filter((x) => !ESTATALES.includes(x));
      if (ajenos.length) {
        ajenos.forEach((x) => oper.add(x)); if (s.services.includes('Regional autonómico')) serv.add('Regional autonómico');
        s.lines.filter((l) => !l.includes(' · ')).forEach((l) => lin.add(l));   // las de Cercanías llevan « · núcleo»
      }
    }
    o.servicios = SERVICIOS.filter((x) => serv.has(x)); o.operadores = [...oper].sort(coll.compare); o.lineas = [...lin].sort(coll.compare);
    const cerca = (list, pos, nombre) => list.some((x) => x !== o && distance(xy, pos(x)) <= CERCA && same(o.estacion, nombre(x)));
    // aviso del catálogo (NOTICES en tools/estaciones/build.py): los horarios anuncian trenes que hoy hace un autobús
    o.estado = s && s.notice && !s.notice.trains ? 'En autobús por obras'
      : t && t.semana ? 'Con trenes'
      : o.pais !== 'ESPAÑA' ? 'Fuera de España'
      : cerca(conTren, (x) => [x.lon, x.lat], (x) => x.estacion) ? 'Con trenes en otro código'
      : otras.some((x) => distance(xy, x.location) <= CERCA) ? 'De otra red'
      : 'Sin trenes esa semana';
    states[o.estado] = (states[o.estado] || 0) + 1;
  });
  return { states, meta: { label: 'Catálogo de estaciones del Manual de ferrocarriles (estaciones/catalogo.js)', updated: F.updated, matched } };
}

main().catch((e) => { console.error(e.message); process.exit(1); });
