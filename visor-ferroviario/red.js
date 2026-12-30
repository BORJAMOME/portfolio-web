/* Red del visor en formato compacto (red.json, T-05 de la auditoría): los mismos datos que datos.json, que sigue siendo la
   fuente, guardados por columnas para descargar menos de la mitad. Lo genera y lo comprueba tools/visor/build-red.mjs.
     n        número de tramos; su id es la posición
     formas   listas de atributos, en su orden; `forma` dice cuál usa cada tramo: [forma, repeticiones, …]
     columnas un atributo por columna, solo de los tramos que lo tienen, seguidos:
                id     → prefijo + diferencia con el número anterior
                d, r   → diccionario de valores y [posición, repeticiones, …]
                v      → valores uno a uno
     puntos   puntos de cada tramo
     xy       lon, lat, lon, lat… en 1/escala de grado, como diferencia con el punto anterior
     resto    estaciones, contorno, regiones y ficha de datos.json, sin cambios
   decode() devuelve el mismo objeto que JSON.parse(datos.json), o lanza un error si algo no cuadra. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const mal = que => { throw new Error('red.json no es válido (' + que + ')'); };
  function repetidos(pares, total, que) {
    const out = new Array(total); let i = 0;
    for (let k = 0; k < pares.length; k += 2) { const v = pares[k], fin = i + pares[k + 1]; if (!(fin <= total)) mal(que); while (i < fin) out[i++] = v; }
    if (i !== total) mal(que);
    return out;
  }
  function decode(j) {
    if (j?.version !== VERSION) mal('versión');
    const {n, formas, columnas, puntos, xy, escala} = j, forma = repetidos(j.forma, n, 'atributos');
    if (puntos.length !== n || xy.length !== 2 * puntos.reduce((a, b) => a + b, 0)) mal('trazados');
    const total = {}; for (const f of forma) for (const k of formas[f] || mal('atributos')) total[k] = (total[k] || 0) + 1;
    const valores = {}, sig = {};
    for (const k in total) {
      const c = columnas[k] || mal(k); sig[k] = 0;
      if (c.d) valores[k] = repetidos(c.r, total[k], k).map(x => c.d[x]);
      else if (c.prefijo !== undefined) { let a = 0; valores[k] = c.v.map(x => c.prefijo + (a += x)); }
      else valores[k] = c.v;
      if (valores[k].length !== total[k]) mal(k);
    }
    const features = new Array(n); let q = 0, x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const coordinates = new Array(puntos[i]), properties = {};
      for (let p = 0; p < coordinates.length; p++) { x += xy[q++]; y += xy[q++]; coordinates[p] = [x / escala, y / escala]; }
      for (const k of formas[forma[i]]) properties[k] = valores[k][sig[k]++];
      features[i] = {type: 'Feature', id: i, geometry: {type: 'LineString', coordinates}, properties};
    }
    return {rail: {type: 'FeatureCollection', features}, ...j.resto};
  }
  const api = {VERSION, decode};
  if (typeof module !== 'undefined') module.exports = api;
  root.AtlasRed = api;
})(typeof window === 'undefined' ? globalThis : window);
