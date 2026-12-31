#!/usr/bin/env node
/* Análisis de la Cabina (cabina-analisis.html): precalcula las lecturas de la página en
   visor-ferroviario/capas/analisis.json, el mapa de trenes por tramo en capas/analisis-mapa.json, los trenes con sus paradas
   en capas/analisis-trenes.json
   y los recorridos que usa el mapa de la página Rutas en capas/rutas-tramos.json.
   También los recorridos en orden de la carrera y los rodeos, en capas/analisis-recorridos.json (tools/analisis/recorridos.mjs).
   Solo usa datos que ya están en el proyecto (sin red):
     - capas/rutas.json, capas/rutas-actividad.json y capas/oferta.json (tools/build-rutas.mjs): oferta del miércoles de
       la semana de referencia, trenes de cada ruta y trazados;
     - capas/cabina.json (tools/build-cabina.mjs): velocidad comercial entre capitales;
     - capas/poblacion.json, capas/demografia.json y la red IGN del visor (tools/rutas/red.mjs).
     - capas/horarios.json y capas/servicios.json: paradas y horas de cada tren (tools/analisis/trenes.mjs);
     - capas/cnmc.json y capas/mercado.json: viajeros, precio y ocupación, solo para los simuladores de demanda.
   Salvo esa parte, todo es OFERTA (trenes programados). También lo lee la Cabina (capítulo de calidad e incidencias).
     node tools/build-cabina-analisis.mjs          escribe los cinco JSON
     node tools/build-cabina-analisis.mjs --check  falla si no están al día */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadRed} from './rutas/red.mjs';
