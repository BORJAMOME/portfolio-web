#!/usr/bin/env node
/* Análisis de la oferta y de la demanda del visor ferroviario: precalcula los indicadores de sus cuadros en visor-ferroviario/capas/cabina.json y escribe
   las fechas de la cabecera en analisis-oferta.html, así la página no calcula nada en el navegador ni enseña «Calculando…».

   - Red: reglas del visor (filtros.js, cartography.js, «peninsular» de capas-config.js) y las mismas correcciones que
     aplica atlas.js al cargar: ancho completado (capas/ancho.json) y electrificación y ancho de la línea de Adif
     (capas/lineas-adif.json · relleno). Base: ejes IGN con atributos (attr ≠ 0); las geometrías adicionales de obras
     y proyectos de Vías se concilian aparte, sin mezclarlas con los porcentajes de atributos de la base IGN.
   - Oferta, cobertura, concentración, velocidad y competencia: capas/oferta.json y capas/rutas.json (tools/build-rutas.mjs),
     SOLO larga y media distancia: alta velocidad, Avant, Intercity y Regional. Cercanías no entra en ninguna cifra.
   - Uso de la red: trenes de larga y media distancia de un laborable por cada eje IGN (capas/rutas-actividad.json).
     node tools/build-cabina.mjs          escribe el JSON y las fechas
     node tools/build-cabina.mjs --check  falla si algo no está al día */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {loadRed} from './rutas/red.mjs';
