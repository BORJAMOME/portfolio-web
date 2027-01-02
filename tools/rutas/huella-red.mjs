/* Huella de la red IGN (datos.json) para los ficheros que señalan sus tramos por posición: si datos.json cambia de orden
   o de tramos sin regenerar un fichero, sus atributos irían a otro tramo. Cada generador guarda la huella con la que
   trabajó (`network`, o `meta.network` si el fichero tiene `meta`) y capas.js la compara antes de usarlo.
   Es la misma cuenta que hace tools/visor/servicios/preparar_capa_servicios.py para servicios.json. */
import {createHash} from 'node:crypto';

// Ficheros de visor-ferroviario/capas/ enlazados por posición, con el generador de cada uno.
export const POR_POSICION = {
  'servicios.json': 'tools/visor/servicios/preparar_capa_servicios.py',
  'turismo.json': 'preparar_capa_turismo.py (repositorio privado) y `network` de tools/rutas/huella-red.mjs en su meta',
  'ejes.json': 'tools/visor/build-ejes.mjs',
  'lineas.json': 'tools/visor/build-lineas.mjs',
  'velocidades.json': 'tools/visor/build-velocidades.mjs',
  'electrificacion.json': 'tools/visor/build-electrificacion.mjs',
  'en-obras.json': 'tools/visor/build-en-obras.mjs',
  'sin-tren.json': 'tools/visor/build-sin-tren.mjs',
  'trafico-tramos.json': 'tools/visor/trafico-tramos.mjs',
  'rutas-actividad.json': 'tools/build-rutas.mjs',
  'rutas-tramos.json': 'tools/build-cabina-analisis.mjs'
};
export const huella = rail => ({count: rail.length, order_sha256: createHash('sha256').update(rail.map(f => f.properties.id).join('\n')).digest('hex')});
export function comprobarRed(json, rail, nombre) {
  const n = json.network || json.meta?.network, h = huella(rail);
  if (!n) throw new Error(`capas/${nombre} no lleva la huella de la red: ${POR_POSICION[nombre]}`);
  if (n.count !== h.count || n.order_sha256 !== h.order_sha256) throw new Error(`capas/${nombre} es de otra red que datos.json: ${POR_POSICION[nombre]}`);
}
