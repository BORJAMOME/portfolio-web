/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/oferta.mjs: qué trenes paran en cada estación, según los horarios de la semana de referencia
   ─────────────────────────────────────────────────
   Lee lo que genera tools/build-rutas.mjs cada semana y lo cruza SIEMPRE por código de estación: dos códigos distintos
   nunca se funden (Puertollano 37300 y 37700, Medina del Campo 10500 y 08240…).
   · capas/estaciones-oferta.json → paradas del laborable, sábado y domingo, primer y último tren (el día empieza a las 04:00)
   · capas/rutas.json y rutas-actividad.json → servicios, operadores y líneas de Cercanías de toda la semana
   ═══════════════════════════════════════════════ */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (root, f) => JSON.parse(readFileSync(join(root, 'visor-ferroviario', 'capas', f), 'utf8'));
export const hhmm = (min) => (min == null ? '' : String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'));

/** → { ref: { semana, laborable, sabado, domingo }, by: { código: { nombre, lon, lat, paradas, sabado, domingo, destinos, semana, primero, ultimo, servicios, operadores, lineas } } } */
export function leerOferta(root) {
  const O = read(root, 'estaciones-oferta.json'), R = read(root, 'rutas.json'), A = read(root, 'rutas-actividad.json');
  for (const k of ['laborable', 'sabado', 'domingo']) if (O.referencia[k] !== R.referencia[k]) throw new Error('estaciones-oferta.json y rutas.json no son de la misma semana');
  const by = {};
  const at = (k, n, c) => by[k] || (by[k] = { nombre: n, lon: c[0], lat: c[1], paradas: 0, sabado: 0, domingo: 0, destinos: 0, semana: false, primero: '', ultimo: '', servicios: new Set(), operadores: new Set(), lineas: new Set() });
  O.fichas.forEach((f) => {
    const [k, n, lon, lat] = O.estaciones[f[0]], s = at(k, n, [lon, lat]);
    s.paradas = f[1]; s.sabado = f[2]; s.domingo = f[3]; s.destinos = f[9]; s.semana = true; s.primero = hhmm(f[4]); s.ultimo = hhmm(f[5]);
  });
  R.rutas.forEach((r) => {
    const act = A.rutas[r.id]; if (!act) return;
    act.calls.forEach(([i, dias]) => {
      if (!dias.some(Boolean)) return;
      const e = R.estaciones[i], s = at(e.k, e.n, e.c);
      s.semana = true; s.operadores.add(r.op);
      if (r.op === 'Renfe') s.servicios.add(r.fam);   // OUIGO e iryo se ven en «Operadores»
      if (r.nuc && r.marca) s.lineas.add(r.marca);
    });
  });
  return { ref: R.referencia, by };
}
