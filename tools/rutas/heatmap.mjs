/* Agregados por ruta y día. Conserva cada patrón de paradas: no supone que todos
   los trenes de una línea de Cercanías recorren la línea completa.
   `pasos` (solo si se pide): trenes por día entre cada parada y la siguiente que hace el tren, sumados los dos sentidos.
   Un tren semidirecto da un paso largo que salta estaciones: así no se pierde en los tramos por los que pasa sin parar. */
export function routeActivity(trains, stationIndex, week, conPasos = false) {
  const calls = new Map(), links = new Map(), pasos = new Map();
  for (const train of trains) {
    const days = week.map((day, i) => train.days.has(day) ? i : -1).filter(i => i >= 0);
    if (!days.length) continue;
    const stops = train.stops.map(code => stationIndex.get(code));
    for (const station of new Set(stops.filter(Number.isInteger))) {
      if (!calls.has(station)) calls.set(station, Array(7).fill(0));
      for (const day of days) calls.get(station)[day]++;
    }
    if (conPasos) {
      const at = stops.filter(Number.isInteger);
      for (let i = 1; i < at.length; i++) {
        const a = Math.min(at[i - 1], at[i]), b = Math.max(at[i - 1], at[i]), key = a + ':' + b;
        if (a === b) continue;
        if (!pasos.has(key)) pasos.set(key, Array(7).fill(0));
        for (const day of days) pasos.get(key)[day]++;
      }
    }
    const mask = days.reduce((value, day) => value | (1 << day), 0);
    for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
      // Conexión directa solo si se puede subir en el origen y bajar en el destino.
      if (train.board?.[i] === false || train.alight?.[j] === false) continue;
      const a = stops[i], b = stops[j];
      if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) continue;
      const key = a + ':' + b;
      links.set(key, (links.get(key) || 0) | mask);
    }
  }
  return {calls: [...calls].sort((a,b) => a[0]-b[0]),
    links: [...links].map(([key, mask]) => [...key.split(':').map(Number), mask]).sort((a,b) => a[0]-b[0] || a[1]-b[1]),
    ...(conPasos ? {pasos: [...pasos].map(([key, n]) => [...key.split(':').map(Number), n]).sort((a,b) => a[0]-b[0] || a[1]-b[1])} : {})};
}