import {comprobarRed} from './rutas/huella-red.mjs';
const TX = createRequire(import.meta.url)('../visor-ferroviario/taxonomia.js');   // diccionario único (fase 6)

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = path.join(ROOT, 'visor-ferroviario');
const OUT = path.join(V, 'capas', 'cabina.json');
const fecha = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('es-ES', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const read = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8'));


const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const tally = (items, key, val = () => 1) => {
  const m = new Map();
  for (const x of items) { const k = key(x); m.set(k, (m.get(k) || 0) + val(x)); }
  return m;
};

/* ── Red IGN (toda España, islas incluidas; mismas reglas y correcciones que el visor: tools/rutas/red.mjs) ── */
const {datos, rail, obras, ancho, F, C, CFG} = loadRed(V);
const unique = [...new Map(rail.map(f => [f.properties.id, f])).values()];
const km = f => f.properties.attr !== 0 ? (Number(f.properties.length_m) || 0) / 1000 : 0;   // misma regla que AtlasCartography.metrics
const m = C.metrics(rail);
const kmBy = (key, order) => {
  const t = tally(unique, key, km), n = tally(unique, key);
  const ids = order || [...t.keys()].sort((a, b) => t.get(b) - t.get(a));
  return ids.filter(id => n.has(id)).map(id => ({id, km: round(t.get(id) || 0, 0), tramos: n.get(id) || 0}));
};
const gaugeGroup = v => (CFG.classifications.gauge.items.find(i => (i.values || [i.id]).includes(v)) || {id: 'unknown'}).id;
const red = {
  tramos: m.sections, km: round(m.km, 0), cobertura_ancho: round(m.gaugeCoverage, 1),
  tramos_sin_atributos: unique.filter(f => f.properties.attr === 0).length,
  ancho: kmBy(f => gaugeGroup(F.value(f, 'gauge')), CFG.classifications.gauge.items.map(i => i.id)),
  // De dónde sale el ancho de cada km (historia de calidad del dato): IGN directo → Adif → inferido.
  ancho_origen: kmBy(f => {
    const p = f.properties, g = F.value(f, 'gauge');
    if (['unknown', 'narrow', 'notApplicable', 'pending', 'other'].includes(g)) return 'none';
    return p.gauge_fix ? 'fix_' + p.gauge_src : p.fill_g ? 'linea' : 'ign';
  }, ['ign', 'fix_adif', 'linea', 'fix_ign', 'fix_net', 'fix_topo', 'none']),
  electrificacion: kmBy(f => F.value(f, 'electric'), ['yes', 'no', 'unknown', 'notApplicable', 'pending']),
  vias: kmBy(f => F.value(f, 'tracks'), ['1', '2', '3', '4', 'unknown', 'notApplicable', 'pending']),
  prestaciones: kmBy(f => f.properties.perf || 'none', CFG.classifications.perf.items.map(i => i.id)),
  // Ids de la leyenda «Titularidad y gestión» del visor (viasColor.entidad): incluye FGC, FGV, ETS, SFM, metros…
  titularidad: kmBy(f => f.properties.net || 'none', CFG.viasColor.entidad.items.map(i => i.id)),
  // Cruce prestaciones × electrificación (km): ¿cuánta red convencional sigue sin electrificar?
  perf_electric: CFG.classifications.perf.items.map(p => {
    const sub = unique.filter(f => (f.properties.perf || 'none') === p.id);
    const t = tally(sub, f => F.value(f, 'electric'), km);
    return {id: p.id, yes: round(t.get('yes') || 0, 0), no: round(t.get('no') || 0, 0), unknown: round([...t].filter(([k]) => !['yes', 'no'].includes(k)).reduce((a, [, v]) => a + v, 0), 0)};
  }),
  // Cruce titularidad × prestaciones (km): la titularidad «Adif AV» no siempre es vía de alta velocidad.
  net_perf: CFG.viasColor.entidad.items.map(n => {
    const t = tally(unique.filter(f => (f.properties.net || 'none') === n.id), f => f.properties.perf || 'none', km);
    return {id: n.id, hs: round(t.get('hs') || 0, 0), conv: round(t.get('conv') || 0, 0), none: round(t.get('none') || 0, 0)};
  }).filter(r => r.hs + r.conv + r.none > 0)
};
// Vías añade a la base IGN los mismos tramos de extraFeatures() en capas.js: los de Hermes y las obras de capas/en-obras.json. Son geometrías de inventarios
// distintos: esta suma concilia lo que dibuja el visor, no certifica kilómetros de red operativa ni elimina solapes físicos.
const adicionales = [...read('capas/corredores.geojson').features.map(f => f.properties).filter(p => p.status !== 'service'), ...obras.obras.map(o => ({status: o.estado, km: o.km}))];
const extraKm = adicionales.reduce((s, p) => s + (Number(p.km) || 0), 0);
red.visor = {km: round(m.km + extraKm, 0), tramos: m.sections + adicionales.length, km_adicionales: round(extraKm, 0),
  tramos_adicionales: adicionales.length,
  por_estado: ['construction', 'project'].map(id => ({id, km: round(adicionales.filter(p => p.status === id).reduce((s, p) => s + (Number(p.km) || 0), 0), 0)}))};
// Trazados que el IGN dibuja como vía y no están abiertos: fuera de todas las cifras de red (tools/rutas/red.mjs).
red.sin_abrir_km = round([obras.hermes, ...obras.obras].reduce((s, o) => s + o.km, 0), 0);
red.cobertura_ancho_unidad = 'porcentaje de tramos';

/* ── Red de Adif frente a su uso: km de vía y trenes·km de larga y media distancia en un laborable ──
   Base: ejes IGN de Adif, Adif Alta Velocidad y el enlace internacional de Figueres (LFP). Quedan fuera metros, tranvías y
   redes autonómicas. Cada ruta suma sus trenes en los ejes de su recorrido, como el mapa de Análisis. */
const RED_LD = ['adif', 'adifav', 'lfp'];
{
  const RUT = read('capas/rutas.json'), ACT = read('capas/rutas-actividad.json'), SVV = new Map(read('capas/servicios.json').variants.map(v => [v.id, v]));
  const FE = datos.rail.features, carga = new Map(); let trenes = 0, sinTrazado = 0;
  comprobarRed(ACT, FE, 'rutas-actividad.json');
  for (const x of RUT.rutas) {
    if (x.fam === 'Cercanías' || !(x.lab > 0) || x.o === null || x.d === null || x.o === x.d) continue;
    trenes += x.lab;
    let ids = ACT.traces.routes[x.id]?.filter(id => id.startsWith('ign:')).map(id => +id.slice(4));
    if (!ids?.length && x.via?.incompleto) ids = [...new Set(SVV.get(x.via.variante)?.edges || [])].filter(i => FE[i]);
    if (!ids?.length) { sinTrazado += x.lab; continue; }
    for (const i of ids) { const id = FE[i].properties.id; carga.set(id, (carga.get(id) || 0) + x.lab); }
  }
  const base = unique.filter(f => RED_LD.includes(f.properties.net) && km(f) > 0);
  const cruce = (key, order) => {
    const t = new Map();
    for (const f of base) { const k = key(f), n = carga.get(f.properties.id) || 0, x = t.get(k) || {id: k, km: 0, con: 0, tkm: 0};
      x.km += km(f); if (n) x.con += km(f); x.tkm += km(f) * n; t.set(k, x); }
    return [...t.values()].filter(x => x.km >= 1).map(x => ({id: x.id, km: round(x.km, 0), con: round(x.con, 0), tkm: round(x.tkm, 0)}))
      .sort((a, b) => order ? order.indexOf(a.id) - order.indexOf(b.id) : b.km - a.km);
  };
  const suma = k => round(base.reduce((a, f) => a + k(f), 0), 0), con = f => carga.get(f.properties.id) || 0;
  const tramosUso = [[0, 0, 'Ninguno'], [1, 10, '1–10'], [11, 30, '11–30'], [31, 60, '31–60'], [61, 1e9, 'Más de 60']];
  red.ld = {
    km: suma(km), con: suma(f => con(f) ? km(f) : 0), tkm: suma(f => km(f) * con(f)), trenes, trenes_sin_trazado: sinTrazado,
    ancho: cruce(f => gaugeGroup(F.value(f, 'gauge')), ['1668', '1435', '1000', 'mixed', 'unknown']),
    electrica: cruce(f => F.value(f, 'electric'), ['yes', 'no', 'unknown', 'notApplicable', 'pending']),
    tipo: cruce(f => f.properties.perf || 'none', ['hs', 'conv', 'none']),
    tipo_electrica: cruce(f => (f.properties.perf || 'none') + '|' + (F.value(f, 'electric') === 'yes' ? 'yes' : F.value(f, 'electric') === 'no' ? 'no' : 'unknown')),
    vias: cruce(f => F.value(f, 'tracks'), ['1', '2', '3', '4', 'unknown', 'notApplicable', 'pending']),
    titular: cruce(f => f.properties.net, RED_LD),
    intensidad: tramosUso.map(([a, b, n]) => ({id: n, km: suma(f => con(f) >= a && con(f) <= b ? km(f) : 0), tkm: suma(f => con(f) >= a && con(f) <= b ? km(f) * con(f) : 0)}))
  };
}

/* ── Estaciones Renfe (catálogo, toda España) ── */
// Las mismas ubicaciones corregidas que aplica atlas.js al cargar; una estación de otro país se cuenta con su país.
const lugares = read('capas/correcciones-estaciones.json').estaciones;
const st = datos.stations.features.map(f => { const {coordenadas, motivo, ...lugar} = lugares[f.properties.CODIGO] || {}; return {...f.properties, ...lugar}; });
const title = s => s.toLowerCase().replace(/(^|[\s,(/-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()).replace(/^(.*), (A|La|Las|Los|El)$/u, '$2 $1');
const estaciones = {
  total: st.length, total_catalogo: datos.stations.features.length,
  cercanias: st.filter(s => s.CERCANIAS === 'SI').length,
  ancho_metrico: st.filter(s => s['ANCHO MÉTRICO'] === 'SI').length,
  provincias: [...tally(st, s => s.PROVINCIA || s.PAIS)].sort((a, b) => b[1] - a[1]).map(([p, n]) => ({provincia: title(p), estaciones: n}))
};

/* ── Corredores de alta velocidad (Hermes, TEN-T) ── */
const cor = read('capas/corredores.geojson').features.map(f => f.properties);
const corredores = {
  fuente: cor[0]?.source_url || null,
  fecha: [...new Set(cor.map(c => c.source_date))].sort().at(-1),
  por_corredor: CFG.corridors.map(c => {
    const sub = cor.filter(x => x.corridor === c.id), t = tally(sub, x => x.status, x => Number(x.km) || 0);
    return {id: c.id, nombre: c.name, service: round(t.get('service') || 0, 0), construction: round(t.get('construction') || 0, 0), project: round(t.get('project') || 0, 0), tramos: sub.length};
  }),
  total: Object.fromEntries(['service', 'construction', 'project'].map(st => [st, round(cor.filter(x => x.status === st && CFG.corridors.some(c => c.id === x.corridor)).reduce((a, x) => a + (Number(x.km) || 0), 0), 0)])),
  sin_corredor: cor.filter(x => !CFG.corridors.some(c => c.id === x.corridor)).length,
  /* Hermes es de 2024. El «en servicio» ya se contrasta con los horarios (high_speed_trains); las obras y los proyectos se
     revisaron a mano con el Ministerio el 21-11-2026 y no ha cambiado ninguno: Murcia–Almería, Burgos–Vitoria y la Y vasca
     siguen en obras, y València–La Encina también (sus trenes van por la variante de ancho ibérico abierta en 2023, a
     menos de 150 m del trazado). Si Hermes publica una versión nueva, revisar de nuevo. */
  verificado: {fecha: '2026-11-21', nota: 'Ningún tramo en obras o en proyecto de Hermes se ha abierto desde 2024 según el Ministerio de Transportes; València–La Encina tiene trenes por la variante de ancho ibérico, no por la línea de alta velocidad.',
    fuentes: ['https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/110826-puente-visita-obras-ave-almeria.aspx',
      'https://www.transportes.gob.es/ministerio/comunicacion/sala-prensa/vie-25092026-1125',
      'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/220426-puente-corredor-mediterraneo.aspx']},
  // Tramos en servicio por los que no pasa ningún tren de alta velocidad de los horarios (regla de 150 m del visor).
  // Tramos que faltan por abrir, sumados por nombre: los de Hermes y las obras que solo constan en anuncios oficiales.
  pendientes: [...tally(cor.filter(x => x.status !== 'service'), x => x.corridor + '|' + x.status + '|' + x.name, x => Number(x.km) || 0)]
    .map(([k, v]) => { const [corredor, estado, nombre] = k.split('|'); return {corredor, estado, nombre, km: round(v, 1)}; }).sort((a, b) => b.km - a.km),
  otras_obras: obras.obras.map(o => ({nombre: o.nombre, linea: o.linea, estado: o.estado, km: o.km, fuente: o.fuente, url: o.url, fecha: o.fecha})),
  servicio_sin_trenes: cor.filter(x => x.status === 'service' && x.high_speed_trains === false)
    .map(x => ({corredor: x.corridor, nombre: x.name, km: round(Number(x.km) || 0, 1)})).sort((a, b) => b.km - a.km)
};

/* ── Red transeuropea TEN-T (Hermes): km por puntos kilométricos; un tramo de los dos corredores cuenta en cada uno ── */
const tent = read('tramos-ten-t.geojson').features.map(f => f.properties);
const pkKm = x => Math.abs((Number(x.pk_end) || 0) - (Number(x.pk_start) || 0));
const TENT_STATUS = ['En servicio', 'En construcción', 'Planificado'];
const tenT = {
  fecha: [...new Set(tent.map(x => x.source_date))].sort().at(-1),
  tramos: tent.length,
  por_corredor: [['ten-t-atlantico', 'Atlántico'], ['ten-t-mediterraneo', 'Mediterráneo']].map(([id, nombre]) => {
    const t = tally(tent.filter(x => x.corridor_ids?.includes(id)), x => x.status, pkKm);
    return {id, nombre, ...Object.fromEntries(TENT_STATUS.map(s => [s, round(t.get(s) || 0, 0)]))};
  }),
  total: Object.fromEntries(TENT_STATUS.map(s => [s, round(tent.filter(x => x.status === s).reduce((a, x) => a + pkKm(x), 0), 0)]))
};

/* ── Territorio, intermodalidad, turismo y redes urbanas ── */
const pob = read('capas/poblacion.json');
const territorio = {
  fecha: pob.meta.reference_date, fuente: pob.meta.series,
  areas: pob.units.filter(u => u.kind === 'area').sort((a, b) => b.population - a.population).map(u => ({id: u.id, nombre: u.name, poblacion: u.population, municipios: u.municipalities, coord: u.coordinates})),
  capitales: pob.units.filter(u => u.kind === 'capital').sort((a, b) => b.population - a.population).map(u => ({id: u.id, nombre: u.name, poblacion: u.population, coord: u.coordinates}))
};
const tp = read('capas/transporte.json');
const intermodal = {
  fecha: tp.meta.cutoff,
  puertos: tp.ports.map(p => ({id: p.id, nombre: p.name, provincia: p.province, coord: p.coordinates})),
  aeropuertos: tp.airports.map(a => ({id: a.id, iata: a.iata, nombre: a.name, provincia: a.province, categoria: a.category, coord: a.coordinates}))
};
const tur = read('capas/turismo.json');
const turismo = {
  fecha: tur.meta.cutoff,
  total: tur.experiences.length,
  por_tipo: CFG.tourism.map(t => ({id: t.id, nombre: t.name, current: 0, unconfirmed: 0, historical: 0, ...Object.fromEntries(tally(tur.experiences.filter(x => x.group === t.id), x => x.status))})),
  lista: tur.experiences.map(x => ({id: x.id, nombre: x.name, tipo: x.group, estado: x.status, dias: x.days, organizador: x.organizer}))
};
const tc = read('transit-catalog.json');
const urbano = {
  redes: tc.networks.length,
  lineas: tc.lines.length,
  por_red: [...tally(tc.lines, l => l.network_id)].map(([id, n]) => {
    const net = tc.networks.find(x => x.id === id) || {};
    return {id, nombre: net.name, operador: net.operator || '—', modo: net.mode, lineas: n};
  }).sort((a, b) => b.lineas - a.lineas),
  // Titular y licencia de los horarios de cada red (para «Fuentes, licencias y vigencia de los horarios»).
  fuentes: [...tally(tc.lines, l => l.source_id)].map(([id]) => {
    const s = tc.sources[id];
    return {nombre: {metro: 'Metro de Madrid', light: 'Metro Ligero de Madrid'}[id] || s.label.replace(/ · GTFS oficial$/, ''), atribucion: s.attribution, atribucion_url: s.attribution_url, licencia: s.license, licencia_url: s.license_url, nota: s.license_note, descargado: s.retrieved, hasta: s.valid_to};
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  licencias_consultadas: Object.values(tc.sources).map(s => s.license_checked).sort()[0]
};

/* ── Catálogo de servicios (rutas = variantes con paradas distintas) ── */
const sv = read('capas/servicios.json');
// Marca de cada recorrido: bloque tx de servicios.json (tools/visor/anotar-taxonomia.mjs), con el orden del diccionario.
const svcOf = v => v.tx?.marca || 'sin-marca';
const servicios = {
  fecha: sv.meta.cutoff,
  variantes: sv.variants.length,
  estaciones: Object.values(sv.stations).filter(s => s.spain !== false).length,
  por_servicio: TX.marca.map(m => ({id: m.id, nombre: m.name, rutas: sv.variants.filter(v => svcOf(v) === m.id).length})).filter(x => x.rutas),
  por_marca: [...tally(sv.variants, v => v.published_brand || v.operator)].sort((a, b) => b[1] - a[1]).map(([marca, rutas]) => ({marca, rutas}))
};

/* ── Oferta del universo completo (capas/oferta.json y capas/rutas.json, de tools/build-rutas.mjs) ── */
const OF = read('capas/oferta.json'), RU = read('capas/rutas.json');
const ST = OF.estaciones, PE = OF.por_estacion;   // mismo índice
const metres = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320; };
const spain = i => ST[i].ca && ST[i].ca !== 'Fuera de España';
const withTrains = ST.map((s, i) => ({i, n: s.n, c: s.c, ca: s.ca, pr: s.pr, lab: PE[i][3].slice(0, 4).reduce((a, b) => a + b, 0), fam: PE[i][3].slice(0, 4), av: PE[i][4]}))
  .filter(s => s.lab > 0 && s.c && spain(s.i));
const FAM = Object.keys(OF.familias).filter(f => f !== 'Cercanías');   // larga y media distancia
const FAMS_LD = ['Alta velocidad', 'Avant', 'Intercity', 'Regional'];   // orden de PE[i][3]
if (FAM.length !== 4 || FAMS_LD.some(f => !FAM.includes(f))) throw new Error('oferta.json: cambian las familias de servicio');
const fuentesLD = Object.fromEntries(Object.entries(OF.fuentes).filter(([k]) => k !== 'cercanias'));
const oferta = {
  referencia: OF.referencia, fuentes: fuentesLD,
  universo: 'Trenes de larga y media distancia con horario público: AVE, Avlo, Avant, Intercity y Regional de Renfe, OUIGO e iryo. Sin Cercanías.',
  familias: FAMS_LD.map(f => { const {lab, sab, dom, dias} = OF.familias[f]; return {nombre: f, lab, sab, dom, dias}; }),
  trenes: FAM.reduce((a, f) => ({lab: a.lab + OF.familias[f].lab, sab: a.sab + OF.familias[f].sab, dom: a.dom + OF.familias[f].dom}), {lab: 0, sab: 0, dom: 0}),
  estaciones_con_tren: withTrains.length, estaciones_total: ST.filter((s, i) => spain(i)).length,   // todas las de los horarios, también las que solo tienen Cercanías
  paradas: withTrains.reduce((a, s) => a + s.lab, 0),
  semana: OF.semana,
  // Alta velocidad comercial por marca (AVE incluye AVE Euromed): laborable, sábado, domingo y lunes a domingo.
  marcas_av: [['AVE', ['AVE', 'AVE Euromed']], ['Avlo', ['Avlo']], ['OUIGO', ['OUIGO']], ['iryo', ['iryo']]].map(([nombre, ks]) => {
    const M = ks.map(k => OF.marcas?.[k]).filter(Boolean);
    return {nombre, lab: M.reduce((a, m) => a + m.lab, 0), sab: M.reduce((a, m) => a + m.sab, 0), dom: M.reduce((a, m) => a + m.dom, 0),
      dias: [0, 1, 2, 3, 4, 5, 6].map(i => M.reduce((a, m) => a + m.dias[i], 0))};
  })
};
// Concentración: cuántas estaciones, de más a menos trenes, suman el 50 % y el 80 % de las paradas, en total y por servicio.
const concentra = v => {
  const o = v.filter(x => x > 0).sort((a, b) => b - a), tot = o.reduce((a, b) => a + b, 0), hasta = q => { let acc = 0; return o.findIndex(x => (acc += x) >= q * tot) + 1; };
  let g = 0; [...o].reverse().forEach((x, i) => { g += (2 * (i + 1) - o.length - 1) * x; });
  return {estaciones: o.length, paradas: tot, n50: hasta(.5), n80: hasta(.8), gini: round(g / (o.length * tot), 2)};
};
oferta.concentracion = {todos: concentra(withTrains.map(s => s.lab)), ...Object.fromEntries(FAMS_LD.map((f, k) => [f, concentra(withTrains.map(s => s.fam[k]))]))};
// Competencia en alta velocidad comercial por estación (AVE+Euromed, Avlo, OUIGO, iryo; Avant aparte).
oferta.competencia = withTrains.filter(s => s.av[3] + s.av[4] > 0)
  .map(s => ({n: s.n, c: s.c, ave: s.av[0], avlo: s.av[1], ouigo: s.av[3], iryo: s.av[4], avant: s.av[2]}))
  .sort((a, b) => (b.ave + b.avlo + b.ouigo + b.iryo) - (a.ave + a.avlo + a.ouigo + a.iryo));

/* ── Población servida y huecos (municipios INE 2025, centroide del polígono, distancia en línea recta) ── */
const demo = read('capas/demografia.json');
function centroid(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates; let best = null, ba = -1;
  for (const poly of polys) {
    const r = poly[0]; let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f; }
    if (a && Math.abs(a) > ba) { ba = Math.abs(a); best = [cx / (3 * a), cy / (3 * a)]; }
  }
  return best;
}
// Distancia municipio–estación: 0 si la estación está dentro del término municipal; si no, desde el centroide del
// polígono. (Solo con el centroide, Badajoz, Jerez o Cáceres saldrían «sin tren»: su término es enorme y el centroide
// queda lejos de la ciudad.) Sigue siendo línea recta, no acceso real.
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const inGeom = (pt, g, bb) => { if (pt[0] < bb[0] || pt[0] > bb[2] || pt[1] < bb[1] || pt[1] > bb[3]) return false;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; return polys.some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h))); };
const bbox = g => { const b = [Infinity, Infinity, -Infinity, -Infinity]; const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const p of polys) for (const [x, y] of p[0]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
const munis = demo.municipalities.features.map(f => ({id: f.properties.id, n: f.properties.name, pr: f.properties.province, pob: f.properties.population, c: centroid(f.geometry), g: f.geometry, bb: bbox(f.geometry)}))
  .filter(m => m.c && CFG.peninsular(m.c) && m.pob > 0);
/* Un municipio cuenta como servido si en su término, o a 10 km o menos de su centro, paran N o más trenes de larga y media
   distancia al día. Un tren no se cuenta dos veces: a la estación con más trenes solo se le suman otras que no comparten con ella
   ninguna ruta (en Bilbao, Abando y La Concordia). Una sola distancia para el KPI, el mapa y la lista: así cuentan lo mismo. */
const rutasDe = new Map();
RU.rutas.forEach((x, i) => { if (x.fam !== 'Cercanías' && x.lab > 0) for (const e of x.est || []) { const k = RU.estaciones[e].k; if (!rutasDe.has(k)) rutasDe.set(k, new Set()); rutasDe.get(k).add(i); } });
const POB = munis.reduce((a, m) => a + m.pob, 0), RADIO = 10, NS = [1, 5, 10, 20, 40], GRANDE = 20000;
for (const m of munis) {
  m.best = 0; m.est = []; m.near = NS.map(() => null); const cerca = [];
  for (const s of withTrains) {
    const d = inGeom(s.c, m.g, m.bb) ? 0 : metres(m.c, s.c);
    if (d <= RADIO * 1000) cerca.push({s, d, r: rutasDe.get(ST[s.i].k)});
    NS.forEach((N, k) => { if (s.lab >= N && (!m.near[k] || d < m.near[k].d)) m.near[k] = {n: s.n, d, lab: s.lab}; });
  }
  const vistas = new Set();
  for (const {s, r} of cerca.sort((a, b) => b.s.lab - a.s.lab || a.d - b.d)) {
    if (!r?.size || [...r].some(x => vistas.has(x))) { if (m.est.length) continue; }
    for (const x of r || []) vistas.add(x);
    m.best += s.lab; m.est.push(s.n);
  }
}
// Comunidad de cada municipio por el código INE de su provincia (los dos primeros dígitos) y contorno simplificado para el mapa.
const CA = {'04 11 14 18 21 23 29 41': 'Andalucía', '22 44 50': 'Aragón', '33': 'Asturias', '39': 'Cantabria', '05 09 24 34 37 40 42 47 49': 'Castilla y León',
  '02 13 16 19 45': 'Castilla-La Mancha', '08 17 25 43': 'Cataluña', '03 12 46': 'Comunitat Valenciana', '06 10': 'Extremadura', '15 27 32 36': 'Galicia',
  '28': 'Madrid', '30': 'Murcia', '31': 'Navarra', '01 20 48': 'País Vasco', '26': 'La Rioja'};
const caDe = Object.fromEntries(Object.entries(CA).flatMap(([k, n]) => k.split(' ').map(p => [p, n])));
for (const m of munis) { m.ca = caDe[String(m.id).slice(0, 2)]; if (!m.ca) throw new Error('Municipio peninsular sin comunidad: ' + m.id); }
const simplifica = (pts, tol) => {   // Douglas-Peucker sobre un anillo cerrado
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(), [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy); let mi = -1, md = tol;
    for (let i = a + 1; i < b; i++) { const d = L > 1e-9 ? Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L : Math.hypot(pts[i][0] - x1, pts[i][1] - y1); if (d > md) { md = d; mi = i; } }
    if (mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
};
const contorno = demo.communities.features.flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0]))
  .filter(r => CFG.peninsular(r[0]) && r.length > 3).map(r => simplifica(r, .012).map(p => [round(p[0], 2), round(p[1], 2)])).filter(r => r.length > 5);
