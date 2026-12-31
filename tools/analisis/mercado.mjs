#!/usr/bin/env node
/* Datos de fuera del ferrocarril para Análisis de la oferta (capas/analisis-mercado.json): tiempos por carretera, a pie y en bicicleta, viajeros de avión,
   viajeros de tren de punta a punta, tarifa del autobús y demanda por horas de Cercanías. Se ejecuta a mano cuando sale un año nuevo:
     node tools/analisis/mercado.mjs --download
   Red: servidores OSRM de FOSSGIS (pocas peticiones, espaciadas), Eurostat y Renfe Data. No lo ejecuta ninguna tarea automática. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const V = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'visor-ferroviario', 'capas'), OUT = path.join(V, 'analisis-mercado.json');
const lee = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8')), espera = ms => new Promise(r => setTimeout(r, ms));
const pide = async (url, op) => { for (let i = 0; ; i++) { try { const r = await fetch(url, {...op, headers: {'user-agent': 'analisis-ferroviario/1.0'}}); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i > 3) throw new Error(url.slice(0, 120) + ' · ' + e.message); await espera(/429/.test(e.message) ? 60000 : 4000 * (i + 1)); } } };

/* Transcripción de los informes de la CNMC. p2p: tabla 23 y tabla 27 del Informe anual del sector ferroviario 2025 (INF/DTSP/039/26):
   viajeros que hacen el trayecto entero (sin escalas), ingreso medio por viajero sin IVA y variación frente a 2024. avion: tabla 24. */
const P2P = {
  fuente: 'CNMC · Informe anual del sector ferroviario 2025 (INF/DTSP/039/26), tablas 23, 24 y 27', anio: 2025, iva: 10,
  rutas: {
    'Madrid-Barcelona': {viajeros: 8678131, dv: -3.0, ingreso: 52.89, di: 17.5, avion: 1770667}, 'Madrid-Valencia': {viajeros: 5698843, dv: 8.5, ingreso: 27.04, di: 4.1, avion: 383303},
    'Madrid-Sevilla': {viajeros: 4487772, dv: 16.4, ingreso: 38.41, di: -12, avion: 311913}, 'Madrid-Málaga': {viajeros: 3706428, dv: 17.0, ingreso: 37.61, di: -13, avion: 653539},
    'Madrid-Alicante': {viajeros: 2598707, dv: 1.4, ingreso: 31.34, di: 4.9, avion: 348330}, 'Madrid-Zaragoza': {viajeros: 1885974, dv: -2.2, ingreso: 41.57, di: 10.2, avion: 237},
    'Barcelona-Valencia': {viajeros: 863876, dv: -6.0, conv: true}, 'Madrid-Pamplona': {viajeros: 383210, dv: -12.9, conv: true}, 'Alicante-Valencia': {viajeros: 312259, dv: 10.2, conv: true},
    'Madrid-Santander': {viajeros: 235432, dv: 22.2, conv: true}, 'Madrid-Valladolid': {viajeros: 221260, dv: 14.9, conv: true}, 'Madrid-Salamanca': {viajeros: 213897, dv: 106.3, conv: true}}
};
/* Cuotas de 2024 de los cuatro modos (tren, avión, autobús, coche): gráfico 17 de INF/DTSP/269/25. */
const CUOTAS = {fuente: 'CNMC · INF/DTSP/269/25', anio: 2024, rutas: {'Madrid-Barcelona': [64, 15, 1, 20], 'Madrid-Valencia': [45, 3, 2, 51], 'Madrid-Alicante': [40, 4, 5, 51], 'Madrid-Sevilla': [47, 5, 3, 44], 'Madrid-Málaga': [46, 10, 1, 43]}};
/* Tarifa media ponderada por viajero-km de las líneas de autobús del Estado, sin IVA (tabla 15). */
const BUS = {fuente: 'Ministerio de Transportes · Observatorio del transporte de viajeros por autobús 2024, tabla 15', anio: 2024, tarifa_km: .078735, iva: 10};

/* Carretera, a pie y en bicicleta entre las estaciones de cada ruta de media y larga distancia: [km en coche, minutos en coche, km a pie,
   minutos a pie, km en bicicleta, minutos en bicicleta]. */
async function carretera() {
  const R = lee('rutas.json'), E = R.estaciones, grupos = new Map(), out = {};
  for (const r of R.rutas) { if (r.fam === 'Cercanías' || !(r.lab > 0) || r.o === r.d || !E[r.o]?.c || !E[r.d]?.c) continue; const [a, b] = [r.o, r.d].sort((x, y) => E[x].k < E[y].k ? -1 : 1); (grupos.get(a) || grupos.set(a, new Set()).get(a)).add(b); }
  const punto = i => E[i].c.map(x => x.toFixed(5)).join(',');
  // Pocas peticiones grandes: 12 orígenes cada vez, con todos sus destinos (el servidor es gratuito y limita a quien pide mucho).
  const lista = [...grupos];
  for (let n = 0; n < lista.length; n += 12) { const lote = lista.slice(n, n + 12), pts = [...new Set(lote.flatMap(([a, S]) => [a, ...S]))], en = i => pts.indexOf(i);
    for (const modo of ['car', 'foot', 'bike']) {
      const j = await pide(`https://routing.openstreetmap.de/routed-${modo}/table/v1/driving/${pts.map(punto).join(';')}?sources=${lote.map(([a]) => en(a)).join(';')}&annotations=duration,distance`);
      lote.forEach(([a, S], f) => { for (const d of S) { const k = E[a].k + '-' + E[d].k, m = j.distances[f][en(d)], t = j.durations[f][en(d)]; (out[k] ||= []).push(m === null ? null : Math.round(m / 1000), t === null ? null : Math.round(t / 60)); } });
      await espera(6000); }
    process.stdout.write('.'); }
  console.log(' ' + Object.keys(out).length + ' pares');
  return {fuente: 'OSRM (FOSSGIS) sobre OpenStreetMap', campos: ['km_coche', 'min_coche', 'km_pie', 'min_pie', 'km_bici', 'min_bici'], pares: Object.fromEntries(Object.entries(out).sort((x, y) => x[0] < y[0] ? -1 : 1))};
}

