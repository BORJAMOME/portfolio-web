/* Red IGN del visor con las mismas correcciones que aplica atlas.js al cargar, para que Cabina, la tabla de rutas y el
   visor midan la red igual:
   - ancho completado (capas/ancho.json · applyGauge): Adif, IGN mixto, red métrica y topología;
   - electrificación y ancho de la línea de Adif donde el IGN no los da (capas/lineas-adif.json · relleno, fillFromLine);
   - electrificación en la que RINF y OpenStreetMap coinciden contra el IGN (capas/electrificacion.json · applyElectric);
   - trazados del IGN sin abrir (capas/en-obras.json): fuera de `rail`, porque no son red existente;
   - clasificación con las reglas del visor (filtros.js · AtlasFilters.prepare) y ámbito peninsular (capas-config.js).
   Uso: const {datos, rail, obras, F, C, CFG} = loadRed(V); `datos.rail.features[fid]` conserva el índice que usan los
   recorridos de servicios.json (`edges`). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function visorModules(V) {
  const ctx = {console};
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['filtros.js', 'cartography.js', 'capas-config.js']) vm.runInContext(fs.readFileSync(path.join(V, f), 'utf8'), ctx, {filename: f});
  return {F: ctx.AtlasFilters, C: ctx.AtlasCartography, CFG: ctx.AtlasConfig};
}

// electrificacion: false deja la del IGN y la línea de Adif (la necesita el generador de electrificacion.json).
export function loadRed(V, {electrificacion = true} = {}) {
  const read = f => JSON.parse(fs.readFileSync(path.join(V, f), 'utf8'));
  const {F, C, CFG} = visorModules(V);
  const datos = read('datos.json'), ancho = read('capas/ancho.json'), adif = read('capas/lineas-adif.json');
  const gaugeFix = new Map();
  for (const [key, ids] of Object.entries(ancho.groups)) { const [value, src] = key.split('|'); if (value === 'unknown') continue; for (const id of ids) gaugeFix.set('FFCC_TR' + id, [value, src]); }
  const elec = new Map();
  if (electrificacion) {
    const j = read('capas/electrificacion.json');
    if (j.red !== datos.rail.features.length) throw new Error('capas/electrificacion.json es de otra red: node tools/visor/build-electrificacion.mjs');
    for (const v of ['yes', 'no']) { let i = 0; for (const d of j.tramos[v]) elec.set(i += d, v === 'yes'); }
  }
  for (const [fid, f] of datos.rail.features.entries()) {
    const p = f.properties, x = gaugeFix.get(p.id); if (x) { p.gauge_fix = x[0]; p.gauge_src = x[1]; }
    const r = adif.relleno?.[p.id];
    if (r) {
      if ('e' in r && (p.electrified === null || p.electrified === undefined)) { p.electrified = r.e === 1; p.fill_e = 1; }
      if ('g' in r && !(p.nominalgauge > 0)) { p.nominalgauge = r.g; p.fill_g = 1; }
    }
    if (elec.has(fid)) p.electrified = elec.get(fid);
    F.prepare(f);
  }
  // Toda España, islas incluidas: peninsular() solo sirve para rótulos y encuadres (v3, MAP 09).
  const obras = read('capas/en-obras.json'), sinAbrir = new Set();
  if (obras.red !== datos.rail.features.length) throw new Error('capas/en-obras.json es de otra red: node tools/visor/build-en-obras.mjs');
  for (const l of [obras.hermes, ...obras.obras]) { let i = 0; for (const d of l.tramos) sinAbrir.add(i += d); }
  const rail = datos.rail.features.filter((f, i) => !sinAbrir.has(i));
  return {datos, rail, obras, ancho, F, C, CFG};
}