const pobDe = l => l.reduce((a, m) => a + m.pob, 0);
const cobertura = {
  poblacion: POB, municipios: munis.length, fecha: demo.meta.municipalityDate, radio: RADIO, umbrales: NS, grande: GRANDE,
  por_umbral: NS.map(N => { const s = munis.filter(m => m.best >= N); return {n: N, pct: round(100 * pobDe(s) / POB, 1), pob: pobDe(s), municipios: s.length}; }),
  comunidades: [...new Set(munis.map(m => m.ca))].map(ca => { const l = munis.filter(m => m.ca === ca); return {n: ca, pob: pobDe(l), servida: NS.map(N => pobDe(l.filter(m => m.best >= N)))}; }),
  // Municipios de más de 20.000 habitantes: [nombre, provincia, comunidad, habitantes, [lon, lat], trenes al día, estaciones que los suman (de más a menos), estación más cercana con ≥ N trenes por umbral].
  grandes: munis.filter(m => m.pob > GRANDE).sort((a, b) => b.pob - a.pob)
    .map(m => [m.n, m.pr, m.ca, m.pob, m.c.map(x => round(x, 3)), m.best, m.est.slice(0, 3), m.near.map((x, k) => x && m.best < NS[k] ? [x.n, round(x.d / 1000, 1), x.lab] : null)]),
  contorno
};
// Lista de estaciones con tren (Pareto, ranking filtrable por servicio y territorio). Municipio = término que contiene la
// estación (INE). Campos: [nombre, [lon, lat], comunidad, provincia, municipio, trenes, [AV, Avant, Intercity, Regional]].
{
  const oficiales = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/rutas/municipios-estaciones.json'), 'utf8')).estaciones;
  oferta.municipios_verificados = [];
  const muniOf = s => {
    const contained = munis.find(m => inGeom(s.c, m.g, m.bb));
    if (contained) return contained.n;
    const x = oficiales[ST[s.i].k];
    if (!x) return null;
    // Una estación trasladada no hereda una corrección antigua. Tampoco se reasigna al polígono más cercano.
    if (metres(s.c, x.coordenadas) > 1) throw new Error('Revisar el municipio oficial de ' + s.n + ': ha cambiado su punto GTFS');
    const m = munis.find(m => m.id === x.municipio);
    if (!m) throw new Error('Municipio oficial no encontrado: ' + x.municipio);
    oferta.municipios_verificados.push({estacion: ST[s.i].k, municipio: m.id, nombre: m.n, fuente: x.fuente, consultado: x.consultado});
    return m.n;
  };
  oferta.estaciones = withTrains.sort((a, b) => b.lab - a.lab).map(s => [s.n, s.c, s.ca, s.pr, muniOf(s), s.lab, s.fam]);
}