/* Viajeros de avión entre aeropuertos peninsulares (Eurostat avia_par_es). El dato de cada aeropuerto cuenta los dos sentidos. */
const AEROPUERTO = {LEMD: 'Madrid', LEBL: 'Barcelona', LEVC: 'València', LEZL: 'Sevilla', LEMG: 'Málaga', LEAL: 'Alacant/Alicante', LEBB: 'Bilbao', LECO: 'Coruña, A', LEST: 'Santiago de Compostela', LEVX: 'Vigo', LEAS: 'Oviedo', LEXJ: 'Santander', LEGR: 'Granada',
  LEAM: 'Almería', LEJR: 'Cádiz', LEPP: 'Pamplona/Iruña', LESO: 'Donostia/San Sebastián', LEBZ: 'Badajoz', LEZG: 'Zaragoza', LERJ: 'Logroño', LELN: 'León', LEMI: 'Murcia', LEVD: 'Valladolid', LEGE: 'Girona', LERS: 'Tarragona', LEBG: 'Burgos', LESA: 'Salamanca', LEVT: 'Vitoria-Gasteiz'};
async function vuelos() {
  const j = await pide('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/avia_par_es?format=JSON&lang=en&freq=A&unit=PAS&tra_meas=PAS_CRD&sinceTimePeriod=2023');
  const dim = j.id, tam = j.size, par = Object.entries(j.dimension[dim.find(d => /airp/.test(d))].category.index), t = j.dimension.time.category.index, it = dim.indexOf('time'), ip = dim.findIndex(d => /airp/.test(d));
  const paso = tam.map((_, i) => tam.slice(i + 1).reduce((a, b) => a * b, 1)), anios = Object.keys(t).sort().reverse(), out = {};
  for (const anio of anios) { for (const [cod, i] of par) { const m = cod.match(/^ES_(\w{4})_ES_(\w{4})$/); if (!m || !AEROPUERTO[m[1]] || !AEROPUERTO[m[2]]) continue; const v = j.value[i * paso[ip] + t[anio] * paso[it]]; if (!v) continue; const k = [AEROPUERTO[m[1]], AEROPUERTO[m[2]]].sort().join('|'); out[k] = Math.max(out[k] || 0, v); }
    if (Object.keys(out).length > 20) return {fuente: 'Eurostat · avia_par_es', anio: +anio, minimo: 20000, pares: Object.fromEntries(Object.entries(out).filter(([, v]) => v >= 20000).sort((a, b) => b[1] - a[1]))}; }
  throw new Error('Eurostat: sin datos de vuelos');
}

/* Viajeros subidos por media hora y núcleo en un laborable de 2018 (Renfe Data, CC BY 4.0). Es el último año publicado. */
async function cercanias() {
  const id = '566dcfa2-4c02-48bf-99c9-a7606a097073', out = {};
  for (let off = 0; ; off += 10000) { const j = await pide(`https://data.renfe.com/api/3/action/datastore_search?resource_id=${id}&limit=10000&offset=${off}`), r = j.result.records; if (!r.length) break;
    for (const x of r) { const m = String(x.TRAMO_HORARIO).match(/(\d{1,2}):(\d{2})/); if (!m) continue; const h = 2 * +m[1] + (+m[2] >= 30 ? 1 : 0), n = String(x.NUCLEO_CERCANIAS).trim(); (out[n] ||= Array(48).fill(0))[h] += +x.VIAJEROS_SUBIDOS || 0; } }
  return {fuente: 'Renfe Data · Volumen de viajeros por franja horaria', anio: 2018, nucleos: out};
}

if (process.argv.includes('--download')) {
  const previo = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, solo = process.argv.find(a => a.startsWith('--solo='))?.slice(7);
  const trae = async (k, f) => solo && solo !== k && previo[k] ? previo[k] : f();
  const d = {version: 1, generado: new Date().toISOString().slice(0, 10), generado_con: 'tools/analisis/mercado.mjs', p2p: P2P, cuotas: CUOTAS, bus: BUS, vuelos: await trae('vuelos', vuelos), cercanias: await trae('cercanias', cercanias), carretera: await trae('carretera', carretera)};
  fs.writeFileSync(OUT, JSON.stringify(d) + '\n');
  console.log('Escrito', path.basename(OUT), (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB · vuelos', Object.keys(d.vuelos.pares).length, d.vuelos.anio, '· núcleos', Object.keys(d.cercanias.nucleos).length);
}
