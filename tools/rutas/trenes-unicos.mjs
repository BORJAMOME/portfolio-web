/* Un tren, una vez. El GTFS nacional de Renfe publica muchos trenes en varios viajes con la misma marca y número:
   · copias enteras, con otros permisos de subida y bajada (Madrid–Badajoz, Madrid–Cáceres, Barcelona–Irun);
   · trozos del recorrido (el 00622 Barcelona–Vigo sale también como Barcelona–León, Lleida–Vigo…);
   · el mismo recorrido con alguna parada de más o de menos (Madrid–Jaén con y sin Linares-Baeza).
   Cada día se conserva el viaje más largo (por duración y, si empatan, por paradas) y se le unen los que caben en él:
   comparten al menos dos paradas, en el mismo orden y a la misma hora (las estancias se solapan: donde el trozo acaba
   solo consta la llegada). Una parada que el largo no tiene se le añade si cae entre dos suyas por hora y sin rodeo
   (RODEO); así no se pierde ninguna y dos ramas (Lorca–València y Cartagena–València) siguen siendo dos trenes, igual que
   los viajes con el mismo número a otra hora o que salen o acaban más allá de los extremos.
   Lo usan tools/build-rutas.mjs (tabla de rutas y retrasos) y tools/analisis/trenes.mjs. */
const RODEO = 1.3;   // medido el 29-12-2026: hasta 1,07 en paradas del mismo trayecto y desde 1,51 en las de otra rama

const km = (a, b) => { const r = Math.PI / 180, x = (b[0] - a[0]) * r * Math.cos((a[1] + b[1]) / 2 * r), y = (b[1] - a[1]) * r; return 6371 * Math.hypot(x, y); };

/* El viaje `k` con el viaje `t` dentro, o null si no cabe. `coord`: código de estación → [lon, lat]. */
export function unir(k, t, coord) {
  const e = {...k, stops: [...k.stops], times: [...k.times], lleg: [...k.lleg], board: k.board && [...k.board], alight: k.alight && [...k.alight]}, nuevas = [];
  let comunes = 0, ultima = -1;
  for (let i = 0; i < t.stops.length; i++) {
    const j = k.stops.indexOf(t.stops[i], ultima + 1);
    if (j < 0) { if (k.stops.includes(t.stops[i])) return null; nuevas.push(i); continue; }
    if (t.lleg[i] > k.times[j] || t.times[i] < k.lleg[j]) return null;
    if (e.board) e.board[j] ||= !!t.board?.[i];
    if (e.alight) e.alight[j] ||= !!t.alight?.[i];
    ultima = j; comunes++;
  }
  if (comunes < 2) return null;
  for (const i of nuevas) {
    const p = e.lleg.findIndex(h => h >= t.times[i]);
    if (p <= 0 || e.times[p - 1] > t.lleg[i]) return null;
    const a = coord(e.stops[p - 1]), x = coord(t.stops[i]), b = coord(e.stops[p]);
    if (!a || !x || !b || km(a, x) + km(x, b) > RODEO * km(a, b)) return null;
    e.stops.splice(p, 0, t.stops[i]); e.times.splice(p, 0, t.times[i]); e.lleg.splice(p, 0, t.lleg[i]);
    e.board?.splice(p, 0, !!t.board?.[i]); e.alight?.splice(p, 0, !!t.alight?.[i]);
  }
  return e;
}

/* → {trains, dropped, relaciones}: los trenes sin repetir; por cada viaje unido a otro, los días en que se ha unido; y las relaciones
   «marca|origen|destino» de esos viajes. Un viaje puede unirse unos
   días y circular solo otros. `gemelos` de cada tren: los viajes que lleva dentro, con sus días, para reconocerlos en el tiempo real. */
export function trenesUnicos(trains, coord) {
  const grupos = new Map(), out = [], dropped = [], relaciones = new Set();
  trains.forEach((t, i) => { if (!t.number || !t.days.size) { out.push([i, t]); return; }
    const k = t.marca + '|' + t.number; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
  for (const g of grupos.values()) {
    if (g.length < 2) { out.push([g[0], trains[g[0]]]); continue; }
    g.sort((a, b) => { const x = trains[a], y = trains[b]; return (y.arr - y.dep) - (x.arr - x.dep) || y.stops.length - x.stops.length || x.dep - y.dep || a - b; });
    // Los días en que circulan los mismos viajes dan el mismo resultado: se calcula una vez.
    const casos = new Map(); for (const d of new Set(g.flatMap(i => [...trains[i].days]))) { const v = g.filter(i => trains[i].days.has(d)), c = v.join(); if (!casos.has(c)) casos.set(c, {v, dias: new Set()}); casos.get(c).dias.add(d); }
    const finales = new Map(), unidos = new Map();
    for (const {v, dias} of casos.values()) {
      const largos = [];
      for (const i of v) {
        let en = null; for (const l of largos) { const e = unir(l.t, trains[i], coord); if (e) { l.t = e; en = l; break; } }
        if (!en) { largos.push({i, t: trains[i], dentro: []}); continue; }
        en.dentro.push(i); if (!unidos.has(i)) unidos.set(i, new Set()); for (const d of dias) unidos.get(i).add(d);
      }
      for (const {i, t, dentro} of largos) {
        const c = JSON.stringify([i, t.stops, t.board, t.alight]); if (!finales.has(c)) finales.set(c, {i, t: {...t, days: new Set()}, gemelos: new Map()});
        const f = finales.get(c); for (const d of dias) f.t.days.add(d);
        for (const x of dentro) { if (!f.gemelos.has(x)) f.gemelos.set(x, new Set()); for (const d of dias) f.gemelos.get(x).add(d); }
      }
    }
    for (const {i, t, gemelos} of finales.values()) out.push([i, gemelos.size ? {...t, gemelos: [...gemelos].map(([x, days]) => ({trip: trains[x].trip, days}))} : t]);
    for (const [i, dias] of unidos) { const t = trains[i]; dropped.push(dias); relaciones.add([t.marca, t.stops[0], t.stops.at(-1)].join('|')); }
  }
  return {trains: out.sort((a, b) => a[0] - b[0]).map(x => x[1]), dropped, relaciones};
}