/* ── Velocidad comercial programada entre capitales.
   Tiempo: el tren directo más rápido entre las dos capitales, pare donde pare (oferta.json · capitales, de build-rutas).
   Distancia: km del trazado IGN entre esas dos paradas, medidos a lo largo del recorrido inferido de una variante de
   servicios.json que pase por las dos (posición de cada estación = vértice del recorrido más cercano). ── */
{
  const caps = new Map(pob.units.filter(u => u.kind === 'capital').map(u => [u.id, u]));
  const varOf = new Map();   // código de estación → variantes que paran en ella
  sv.variants.forEach((v, vi) => { if (!v.edges?.length) return; for (const c of v.calls) { const k = sv.stations[c.s]?.official_id; if (!k) continue; if (!varOf.has(k)) varOf.set(k, new Set()); varOf.get(k).add(vi); } });
  // Las aristas de una variante no vienen ordenadas: se trata su recorrido como un grafo (nodos = extremos de los tramos
  // IGN) y se busca el camino más corto entre las dos estaciones con Dijkstra, solo por esas aristas.
  const graphCache = new Map(), nodeKey = c => c[0].toFixed(5) + ',' + c[1].toFixed(5);
  const graphOf = vi => {
    if (graphCache.has(vi)) return graphCache.get(vi);
    const adj = new Map(), edges = [], grid = new Map();
    // Extremos a menos de 25 m = el mismo nodo (los tramos IGN contiguos no siempre comparten la coordenada exacta).
    const node = c => {
      const gx = Math.floor(c[0] / 0.0005), gy = Math.floor(c[1] / 0.0005);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [k, p] of grid.get((gx + dx) + ':' + (gy + dy)) || []) if (metres(p, c) < 25) return k;
      const k = nodeKey(c), cell = gx + ':' + gy; if (!grid.has(cell)) grid.set(cell, []); grid.get(cell).push([k, c]); return k;
    };
    for (const fid of sv.variants[vi].edges) {
      const f = datos.rail.features[fid], g = f?.geometry.coordinates; if (!g?.length) continue;
      const a = node(g[0]), b = node(g.at(-1)), w = Number(f.properties.length_m) || 0;
      if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push([b, w]); adj.get(b).push([a, w]);
      edges.push({g, a, b, w});
    }
    const r = {adj, edges}; graphCache.set(vi, r); return r;
  };
  // La estación se engancha al punto más cercano del recorrido (≤ 3 km), dentro del tramo: un nodo virtual unido a los dos
  // extremos del tramo con la parte de longitud que queda a cada lado (en alta velocidad los tramos IGN miden kilómetros).
  const nearestNode = (G, c, key) => {
    let best = null, bd = 3000;
    for (const e of G.edges) for (let i = 0; i < e.g.length; i++) { const d = metres(e.g[i], c); if (d < bd) { bd = d; best = [e, i]; } }
    if (!best) return null;
    const [e, i] = best; let along = 0, tot = 0;
    for (let k = 1; k < e.g.length; k++) { const s = metres(e.g[k - 1], e.g[k]); tot += s; if (k <= i) along += s; }
    const f = tot ? along / tot : 0, v = 'v:' + key;
    G.adj.set(v, [[e.a, e.w * f], [e.b, e.w * (1 - f)]]);
    G.adj.get(e.a).push([v, e.w * f]); G.adj.get(e.b).push([v, e.w * (1 - f)]);
    return v;
  };
  const dijkstra = (G, from, to) => {
    const dist = new Map([[from, 0]]), done = new Set(), q = [[0, from]];
    while (q.length) {
      let mi = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[mi][0]) mi = i;
      const [d, u] = q.splice(mi, 1)[0]; if (done.has(u)) continue; if (u === to) return d; done.add(u);
      for (const [v, w] of G.adj.get(u) || []) { const nd = d + w; if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); q.push([nd, v]); } }
    }
    return null;
  };
  const coordOf = new Map(ST.map(s => [s.k, s.c]));
  const kmBetween = (a, b) => {
    const va = varOf.get(a), vb = varOf.get(b); if (!va || !vb) return null; const ks = [];
    for (const vi of va) {
      if (!vb.has(vi)) continue; graphCache.delete(vi);   // grafo nuevo: los nodos virtuales son de este par
      const G = graphOf(vi), na = nearestNode(G, coordOf.get(a), a), nb = nearestNode(G, coordOf.get(b), b);
      let d = na && nb && na !== nb ? dijkstra(G, na, nb) : null;
      // Recorrido con huecos (tramos pendientes de inferir): si las dos estaciones son el origen y el destino de la
      // variante, vale la suma de sus tramos, que mide justo ese trayecto.
      const v = sv.variants[vi], o = sv.stations[v.calls[0].s]?.official_id, z = sv.stations[v.calls.at(-1).s]?.official_id;
      if (!d && ((o === a && z === b) || (o === b && z === a))) d = v.edges.reduce((x, fid) => x + (Number(datos.rail.features[fid]?.properties.length_m) || 0), 0);
      if (d) ks.push(d / 1000); if (ks.length >= 5) break;
    }
    if (!ks.length) return null; ks.sort((x, y) => x - y); return ks[(ks.length - 1) >> 1];   // mediana de hasta 5 variantes; con número par, la menor (un ramal de más infla la suma, nunca la reduce)
  };
  // Cada sentido tiene su propio mínimo horario. La distancia es una estimación entre esas estaciones sobre variantes
  // inferidas, no el kilometraje certificado del tren concreto. Se reutiliza solo la distancia, nunca el tiempo inverso.
  const distances = new Map();
  const distanceOf = (a, b) => { const key = [a, b].sort().join('|'); if (!distances.has(key)) distances.set(key, kmBetween(a, b)); return distances.get(key); };
  const fastest = new Map();
  for (const x of OF.capitales) { if (x[5] === 'Cercanías') continue; const k = x[6] + '>' + x[7]; if (!fastest.has(k) || x[2] < fastest.get(k)[2]) fastest.set(k, x); }
  const best = new Map();
  for (const [a, b, min, marca, op, fam, ca, cb] of fastest.values()) {
    const A = caps.get(ca), B = caps.get(cb); if (!A || !B) continue;
    const km = distanceOf(a, b); if (!km) continue;
    const kmh = km / (min / 60), key = A.name + ' → ' + B.name;
    const n = k => ST.find(s => s.k === k)?.n;
    if (!best.has(key) || kmh > best.get(key).kmh)
      best.set(key, {rel: key, origen: A.name, destino: B.name, capitales: [ca, cb], estaciones: [a, b], de: n(a), a: n(b), marca, fam, op,
        km: round(km, 0), min, kmh: round(kmh, 0), recta: round(metres(coordOf.get(a), coordOf.get(b)) / 1000, 0), distancia_estimada: true});
  }
  oferta.velocidad_pares = best.size;
  oferta.velocidad = [...best.values()].sort((x, y) => y.kmh - x.kmh);
}

