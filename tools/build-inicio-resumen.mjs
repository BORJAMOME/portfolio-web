#!/usr/bin/env node
// Resumen común del manual y el portal. Usa las ediciones publicadas, sin red.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadRed} from './rutas/red.mjs';

const script = fileURLToPath(import.meta.url);
const visor = path.resolve(path.dirname(script), '../visor-ferroviario');
const read = file => JSON.parse(fs.readFileSync(path.join(visor, file), 'utf8'));
const formatDate = (iso, options) => new Intl.DateTimeFormat('es-ES', {...options, timeZone:'UTC'})
  .format(new Date(iso)).replaceAll('.', '').replaceAll(' de ', ' ');
const shortDate = iso => formatDate(iso, {day:'numeric', month:'short', year:'numeric'});
const shortMonth = iso => formatDate(iso + '-01', {month:'short', year:'numeric'});

// El catálogo del atlas identifica las paradas de iryo con la estación de Renfe.
// En Puertollano los dos horarios usan códigos diferentes para la misma estación.
// Las terminales con identidad propia se conservan, incluso con coordenadas idénticas.
const aliases = new Map([['37700', '37300']]);

export function countConnections(stations, activity, day) {
  const index = activity.referencia.indexOf(day);
  assert(index >= 0 && index < 7, 'La fecha de oferta no figura en la semana de actividad');
  const codes = stations.map(st => {
    assert(typeof st.k === 'string' && st.k.length, 'Estación sin código');
    return st.ca && st.ca !== 'Fuera de España' ? aliases.get(st.k) ?? st.k : null;
  });
  const stationCode = i => {
    assert(Number.isInteger(i) && i >= 0 && i < codes.length, 'Actividad con estación desconocida');
    return codes[i];
  };
  return countMask(codes, stationCode, activity, [index]);
}
// Recuento para un conjunto de días de la semana tipo: una estación o un par cuenta si tiene servicio en alguno.
function countMask(codes, stationCode, activity, indexes, keep = null) {
  const bits = indexes.reduce((m, i) => m | (1 << i), 0);
  const served = new Set(), pairs = new Set();
  for (const [id, route] of Object.entries(activity.rutas)) {
    if (keep && !keep.has(id)) continue;
    for (const [i, calls] of route.calls) {
      const code = stationCode(i);
      if (code && indexes.some(k => calls[k] > 0)) served.add(code);
    }
    // heatmap.routeActivity ya exige que un mismo tren permita subir antes de bajar.
    for (const [i, j, mask] of route.links) {
      if (!(mask & bits)) continue;
      const from = stationCode(i), to = stationCode(j);
      if (from && to && from !== to) pairs.add(JSON.stringify([from, to]));
    }
  }
  return {stations:served.size, pairs:pairs.size};
}
// Los siete días de la semana tipo y la semana entera (unión), con la misma regla que el laborable de referencia.
// keep: ids de ruta que se cuentan (p. ej. las de un operador); sin él, todas.
export function weekCounts(stations, activity, keep = null) {
  const codes = stations.map(st => st.ca && st.ca !== 'Fuera de España' ? aliases.get(st.k) ?? st.k : null);
  const stationCode = i => codes[i];
  const days = activity.referencia.map((date, i) => ({date, ...countMask(codes, stationCode, activity, [i], keep)}));
  return {days, week:countMask(codes, stationCode, activity, [0, 1, 2, 3, 4, 5, 6], keep)};
}
// Operadores de la ficha de «Conexiones directas». Un par que ofrecen dos operadores cuenta en los dos:
// la suma de operadores supera el total, que cuenta cada par una sola vez.
export const OPERATORS = ['Renfe', 'OUIGO', 'iryo'];

// Qué hay dentro de «Sin dato de ancho» de la red cartografiada: mismos ejes y misma regla de km que Cabina
// (build-cabina.mjs). Separa el «estrecho sin medida» del IGN (dato válido, sin milímetros) del hueco real
// (sin valor de ancho) y reparte el grupo por titular y por tipo de red.
export function unknownGauge() {
  const {rail, F, CFG} = loadRed(visor);
  const unique = [...new Map(rail.map(f => [f.properties.id, f])).values()];
  const km = f => f.properties.attr !== 0 ? (Number(f.properties.length_m) || 0) / 1000 : 0;
  const group = v => (CFG.classifications.gauge.items.find(i => (i.values || [i.id]).includes(v)) || {id:'unknown'}).id;
  const sel = unique.filter(f => km(f) > 0 && group(F.value(f, 'gauge')) === 'unknown');
  const by = key => { const t = new Map(); for (const f of sel) { const k = key(f) || 'none'; t.set(k, (t.get(k) || 0) + km(f)); }
    return [...t].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)]); };
  return {km:Math.round(sel.reduce((a, f) => a + km(f), 0)), tramos:sel.length,
    cause:by(f => F.value(f, 'gauge') === 'narrow' ? 'narrow' : 'missing'),
    net:by(f => f.properties.net), kind:by(f => f.properties.kind)};
}

