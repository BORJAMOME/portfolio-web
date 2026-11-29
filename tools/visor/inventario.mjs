/* Inventario nacional de redes del visor (especificación v3, sección 8): qué hay integrado por red, territorio,
   operador y tipo, con su fuente y fecha, frente a la lista de control mínima del documento. El denominador no es el
   número de redes de los archivos: las redes de control sin datos integrados figuran como PENDIENTE.
       node tools/visor/inventario.mjs   → visor-ferroviario/INVENTARIO_REDES.md */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const V = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../visor-ferroviario');
const read = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8'));
const datos = read('datos.json'), cat = read('transit-catalog.json'), urb = read('capas/urbano.json'), svc = read('capas/servicios.json');

// Vías por entidad (tramos IGN clasificados) y km de ejes con atributos.
const ent = {};
for (const f of datos.rail.features) { const p = f.properties, k = p.net || 'none'; ent[k] ??= {tramos: 0, km: 0, tipos: new Set()}; ent[k].tramos++; if (p.attr) ent[k].km += p.length_m / 1000; ent[k].tipos.add(p.kind || 'unknown'); }
// Tren: líneas por red del catálogo y paradas.
const nets = {};
for (const l of cat.lines) { const n = nets[l.network_id] ??= {name: l.network || l.network_id, op: l.operator, modos: new Set(), lineas: 0, caducadas: 0, src: l.source_id}; n.lineas++; n.modos.add(l.mode); if (l.status === 'calendar-expired') n.caducadas++; }
const stops = {}; for (const f of urb.stations.features) { const s = f.properties.source_id || (f.properties.sid || '').split('-')[0]; stops[s] = (stops[s] || 0) + 1; }
const brands = {}; for (const v of svc.variants) { const b = v.published_brand || v.brand; brands[b] = (brands[b] || 0) + 1; }