/* ── Intermodalidad: estación con tren de larga o media distancia más cercana (en la península, sin tope de distancia) ── */
const nearest = (c, max = CFG.peninsular(c) ? Infinity : 0) => { let b = null, bd = max; for (const s of withTrains) { const d = metres(c, s.c); if (d < bd) { bd = d; b = s; } } return b ? {n: b.n, m: Math.round(bd), lab: b.lab} : null; };
intermodal.puertos = intermodal.puertos.map(p => ({...p, cerca: nearest(p.coord)}));
intermodal.aeropuertos = intermodal.aeropuertos.map(p => ({...p, cerca: nearest(p.coord)}));

/* ── Conciliación: una cifra por concepto y de dónde salen las demás ── */
const kmOf = (list, id) => list.find(x => x.id === id)?.km || 0;
const glosario = {
  km_av: {prestaciones: kmOf(red.prestaciones, 'hs'), corredores: corredores.total.service, adifav: kmOf(red.titularidad, 'adifav'),
    adifav_conv: red.net_perf.find(x => x.id === 'adifav')?.conv || 0, adif_hs: red.net_perf.find(x => x.id === 'adif')?.hs || 0},
  estaciones: {catalogo: estaciones.total, horario: oferta.estaciones_total, con_tren: oferta.estaciones_con_tren},
  av: {comercial: OF.familias['Alta velocidad'].lab, avant: OF.familias['Avant'].lab, total: oferta.trenes.lab}
};

