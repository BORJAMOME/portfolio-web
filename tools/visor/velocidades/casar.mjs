/* Cruces que comparten los generadores que llevan datos del RINF y de OpenStreetMap a los tramos del IGN
   (build-velocidades.mjs y build-electrificacion.mjs). */
const M = 111195, rad = Math.PI / 180;
export const dist = (a, b) => Math.hypot((a[0] - b[0]) * M * Math.cos((a[1] + b[1]) / 2 * rad), (a[1] - b[1]) * M);
const clave = p => p[0].toFixed(5) + "," + p[1].toFixed(5);

class Monticulo {
  constructor() { this.a = []; }
  mete(k, v) { const a = this.a; let i = a.push([k, v]) - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  saca() {
    const a = this.a, r = a[0], u = a.pop();
    if (a.length) { a[0] = u; for (let i = 0; ;) { let m = i; for (const h of [2 * i + 1, 2 * i + 2]) if (h < a.length && a[h][0] < a[m][0]) m = h; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return r;
  }
}

/* Grafo de la red IGN y camino más corto entre dos puntos de explotación del RINF. */
export function casador(rail) {
  const nodos = new Map(), xy = [], ady = [];
  const nodo = p => { const k = clave(p); let n = nodos.get(k); if (n === undefined) { n = xy.length; nodos.set(k, n); xy.push(p); ady.push([]); } return n; };
  rail.forEach((f, fid) => {
    const c = f.geometry.coordinates, a = nodo(c[0]), b = nodo(c.at(-1));
    if (a === b) return;
    ady[a].push([b, fid]); ady[b].push([a, fid]);
  });
  const CELDA = 0.02, malla = new Map();
  xy.forEach((p, n) => { const k = Math.floor(p[0] / CELDA) + "," + Math.floor(p[1] / CELDA); (malla.get(k) ?? malla.set(k, []).get(k)).push(n); });
  const cerca = (p, radio) => {
    const out = [], x = Math.floor(p[0] / CELDA), y = Math.floor(p[1] / CELDA);
    for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const n of malla.get(i + "," + j) || []) { const d = dist(p, xy[n]); if (d <= radio) out.push([n, d]); }
    return out;
  };
  // Camino entre dos puntos: los tramos de la línea cuestan su longitud; los demás, el triple. El enganche cuenta ×2.
  const RADIO = 900;
  function camino(A, B, linea, maxM) {
    const fin = new Map(cerca(B, RADIO)), coste = new Map(), previo = new Map(), h = new Monticulo();
    for (const [n, d] of cerca(A, RADIO)) { coste.set(n, d * 2); h.mete(d * 2, n); }
    let mejor = Infinity, meta = null;
    while (h.a.length) {
      const [c, n] = h.saca();
      if (c >= mejor || c > maxM * 3 + 4 * RADIO) break;
      if (c > coste.get(n)) continue;
      if (fin.has(n) && c + fin.get(n) * 2 < mejor) { mejor = c + fin.get(n) * 2; meta = n; }
      for (const [m, fid] of ady[n]) {
        const p = rail[fid].properties, cc = c + p.length_m * (p.line === linea ? 1 : 3);
        if (cc < (coste.get(m) ?? Infinity)) { coste.set(m, cc); previo.set(m, [n, fid]); h.mete(cc, m); }
      }
    }
    if (meta === null) return null;
    const fids = []; let largo = 0, propia = 0;
    for (let n = meta; previo.has(n);) { const [a, fid] = previo.get(n), l = rail[fid].properties.length_m; fids.push(fid); largo += l; if (rail[fid].properties.line === linea) propia += l; n = a; }
    return {fids, largo, propia};
  }
  return {camino};
}

/* Índice espacial de vías de OSM. valor(etiquetas) devuelve el dato, o null para no usar la vía. La función devuelta da
   el de la vía más próxima a un punto: a menos de 15 m, paralela y del mismo ancho. */
const G = 0.005;
export function indiceOsm(vias, valor) {
  const malla = new Map();
  for (const w of vias) {
    if (w.t.service) continue;
    const v = valor(w.t);
    if (v === null) continue;
    const anchos = (w.t.gauge || "").split(/[;,]/).map(Number).filter(Boolean);
    for (let i = 1; i < w.g.length; i++) {
      const a = w.g[i - 1], b = w.g[i], e = {a, b, v, anchos};
      for (let x = Math.floor(Math.min(a[0], b[0]) / G); x <= Math.floor(Math.max(a[0], b[0]) / G); x++)
        for (let y = Math.floor(Math.min(a[1], b[1]) / G); y <= Math.floor(Math.max(a[1], b[1]) / G); y++) { const k = x + "," + y; (malla.get(k) ?? malla.set(k, []).get(k)).push(e); }
    }
  }
  return function (p, dx, dy, ancho) {
    const sx = M * Math.cos(p[1] * rad), L = Math.hypot(dx * sx, dy * M); let mejor = 15, v = null;
    for (let x = Math.floor((p[0] - 15 / sx) / G); x <= Math.floor((p[0] + 15 / sx) / G); x++) for (let y = Math.floor((p[1] - 15 / M) / G); y <= Math.floor((p[1] + 15 / M) / G); y++)
      for (const e of malla.get(x + "," + y) || []) {
        if (ancho && e.anchos.length && !e.anchos.some(g => Math.abs(g - ancho) <= 10)) continue;
        const ax = (e.a[0] - p[0]) * sx, ay = (e.a[1] - p[1]) * M, ex = (e.b[0] - e.a[0]) * sx, ey = (e.b[1] - e.a[1]) * M, l2 = ex * ex + ey * ey;
        if (!l2 || Math.abs(dx * sx * ex + dy * M * ey) < 0.9 * L * Math.sqrt(l2)) continue;
        const t = Math.max(0, Math.min(1, -(ax * ex + ay * ey) / l2)), d = Math.hypot(ax + t * ex, ay + t * ey);
        if (d < mejor) { mejor = d; v = e.v; }
      }
    return v;
  };
}
