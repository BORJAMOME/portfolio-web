#!/usr/bin/env node
/* Control antes de publicar los datos regenerados (lo usa .github/workflows/rutas-semanal.yml).
   Compara los JSON nuevos con los del último commit y falla si una fuente se hunde de golpe: un GTFS vacío o
   corrupto, o una descarga a medias, no debe dejar la tabla sin trenes.
   Reglas: por fuente, trenes del laborable ≥ 60 % de los anteriores y rutas ≥ 70 %; Cabina, trenes ≥ 60 %;
   CNMC, mismos 5 corredores y un último trimestre igual o posterior.
   Cercanías, además, por núcleo (con ≥ 50 trenes a la semana antes): trenes de la semana ≥ 60 % de los anteriores y
   ningún día sin trenes si antes ese día tenía ≥ 20. Una caída de un núcleo se diluye en el total de la fuente: el GTFS
   del 25-11-2026 no traía trenes de Rodalies de lunes a viernes del 30-11 al 04-12 y Cercanías solo bajaba un 18 %.
   No se compara cada día con el mismo día anterior: un festivo entre semana baja el servicio sin que sea un error.
   iryo es un GTFS comunitario: si más de la mitad de los trenes que siguen cambian su salida o su llegada más de 30 minutos,
   se avisa para revisarlo a mano, sin parar la publicación (un cambio de horario real también lo haría).
     node tools/rutas/sanity.mjs           compara con HEAD
   Escribe un resumen en $GITHUB_STEP_SUMMARY si existe. */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const rel = f => 'visor-ferroviario/capas/' + f;
const now = f => JSON.parse(fs.readFileSync(path.join(ROOT, rel(f)), 'utf8'));
const before = f => { try { return JSON.parse(execFileSync('git', ['show', 'HEAD:' + rel(f)], {cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20})); } catch { return null; } };
const problems = [], lines = [];

const R = now('rutas.json'), R0 = before('rutas.json');
lines.push(`Semana de referencia: ${R.referencia.semana} (laborable ${R.referencia.laborable}).`, '', '| Fuente | Trenes laborable | Antes | Rutas | Antes | Horarios hasta |', '|---|---|---|---|---|---|');
for (const [k, t] of Object.entries(R.totales)) {
  const o = R0?.totales?.[k];
  lines.push(`| ${k} | ${t.lab} | ${o?.lab ?? '—'} | ${t.filas} | ${o?.filas ?? '—'} | ${R.fuentes[k]?.to ?? '—'} |`);
  if (o && o.lab > 0 && t.lab < .6 * o.lab) problems.push(`${k}: ${t.lab} trenes frente a ${o.lab} (caída de más del 40 %)`);
  if (o && o.filas > 0 && t.filas < .7 * o.filas) problems.push(`${k}: ${t.filas} rutas frente a ${o.filas} (caída de más del 30 %)`);
}
// Cercanías por núcleo: semana completa y días sin ningún tren.
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const porNucleo = X => { const m = new Map(); for (const r of X?.rutas || []) { if (r.src !== 'cercanias' || !r.nuc) continue;
  const d = m.get(r.nuc) || [0, 0, 0, 0, 0, 0, 0]; (r.dias || []).forEach((n, i) => d[i] += n); m.set(r.nuc, d); } return m; };
const nucAhora = porNucleo(R), nucAntes = porNucleo(R0), nucLineas = [];
for (const [nuc, d0] of nucAntes) {
  const sem0 = d0.reduce((a, b) => a + b, 0); if (sem0 < 50) continue;
  const d = nucAhora.get(nuc) || [0, 0, 0, 0, 0, 0, 0], sem = d.reduce((a, b) => a + b, 0);
  const vacios = DIAS.filter((_, i) => d0[i] >= 20 && d[i] === 0);
  if (sem < .6 * sem0) problems.push(`Cercanías ${nuc}: ${sem} trenes en la semana frente a ${sem0} (caída de más del 40 %)`);
  if (vacios.length) problems.push(`Cercanías ${nuc}: ningún tren el ${vacios.join(', ')} (antes, ${vacios.map(v => d0[DIAS.indexOf(v)]).join(', ')})`);
  if (sem < .6 * sem0 || vacios.length) nucLineas.push(`| ${nuc} | ${d.join(' · ')} | ${d0.join(' · ')} |`);
}
if (nucLineas.length) lines.push('', 'Núcleos de Cercanías con problemas (trenes de lunes a domingo):', '', '| Núcleo | Ahora | Antes |', '|---|---|---|', ...nucLineas);

const iryo = f => new Map((f?.iryo || []).map(([, n, , h]) => [n, [h[0], h.at(-1)]]));
const I = iryo(now('rutas-actividad.json')), I0 = iryo(before('rutas-actividad.json')), siguen = [...I].filter(([n]) => I0.has(n));
const movidos = siguen.filter(([n, h]) => h.some((x, i) => Math.abs(x - I0.get(n)[i]) > 30)).length;
if (siguen.length) lines.push('', `iryo: de los ${siguen.length} trenes que siguen, ${movidos} cambian su salida o su llegada más de 30 minutos.`);
if (movidos > siguen.length / 2) console.log(`::warning::iryo: ${movidos} de ${siguen.length} trenes cambian más de 30 minutos. Compara el GTFS comunitario con iryo.eu.`);

const C = now('cabina.json'), C0 = before('cabina.json');
if (C0?.oferta && C.oferta.trenes.lab < .6 * C0.oferta.trenes.lab) problems.push(`Cabina: ${C.oferta.trenes.lab} trenes frente a ${C0.oferta.trenes.lab}`);
const N = now('cnmc.json'), N0 = before('cnmc.json');
if (N.corredores.length !== 5) problems.push(`CNMC: ${N.corredores.length} corredores en vez de 5`);
if (N0 && N.ultimo_trimestre < N0.ultimo_trimestre) problems.push(`CNMC: último trimestre ${N.ultimo_trimestre}, anterior ${N0.ultimo_trimestre}`);
lines.push('', `Cabina: ${C.oferta.trenes.lab} trenes un laborable (antes ${C0?.oferta?.trenes?.lab ?? '—'}). CNMC: último trimestre ${N.ultimo_trimestre}.`);
for (const n of R.notas || []) lines.push('', '> ' + n);

const summary = (problems.length ? '## ❌ Datos de rutas: no se publican\n\n' + problems.map(p => '- ' + p).join('\n') + '\n\n' : '## ✅ Datos de rutas regenerados\n\n') + lines.join('\n') + '\n';
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
console.log(summary);
if (problems.length) process.exit(1);