const fuentes = {
  red: 'IGN · Redes de transporte (API de idee.es), descargado el ' + fecha(datos.meta.retrieved) + '; ancho completado con datos de Adif' + (ancho.meta.adif_downloaded ? ' del ' + fecha(ancho.meta.adif_downloaded) : ''),
  horarios: oferta.universo,
  poblacion: 'INE · Censo anual de población a ' + fecha(demo.meta.municipalityDate) + ', por municipios'
};
for (const m of munis) { delete m.g; delete m.bb; }
// Pastilla de la cabecera: día de los horarios y próxima regeneración (rutas-semanal.yml: cada lunes).
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric', month: 'short'}).replace(/[.,]/g, '');
const nextMonday = (() => { const d = new Date((OF.generado || oferta.referencia.laborable) + 'T12:00:00'); do d.setDate(d.getDate() + 1); while (d.getDay() !== 1); return d.toISOString().slice(0, 10); })();
oferta.actualizacion = {generado: OF.generado, proxima: nextMonday};
const cabecera = ['Horarios del ' + shortDate(oferta.referencia.laborable), 'Próxima actualización: ' + shortDate(nextMonday)];
/* ── Uso (INE) y seguridad: capas/mercado.json, que descarga tools/build-cabina-mercado.mjs. Se lee sin red, así este script y
   su --check siguen funcionando sin conexión; si falta, el capítulo no se pinta. Solo larga y media distancia. ── */
