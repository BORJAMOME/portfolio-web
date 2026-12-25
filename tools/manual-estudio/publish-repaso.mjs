/* ═══════════════════════════════════════════════
   tools/manual-estudio/publish-repaso.mjs: sube las tarjetas del Repaso a tu Supabase (tabla fc_tarjetas, privada con RLS)
   ─────────────────────────────────────────────────
     node tools/manual-estudio/publish-repaso.mjs --src <carpeta> --dry-run       valida y cuenta (sin red ni contraseña)
     node tools/manual-estudio/publish-repaso.mjs --src <carpeta>                 valida y sube (upsert por id)
     node tools/manual-estudio/publish-repaso.mjs --src <carpeta> --prune --yes   además quita de la base las tarjetas que ya no están
   Origen: la carpeta LOCAL del manual, fuera de este repositorio (--src o la variable ME_SRC). Su tarjetas/exporta.mjs valida el
   contenido y devuelve [{ id: 'conf:base' | 'card:<id>', pos, data }]; aquí se comprueba que la web sepa pintarlo.
   No toca me_docs (el manual) ni fc_intentos (tus respuestas). Mismo acceso que publish.mjs: ME_EMAIL y la contraseña en el terminal.
   ═══════════════════════════════════════════════ */
import { existsSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { login, askPassword } from './publish.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { ERRORES } = createRequire(import.meta.url)('../../manual-estudio/repaso-calc.js');
const FIGURAS = ['vias', 'asientos', 'perfil', 'regla', 'barras', 'filas', 'lineas', 'horario', 'mapa', 'anchos', 'pila', 'tabla', 'flujo', 'perfiles'];

/* Lo que la web da por hecho de cada documento. Devuelve la lista de errores. */
export function revisa(docs) {
  const mal = [], cards = docs.filter((d) => d.id.startsWith('card:')), ids = new Set(cards.map((d) => d.data.id)), conf = docs.find((d) => d.id === 'conf:base')?.data;
  if (!conf || !Object.keys(conf.bloques || {}).length) mal.push('falta conf:base con los bloques');
  if (new Set(docs.map((d) => d.id)).size !== docs.length) mal.push('hay ids repetidos');
  for (const { id, pos, data: t } of docs) {
    if (!/^(card|conf):[a-z0-9-]{1,80}$/.test(id) || !Number.isInteger(pos)) mal.push(`${id}: id o posición no válidos`);
    if (Buffer.byteLength(JSON.stringify(t)) > 190000) mal.push(`${id}: demasiado grande`);
    if (!id.startsWith('card:')) continue;
    const e = (m) => mal.push(`${t.id}: ${m}`);
    if (`card:${t.id}` !== id) e('su id no coincide con el de la fila');
    if (![1, 2, 3, 4].includes(t.nivel)) e('nivel'); if (!conf?.bloques?.[t.bloque]) e('bloque desconocido'); if (!['u', 'm'].includes(t.tipo)) e('tipo');
    for (const r of t.requiere || []) if (!ids.has(r)) e(`requiere «${r}», que no existe`);
    for (const r of t.refs || []) if (!conf?.apartados?.[r]) e(`apartado «${r}» sin título`);
    if (!t.refs?.length) e('sin apartado del manual');
    for (const c of t.caras?.length ? t.caras.map((x) => ({ ...t, ...x })) : [t]) {
      if (!c.q || !c.regla || !c.exp) e('falta la pregunta, la regla o la explicación');
      const ops = c.ops || [], buenas = ops.filter((o) => o.ok).length;
      if (ops.length < 2 || ops.length > 4 || (t.tipo === 'u' ? buenas !== 1 : buenas < 2)) e('número de respuestas');
      if (new Set(ops.map((o) => o.t)).size !== ops.length) e('respuestas repetidas');
      if (ops.some((o) => typeof o.t !== 'string' || !o.t || !o.por || (!o.ok && !ERRORES[o.err]))) e('una respuesta sin texto, sin porqué o sin tipo de error');
      for (const f of [c.fig, c.fig2]) if (f && !FIGURAS.includes(f.tipo)) e(`figura «${f.tipo}» desconocida`);
    }
  }
  return mal;
}
const falla = async (r, que) => { const t = await r.text(); let c = ''; try { c = JSON.parse(t).code || ''; } catch { /* sin detalle */ } return new Error(`${que} (HTTP ${r.status}${c ? `, ${c}` : ''}). ¿Ejecutaste supabase/manual-estudio-repaso.sql?`); };

export async function sube(docs, { url, headers, prune, log = console.log }) {
  const base = `${url}/rest/v1/fc_tarjetas`, sobran = [], keep = new Set(docs.map((d) => d.id));
  for (let n = 0; ;) {   // antes de escribir: si la tabla no existe, no se sube nada
    const r = await fetch(`${base}?select=id&order=id.asc&limit=1000&offset=${n}`, { headers }); if (!r.ok) { if (n && r.status === 416) break; throw await falla(r, 'No se pudo leer la base'); }
    const p = await r.json(); if (!p.length) break; n += p.length; sobran.push(...p.map((x) => x.id).filter((id) => !keep.has(id)));
  }
  for (let i = 0; i < docs.length; i += 50) {
    const lote = docs.slice(i, i + 50).map((d) => ({ ...d, updated_at: new Date().toISOString() }));
    const r = await fetch(`${base}?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(lote) });
    if (!r.ok) throw await falla(r, 'La base rechazó la subida');
    log(`  subidos ${i + lote.length}/${docs.length}`);
  }
  if (sobran.length) log(`${prune ? 'Se quitan' : 'En la base hay'} ${sobran.length} que ya no están en tus archivos: ${sobran.join(', ')}${prune ? '' : '. Para quitarlas, repite con --prune --yes.'}`);
  if (prune) for (const id of sobran) { const r = await fetch(`${base}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers }); if (!r.ok) throw await falla(r, `No se pudo quitar «${id}»`); }
  return { subidos: docs.length, sobran: sobran.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), i = args.indexOf('--src'), dado = i > -1 ? args[i + 1] : process.env.ME_SRC;
  try {
    if (!dado) throw new Error('Indica la carpeta del manual: --src <ruta> (o la variable ME_SRC).');
    const src = resolve(dado), mod = join(src, 'tarjetas', 'exporta.mjs');
    if (src === ROOT || src.startsWith(ROOT + sep)) throw new Error('La carpeta de origen está dentro del repositorio público: muévela fuera antes de publicar.');
    if (!existsSync(mod)) throw new Error('No encuentro tarjetas/exporta.mjs en esa carpeta.');
    const prune = args.includes('--prune'); if (prune && !args.includes('--yes')) throw new Error('--prune quita de la base lo que no esté en tus archivos. Repite con --yes si es lo que quieres.');
    process.env.PORTFOLIO_WEB ||= ROOT;   // el validador de esa carpeta usa el publish.mjs de este repositorio
    const docs = await (await import(pathToFileURL(mod).href)).exporta(), mal = revisa(docs);
    if (mal.length) throw new Error(`Las tarjetas no validan y no se sube nada:\n  ${mal.join('\n  ')}`);
    const c = docs.filter((d) => d.id.startsWith('card:')), nv = [1, 2, 3, 4].map((n) => c.filter((d) => d.data.nivel === n).length);
    console.log(`${c.length} tarjetas (niveles 1 a 4: ${nv.join(', ')}), ${Math.round(Buffer.byteLength(JSON.stringify(docs)) / 1024)} KB.`);
    if (args.includes('--dry-run')) console.log('Simulacro: no se ha tocado la base (sin red).');
    else {
      const env = { ...process.env }; if (!env.ME_PASSWORD) env.ME_PASSWORD = await askPassword();
      const r = await sube(docs, { ...(await login(env)), prune });
      console.log(`✓ Subidos ${r.subidos} documentos. Abre #/estudio/repaso en el área privada.`);
    }
  } catch (e) { console.error('✗ ' + e.message); process.exitCode = 1; }   // no process.exit(): en Windows, salir con conexiones abiertas puede abortar Node
}
