/* Datos de los simuladores de Análisis (analisis-oferta.html y analisis-demanda.html) que necesitan cada tren y no solo su ruta:
   - trenesParadas(): capas/analisis-trenes.json, los trenes de media y larga distancia de la semana de referencia con todas
     sus paradas y horas. Renfe y OUIGO salen de capas/horarios.json e iryo de rutas-actividad.json (tools/build-rutas.mjs);
   - cargaPorFranja(): trenes de cada eje IGN por marca y franja del día, para los filtros del mapa;
   - demanda(): punto de partida de los simuladores de demanda (CNMC e INE).
   Lo usa tools/build-cabina-analisis.mjs. Sin red. */
import {ouigoFromAtlas, trenesDeLaSemana} from '../build-rutas.mjs';
import {trenesUnicos} from '../rutas/trenes-unicos.mjs';

const MARCAS = ['AVE', 'AVE Euromed', 'Avlo', 'OUIGO', 'iryo', 'Avant', 'Avant Exprés', 'Intercity', 'Regional'];
const FAM = ['Alta velocidad', 'Alta velocidad', 'Alta velocidad', 'Alta velocidad', 'Alta velocidad', 'Avant', 'Avant', 'Intercity', 'Regional'];
const DE_RENFE = {'AVE': 'AVE', 'AVE EUROMED': 'AVE Euromed', 'AVLO': 'Avlo', 'AVANT': 'Avant', 'AVANT EXP': 'Avant Exprés', 'INTERCITY': 'Intercity', 'ALVIA': 'Intercity', 'REGIONAL': 'Regional'};
const metros = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320; };