const MERC = path.join(V, 'capas', 'mercado.json');
let mercado = null;
if (fs.existsSync(MERC)) {
  const {viajeros: v, seguridad, fuentes: f} = JSON.parse(fs.readFileSync(MERC, 'utf8'));
  const series = Object.fromEntries(['av', 'media', 'resto_ld'].map(k => [k, v.series[k]])), meses = series.av.meses.map(([m]) => m);
  if (Object.values(series).some(x => x.meses.length !== meses.length || x.meses.some(([m], i) => m !== meses[i]))) throw new Error('mercado.json: las series del INE no tienen los mismos meses');
  const suma = (a, b) => Object.values(series).reduce((t, x) => t + x.meses.slice(a, b).reduce((y, [, n]) => y + n, 0), 0), n = meses.length;
  mercado = {fuentes: {ine: f.ine, ine_seguridad: f.ine_seguridad}, seguridad,
    viajeros: {ultimo: v.ultimo, series, evento: v.choque_av.evento, corredores_1t: v.choque_av.corredores_1t,
      total12: {m12: round(suma(n - 12, n), 0), anterior: round(suma(n - 24, n - 12), 0), var12: round(100 * (suma(n - 12, n) / suma(n - 24, n - 12) - 1))}}};
}
/* ── Competencia en viajeros (CNMC): capas/cnmc.json, de tools/build-cnmc.mjs. Solo lo que pinta la Cabina. ── */
const CN = path.join(V, 'capas', 'cnmc.json');
let cnmc = null;
if (fs.existsSync(CN)) {
  const c = JSON.parse(fs.readFileSync(CN, 'utf8'));
  cnmc = {licencia: c.licencia, fuentes: Object.values(c.fuentes).map(f => f.label), ultimo_trimestre: c.ultimo_trimestre, ultimos_4: c.ultimos_4,
    corredores: c.corredores.map(({corredor, a2025, ult4}) => ({corredor, a2025, ult4})),
    ocupacion_5: c.ocupacion_5, serie: c.serie.map(s => [s.t, s.op.Renfe, s.op.OUIGO, s.op.iryo]), precio_2025: c.precio_2025};
}