import {comprobarRed, huella} from './rutas/huella-red.mjs';
import {recorridos} from './analisis/recorridos.mjs';
import {trenesParadas, cargaPorFranja, demanda, FRANJAS, GRUPOS} from './analisis/trenes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = path.join(ROOT, 'visor-ferroviario');
const OUT_TRAMOS = path.join(V, 'capas', 'rutas-tramos.json'), OUT = path.join(V, 'capas', 'analisis.json'), OUT_MAP = path.join(V, 'capas', 'analisis-mapa.json'), OUT_TRENES = path.join(V, 'capas', 'analisis-trenes.json'), OUT_REC = path.join(V, 'capas', 'analisis-recorridos.json');
const read = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8'));
const round = (x, d = 1) => x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d;
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quantile = (a, q) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
const metres = (a, b) => { const r = Math.PI / 180, la = (b[1] - a[1]) * r, lo = (b[0] - a[0]) * r, h = Math.sin(la / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(lo / 2) ** 2; return 12742000 * Math.asin(Math.min(1, Math.sqrt(h))); };

const R = read('capas/rutas.json'), A = read('capas/rutas-actividad.json'), OF = read('capas/oferta.json');
const CB = read('capas/cabina.json'), POB = read('capas/poblacion.json'), DEMO = read('capas/demografia.json');
const {datos, rail, F, CFG} = loadRed(V);
comprobarRed(A, datos.rail.features, 'rutas-actividad.json');
const E = R.estaciones, WD = R.referencia.laborable;
if (A.referencia[2] !== WD || OF.referencia?.laborable && OF.referencia.laborable !== WD) throw new Error('rutas.json, rutas-actividad.json y oferta.json no son de la misma semana: node tools/build-rutas.mjs');
const FAMS = ['Alta velocidad', 'Avant', 'Intercity', 'Regional', 'Cercanías'];
const name = r => r.fam === 'Cercanías' ? (r.marca + ' · ' + (r.nuc || '')) : E[r.o].n + ' → ' + E[r.d].n;
const pairKey = r => [Math.min(r.o, r.d), Math.max(r.o, r.d)].join('-') + '|' + r.marca;

/* Una fila por sentido: para no contar dos veces una relación, se queda el sentido con más trenes el miércoles
   (a igualdad, el primero en el orden de rutas.json, que es estable). */
function oneWay(rows) {
  const best = new Map();
  for (const r of rows) { const k = pairKey(r), b = best.get(k); if (!b || r.lab > b.lab) best.set(k, r); }
  return [...best.values()];
}
const ld = R.rutas.filter(r => r.fam !== 'Cercanías' && r.lab > 0 && r.o !== null && r.d !== null && r.o !== r.d);

/* ── 1 · Capitales: trenes directos desde Madrid y velocidad del tren directo más rápido ── */
const caps = POB.units.filter(u => u.kind === 'capital' && CFG.peninsular(u.coordinates));
const MAD = caps.find(u => u.name === 'Madrid');
const direct = new Map(OF.capitales_trenes.filter(([a]) => a === MAD.id).map(([, b, n]) => [b, n]));
const back = new Map(OF.capitales_trenes.filter(([, b]) => b === MAD.id).map(([a, , n]) => [a, n]));
const speedOf = new Map();
// cabina.json da una fila por sentido («Madrid → X») con los identificadores de las dos capitales: se usa la de ida
// desde Madrid y, si no existe, la de vuelta.
for (const v of CB.oferta.velocidad) {
  const [a, b] = v.capitales || [], other = a === MAD.id ? b : b === MAD.id ? a : null;
  if (other && (a === MAD.id || !speedOf.has(other))) speedOf.set(other, v);
}
/* Velocidad en línea recta = distancia en recta entre las dos estaciones ÷ tiempo del tren directo más rápido
   (oferta.json · capitales). Se puede medir en todas las capitales con tren directo; la de la vía (capas/cabina.json, distancia estimada sobre la
   red IGN) falta donde la Cabina no encuentra un recorrido medible. */
const coordK = new Map(E.map(s => [s.k, s.c])), fastestMad = new Map();
for (const [a, b, min, marca, , fam, ca, cb] of OF.capitales) {
  const other = ca === MAD.id ? cb : cb === MAD.id ? ca : null; if (!other || !coordK.get(a) || !coordK.get(b)) continue;
  const x = fastestMad.get(other); if (!x || min < x.min) fastestMad.set(other, {min, marca, fam, recta: metres(coordK.get(a), coordK.get(b)) / 1000});
}
const capitales = caps.filter(u => u !== MAD).map(u => {
  const v = speedOf.get(u.id), f = fastestMad.get(u.id), ida = direct.get(u.id) || 0, vuelta = back.get(u.id) || 0;
  return {n: u.name, pr: u.province, pob: u.population, trenes: ida, vuelta,
    min: f ? f.min : null, marca: f ? f.marca : null, recta: f ? round(f.recta, 0) : null, kmh_recta: f ? round(f.recta / (f.min / 60), 0) : null,
    kmh: v ? v.kmh : null, km: v ? v.km : null};
}).sort((a, b) => b.pob - a.pob);

/* Lo mismo desde cualquier capital: [origen, destino, trenes del miércoles, minutos del más rápido, km en recta de esa pareja de estaciones]. */
const capIdx = new Map(caps.map((u, i) => [u.id, i])), rapido = new Map();
for (const [a, b, min, , , , ca, cb] of OF.capitales) { if (!capIdx.has(ca) || !capIdx.has(cb) || !coordK.get(a) || !coordK.get(b)) continue;
  const k = ca + '|' + cb, x = rapido.get(k); if (!x || min < x[0]) rapido.set(k, [min, round(metres(coordK.get(a), coordK.get(b)) / 1000, 0)]); }
const pares = {capitales: caps.map(u => [u.name, u.population]), od: OF.capitales_trenes.filter(([a, b]) => capIdx.has(a) && capIdx.has(b)).map(([a, b, n]) => [capIdx.get(a), capIdx.get(b), n, ...(rapido.get(a + '|' + b) || [null, null])])};

/* ── 2 · Velocidad por tipo de vía (rutas con km del trazado IGN completo y duración) ── */
const velRows = oneWay(ld.filter(r => r.via && r.via.km && r.via.vel && r.via.tipo && r.dur)).sort((a, b) => b.via.vel - a.via.vel);
// Par de estaciones (códigos de Renfe), la clave de analisis-mercado.json · carretera.
const parDe = r => [E[r.o].k, E[r.d].k].sort((x, y) => x < y ? -1 : 1).join('-');
const TIPOS = ['Alta velocidad', 'Mixta', 'Convencional'];
/* Ciudad de cada extremo, para saber si esa pareja tiene avión: la capital o una ciudad con aeropuerto (Gijón usa el de Asturias). */
const capDe = new Map(OF.capitales.flatMap(([a, b, , , , , ca, cb]) => [[a, ca], [b, cb]])), nomCap = new Map(caps.map(u => [u.id, u.name]));
const ciudadDe = i => nomCap.get(capDe.get(E[i].k)) || (/^Vigo/.test(E[i].n) ? 'Vigo' : /^Santiago/.test(E[i].n) ? 'Santiago de Compostela' : /^Gij/.test(E[i].n) ? 'Oviedo' : null);
const velocidad = {
  rutas: velRows.map(r => ({n: name(r), marca: r.marca, fam: r.fam, tipo: r.via.tipo, km: r.via.km, min: r.dur, kmh: r.via.vel, trenes: r.lab, av: r.via.av, par: parDe(r), c: [ciudadDe(r.o), ciudadDe(r.d)]})),
  tipos: TIPOS.map(t => { const s = velRows.filter(r => r.via.tipo === t).map(r => r.via.vel); return {tipo: t, rutas: s.length, mediana: round(median(s), 0), p10: round(quantile(s, .1), 0), p90: round(quantile(s, .9), 0), max: Math.max(...s)}; }),
  sin_trazado: oneWay(ld).length - velRows.length
};

/* ── 3 · Exceso de recorrido: km del tren frente a la línea recta entre origen y destino ── */
const rodeoRows = velRows.map(r => { const recta = metres(E[r.o].c, E[r.d].c) / 1000; return {r, recta}; })
  .filter(x => x.recta >= 50)
  // El trazado no puede ser más corto que la recta: hasta un −2 % es imprecisión de las coordenadas de estación (las rutas
  // con más diferencia ya salen como trazado incompleto en build-rutas), y cuenta como 0 %.
  .map(({r, recta}) => ({n: name(r), marca: r.marca, fam: r.fam, km: r.via.km, recta: round(recta, 0), exceso: Math.max(0, round(100 * (r.via.km - recta) / recta, 0)), kmh: r.via.vel, trenes: r.lab, tipo: r.via.tipo, i: velRows.indexOf(r)}));
const rodeo = {
  minimo_recta_km: 50, minimo_trenes: 3, rutas: rodeoRows.length, mediana: round(median(rodeoRows.map(x => x.exceso)), 0),
  lista: [...rodeoRows].sort((a, b) => b.exceso - a.exceso || b.trenes - a.trenes),
  tipos: TIPOS.map(t => ({tipo: t, rutas: rodeoRows.filter(x => x.tipo === t).length, mediana: round(median(rodeoRows.filter(x => x.tipo === t).map(x => x.exceso)), 0)}))
};

/* ── 4 · Lo que cuesta cada parada: dentro de una misma relación, trenes con más paradas tardan más.
   Pendiente (mínimos cuadrados) de minutos de viaje frente a número de paradas, solo con relaciones donde conviven
   trenes con distinto número de paradas (al menos 2 valores distintos y 3 trenes). ── */
function slope(pts) {
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, sxy = 0; for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); }
  return sxx ? sxy / sxx : null;
}
const paradaRows = [];
for (const r of oneWay(R.rutas.filter(r => r.lab > 0 && r.o !== null && r.d !== null && r.o !== r.d))) {
  const t = A.tiempos[r.id]; if (!t || t.length < 3) continue;
  const pts = t.map(([, d, s]) => [s - 2, d]).filter(([s, d]) => d > 0 && s >= 0), xs = new Set(pts.map(p => p[0]));
  if (pts.length < 3 || xs.size < 2) continue;
  const m = slope(pts); if (m === null) continue;
  const minS = Math.min(...xs), maxS = Math.max(...xs);
  const fast = median(pts.filter(p => p[0] === minS).map(p => p[1])), slow = median(pts.filter(p => p[0] === maxS).map(p => p[1]));
  paradaRows.push({id: r.id, n: name(r), marca: r.marca, fam: r.fam, trenes: pts.length, min_paradas: minS, max_paradas: maxS,
    min_directo: fast, min_parador: slow, por_parada: round(m, 1), pts});
}
const paradas = {
  familias: FAMS.map(f => { const s = paradaRows.filter(r => r.fam === f); return {fam: f, relaciones: s.length, mediana: round(median(s.map(r => r.por_parada)), 1), p25: round(quantile(s.map(r => r.por_parada), .25), 1), p75: round(quantile(s.map(r => r.por_parada), .75), 1)}; }).filter(f => f.relaciones),
  // Todas las relaciones con sus trenes (un punto = un tren: paradas intermedias, minutos), de más a menos diferencia
  // entre el tren más directo y el que más para. El ejemplo inicial de cada servicio: la relación con más trenes.
  relaciones: paradaRows.map(({id, pts, ...x}) => ({...x, puntos: pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])}))
    .sort((a, b) => (b.min_parador - b.min_directo) - (a.min_parador - a.min_directo)),
  ejemplo: Object.fromEntries(FAMS.map(f => [f, [...paradaRows].filter(r => r.fam === f && r.max_paradas - r.min_paradas >= 2).sort((a, b) => b.trenes - a.trenes)[0]?.n]).filter(x => x[1]))
};