export function trenesParadas({R, A, H, S, capitales}) {
  const W = A.referencia, E = R.estaciones, porCodigo = new Map(E.map((s, i) => [s.k, i]));
  const inicio = Date.parse(H.meta.start + 'T00:00:00Z'), bits = H.days.map(b => Buffer.from(b, 'base64'));
  const dia = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - inicio) / 864e5), K = W.map(dia);
  const mascara = cal => K.reduce((a, k, i) => a | (k >= 0 && k < bits[cal].length * 8 && (bits[cal][k >> 3] >> (k & 7)) & 1 ? 1 << i : 0), 0);
  const filas = [], sinEstacion = new Set();
  const mete = (marca, mask, num, codigos, horas) => {
    const est = codigos.map(c => porCodigo.get(c)); if (est.some(i => i === undefined)) { codigos.forEach((c, i) => est[i] === undefined && sinEstacion.add(c)); return; }
    filas.push([MARCAS.indexOf(marca), mask, num, est, horas]);
  };
  // Renfe: cada variante de servicios.json trae sus paradas; horarios.json, la hora de salida, el calendario y el perfil.
  const variante = new Map(S.variants.map(v => [v.id, v])), codigo = sid => S.stations[sid]?.official_id || sid.split(':')[1];
  for (const [id, viajes] of Object.entries(H.trips)) {
    if (!id.startsWith('renfe-national:')) continue;
    const marca = DE_RENFE[String(variante.get(id)?.published_brand || '').trim().toUpperCase()]; if (!marca) continue;   // CHARTER
    const paradas = H.calls[id].map(c => codigo(c[0]));
    for (const [t0, patron, cal, num] of viajes) { const mask = mascara(cal); if (!mask) continue;
      const p = H.patterns[patron], horas = [t0, t0, ...p.map(x => t0 + x), t0 + p.at(-1)];
      mete(marca, mask, num, paradas, horas); }
  }
  // Los viajes que son el mismo tren (copias y trozos del recorrido) se unen como en la tabla de rutas. Un rutas.json sin `unidos` es
  // anterior a esa regla: se deja como estaba para que cuadre con él.
  const brutos = filas.filter(f => f[1] & 4).length;
  if (R.fuentes.renfe.unidos !== undefined) {
    const par = (h, k) => h.filter((_, i) => i % 2 === k), {trains} = trenesUnicos(filas.map(([marca, mask, number, stops, h]) => ({marca, number, stops, lleg: par(h, 0), times: par(h, 1), dep: h[0], arr: h.at(-1), days: new Set([...K.keys()].filter(i => mask & 1 << i))})), i => E[i].c);
    filas.splice(0, Infinity, ...trains.map(t => [t.marca, [...t.days].reduce((a, i) => a | 1 << i, 0), t.number, t.stops, t.stops.flatMap((_, i) => [t.lleg[i], t.times[i]])]));
  }
  const unidosMiercoles = brutos - filas.filter(f => f[1] & 4).length;
  for (const [mask, num, est, horas] of trenesDeLaSemana(ouigoFromAtlas().trains.map(t => ({...t, lleg: t.times})), W)) mete('OUIGO', mask, num, est, horas);
  for (const [mask, num, est, horas] of A.iryo) mete('iryo', mask, num, est, horas);
  // Un mismo tren con calendarios partidos (un tramo de fechas cada uno) se une en una sola fila.
  const unidos = new Map();
  for (const f of filas) { const k = JSON.stringify([f[0], f[2], f[3], f[4]]), x = unidos.get(k); if (x) x[1] |= f[1]; else unidos.set(k, f); }
  const trenes = [...unidos.values()].sort((a, b) => a[4][0] - b[4][0] || a[0] - b[0] || String(a[2]).localeCompare(String(b[2])) || a[1] - b[1] || a[3][0] - b[3][0]);
  // Lugares: una capital reúne sus estaciones (a ≤ 12 km, la misma regla que oferta.json); el resto, cada estación.
  const usadas = [...new Set(trenes.flatMap(t => t[3]))].sort((a, b) => a - b), re = new Map(usadas.map((i, k) => [i, k]));
  const lugares = [], deCapital = new Map(), estaciones = usadas.map(i => { const e = E[i]; let mejor = null, bd = 12000;
    if (e.c) for (const c of capitales) { const d = metros(e.c, c.coordinates); if (d < bd) { bd = d; mejor = c; } }
    let l; if (mejor) { l = deCapital.get(mejor.id); if (l === undefined) { l = lugares.push([mejor.name, mejor.population]) - 1; deCapital.set(mejor.id, l); } } else l = lugares.push([e.n, 0]) - 1;
    return [e.n, e.c ? Math.round(e.c[0] * 1e4) / 1e4 : null, e.c ? Math.round(e.c[1] * 1e4) / 1e4 : null, l]; });
  // Horas en diferencias: ocupa menos y se deshace con una suma.
  const salida = {version: 1, generado_con: 'tools/build-cabina-analisis.mjs', referencia: R.referencia, marcas: MARCAS, familias: FAM, sin_llegada: [MARCAS.indexOf('OUIGO')], lugares, estaciones,
    trenes: trenes.map(([m, d, n, e, h]) => [m, d, n, e.map(i => re.get(i)), h.slice(1).map((x, i) => i ? x - h[i] : x).slice(0, -1)])};
  return {salida, trenes, MARCAS, sinEstacion: [...sinEstacion], delMiercoles: trenes.filter(t => t[1] & 4).map(t => [t[0], t[3][0], t[3].at(-1)]), unidos: unidosMiercoles};
}

/* Franjas del mapa: minuto de comienzo de cada una. */
export const FRANJAS = [['Antes de las 7', 0], ['7–10 h', 420], ['10–14 h', 600], ['14–17 h', 840], ['17–20 h', 1020], ['Desde las 20', 1200]];
export const GRUPOS = ['AVE', 'Avlo', 'OUIGO', 'iryo', 'Avant', 'Intercity', 'Regional'];
const grupoDe = marca => { const g = GRUPOS.indexOf(marca.replace(/ (Euromed|Exprés)$/, '')); return g < 0 ? GRUPOS.indexOf('Regional') : g; };   // R11, R15…: regionales de Rodalies
const franjaDe = m => { const x = m % 1440; let f = 0; FRANJAS.forEach(([, a], i) => { if (x >= a) f = i; }); return f; };
/* Acumula en cada eje los trenes de una fila de rutas.json por grupo y franja. La hora de paso se interpola entre la salida y la
   llegada según lo cerca que cae el punto medio del eje de cada extremo: basta para franjas de varias horas. */
