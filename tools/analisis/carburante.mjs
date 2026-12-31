#!/usr/bin/env node
/* Precio medio diario de la gasolina 95 y del gasóleo A en la península y Baleares (visor-ferroviario/capas/carburante.json).
   Media simple de las gasolineras que publica cada día el Geoportal del Ministerio (sin clave). Lo ejecuta una vez al día
   .github/workflows/retrasos-diario.yml: no usa ningún modelo de IA y, si el servicio no responde, se queda el último precio.
     node tools/analisis/carburante.mjs                      añade el precio de hoy, si falta
     node tools/analisis/carburante.mjs --historico <xlsx>   rehace la serie semanal con el Weekly Oil Bulletin (con Python, openpyxl)
   Pruebas: node --test tools/analisis/test-carburante.mjs */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath, pathToFileURL} from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'visor-ferroviario', 'capas', 'carburante.json');
const URL_HOY = 'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/';
const FUERA = ['05', '18', '19'];   // Canarias, Ceuta y Melilla: otros impuestos
const hoyMadrid = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'}).format(new Date());

/** Media de cada carburante. Lanza un error si faltan gasolineras o el precio no es creíble: es mejor no publicar que publicar mal. */
export function medias(json) {
  const L = (json.ListaEESSPrecio || []).filter(e => !FUERA.includes(e.IDCCAA)), de = k => L.map(e => Number(String(e[k] ?? '').replace(',', '.'))).filter(x => x > .5 && x < 4);
  const m = [de('Precio Gasolina 95 E5'), de('Precio Gasoleo A')].map(a => { if (a.length < 5000) throw new Error('solo ' + a.length + ' gasolineras con precio'); return Math.round(1000 * a.reduce((x, y) => x + y, 0) / a.length) / 1000; });
  return m;
}
/** Añade un día a la serie. Un salto de más del 15 % frente al último precio se rechaza. */
export function anade(d, fecha, [g, a]) {
  const ult = d.diario.at(-1) || d.semanal.at(-1); if (d.diario.at(-1)?.[0] >= fecha) return false;
  if (ult && [g / ult[1], a / ult[2]].some(r => r < .85 || r > 1.15)) throw new Error('el precio salta más de un 15 %: ' + JSON.stringify([ult, fecha, g, a]));
  d.diario.push([fecha, g, a]); d.actualizado = fecha; return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {version: 1, actualizado: null, generado_con: 'tools/analisis/carburante.mjs', unidad: '€/litro, con impuestos',
    fuentes: {semanal: 'Comisión Europea · Weekly Oil Bulletin (España)', diario: 'Ministerio para la Transición Ecológica · Geoportal de gasolineras'}, columnas: ['fecha', 'gasolina_95', 'gasoleo_a'], semanal: [], diario: []};
  const x = process.argv.indexOf('--historico');
  if (x > 0) { const py = `import sys,json,openpyxl
w=openpyxl.load_workbook(sys.argv[1],read_only=True,data_only=True)['Prices with taxes'];r=list(w.iter_rows(values_only=True));h=next(k for k in r if k and 'ES_price_with_tax_euro95' in k);a,b=h.index('ES_price_with_tax_euro95'),h.index('ES_price_with_tax_diesel')
print(json.dumps(sorted([str(k[0])[:10],round(k[a]/1000,3),round(k[b]/1000,3)] for k in r if hasattr(k[0],'year') and k[0].year>=2022 and isinstance(k[a],(int,float)) and isinstance(k[b],(int,float)))))`;
    d.semanal = JSON.parse(execFileSync('python', ['-I', '-W', 'ignore', '-c', py, process.argv[x + 1]], {encoding: 'utf8'})).filter(r => r[0] >= '2022-11'); d.actualizado ??= d.semanal.at(-1)[0]; }
  else { const fecha = hoyMadrid(); if (d.diario.at(-1)?.[0] === fecha) { console.log('Carburante: ya está el precio de hoy'); process.exit(0); }
    const r = await fetch(URL_HOY, {headers: {accept: 'application/json', 'user-agent': 'analisis-ferroviario/1.0'}, signal: AbortSignal.timeout(120000)}); if (!r.ok) throw new Error('HTTP ' + r.status);
    anade(d, fecha, medias(await r.json())); }
  fs.writeFileSync(OUT, JSON.stringify(d) + '\n'); console.log('Carburante:', JSON.stringify(d.diario.at(-1) || d.semanal.at(-1)), '· semanas', d.semanal.length);
}
