/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/municipios.mjs: municipio de una coordenada y distancia a otro término municipal
   ─────────────────────────────────────────────────
   Límites del visor (capas/demografia.json: municipios del INE con geometría del IGN, simplificada). Sin red.
   ═══════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bounds, contains, polygons } from '../visor/build-cruces.mjs';
import { sameMuni } from './calidad.mjs';

export function leerMunicipios(root) {
  const F = JSON.parse(readFileSync(join(root, 'visor-ferroviario', 'capas', 'demografia.json'), 'utf8')).municipalities.features
    .map((f) => ({ id: f.properties.id, nombre: f.properties.name, provincia: f.properties.province, g: f.geometry, b: bounds(f.geometry) }));
  // población, mayores de 65 y renta del INE (capas/cruces-ine.json): el último año publicado de cada una
  const I = JSON.parse(readFileSync(join(root, 'visor-ferroviario', 'capas', 'cruces-ine.json'), 'utf8')), Y = I.meta.years;
  const last = (k) => Y.reduce((a, y, i) => (I.meta.coverage[y][k] ? i : a), 0), ip = last('p'), ir = last('r');
  const api = {
    ine: { poblacion: Y[ip], renta: Y[ir], label: 'INE: población a 1 de enero y Atlas de distribución de renta de los hogares' },
    /** Datos del municipio de la estación: el que indica su población si está a menos de 3 km y, si no, el de las coordenadas. */
    datos(lon, lat, poblacion) {
      const at = api.en(lon, lat); let m = at;
      if (!at || !sameMuni(poblacion, at.nombre)) m = F.find((x) => sameMuni(poblacion, x.nombre) && api.km(lon, lat, (n) => n === x.nombre) <= 3) || at;
      const d = m && I.rows[m.id]; if (!d) return null;
      return { ine: m.id, muni: m.nombre, habitantes: d.p[ip], mayores: Math.round(1000 * d.o[ip] / d.p[ip]) / 10, renta: d.r[ir] == null ? '' : d.r[ir] };
    },
    en: (lon, lat) => F.find((m) => contains([lon, lat], m.g, m.b)) || null,
    /** Kilómetros desde el punto al término más cercano de los que cumplen test(nombre); null si no hay ninguno. */
    km(lon, lat, test) {
      const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
      let best = null;
      for (const m of F) {
        if (!test(m.nombre)) continue;
        if (contains([lon, lat], m.g, m.b)) return 0;
        for (const p of polygons(m.g)) for (let i = 1; i < p[0].length; i++) {
          const ax = (p[0][i - 1][0] - lon) * kx, ay = (p[0][i - 1][1] - lat) * ky, dx = (p[0][i][0] - lon) * kx - ax, dy = (p[0][i][1] - lat) * ky - ay;
          const l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, d = Math.hypot(ax + t * dx, ay + t * dy);
          if (best === null || d < best) best = d;
        }
      }
      return best;
    },
  };
  return api;
}