const out = JSON.stringify({version: 2, generado_con: 'tools/build-cabina.mjs', fuentes, red, estaciones, corredores, tenT, territorio, intermodal, turismo, urbano, servicios, oferta, cobertura, glosario, mercado, cnmc}) + '\n';
// Escribe en el HTML la fecha de los horarios y la de la próxima actualización (los títulos de cada capítulo son fijos).
const HTML = path.join(V, 'analisis-oferta.html');
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html0 = fs.readFileSync(HTML, 'utf8');
let html = html0;
{ const [a1, a2] = cabecera;
  html = html.replace(/(<span[^>]*id="ref-date"[^>]*>)[^<]*(<\/span>)/, (m, a, b) => a + esc(a1) + b).replace(/(<span[^>]*id="ref-next"[^>]*>)[^<]*(<\/span>)/, (m, a, b) => a + esc(a2) + b); }

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== out || html !== html0) { console.error('capas/cabina.json o las fechas de analisis-oferta.html no están al día: node tools/build-cabina.mjs'); process.exit(1); }
  console.log('capas/cabina.json y fechas al día');
} else {
  fs.writeFileSync(OUT, out);
  if (html !== html0) fs.writeFileSync(HTML, html);
  console.log('Escrito', path.relative(ROOT, OUT), (out.length / 1024).toFixed(1) + ' KB',
    '· tramos', red.tramos, '· km', red.km, '· estaciones', estaciones.total, '· rutas', servicios.variantes);
}
