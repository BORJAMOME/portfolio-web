/* Recorrido de cada ruta de «velocidad» en orden, de la salida a la llegada, para la carrera en el mapa y el mapa de rodeos de
   Análisis de la oferta (capas/analisis-recorridos.json). Lo usa tools/build-cabina-analisis.mjs. Sin red.
   - tramos: dibujo de cada tramo entre dos paradas de la variante, una sola vez aunque lo compartan varias rutas. Enteros en 1e-4
     grados: el primer punto y, después, diferencias;
   - rutas: en el mismo orden que analisis.json · velocidad.rutas. t = tramos (n + 1; en negativo, al revés), tren = número del tren
     dibujado, p = sus paradas [estación, km de vía, llegada, salida] con los minutos desde las 0:00;
   - terminos: municipios que cruza cada tramo [km desde su comienzo, municipio]. */
const metros = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]) * 111320;
const dentro = (p, anillo) => { let c = false; for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) { const [xi, yi] = anillo[i], [xj, yj] = anillo[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };

export function recorridos({filas, VAR, FEAT, E, trenes, MARCAS, municipios, simplify, referencia}) {
  const REJ = .1, rejilla = new Map(), polis = g => g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const f of municipios) for (const pol of polis(f.geometry)) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of pol[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    const e = {n: f.properties.name, pol, a, b, c, d}; for (let i = Math.floor(a / REJ); i <= Math.floor(c / REJ); i++) for (let j = Math.floor(b / REJ); j <= Math.floor(d / REJ); j++) { const k = i + ':' + j; (rejilla.get(k) || rejilla.set(k, []).get(k)).push(e); } }
  const municipio = p => (rejilla.get(Math.floor(p[0] / REJ) + ':' + Math.floor(p[1] / REJ)) || []).find(e => p[0] >= e.a && p[0] <= e.c && p[1] >= e.b && p[1] <= e.d && dentro(p, e.pol[0]) && !e.pol.slice(1).some(h => dentro(p, h)))?.n;
  const nombres = [], deNombre = new Map(), idx = n => { let i = deNombre.get(n); if (i === undefined) deNombre.set(n, i = nombres.push(n) - 1); return i; };
  // Los ejes de un tramo vienen en orden, pero cada uno puede estar dibujado al revés.
  const junta = ids => { let out = []; ids.forEach((id, i) => { let g = FEAT[id].geometry.coordinates;
    if (out.length) { if (metros(out.at(-1), g.at(-1)) < metros(out.at(-1), g[0])) g = [...g].reverse(); }
    else if (ids[1] !== undefined) { const h = FEAT[ids[1]].geometry.coordinates, d = p => Math.min(metros(p, h[0]), metros(p, h.at(-1))); if (d(g[0]) < d(g.at(-1))) g = [...g].reverse(); }
    out = out.concat(out.length ? g.slice(1) : g); }); return out; };
  const tramos = [], terminos = [], largos = [], deTramo = new Map(), completos = [];
  const tramo = ids => { const alReves = ids[0] > ids.at(-1), k = (alReves ? [...ids].reverse() : ids).join(); let i = deTramo.get(k);
    if (i === undefined) { const g = junta(alReves ? [...ids].reverse() : ids); let km = 0, sig = 0, ult = null; const T = [];
      for (let j = 0; j < g.length; j++) { if (j) km += metros(g[j - 1], g[j]) / 1000; if (km >= sig || j === g.length - 1) { const m = municipio(g[j]); if (m && m !== ult) { T.push([Math.round(km * 10) / 10, idx(m)]); ult = m; } sig = km + .5; } }
      i = tramos.length; deTramo.set(k, i); completos.push(g); largos.push(km); terminos.push(T);
      const s = simplify(g, .0002).map(p => p.map(x => Math.round(x * 1e4))); tramos.push(s.flatMap((p, j) => j ? [p[0] - s[j - 1][0], p[1] - s[j - 1][1]] : p)); }
    return alReves ? -(i + 1) : i + 1; };
  const porRuta = new Map(); for (const t of trenes) { if (!(t[1] & 4)) continue; const k = [MARCAS[t[0]], t[3][0], t[3].at(-1)].join('|'); (porRuta.get(k) || porRuta.set(k, []).get(k)).push(t); }
  const rutas = filas.map(r => { const v = VAR.get(r.via.variante); if (!v?.legs?.length || v.legs.some(l => !l?.length)) return null;
    const t = v.legs.map(l => tramo(l)), cabos = k => { const c = completos[Math.abs(k) - 1]; return k < 0 ? [c.at(-1), c[0]] : [c[0], c.at(-1)]; };
    // Un tramo de un solo eje no dice hacia dónde va: se gira si así encaja con el anterior (el primero, con la estación de salida).
    t.forEach((k, i) => { const p0 = i ? cabos(t[i - 1])[1] : E[r.o].c, [a, b] = cabos(k); if (metros(p0, b) < metros(p0, a)) t[i] = -k; });
    const g = t.flatMap((k, i) => { const c = completos[Math.abs(k) - 1], x = k < 0 ? [...c].reverse() : c; return i ? x.slice(1) : x; });
    const ac = [0]; for (let i = 1; i < g.length; i++) ac.push(ac[i - 1] + metros(g[i - 1], g[i]) / 1000); const f = r.via.km / ac.at(-1);
    const cand = (porRuta.get([r.marca, r.o, r.d].join('|')) || []).sort((a, b) => Math.abs(a[4].at(-1) - a[4][0] - r.dur) - Math.abs(b[4].at(-1) - b[4][0] - r.dur) || a[4][0] - b[4][0]);
    const tren = cand[0]; if (!tren) return {t};
    // Km de cada parada: el punto del recorrido más próximo, siempre hacia delante. Una estación sin coordenadas o lejos de la vía se salta.
    let desde = 0; const n = tren[3].length, p = []; tren[3].forEach((e, i) => { const lle = tren[4][2 * i], sal = tren[4][2 * i + 1] ?? lle; if (!i || i === n - 1) { p.push([e, i ? r.via.km : 0, lle, sal]); return; } if (!E[e].c) return;
      let m = -1, md = 2500; for (let j = desde; j < g.length; j++) { const d = metros(g[j], E[e].c); if (d < md) { md = d; m = j; } } if (m < 0) return; desde = m; p.push([e, Math.round(10 * ac[m] * f) / 10, lle, sal]); });
    return {t, tren: tren[2], p}; });
  return {version: 1, generado_con: 'tools/build-cabina-analisis.mjs', referencia, municipios: nombres, estaciones: Object.fromEntries([...new Set(rutas.flatMap(r => r?.p?.map(x => x[0]) || []))].sort((a, b) => a - b).map(i => [i, [E[i].n, ...E[i].c.map(x => Math.round(x * 1e4) / 1e4)]])),
    tramos, km: largos.map(x => Math.round(x * 10) / 10), terminos, rutas};
}
