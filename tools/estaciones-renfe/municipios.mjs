/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/municipios.mjs: municipio de una coordenada y distancia a otro término municipal
   ─────────────────────────────────────────────────
   Límites del visor (capas/demografia.json: municipios del INE con geometría del IGN, simplificada). Sin red.
   ═══════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bounds, contains, polygons } from '../visor/build-cruces.mjs';

export function leerMunicipios(root) {
  const F = JSON.parse(readFileSync(join(root, 'visor-ferroviario', 'capas', 'demografia.json'), 'utf8')).municipalities.features
    .map((f) => ({ id: f.properties.id, nombre: f.properties.name, provincia: f.properties.province, g: f.geometry, b: bounds(f.geometry) }));
  return {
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
}