/* ── 5 · Espera media en Cercanías en la estación con más trenes de cada línea (en el sentido con más salidas),
   en hora punta y en hora valle.
   Espera esperada de quien llega al andén sin mirar el horario: Σ intervalo² ÷ (2 · Σ intervalo), que con
   intervalos regulares es la mitad del intervalo y con irregulares es mayor (los huecos largos pesan más). ── */
const PUNTA = [420, 570], VALLE = [600, 780];   // 7:00–9:30 y 10:00–13:00
const waitIn = (deps, [a, b]) => { const s = deps.filter(m => m >= a && m <= b).sort((x, y) => x - y); if (s.length < 2) return {trenes: s.length, espera: null, intervalo: null};
  const h = s.slice(1).map((m, i) => m - s[i]), sh = h.reduce((x, y) => x + y, 0); return {trenes: s.length, espera: round(h.reduce((x, y) => x + y * y, 0) / (2 * sh), 1), intervalo: round(sh / h.length, 1)}; };
const espera = {
  punta: PUNTA, valle: VALLE,
  lineas: R.rutas.filter(r => r.fam === 'Cercanías' && r.lab > 0 && A.esperas?.[r.id]).map(r => {
    const x = A.esperas[r.id], p = waitIn(x.sal, PUNTA), v = waitIn(x.sal, VALLE);
    return {linea: r.marca, nuc: r.nuc, desde: E[x.est].n, hacia: E[x.hacia].n, trenes: r.lab, punta: p, valle: v};
  }).filter(l => l.punta.espera !== null || l.valle.espera !== null).sort((a, b) => (a.punta.espera ?? 999) - (b.punta.espera ?? 999))
};

/* ── 6 · Fin de semana: trenes del sábado y del domingo frente a un laborable (miércoles) ── */
const act = R.rutas.filter(r => r.lab > 0);
const ratio = (rows, k) => { const l = rows.reduce((a, r) => a + r.lab, 0); return l ? round(100 * rows.reduce((a, r) => a + r[k], 0) / l, 0) : null; };
const finde = {
  familias: FAMS.map(f => { const s = act.filter(r => r.fam === f); return {fam: f, rutas: s.length, lab: s.reduce((a, r) => a + r.lab, 0), sab: ratio(s, 'sab'), dom: ratio(s, 'dom')}; }),
  nucleos: [...new Set(act.filter(r => r.fam === 'Cercanías').map(r => r.nuc))].map(n => { const s = act.filter(r => r.nuc === n); return {nuc: n, lineas: s.length, lab: s.reduce((a, r) => a + r.lab, 0), sab: ratio(s, 'sab'), dom: ratio(s, 'dom')}; }).sort((a, b) => b.lab - a.lab),
  // Rutas de media y larga distancia con 10 trenes o más un laborable que más servicio pierden el domingo. Cercanías se
  // compara por núcleo: por línea saldrían caídas falsas (la R2 circula el fin de semana como R2N y R2S).
  caidas: oneWay(act.filter(r => r.lab >= 10 && r.fam !== 'Cercanías' && r.o !== r.d)).map(r => ({n: name(r), marca: r.marca, fam: r.fam, lab: r.lab, sab: r.sab, dom: r.dom, pct_dom: round(100 * r.dom / r.lab, 0)}))
    .sort((a, b) => a.pct_dom - b.pct_dom || b.lab - a.lab).slice(0, 15),
  total: {lab: act.reduce((a, r) => a + r.lab, 0), sab: act.reduce((a, r) => a + r.sab, 0), dom: act.reduce((a, r) => a + r.dom, 0)}
};

/* ── 7 · Horas de servicio: de la primera a la última salida del miércoles, por ruta, comparadas por servicio ── */
const span = oneWay(R.rutas.filter(r => r.lab >= 2 && r.pri !== null && r.ult !== null && (r.fam === 'Cercanías' || (r.o !== null && r.d !== null && r.o !== r.d))));
const horas = {
  familias: FAMS.map(f => { const s = span.filter(r => r.fam === f); return {fam: f, rutas: s.length,
    pri: round(median(s.map(r => r.pri)), 0), ult: round(median(s.map(r => r.ult)), 0),
    pri_p10: round(quantile(s.map(r => r.pri), .1), 0), ult_p90: round(quantile(s.map(r => r.ult), .9), 0),
    horas: round(median(s.map(r => (r.ult - r.pri) / 60)), 1)}; }),
  rutas: span.map(r => ({n: name(r), marca: r.marca, fam: r.fam, pri: r.pri, ult: r.ult, horas: round((r.ult - r.pri) / 60, 1), trenes: r.lab})).sort((a, b) => b.horas - a.horas)
};

/* ── 9 · Electrificación por servicio, ponderada por trenes·km (cuánto servicio circula bajo catenaria) ── */
const elRows = oneWay(ld.filter(r => r.via && r.via.km && r.via.el !== null && r.via.el !== undefined));
const elOf = rows => { const tk = rows.reduce((a, r) => a + r.lab * r.via.km, 0); if (!tk) return null;
  const yes = rows.reduce((a, r) => a + r.lab * r.via.km * r.via.el / 100, 0), unk = rows.reduce((a, r) => a + r.lab * r.via.km * (r.via.elSin || 0) / 100, 0);
  return {trenkm: Math.round(tk), si: round(100 * yes / tk, 1), sin_dato: round(100 * unk / tk, 1), no: round(100 * (tk - yes - unk) / tk, 1)}; };
const electrificacion = {
  familias: FAMS.filter(f => f !== 'Cercanías').map(f => ({fam: f, rutas: elRows.filter(r => r.fam === f).length, ...elOf(elRows.filter(r => r.fam === f))})),
  total: elOf(elRows),
  diesel: elRows.filter(r => r.via.el < 50).map(r => ({n: name(r), marca: r.marca, fam: r.fam, km: r.via.km, el: r.via.el, trenes: r.lab})).sort((a, b) => b.trenes * b.km - a.trenes * a.km).slice(0, 12)
};

