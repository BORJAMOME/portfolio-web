/* Actualización segura de fuentes y derivados del visor (especificación v3, sección 7 y G08).
   Se descarga o genera en un archivo temporal, se valida y solo entonces sustituye al anterior. Un fallo
   (HTTP distinto de 200, HTML inesperado, ZIP truncado, tablas esenciales que faltan, JSON incompleto o
   incompatible) conserva la última versión válida y devuelve el motivo. */
import fs from 'node:fs';
import {unzip} from '../rutas/gtfs.mjs';

const GTFS_ESSENTIAL = ['agency.txt', 'routes.txt', 'trips.txt', 'stops.txt', 'stop_times.txt'];

export function validate(kind, {status = 200, contentType = '', bytes, file, require = {}} = {}) {
  if (status !== 200) return {ok: false, reason: 'HTTP ' + status};
  if (!bytes || !bytes.length) return {ok: false, reason: 'respuesta vacía'};
  const head = bytes.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  if (/text\/html/i.test(contentType) || head.startsWith('<!doctype') || head.startsWith('<html')) return {ok: false, reason: 'HTML inesperado'};
  if (kind === 'gtfs') {
    if (bytes.readUInt32LE(0) !== 0x04034b50) return {ok: false, reason: 'no es un ZIP'};
    const tail = bytes.subarray(Math.max(0, bytes.length - 65557));
    if (tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) < 0) return {ok: false, reason: 'ZIP truncado'};
    let names;
    try { names = [...unzip(file).keys()]; } catch (e) { return {ok: false, reason: 'ZIP ilegible: ' + e.message}; }
    const missing = GTFS_ESSENTIAL.filter(n => !names.includes(n));
    if (!names.includes('calendar.txt') && !names.includes('calendar_dates.txt')) missing.push('calendar.txt o calendar_dates.txt');
    if (missing.length) return {ok: false, reason: 'faltan tablas esenciales: ' + missing.join(', ')};
    return {ok: true, tables: names};
  }
  if (kind === 'json') {
    let json;
    try { json = JSON.parse(bytes.toString('utf8')); } catch { return {ok: false, reason: 'JSON incompleto o malformado'}; }
    for (const [key, check] of Object.entries(require)) {
      if (!(key in (json || {}))) return {ok: false, reason: 'falta «' + key + '»'};
      if (typeof check === 'function' && !check(json[key], json)) return {ok: false, reason: 'derivado incompatible: «' + key + '»'};
    }
    return {ok: true, json};
  }
  return {ok: false, reason: 'tipo de fuente desconocido'};
}

/* Instala bytes en dest solo si validan. Devuelve {installed, reason, kept}. */
export function install(dest, bytes, kind, opts = {}) {
  const tmp = dest + '.tmp';
  fs.writeFileSync(tmp, bytes);
  const result = validate(kind, {...opts, bytes, file: tmp});
  if (!result.ok) {
    fs.rmSync(tmp, {force: true});
    return {installed: false, reason: result.reason, kept: fs.existsSync(dest)};
  }
  fs.renameSync(tmp, dest);
  return {installed: true, reason: null, kept: false};
}