export function annualPassengers(series) {
  const months = ['cercanias','media','av','resto_ld'].map(key => {
    const records = series[key].meses, map = new Map(records);
    assert(records.length && records.length === map.size, 'Serie INE vacía o con meses duplicados');
    return map;
  });
  const end = months.map(m => [...m.keys()].sort().at(-1)).sort()[0];
  const first = new Date(end + '-01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth() - 11);
  const start = first.toISOString().slice(0, 7);
  let total = 0;
  for (let i = 0; i < 12; i++) {
    const month = first.toISOString().slice(0, 7);
    for (const map of months) {
      const value = map.get(month);
      assert(Number.isFinite(value) && value >= 0, 'Falta un valor mensual del INE en ' + month);
      total += value;
    }
    first.setUTCMonth(first.getUTCMonth() + 1);
  }
  return {start, end, value:Math.round(total * 1000)};
}

const PASSENGER_SERIES = [['cercanias','Cercanías'],['media','Media distancia'],['av','Alta velocidad'],['resto_ld','Resto de larga distancia']];
export function passengerDetail(series, months) {
  const keys = [...new Set(PASSENGER_SERIES.flatMap(([k]) => series[k].meses.map(m => m[0])))].sort().slice(-months);
  const maps = PASSENGER_SERIES.map(([k]) => new Map(series[k].meses));
  return {unit:'miles de viajeros', series:PASSENGER_SERIES.map(([, name]) => name),
    months:keys.map(month => [month, ...maps.map(m => m.has(month) ? m.get(month) : null)])};
}

// Oferta de cada servicio de las fichas técnicas, desde la tabla de rutas (semana tipo). Ruta = relación origen–final
// con su producto; tren = circulación programada en el laborable de referencia. Líneas solo donde Renfe las numera.
const FLEET = {ave:r => r.op === 'Renfe' && ['AVE','AVE Euromed'].includes(r.marca), avlo:r => r.op === 'Renfe' && r.marca === 'Avlo',
  avant:r => r.op === 'Renfe' && r.fam === 'Avant', intercity:r => r.op === 'Renfe' && r.fam === 'Intercity',
  regional:r => r.op === 'Renfe' && r.fam === 'Regional', cercanias:r => r.op === 'Renfe' && r.fam === 'Cercanías'};
export function fleetSummary(routes) {
  const out = {reference:routes.referencia.laborable, week:routes.referencia.semana};
  for (const [id, test] of Object.entries(FLEET)) {
    const rows = routes.rutas.filter(test);
    assert(rows.length, 'Sin rutas para ' + id);
    out[id] = {routes:rows.length, trains:rows.reduce((a, r) => a + r.lab, 0), weekTrains:rows.reduce((a, r) => a + r.sem, 0),
      lines:id === 'cercanias' ? new Set(rows.map(r => r.nuc + '|' + r.marca)).size : null,
      nuclei:id === 'cercanias' ? new Set(rows.map(r => r.nuc)).size : null};
  }
  return out;
}

// Archivo semanal: cada edición añade (o sustituye) su semana; así las medias mensuales y anuales salen de semanas
// reales y no de multiplicar una semana tipo. Se conserva lo publicado anteriormente.
export function withHistory(detail, previous, week) {
  const days = detail.days.map(d => d[1]), mean = Math.round(days.reduce((a, v) => a + v, 0) / days.length * 10) / 10;
  const kept = (previous?.history ?? []).filter(h => h[0] !== week);
  return {...detail, history:[...kept, [week, mean, detail.week, Math.min(...days), Math.max(...days)]].sort((a, b) => a[0].localeCompare(b[0]))};
}

export function buildSummary(previous = null) {
  const oferta = read('capas/oferta.json'), activity = read('capas/rutas-actividad.json');
  const routes = read('capas/rutas.json'), cab = read('capas/cabina.json');
  const market = read('capas/mercado.json'), cnmc = read('capas/cnmc.json');
  const geo = read('datos.json').meta;
  assert.deepEqual(activity.referencia, oferta.semana, 'Ediciones de actividad y oferta incompatibles');
  assert.deepEqual(routes.estaciones, oferta.estaciones, 'Índices de estación incompatibles');
  assert.deepEqual(Object.keys(activity.rutas).sort(), routes.rutas.map(r => r.id).sort(), 'Rutas incompatibles');
  const day = oferta.referencia.laborable;
  assert.equal(routes.referencia.laborable, day);
  const counts = countConnections(oferta.estaciones, activity, day), week = weekCounts(oferta.estaciones, activity);
  assert.equal(week.days[activity.referencia.indexOf(day)].stations, counts.stations, 'Recuento semanal incoherente');
  const prevDetail = id => previous?.metrics?.find(m => m.id === id)?.detail;
  const weekDetail = (key, id) => withHistory({reference:day, days:week.days.map(d => [d.date, d[key]]), week:week.week[key]}, prevDetail(id), activity.referencia[0]);
  const operatorDetail = () => Object.fromEntries(OPERATORS.map(op => {
    const keep = new Set(routes.rutas.filter(r => r.op === op).map(r => r.id));
    assert(keep.size, 'Sin rutas de ' + op);
    const w = weekCounts(oferta.estaciones, activity, keep), ref = activity.referencia.indexOf(day);
    // Pares del laborable de referencia por tipo de servicio (familia de la tabla de rutas) dentro del operador.
    const types = [...new Set(routes.rutas.filter(r => r.op === op).map(r => r.fam))].map(fam => {
      const ids = new Set(routes.rutas.filter(r => r.op === op && r.fam === fam).map(r => r.id));
      return [fam, weekCounts(oferta.estaciones, activity, ids).days[ref].pairs];
    }).sort((a, b) => b[1] - a[1]);
    return [op, {...withHistory({reference:day, days:w.days.map(d => [d.date, d.pairs]), week:w.week.pairs}, prevDetail('od')?.operators?.[op], activity.referencia[0]), types}];
  }));
  const trains = {
    category:'Oferta programada', reference:day, referenceShort:shortDate(day) + ' · laborable',
    updated:oferta.generado, scopeShort:'Estaciones españolas · Renfe, OUIGO e iryo',
    universe:'Paradas comerciales españolas de Renfe, OUIGO e iryo en la fecha indicada.',
    source:'Renfe (GTFS nacional y de Cercanías), OUIGO (PDF oficial) e iryo (GTFS comunitario de Clément Desouche).',
    sourceUrls:Object.values(routes.fuentes).map(s => s.url),
    coverage:'Incluye Cercanías y Rodalies de Renfe. Quedan fuera otros operadores, metros, tranvías, autobuses sustitutivos y estaciones extranjeras.',
    destination:'rutas'
  };
  const annual = annualPassengers(market.viajeros.series);
  const quarter = cnmc.serie.find(q => q.t === cnmc.ultimo_trimestre);
  assert(quarter?.viajeros > 0 && Number.isFinite(quarter.renfe) && quarter.renfe >= 0 && quarter.renfe <= 100,
    'Último trimestre CNMC sin cuota ponderada válida');
  const corridors = cnmc.corredores.map(c => c.corredor);
  const shortQuarter = quarter.t.slice(-1) + 'T ' + quarter.t.slice(0, 4);
  assert(cab.red.km > 0 && geo.retrieved && geo.source, 'Falta el inventario IGN fechado');
  return {version:1, fleet:fleetSummary(routes), metrics:[
    {...trains, id:'od', label:'Conexiones directas', value:counts.pairs, unit:'pares origen–destino',
      contextShort:'Sin transbordos · cada sentido cuenta por separado',
      definition:'Pares de estaciones distintas entre las que un mismo tren permite subir en origen y bajar en destino. Cada sentido cuenta una vez, aunque lo ofrezcan varios trenes u operadores.',
      detail:{...weekDetail('pairs', 'od'), operators:operatorDetail()}},
    {id:'red', category:'Inventario', label:'Red cartografiada', value:cab.red.km, unit:'km',
      definition:'Suma de la longitud de los ejes IGN con atributos, una vez por identificador de tramo. Se redondea una vez, al kilómetro.',
      universe:'Ejes RailwayLink del IGN de toda España, incluidas las islas y las redes urbanas presentes.',
      reference:geo.retrieved, referenceShort:shortDate(geo.retrieved), updated:geo.retrieved,
      source:'IGN · Redes de Transporte, colección RailwayLink.', sourceUrls:[geo.source],
      scopeShort:'Ejes IGN · España e islas', contextShort:'Incluye redes urbanas cartografiadas',
      coverage:'Excluye ejes sin atributos, geometrías adicionales de Hermes y trazados que el IGN dibuja como vía y aún no están abiertos. La longitud de ejes difiere del inventario oficial de líneas y de los kilómetros de vías físicas. La colección incluye distintas titularidades y su cobertura de todas las redes españolas no está acreditada.',
      destination:'atlas',
      // Desglose por ancho de vía de los mismos ejes (suma = total).
      detail:{gauges:cab.red.ancho.map(g => [g.id, g.km]), unknown:unknownGauge()}},
    {...trains, id:'estaciones', label:'Estaciones con servicio', value:counts.stations, unit:'estaciones',
      contextShort:'Paradas comerciales programadas',
      definition:'Estaciones con al menos una parada comercial programada para subir o bajar. Se cuenta una vez cada código de horario conciliado entre operadores.',
      detail:weekDetail('stations', 'estaciones')},
    {id:'viajeros', category:'Resultados sectoriales', label:'Viajeros en ferrocarril', value:annual.value, unit:'viajeros',
      definition:'Suma de doce meses completos de Cercanías, media distancia, alta velocidad y resto de larga distancia. Cada desplazamiento cuenta como un viaje.',
      universe:'Transporte interurbano por ferrocarril en España según la Estadística de Transporte de Viajeros del INE.',
      reference:annual.start + ' / ' + annual.end, referenceShort:shortMonth(annual.start) + ' – ' + shortMonth(annual.end),
      updated:market.descargado, source:market.fuentes.ine.label, sourceUrls:[market.fuentes.ine.url],
      scopeShort:'España · transporte interurbano', coverage:'Agregado nacional de las cuatro series del INE, expresadas en miles en origen. El metro urbano queda fuera.',
      contextShort:'12 meses completos · sector ferroviario',
      destination:'cabina-uso',
      // Ficha ampliada: 36 meses por categoría (miles de viajeros, INE). El INE publica datos mensuales:
      // no hay series semanales ni diarias oficiales, y la ficha lo dice en lugar de estimarlas.
      detail:passengerDetail(market.viajeros.series, 37)},
    {id:'cuota', category:'Resultados sectoriales', label:'Cuota de Renfe en alta velocidad', value:quarter.renfe, unit:'%',
      definition:'Porcentaje de los viajeros de los corredores analizados que transportó Renfe Viajeros. Se suman primero los viajeros y se divide la cifra de Renfe por el total de operadores.',
      universe:'Larga distancia de alta velocidad en los ' + corridors.length + ' corredores que desglosa la CNMC.',
      reference:quarter.t, referenceShort:shortQuarter, updated:cnmc.generado,
      source:cnmc.fuentes.c24408.label + ' · CC BY-SA 4.0.', sourceUrls:[market.fuentes.cnmc_corredores.url],
      scopeShort:corridors.length + ' corredores · Renfe, iryo y OUIGO',
      contextShort:'Cuota sobre los viajeros de los corredores CNMC',
      coverage:'Incluye trayectos intermedios en ' + corridors.join(', ') + '. La cifra derivada de CNMC Data se distribuye bajo CC BY-SA 4.0.',
      destination:'cabina-competencia',
      // Cuota trimestral (CNMC, viajeros en millones) y cuota de cada operador por corredor en los últimos 4 trimestres.
      detail:{quarters:cnmc.serie.map(q => [q.t, q.viajeros, q.renfe]),
        corridors:cnmc.corredores.map(c => [c.corredor, c.ult4.viajeros, ...['Renfe','iryo','OUIGO'].map(o => c.ult4.operadores[o]?.cuota ?? null)]),
        notes:cnmc.notas}}
  ]};
}

export function serialize(summary) {
  const json = JSON.stringify(summary);
  return {'inicio-resumen.json':json + '\n', 'inicio-resumen.js':'window.FerroHomeSummary = ' + json + ';\n'};
}

// Conservar la fecha de la edición cuando no ha cambiado ningún dato evita que una
// verificación o un segundo build modifiquen la instantánea sincronizada.
export function withTimestamp(summary, previous, now = new Date()) {
  const {generatedAt, ...content} = previous ?? {};
  const same = JSON.stringify(content) === JSON.stringify(summary);
  const valid = typeof generatedAt === 'string' && Number.isFinite(Date.parse(generatedAt));
  return {...summary, generatedAt:same && valid ? generatedAt : now.toISOString()};
}

if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  const args = process.argv.slice(2), manual = args.find(arg => arg.startsWith('--manual='));
  const folders = [path.join(visor, 'capas')];
  if (manual) folders.push(path.resolve(manual.slice('--manual='.length), 'mapa', 'capas'));
  const published = path.join(folders[0], 'inicio-resumen.json');
  const previous = fs.existsSync(published) ? JSON.parse(fs.readFileSync(published, 'utf8')) : null;
  const outputs = serialize(withTimestamp(buildSummary(previous), previous));
  for (const folder of folders) for (const [name, content] of Object.entries(outputs)) {
    const file = path.join(folder, name);
    if (args.includes('--check')) assert.equal(fs.readFileSync(file, 'utf8'), content, 'Resumen desactualizado en ' + file);
    else fs.writeFileSync(file, content);
    console.log(path.relative(process.cwd(), file));
  }
}