/* ── Núcleos de Cercanías para clasificar los avisos de la Cabina (cabina-incidencias.js): prefijo de línea del GTFS
   (10 = Madrid, 51 = Rodalies…) y código de estación → núcleo. Una estación de varios núcleos se queda con el primero. ── */
// Cercanías: trenes que salen cada hora del miércoles en cada núcleo (todos, también los que hacen un trozo de la línea).
const cercanias_horas = {};
for (const r of act) if (r.fam === 'Cercanías') for (const [m] of r.sal) (cercanias_horas[r.nuc] ??= new Array(24).fill(0))[Math.floor(m / 60) % 24]++;
const nucleos = {prefijos: {}, estaciones: {}};
for (const r of R.rutas.filter(r => r.fam === 'Cercanías' && r.nuc)) {
  const pre = String(r.id).split('|')[1]; if (pre) nucleos.prefijos[pre] ??= r.nuc;
  for (const i of r.est) if (E[i]?.k) nucleos.estaciones[E[i].k] ??= r.nuc;
}

/* ── 11 · Densidad de red por comunidad: km de vía (ejes IGN con atributos, como la Cabina) por superficie y por habitante.
   Cada tramo se asigna a la comunidad donde cae su punto medio. ── */
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const polysOf = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const bboxOf = g => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of polysOf(g)) for (const [x, y] of p[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
const OUTSIDE = ['Canarias', 'Illes Balears', 'Balears, Illes', 'Ciudad Autónoma de Ceuta', 'Ciudad Autónoma de Melilla'];
const comms = DEMO.communities.features.filter(f => !OUTSIDE.includes(f.properties.name)).map(f => ({n: f.properties.name, pob: f.properties.population, area: f.properties.area, fecha: f.properties.date, prov: !!f.properties.provisional, g: f.geometry, bb: bboxOf(f.geometry), km: 0}));
const inComm = (pt, c) => pt[0] >= c.bb[0] && pt[0] <= c.bb[2] && pt[1] >= c.bb[1] && pt[1] <= c.bb[3] && polysOf(c.g).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));
const uniq = [...new Map(rail.map(f => [f.properties.id, f])).values()].filter(f => f.properties.attr !== 0);
let kmTotal = 0, kmFuera = 0;
const comDe = f => { const g = f.geometry.coordinates, mid = g[Math.floor(g.length / 2)]; let c = comms.find(x => inComm(mid, x));
  if (!c) { let bd = 5000; for (const x of comms) for (const p of polysOf(x.g)) for (let i = 0; i < p[0].length; i += 4) { const d = metres(mid, p[0][i]); if (d < bd) { bd = d; c = x; } } }   // costa y frontera (polígonos generalizados)
  return c; };
for (const c of comms) Object.assign(c, {kmEl: 0, kmElSin: 0, kmAv: 0, kmDoble: 0, kmVias: 0, tkm: 0, tkmCer: 0, est: 0, pobEst: 0});
for (const f of uniq) {
  const p = f.properties, k = (Number(p.length_m) || 0) / 1000, c = comDe(f); kmTotal += k;
  if (!c) { kmFuera += k; continue; }
  c.km += k; if (p.electrified === true) c.kmEl += k; else if (p.electrified !== false) c.kmElSin += k;
  if (p.perf === 'hs') c.kmAv += k; const v = Number(F.value(f, 'tracks')); if (v > 0) { c.kmVias += k; if (v >= 2) c.kmDoble += k; }
}
const areaTot = comms.reduce((a, c) => a + c.area, 0), pobTot = comms.reduce((a, c) => a + c.pob, 0), kmAsig = comms.reduce((a, c) => a + c.km, 0);
const densidad = {
  fecha_capitales: POB.meta.reference_date.split('-').reverse().map(Number).join('-'), fecha_poblacion: comms[0].fecha, provisional: comms.some(c => c.prov),
  comunidades: comms.map(c => ({n: c.n, km: round(c.km, 0), area: round(c.area, 0), pob: c.pob, m_km2: round(1000 * c.km / c.area, 0), km_100k: round(100000 * c.km / c.pob, 1)})).sort((a, b) => b.m_km2 - a.m_km2),
  total: {km: round(kmAsig, 0), km_red: round(kmTotal, 0), km_sin_comunidad: round(kmFuera, 0), m_km2: round(1000 * kmAsig / areaTot, 0), km_100k: round(100000 * kmAsig / pobTot, 1)}
};

/* ── 8 · Mapa de trenes por tramo (capas/analisis-mapa.json) ──
   Una sola red, los ejes IGN, con dos cuentas por tramo (trenes del miércoles, los dos sentidos):
   - media y larga distancia (alta velocidad, larga y media distancia, OUIGO e iryo): cada fila de rutas.json es un
     origen → destino de una marca y todos sus trenes hacen el recorrido completo, así que un tramo suma los trenes de las
     filas que pasan por él. Las filas con el trazado incompleto (huecos) suman en los tramos que sí se conocen;
   - Cercanías: los dibujos de línea del GTFS, casados con el eje IGN por el que circulan (a ≤ 35 m y con la misma
     dirección), con los trenes que recorren cada intervalo entre estaciones, paren o no en ellas. Las líneas que comparten vía (C2, C7 y
     C8 en Madrid) se suman. Lo que no casa con ningún eje se dibuja aparte con su dibujo GTFS. */
const simplify = (pts, tol) => {   // Douglas-Peucker en grados (tol ≈ 0,002° ≈ 200 m); en un anillo cerrado, distancia al punto de cierre
  if (pts.length <= 2) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let mi = -1, md = tol; const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const d = L > 1e-9 ? Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L : Math.hypot(pts[i][0] - x1, pts[i][1] - y1); if (d > md) { md = d; mi = i; } }
    if (mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
};
const q = p => [round(p[0], 3), round(p[1], 3)];
const SV = read('capas/servicios.json'), VAR = new Map(SV.variants.map(v => [v.id, v])), FEAT = datos.rail.features;

