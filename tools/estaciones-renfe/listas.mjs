/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/listas.mjs: listas de estaciones por servicio y viajeros de Cercanías (data.renfe.com)
   ─────────────────────────────────────────────────
     node tools/estaciones-renfe/listas.mjs   → descarga las listas y guarda tools/estaciones-renfe/listas.json

   El «listado completo» de Renfe no incluye todas sus estaciones: muchas de Cercanías y de FEVE solo aparecen
   en las listas por servicio (AV/LD/MD, FEVE y una por núcleo de Cercanías). Todas usan el mismo código de
   5 cifras, así que build.mjs las une por código: marca en qué listas sale cada estación y añade como filas
   las que faltan en el listado completo.
   Viajeros: «Volumen de viajeros por franja horaria (Estaciones de Cercanías)», año 2018 según Renfe; se guarda
   por estación la suma de subidas y bajadas de todas las franjas de media hora.
   La caché se versiona: build.mjs es reproducible y no depende de la red. Lectura pública, sin clave (CKAN).
   ═══════════════════════════════════════════════ */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const API = 'https://data.renfe.com/api/3/action/';
// conjunto de data.renfe.com → nombre de la lista en la tabla (y núcleo, si es de Cercanías)
const LISTAS = {
  'listado-estaciones-de-alta-velocidad-larga-distancia-y-media-distancia': { lista: 'AV, LD y MD' },
  'listado-estaciones-feve': { lista: 'FEVE (ancho métrico)' },
  'estaciones-cercanias-asturias': { lista: 'Cercanías', nucleo: 'Asturias' },
  'estaciones-cercanias-bilbao': { lista: 'Cercanías', nucleo: 'Bilbao' },
  'estaciones-cercanias-cadiz': { lista: 'Cercanías', nucleo: 'Cádiz' },
  'estaciones-cercanias-madrid': { lista: 'Cercanías', nucleo: 'Madrid' },
  'estaciones-cercanias-malaga': { lista: 'Cercanías', nucleo: 'Málaga' },
  'estaciones-cercanias-murcia-alicante': { lista: 'Cercanías', nucleo: 'Murcia/Alicante' },
  'estaciones-rodalies-barcelona': { lista: 'Cercanías', nucleo: 'Rodalies Barcelona' },
  'estaciones-cercanias-san-sebastian': { lista: 'Cercanías', nucleo: 'San Sebastián' },
  'estaciones-cercanias-santander': { lista: 'Cercanías', nucleo: 'Santander' },
  'estaciones-cercanias-sevilla': { lista: 'Cercanías', nucleo: 'Sevilla' },
  'estaciones-cercanias-valencia': { lista: 'Cercanías', nucleo: 'Valencia' },
  'estaciones-cercanias-zaragoza': { lista: 'Cercanías', nucleo: 'Zaragoza' },
};
const VIAJEROS = 'volumen-de-viajeros-por-franja-horaria-estaciones-de-cercanias';

async function json(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); if (!j.success) throw new Error('CKAN: ' + JSON.stringify(j.error)); return j.result; }
    catch (e) { if (i === 2) throw new Error(url + ': ' + e.message); await new Promise((s) => setTimeout(s, 1000)); }
  }
}
async function recurso(pkg) {
  const p = await json(API + 'package_show?id=' + pkg);
  const res = p.resources.find((x) => /csv/i.test(x.format || '') && x.datastore_active);
  if (!res) throw new Error(pkg + ': sin recurso CSV en el datastore');
  let rows = [];
  for (;;) {
    const r = await json(API + 'datastore_search?resource_id=' + res.id + '&limit=5000&offset=' + rows.length);
    rows = rows.concat(r.records);
    if (!r.records.length || rows.length >= r.total) break;
  }
  return { pkg: p, res, rows };
}
const pad = (v) => String(v == null ? '' : v).trim().replace(/\.0+$/, '').padStart(5, '0');
const num = (v) => { const n = Number(String(v).trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
const txt = (v) => String(v == null ? '' : v).trim();

const out = { generated: new Date().toISOString().slice(0, 10), sources: [], stations: {}, viajeros: null };
for (const [pkg, def] of Object.entries(LISTAS)) {
  const { pkg: p, res, rows } = await recurso(pkg);
  out.sources.push({ id: pkg, title: p.title.trim(), url: 'https://data.renfe.com/dataset/' + pkg, updated: (res.last_modified || res.metadata_modified || '').slice(0, 10), count: rows.length, lista: def.lista, nucleo: def.nucleo || '' });
  rows.forEach((x) => {
    const c = pad(x['CÓDIGO'] ?? x.CODIGO);
    if (!/^\d{5}$/.test(c)) throw new Error(pkg + ': código no válido «' + c + '»');
    const s = out.stations[c] || (out.stations[c] = { listas: [], nucleos: [] });
    if (!s.listas.includes(def.lista)) s.listas.push(def.lista);
    if (def.nucleo && !s.nucleos.includes(def.nucleo)) s.nucleos.push(def.nucleo);
    if (!s.fila) {   // primera lista en la que aparece: datos de ubicación para las que faltan en el listado completo
      const cp = txt(x['C.P.']);
      s.fila = { estacion: txt(x.DESCRIPCION), lat: num(x.LATITUD), lon: num(x.LONGITUD), direccion: txt(x['DIRECCIÓN']), cp: cp ? cp.replace(/\.0+$/, '').padStart(5, '0') : '', poblacion: txt(x.POBLACION), provincia: txt(x.PROVINCIA), pais: txt(x.PAIS) || 'España', lista: pkg };
    }
  });
  console.log('  ' + pkg + ': ' + rows.length);
}
{
  const { pkg: p, res, rows } = await recurso(VIAJEROS);
  const st = {};
  rows.forEach((x) => {
    const c = pad(x.CODIGO_ESTACION);
    const s = st[c] || (st[c] = { subidas: 0, bajadas: 0, franjas: 0 });
    s.subidas += Number(x.VIAJEROS_SUBIDOS) || 0; s.bajadas += Number(x.VIAJEROS_BAJADOS) || 0; s.franjas++;
  });
  const year = ((p.notes || '').match(/\b(20\d\d)\b/) || [])[1] || '';
  out.viajeros = { id: VIAJEROS, title: p.title.trim(), url: 'https://data.renfe.com/dataset/' + VIAJEROS, notes: (p.notes || '').trim(), year, updated: (res.last_modified || '').slice(0, 10), rows: rows.length, stations: st };
  console.log('  viajeros: ' + rows.length + ' filas, ' + Object.keys(st).length + ' estaciones, año ' + year);
}
writeFileSync(join(HERE, 'listas.json'), JSON.stringify(out, null, 1) + '\n');
console.log('listas.json: ' + Object.keys(out.stations).length + ' estaciones en las listas por servicio');