// Lista de control mínima del documento (sección 8) y redes documentadas añadidas. «integrada» se comprueba en los datos.
const CONTROL = [
  ['Renfe · AV, LD y MD', 'Estatal', 'Renfe Viajeros', () => (brands.AVE || 0) + (brands.Regional || 0) > 0, 'GTFS Renfe AV/LD/MD'],
  ['Renfe · Cercanías (núcleos)', 'Estatal', 'Renfe Viajeros', () => cat.lines.some(l => l.network_id.startsWith('renfe-')), 'GTFS Renfe Cercanías'],
  ['FGC', 'Cataluña', 'FGC', () => nets.fgc, 'GTFS FGC'],
  ['FGV · Metrovalencia', 'C. Valenciana', 'FGV', () => nets['fgv-valencia'], 'GTFS Metrovalencia'],
  ['FGV · TRAM d\'Alacant', 'C. Valenciana', 'FGV', () => nets['fgv-alicante'], 'GTFS TRAM d\'Alacant'],
  ['ETS / Euskotren', 'Euskadi', 'Euskotren', () => nets.ets, 'GTFS Euskotren (Open Data Euskadi, 18-11-2026; la ficha NAP pide inicio de sesión)'],
  ['Metro Bilbao', 'Euskadi', 'Metro Bilbao', () => nets['metro-bilbao'], 'GTFS Metro Bilbao'],
  ['Metro de Madrid y metros ligeros', 'Madrid', 'CRTM', () => cat.lines.some(l => l.source_id === 'metro'), 'CRTM'],
  ['SFM · Mallorca (M1, T1–T3)', 'Illes Balears', 'SFM', () => nets.sfm, 'GTFS CTM Mallorca'],
  ['Tranvía de Tenerife (L1, L2)', 'Canarias', 'Metropolitano de Tenerife', () => nets.tenerife, 'GTFS Cabildo (calendario caducado)'],
  ['Metro de Barcelona (TMB)', 'Cataluña', 'TMB', () => nets['tmb-metro'], 'TMB · réplica pública MobilityData mdb-2359 (la descarga directa de TMB pide clave)'],
  ['TRAM de Barcelona (Trambaix, Trambesòs)', 'Cataluña', 'TRAM', () => nets['tram-barcelona-tbx'] && nets['tram-barcelona-tbs'], 'opendata.tram.cat (TBX, TBS)'],
  ['Metro de Sevilla', 'Andalucía', 'Metro de Sevilla', () => nets['sevilla-metro'], 'NAP (réplica MobilityData mdb-2781)'],
  ['Metro de Málaga', 'Andalucía', 'Metro de Málaga', () => nets['malaga-metro'], 'metromalaga.es (réplica mdb-1017; calendario caducado el 07-07-2026)'],
  ['Metro de Granada', 'Andalucía', 'Metro de Granada', () => nets['granada-metro'], 'NAP (réplica mdb-2784)'],
  ['Tranvía de Jaén', 'Andalucía', 'Junta de Andalucía', () => false, 'Sin servicio comercial acreditado: pruebas en blanco desde el 30-11-2026 y entrada en servicio anunciada para Navidad, sin fecha oficial ni horario (consulta 29-11-2026); sin GTFS. La vía sí está en el mapa: titular Junta de Andalucía (identificada con OpenStreetMap), sin marcar en servicio'],
  ['Tren-tranvía de la Bahía de Cádiz (Trambahía)', 'Andalucía', 'Renfe (Cercanías Cádiz) · Junta de Andalucía', () => cat.lines.some(l => l.id === 'renfe-31-t1'), 'GTFS Renfe Cercanías, núcleo 31, línea T1'],
  ['Metrocentro Sevilla', 'Andalucía', 'Tussam', () => !nets['tussam-metrocentro'] ? false : cat.lines.some(l => l.network_id === 'tussam-metrocentro' && l.trace !== 'pending') ? true : 'parcial', 'NAP vía MobilityData mdb-2770 (Tussam): paradas y horario; sin shapes ni vía en el IGN → trazado inferido sobre OpenStreetMap (comunitario, base del 29-11-2026)'],
  ['Tranvía de Zaragoza', 'Aragón', 'Tranvía de Zaragoza', () => nets['zaragoza-tranvia'], 'NAP (réplica mdb-2801)'],
  ['Tranvía de Murcia', 'Murcia', 'Tranvía de Murcia', () => nets['murcia-tranvia'], 'NAP (réplica mdb-2729)'],
  ['Tranvía de Parla', 'Madrid', 'CRTM', () => cat.lines.some(l => l.source_id === 'light' && l.code === 'ML4'), 'CRTM · Metro Ligero (ML4)'],
  ['Ferrocarril de Sóller', 'Illes Balears', 'Ferrocarril de Sóller (privado)', () => datos.rail.features.some(f => f.properties.net === 'soller') ? 'parcial' : false, 'Vía y titular en el mapa (tren Palma–Sóller y tranvía al Port, identificados con OpenStreetMap, base del 29-11-2026); sin horario: el operador no publica GTFS ni está en el GTFS del TIB (consulta 29-11-2026)']
];
const rows = CONTROL.map(([red, ter, op, ok, src]) => { const v = ok(); return {red, ter, op, ok: v === 'parcial' ? 'parcial' : Boolean(v), src}; });
const ok = rows.filter(r => r.ok === true).length, partial = rows.filter(r => r.ok === 'parcial').length;
const fmt = n => Math.round(n).toLocaleString('es-ES');
const md = [
  '# Inventario nacional de redes ferroviarias del visor', '',
  `Generado por \`node tools/visor/inventario.mjs\`. **Cobertura de la lista de control: ${ok} de ${rows.length} redes integradas y ${partial} parcial. La cobertura nacional NO está reconciliada**: las redes pendientes o parciales no tienen todavía todas sus líneas, paradas o trazados en el visor.`, '',
  '## Lista de control (sección 8 de la especificación y redes documentadas)', '', '| Red | Territorio | Operador | Estado | Fuente |', '|---|---|---|---|---|',
  ...rows.map(r => `| ${r.red} | ${r.ter} | ${r.op} | ${r.ok === true ? 'Integrada' : r.ok === 'parcial' ? '**Parcial**' : '**Pendiente**'} | ${r.src} |`), '',
  '## Vías por entidad (tramos IGN con atributos; un tramo puede ser de cualquier tipo de red)', '', '| Entidad | Tramos | km de ejes | Tipos |', '|---|---:|---:|---|',
  ...Object.entries(ent).sort((a, b) => b[1].km - a[1].km).map(([k, x]) => `| ${k} | ${x.tramos.toLocaleString('es-ES')} | ${fmt(x.km)} | ${[...x.tipos].join(', ')} |`), '',
  '## Tren: líneas por red (catálogo de líneas)', '', '| Red | Operador | Modos | Líneas | Calendario caducado | Paradas |', '|---|---|---|---:|---:|---:|',
  ...Object.entries(nets).sort().map(([k, n]) => `| ${n.name} | ${n.op || ''} | ${[...n.modos].join(', ')} | ${n.lineas} | ${n.caducadas} | ${stops[k] ?? stops[n.src] ?? '—'} |`), '',
  '## Tren: variantes por marca (servicios.json)', '', Object.entries(brands).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · '), ''
];
fs.writeFileSync(path.join(V, 'INVENTARIO_REDES.md'), md.join('\n'));
console.log(`control ${ok}/${rows.length} + ${partial} parcial; pendientes: ${rows.filter(r => !r.ok).map(r => r.red).join(', ')}`);