// 1 · Media y larga distancia por eje IGN.
const ldLoad = new Map(), porFranja = cargaPorFranja();
const medioDe = f => { const g = FEAT[f].geometry.coordinates; return g[g.length >> 1]; };
let trenesSinTrazado = 0, filasSinTrazado = 0, trenesParcial = 0, filasParcial = 0;
for (const r of ld) {
  let ids = A.traces.routes[r.id]?.filter(id => id.startsWith('ign:')).map(id => +id.slice(4));
  if (!ids?.length && r.via?.incompleto) { const v = VAR.get(r.via.variante); if (v?.edges?.length) { ids = [...new Set(v.edges)].filter(f => FEAT[f]); filasParcial++; trenesParcial += r.lab; } }
  if (!ids?.length) { filasSinTrazado++; trenesSinTrazado += r.lab; continue; }
  for (const f of ids) ldLoad.set(f, (ldLoad.get(f) || 0) + r.lab);
  if (A.tiempos[r.id]?.length !== r.lab) throw new Error('rutas-actividad.json: faltan horas de ' + r.id);
  porFranja.suma(ids, r, A.tiempos[r.id], E, medioDe);
}

// 2 · Cercanías. Geometría local en metros y rejilla de trozos de Cercanías.
const CELL = .0008, cellOf = (x, y) => Math.floor(x / CELL) + ':' + Math.floor(y / CELL);
const KX = lat => 111320 * Math.cos(lat * Math.PI / 180), KY = 110540;
const segDist = (p, a, b) => { const kx = KX(p[1]), ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * KY, bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * KY, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; return Math.hypot(ax + t * dx, ay + t * dy); };
const parallel = (u, v) => { const c = Math.abs(u[0] * v[1] - u[1] * v[0]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1); return c < .42; };   // < 25°
const dirOf = (a, b) => [(b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]];
// Un trozo por cada par de puntos seguidos del dibujo de una línea. `leg` es el intervalo entre estaciones.
const trozos = lines => { const cerSeg = [];
lines.forEach((L, li) => { for (let i = 0; i < L.n.length; i++) { if (!(L.n[i] > 0)) continue; const a = L.g[i], b = L.g[i + 1]; if (!b) continue;
  cerSeg.push({li, i, a, b, leg: L.leg[i], len: metres(a, b), covered: false}); } });
return cerSeg; };
const near = (grid, p) => { const gx = Math.floor(p[0] / CELL), gy = Math.floor(p[1] / CELL), out = new Set(); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const k of grid.get((gx + dx) + ':' + (gy + dy)) || []) out.add(k); return out; };
// Cada trozo de Cercanías se muestrea cada 25 m y cada punto se asigna SOLO al eje IGN más cercano (≤ 35 m, en paralelo y
// con ancho compatible: Cercanías no circula por ancho estándar, el de la alta velocidad). Asignarlo a todos los ejes
// cercanos sumaba Cercanías a la vía de alta velocidad que va pegada a la convencional (el GTFS tiene decenas de metros de
// imprecisión). Las líneas que comparten eje se suman.
const MATCH = 35, ignGrid = new Map(), peninsularFeat = FEAT.map((f, k) => k).filter(k => CFG.peninsular(FEAT[k].geometry.coordinates[0]) && FEAT[k].properties.attr !== 0 && F.value(FEAT[k], 'gauge') !== '1435');
for (const k of peninsularFeat) { const g = FEAT[k].geometry.coordinates;
  for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i];
    for (let gx = Math.floor(Math.min(a[0], b[0]) / CELL); gx <= Math.floor(Math.max(a[0], b[0]) / CELL); gx++) for (let gy = Math.floor(Math.min(a[1], b[1]) / CELL); gy <= Math.floor(Math.max(a[1], b[1]) / CELL); gy++) { const key = gx + ':' + gy; if (!ignGrid.has(key)) ignGrid.set(key, []); ignGrid.get(key).push([k, i]); } } }
// Devuelve eje → (línea → metros, y metros por intervalo) y marca en cada trozo si ha casado.
const casar = segs => { const cerByEdge = new Map();
for (const S of segs) {
  const steps = Math.max(1, Math.ceil(S.len / 25)), d = dirOf(S.a, S.b); let hits = 0;
  for (let t = 0; t < steps; t++) { const f = (t + .5) / steps, p = [S.a[0] + (S.b[0] - S.a[0]) * f, S.a[1] + (S.b[1] - S.a[1]) * f];
    let best = null, bd = MATCH; for (const [k, i] of near(ignGrid, p)) { const g = FEAT[k].geometry.coordinates, dist = segDist(p, g[i - 1], g[i]); if (dist < bd && parallel(d, dirOf(g[i - 1], g[i]))) { bd = dist; best = k; } }
    if (best === null) continue; hits++;
    if (!cerByEdge.has(best)) cerByEdge.set(best, new Map()); const m = cerByEdge.get(best), x = m.get(S.li) || {m: 0, legs: new Map()}; x.m += S.len / steps; x.legs.set(S.leg, (x.legs.get(S.leg) || 0) + S.len / steps); m.set(S.li, x); }
  S.covered = hits * 2 >= steps;
}
return cerByEdge; };
// Una línea cuenta en un eje solo si lo recorre en al menos el 40 % de su longitud (o 150 m): unos pocos puntos en la boca
// de una estación no bastan (la R2 de Rodalies se sumaba al túnel Sants – Plaça de Catalunya, que no usa).
const edgeLen = k => Number(FEAT[k].properties.length_m) || 0;
const recorre = k => x => x.m >= Math.min(.4 * edgeLen(k), 150);
/* ── Trenes por tramo de la página Rutas (capas/rutas-tramos.json) ──
   Aquí no se guardan trenes, sino por dónde pasa cada línea, para que la página los sume con sus filtros y el día elegido:
   - lineas: cada línea de Cercanías con sus estaciones en el orden del dibujo y los trenes de cada intervalo, de lunes a domingo;
   - tramos: [eje IGN, [línea, intervalo entre estaciones], …]; sueltos: lo que no casa con ningún eje, con su dibujo;
   - parciales: ejes conocidos de las rutas de media y larga distancia con el trazado incompleto;
   - ejes: dibujo de los ejes que no están ya en rutas-actividad.json.
   Los trenes de un intervalo salen de las paradas de cada tren (rutas-actividad.json · pasos) y no de `carga`: hay líneas (R2 de Rodalies) en las
   que la mayoría de los trenes no traen dibujo en el GTFS y `carga` se queda muy corta. */