export function cargaPorFranja() {
  const carga = new Map();
  return {
    suma(ids, r, tiempos, E, medio) {
      const g = grupoDe(r.marca), o = E[r.o].c, d = E[r.d].c;
      for (const f of ids) { const m = medio(f), a = metros(o, m), b = metros(m, d), u = a / (a + b || 1);
        let v = carga.get(f); if (!v) carga.set(f, v = new Uint16Array(GRUPOS.length * FRANJAS.length));
        for (const [dep, dur] of tiempos) v[g * FRANJAS.length + franjaDe(dep + dur * u)]++; }
    },
    // Tabla de perfiles distintos ([casilla, trenes, casilla, trenes…]) y el de cada eje.
    perfiles() { const lista = [], idx = new Map(), de = new Map();
      for (const [f, v] of [...carga].sort((a, b) => a[0] - b[0])) { const p = []; v.forEach((n, i) => { if (n) p.push(i, n); }); const k = p.join(); let i = idx.get(k); if (i === undefined) idx.set(k, i = lista.push(p) - 1); de.set(f, i); }
      return {lista, de}; }
  };
}

/* Demanda. Modelo de coste generalizado de la CNMC (INF/DTSP/269/25, anexo): cuota = e^(−λ·CG) ÷ Σ e^(−λ·CG), con λ = 0,0345 y un
   valor del tiempo de 15 €/h (30 negocios, 8 ocio). Cuotas del tren (teóricas, las calcula su modelo: no hay datos reales del coche) y costes de tren y coche: leídos en sus gráficos
   (la CNMC no publica la tabla), con ±1 € y ±0,5 puntos de lectura. */
const CNMC = {informe: 'INF/DTSP/269/25', url: 'https://www.cnmc.es/expedientes/infdtsp26925', lambda: .0345, valor_tiempo: 15, ocio: 8, negocios: 30, ocupacion_coche: 1.68, horas_utiles: 16,
  //              cuota del tren · tren: dinero, tiempo · coche: dinero, tiempo (€ por viajero y sentido, 2024)
  rutas: {'Madrid-Barcelona': [64, 57, 66, 35.5, 121.5], 'Madrid-Sevilla': [47.2, 60, 65, 30, 97], 'Madrid-Málaga': [45.6, 57, 71, 30, 99.5], 'Madrid-Valencia': [44.7, 38, 57, 20, 71.5], 'Madrid-Alicante': [40, 40, 70.5, 24, 79.5]}};
export function demanda({cnmc, mercado, trenes, lugares, estaciones, MARCAS}) {
  const lugar = n => { const k = lugares.findIndex(l => l[1] && l[0].startsWith({Valencia: 'València', Alicante: 'Alacant'}[n] || n)); if (k < 0) throw new Error('Demanda: no hay lugar para ' + n); return k; }, mediana = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  const corredores = Object.entries(CNMC.rutas).map(([ruta, [cuota, tm, tt, cm, ct]]) => {
    const destino = ruta.split('-')[1], K = cnmc.corredores.find(c => c.corredor.startsWith(ruta)), a = K.a2025, ops = Object.values(a.operadores), pl = ops.reduce((s, o) => s + o.plazas, 0);
    const O = lugar('Madrid'), D = lugar(destino), dur = [];
    for (const [m, mask, , est, h] of trenes) { if (!(mask & 4) || !['AVE', 'Avlo', 'OUIGO', 'iryo', 'AVE Euromed'].includes(MARCAS[m])) continue;
      const i = est.findIndex(e => estaciones(e) === O), j = est.findIndex(e => estaciones(e) === D); if (i >= 0 && j > i) dur.push(h[2 * j] - h[2 * i + 1]); }
    return {ruta, corredor: K.corredor, viajeros: a.viajeros, ocupacion: Math.round(10 * ops.reduce((s, o) => s + o.plazas * o.ocupacion, 0) / pl) / 10,
      precio: cnmc.precio_2025.find(p => p.trayecto === ruta).Total, frecuencias: dur.length, minutos: mediana(dur), cuota, tren: [tm, tt], coche: [cm, ct]};
  });
  const s = mercado.viajeros.series;
  return {modelo: {...CNMC, rutas: undefined}, anio: 2025, corredores, meses: Object.fromEntries([['av', 'av'], ['media', 'media'], ['resto_ld', 'resto_ld']].map(([k, x]) => [k, {nombre: s[x].nombre, cod: s[x].cod, meses: s[x].meses.filter(([m]) => m >= '2018-01')}])), hasta: mercado.viajeros.ultimo};
}