const lineRow = new Map(Object.entries(A.traces.routes).flatMap(([row, ids]) => ids.map(id => [id, row])));
const tramoLines = [], enDibujo = new Map();
for (const [id, row] of lineRow) {
  if (!id.startsWith('gtfs:') || id.endsWith('_INV') && lineRow.has(id.slice(0, -4))) continue;
  const g = A.traces.geometries[id], st = [];
  for (const [i, c] of A.rutas[row].calls) { if (!c.some(Boolean) || !E[i].c) continue; let at = -1, bd = 500; g.slice(1).forEach((p, k) => { const d = segDist(E[i].c, g[k], p); if (d < bd) { bd = d; at = k; } });
    if (at >= 0) { const [a, b] = [g[at], g[at + 1]], u = Math.min(1, metres(a, E[i].c) / (metres(a, b) || 1)); st.push({i, at: at + u}); } }
  st.sort((a, b) => a.at - b.at); if (st.length < 2) continue;
  const leg = g.slice(1).map((_, k) => st.filter(x => x.at <= k + .5).length - 1);
  for (const x of st) (enDibujo.get(row) || enDibujo.set(row, new Set()).get(row)).add(x.i);
  tramoLines.push({row, est: st.map(x => x.i), g, leg, n: leg.map(l => l >= 0 && l < st.length - 1 ? 1 : 0)});
}
const tramoSeg = trozos(tramoLines), tramoEdges = casar(tramoSeg), parciales = {}, sueltos = [];
for (const r of ld) if (!A.traces.routes[r.id]?.some(id => id.startsWith('ign:')) && r.via?.incompleto) { const v = VAR.get(r.via.variante); if (v?.edges?.length) parciales[r.id] = [...new Set(v.edges)].filter(f => FEAT[f]); }
{ let run = null; for (const S of tramoSeg) { if (S.covered) { run = null; continue; } if (run && run[0] === S.li && run[1] === S.leg && run.end === S.i) run[2].push(S.b); else sueltos.push(run = [S.li, S.leg, [S.a, S.b]]); run.end = S.i + 1; } }
const porEje = new Map([...tramoEdges].map(([k, m]) => [k, [...m].filter(([, x]) => recorre(k)(x)).map(([li, x]) => [li, [...x.legs].sort((a, b) => b[1] - a[1])[0][0]])]));
// Estaciones de la línea que su dibujo no toca (ramales, o media R2): se unen a la estación más próxima de la línea con la
// que tienen tren directo (árbol de distancia mínima) por el camino más corto de la red IGN de ancho no estándar.
const nudo = c => c[0].toFixed(5) + ',' + c[1].toFixed(5), grafo = new Map();
for (const k of peninsularFeat) { const g = FEAT[k].geometry.coordinates, a = nudo(g[0]), b = nudo(g.at(-1)); if (a === b) continue; for (const [x, y] of [[a, b], [b, a]]) (grafo.get(x) || grafo.set(x, []).get(x)).push([y, edgeLen(k), k]); }
const nudos = [...grafo.keys()].map(k => [k, k.split(',').map(Number)]);
const camino = (p, q, max) => { const fin = new Set(nudos.filter(([, c]) => metres(c, q) < 400).map(([k]) => k)), dist = new Map(), prev = new Map(), hecho = new Set(), cola = [];
  for (const [k, c] of nudos) { const d = metres(c, p); if (d < 400) { dist.set(k, d); cola.push([d, k]); } }
  while (cola.length) { let m = 0; for (let i = 1; i < cola.length; i++) if (cola[i][0] < cola[m][0]) m = i; const [d, x] = cola.splice(m, 1)[0]; if (hecho.has(x)) continue; hecho.add(x);
    if (fin.has(x)) { const out = []; for (let y = x; prev.has(y);) { const [z, k] = prev.get(y); out.push(k); y = z; } return out; }
    for (const [y, l, k] of grafo.get(x)) if (d + l <= max && d + l < (dist.get(y) ?? Infinity)) { dist.set(y, d + l); prev.set(y, [x, k]); cola.push([d + l, y]); } }
  return null; };
const ramales = {unidos: 0, sin_camino: 0};
for (const row of new Set(lineRow.values())) { if (!row.startsWith('cer|')) continue;
  const act = A.rutas[row], ids = act.calls.filter(([i, c]) => c.some(Boolean) && E[i].c).map(([i]) => i), dentro = enDibujo.get(row) || new Set(); if (ids.every(i => dentro.has(i))) continue;
  const raiz = new Map(ids.map(i => [i, i])), fd = i => { while (raiz.get(i) !== i) i = raiz.get(i); return i; };
  { const d0 = [...dentro]; for (const i of d0) raiz.set(fd(i), fd(d0[0])); }
  for (const [a, b, d] of act.links.filter(([a, b]) => raiz.has(a) && raiz.has(b)).map(([a, b]) => [a, b, metres(E[a].c, E[b].c)]).sort((x, y) => x[2] - y[2])) { if (fd(a) === fd(b)) continue; raiz.set(fd(a), fd(b));
    const via = camino(E[a].c, E[b].c, 1.8 * d + 1500); if (!via) { ramales.sin_camino++; console.error('  sin camino', row, E[a].n, '–', E[b].n, Math.round(d)); continue; } ramales.unidos++;
    const li = tramoLines.push({row, est: [a, b]}) - 1; for (const k of via) (porEje.get(k) || porEje.set(k, []).get(k)).push([li, 0]); } }
const tramos = [...porEje].map(([k, l]) => [k, ...l]).filter(t => t.length > 1).sort((a, b) => a[0] - b[0]);
const faltan = [...new Set([...tramos.map(t => t[0]), ...Object.values(parciales).flat()])].filter(k => !A.traces.geometries['ign:' + k]).sort((a, b) => a - b), q5 = p => [round(p[0], 5), round(p[1], 5)];
// Trenes de cada intervalo y día (lunes a domingo). Cada paso «parada → siguiente parada del tren» se reparte por los
// intervalos que atraviesa: el camino más corto entre las dos estaciones por los dibujos y ramales de su línea. Así cuentan
// también los trenes semidirectos en las estaciones que se saltan, y un intervalo con dos dibujos no cuenta doble.
const pasosFuera = [];
for (const L of tramoLines) L.trenes = L.est.slice(1).map(() => Array(7).fill(0));
for (const row of new Set(tramoLines.map(L => L.row))) { const red = new Map(), une = (a, b, x) => (red.get(a) || red.set(a, []).get(a)).push([b, x]);
  for (const L of tramoLines) if (L.row === row) L.est.slice(1).forEach((b, k) => { const a = L.est[k], x = {n: L.trenes[k], m: metres(E[a].c, E[b].c)}; une(a, b, x); une(b, a, x); });
  for (const [a, b, n] of A.rutas[row].pasos) { const dist = new Map([[a, 0]]), prev = new Map(), pend = new Set([a]);
    while (pend.size) { const x = [...pend].reduce((p, y) => dist.get(y) < dist.get(p) ? y : p); pend.delete(x); if (x === b) break;
      for (const [y, e] of red.get(x) || []) { const d = dist.get(x) + e.m; if (d < (dist.get(y) ?? Infinity)) { dist.set(y, d); prev.set(y, [x, e]); pend.add(y); } } }
    if (!prev.has(b)) { pasosFuera.push([row, E[a].n, E[b].n, n[2]]); continue; }
    for (let y = b; y !== a;) { const [x, e] = prev.get(y); n.forEach((c, d) => { e.n[d] += c; }); y = x; } } }
const rutasTramos = {version: 1, generado_con: 'tools/build-cabina-analisis.mjs', network: huella(FEAT), referencia: R.referencia.semana, lineas: tramoLines.map(L => ({id: L.row, est: L.est, trenes: L.trenes})), tramos,
  sueltos: sueltos.map(([li, leg, pts]) => [li, leg, pts.map(q5)]), parciales, ejes: Object.fromEntries(faltan.map(k => [k, FEAT[k].geometry.coordinates.map(q5)]))};

const DIA = 2, trenesEn = ([li, leg]) => rutasTramos.lineas[li].trenes[leg][DIA];   // miércoles
const cerLoad = new Map(tramos.map(([k, ...on]) => [k, on.reduce((a, x) => a + trenesEn(x), 0)]).filter(([, n]) => n > 0));
const cerLen = tramoSeg.reduce((a, S) => a + S.len, 0), cerCovered = tramoSeg.filter(S => S.covered).reduce((a, S) => a + S.len, 0);
// Control: km de alta velocidad (prestaciones «hs») que reciben trenes de Cercanías. Debería ser casi nada.
const kmAvConCer = [...cerLoad.keys()].filter(k => FEAT[k].properties.perf === 'hs').reduce((a, k) => a + (Number(FEAT[k].properties.length_m) || 0) / 1000, 0);
// Trozos sin casar: se dibujan con su dibujo GTFS.
const cerExtra = sueltos.map(x => ({n: trenesEn(x), pts: x[2]})).filter(x => x.n > 0);

// Salida: un elemento por eje IGN con trenes [media y larga distancia, Cercanías, geometría].
const edges = [...new Set([...ldLoad.keys(), ...cerLoad.keys()])].map(k => ({k, ld: ldLoad.get(k) || 0, cer: cerLoad.get(k) || 0, g: simplify(FEAT[k].geometry.coordinates, .002).map(q)}))
  .filter(e => e.g.length >= 2);
// Uso de la red por comunidad: trenes·km del miércoles (cada eje, sus trenes por su longitud) y municipios con parada.
for (const k of new Set([...ldLoad.keys(), ...cerLoad.keys()])) { const c = comDe(FEAT[k]); if (!c) continue; const km = edgeLen(k) / 1000; c.tkm += ((ldLoad.get(k) || 0) + (cerLoad.get(k) || 0)) * km; c.tkmCer += (cerLoad.get(k) || 0) * km; }
{ const mun = DEMO.municipalities.features.map(f => ({f, bb: bboxOf(f.geometry)})), vistos = new Set();
  E.forEach((s, i) => { if (!s.c || !(OF.por_estacion[i]?.[0] > 0)) return; const c = comms.find(x => inComm(s.c, x)); if (c) c.est++;
    const m = mun.find(x => s.c[0] >= x.bb[0] && s.c[0] <= x.bb[2] && s.c[1] >= x.bb[1] && s.c[1] <= x.bb[3] && polysOf(x.f.geometry).some(p => inRing(s.c, p[0]))); if (!m || vistos.has(m.f.id)) return; vistos.add(m.f.id);
    const d = comms.find(x => x.n === m.f.properties.community) || c; if (d) d.pobEst += m.f.properties.population; }); }
for (const r of densidad.comunidades) { const c = comms.find(x => x.n === r.n); Object.assign(r, {km_el: round(c.kmEl, 0), km_el_sin: round(c.kmElSin, 0), km_av: round(c.kmAv, 0), km_doble: round(c.kmDoble, 0), km_vias: round(c.kmVias, 0), trenkm: round(c.tkm, 0), trenkm_cer: round(c.tkmCer, 0), estaciones: c.est, pob_est: c.pobEst}); }
const perfiles = porFranja.perfiles();
for (const e of edges) if (e.ld !== (perfiles.lista[perfiles.de.get(e.k)] || []).reduce((a, n, i) => a + (i % 2 ? n : 0), 0)) throw new Error('El reparto por franja no suma los trenes del eje ' + e.k);
// Nombres del mapa, de más a menos importantes: [nombre, lon, lat, nivel]. 1 = siempre; 2 = capitales; 3 = estaciones con 40
// trenes al día o más; 4 = el resto. La página los va enseñando al acercar y usa la estación más próxima para nombrar un tramo.
const lugaresMapa = [...caps.map(u => [u.name, ...q(u.coordinates), ['Madrid', 'Barcelona', 'València', 'Valencia'].includes(u.name) ? 1 : 2, u.population]),
  ...E.map((s, i) => [s.n, ...(s.c && CFG.peninsular(s.c) ? q(s.c) : [null, null]), OF.por_estacion[i][0] >= 40 ? 3 : 4, OF.por_estacion[i][0]]).filter(x => x[1] !== null && x[4] > 0)]
  .sort((a, b) => a[3] - b[3] || b[4] - a[4] || a[0].localeCompare(b[0])).map(x => x.slice(0, 4));
const mapa = {
  version: 3, referencia: WD, grupos: GRUPOS, franjas: FRANJAS.map(f => f[0]), perfiles: perfiles.lista, lugares: lugaresMapa,
  nota: 'Trenes programados el miércoles en los dos sentidos, por eje IGN: media y larga distancia y Cercanías (casada con el eje por el que circula).',
  regiones: datos.regions.features.filter(f => !['Canarias', 'Illes Balears', 'Ciudad de Ceuta', 'Ciudad de Melilla', 'Ceuta', 'Melilla'].includes(f.properties.NAME_LATN))
    .map(f => polysOf(f.geometry).map(p => simplify(p[0], .01).map(q)).filter(r => r.length > 3)),
  ign: edges.sort((a, b) => (a.ld + a.cer) - (b.ld + b.cer)).map(e => [e.ld ? perfiles.de.get(e.k) : -1, e.cer, e.g]),
  cer_extra: cerExtra.map(r => [r.n, simplify(r.pts, .002).map(q)]).filter(r => r[1].length >= 2),
  resumen: {tramos: edges.length, max_total: Math.max(...edges.map(e => e.ld + e.cer)), max_ld: Math.max(...edges.map(e => e.ld)), max_cer: Math.max(...edges.map(e => e.cer), ...cerExtra.map(r => r.n)),
    filas_sin_trazado: filasSinTrazado, trenes_sin_trazado: trenesSinTrazado, filas_parcial: filasParcial, trenes_parcial: trenesParcial,
    cobertura_cer: round(100 * cerCovered / cerLen, 1), km_cer_sin_casar: round((cerLen - cerCovered) / 1000, 0), km_av_con_cer: round(kmAvConCer, 1)}
};

// Trenes con sus paradas (capas/analisis-trenes.json) y punto de partida de los simuladores de demanda.
const TR = trenesParadas({R, A, H: read('capas/horarios.json'), S: SV, capitales: POB.units.filter(u => u.kind === 'capital')});
if (TR.sinEstacion.length) throw new Error('Trenes con estaciones que no están en rutas.json: ' + TR.sinEstacion.join(', '));
{ // Control: los mismos trenes del miércoles que la tabla de rutas, fila a fila.
  const cuenta = new Map(); for (const [m, o, d] of TR.delMiercoles) { const k = [TR.MARCAS[m], o, d].join('|'); cuenta.set(k, (cuenta.get(k) || 0) + 1); }
  const mal = R.rutas.filter(r => r.fam !== 'Cercanías' && r.src !== 'cercanias' && r.lab !== (cuenta.get([r.marca, r.o, r.d].join('|')) || 0));
  if (mal.length) throw new Error('analisis-trenes.json no cuadra con rutas.json en ' + mal.length + ' rutas: ' + mal.slice(0, 5).map(r => `${name(r)} (${r.marca}) ${r.lab} ≠ ${cuenta.get([r.marca, r.o, r.d].join('|')) || 0}`).join('; ')); }
const REC = recorridos({filas: velRows, VAR, FEAT, E, trenes: TR.trenes, MARCAS: TR.MARCAS, municipios: DEMO.municipalities.features, simplify, referencia: R.referencia});
// Para situar cada ruta: las provincias (dibujo ligero) y las capitales. Las usan también el mapa de tramos y el de rodeos.
Object.assign(REC, {
  provincias: DEMO.provinces.features.filter(f => !['Las Palmas', 'Santa Cruz de Tenerife', 'Balears, Illes', 'Illes Balears', 'Ceuta', 'Melilla'].includes(f.properties.name))
    .map(f => [f.properties.name, polysOf(f.geometry).map(p => simplify(p[0], .008).map(q)).filter(r => r.length > 4)]),
  capitales: caps.map(u => [u.name, ...q(u.coordinates)])
});
const lugarDe = new Map(TR.trenes.flatMap((t, k) => t[3].map((e, i) => [e, TR.salida.estaciones[TR.salida.trenes[k][3][i]][3]])));
const analisis = {
  version: 1, generado_con: 'tools/build-cabina-analisis.mjs', referencia: R.referencia,
  fuentes: {rutas: 'Horarios publicados (Renfe, OUIGO, iryo): tools/build-rutas.mjs', poblacion: 'INE · ' + densidad.fecha_poblacion + (densidad.provisional ? ' (provisional)' : '')},
  capitales, pares, velocidad, rodeo, paradas, espera, finde, horas, mapa: mapa.resumen, electrificacion, densidad, nucleos, cercanias_horas,
  demanda: demanda({cnmc: read('capas/cnmc.json'), mercado: read('capas/mercado.json'), trenes: TR.trenes, lugares: TR.salida.lugares, estaciones: e => lugarDe.get(e), MARCAS: TR.MARCAS})
};
const out = JSON.stringify(analisis) + '\n', outMap = JSON.stringify(mapa) + '\n', outTramos = JSON.stringify(rutasTramos) + '\n', outTrenes = JSON.stringify(TR.salida) + '\n', outRec = JSON.stringify(REC) + '\n';
if (process.argv.includes('--check')) {
  const same = f => fs.existsSync(f) && fs.readFileSync(f, 'utf8');
  if (same(OUT) !== out || same(OUT_MAP) !== outMap || same(OUT_TRAMOS) !== outTramos || same(OUT_TRENES) !== outTrenes || same(OUT_REC) !== outRec) { console.error('capas/analisis.json, analisis-mapa.json, rutas-tramos.json, analisis-trenes.json o analisis-recorridos.json no están al día: node tools/build-cabina-analisis.mjs'); process.exit(1); }
  console.log('capas/analisis.json, analisis-mapa.json, rutas-tramos.json, analisis-trenes.json y analisis-recorridos.json al día');
} else {
  fs.writeFileSync(OUT, out); fs.writeFileSync(OUT_MAP, outMap); fs.writeFileSync(OUT_TRAMOS, outTramos); fs.writeFileSync(OUT_TRENES, outTrenes); fs.writeFileSync(OUT_REC, outRec);
  console.log('Escrito capas/analisis.json', (out.length / 1024).toFixed(0) + ' KB · analisis-mapa.json', (outMap.length / 1024).toFixed(0) + ' KB · rutas-tramos.json', (outTramos.length / 1024).toFixed(0) + ' KB · analisis-trenes.json', (outTrenes.length / 1024).toFixed(0) + ' KB · analisis-recorridos.json', (outRec.length / 1024).toFixed(0) + ' KB');
  console.log('  recorridos', REC.rutas.length, '· sin dibujo', REC.rutas.filter(r => !r).length, '· sin tren', REC.rutas.filter(r => r && !r.p).length, '· tramos', REC.tramos.length);
  console.log('  capitales', capitales.length, '· rutas con velocidad', velRows.length, '· rodeo', rodeoRows.length, '· relaciones con paradas distintas', paradaRows.length, '· líneas de Cercanías con espera', espera.lineas.length);
  console.log('  red asignada', densidad.total.km, 'de', densidad.total.km_red, 'km · sin comunidad', densidad.total.km_sin_comunidad, 'km');
  console.log('  mapa', JSON.stringify(mapa.resumen));
  if (pasosFuera.length) console.log('  Cercanías: pasos entre estaciones sin recorrido', pasosFuera.length, '·', pasosFuera.reduce((a, x) => a + x[3], 0), 'trenes el miércoles', JSON.stringify(pasosFuera.slice(0, 8)));
}
