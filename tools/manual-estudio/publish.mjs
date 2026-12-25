/* ═══════════════════════════════════════════════
   tools/manual-estudio/publish.mjs: sube el «Manual de estudio» a tu Supabase (tabla me_docs, privada con RLS)
   ─────────────────────────────────────────────────
     node tools/manual-estudio/publish.mjs --src <carpeta> --dry-run   valida y enseña qué subiría (sin red ni contraseña)
     node tools/manual-estudio/publish.mjs --src <carpeta>             valida y sube (upsert por id)
     node tools/manual-estudio/publish.mjs --src <carpeta> --prune --yes   además borra de la base lo que ya no está en los archivos
       Antes de escribir nada enseña la lista, guarda una copia completa en <carpeta>/.publicaciones/borrados-<fecha>.json
       y pide confirmación. Si la lista incluye capítulos completos se detiene salvo con --borrar-capitulos (y, en
       terminal, escribiendo BORRAR): un capítulo que solo está en la base no se pierde por un --prune rutinario.
     node tools/manual-estudio/publish.mjs --restaurar <copia.json>        vuelve a subir lo que guardó --prune (no borra nada)
   Origen del contenido: una carpeta LOCAL fuera de este repositorio con content.js, capitulos.js e indicadores.js, tal como
   los genera su build.py, y opcionalmente docs-extra.json: documentos ya preparados ([{id, kind, pos, data}], el mismo
   formato de la tabla) que se suben tal cual, para contenido que no sale de build.py. Se indica con --src <ruta> o con la variable ME_SRC (no hay ruta por defecto: el nombre de la
   carpeta no debe quedar en este repositorio público).
   Usa el MISMO acceso que la web: inicia sesión como tú con la clave pública y escribe a través de las políticas RLS de
   supabase/manual-estudio.sql. No hace falta la service_role.
   Contraseña: ME_PASSWORD o, mejor, el prompt que sale al ejecutarlo en tu terminal (no se muestra). Sin terminal
   interactivo (p. ej. dentro de una sesión de Claude Code) y sin ME_PASSWORD, no sube: es a propósito.
   ═══════════════════════════════════════════════ */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { segundoFactor } from '../segundo-factor.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_BYTES = 380000;   // la tabla admite < 400000 por documento

function fromShell(name) {
  const m = new RegExp(`var ${name} = '([^']+)'`).exec(readFileSync(join(ROOT, 'area-privada.js'), 'utf8'));
  return m ? m[1] : null;
}
const j = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : {}; } catch { return {}; } };
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'x';

/* Carga los tres archivos de datos (scripts de navegador con «var …») en un contexto aislado.
   glosario.js es opcional: si existe, aporta el glosario completo (GFAM, SIGLAS, GTERMS, GVIS, GMERGE). */
export function loadSource(src) {
  const files = ['content.js', 'capitulos.js', 'indicadores.js'].map((f) => join(src, f));
  files.forEach((f) => { if (!existsSync(f)) throw new Error(`No encuentro ${f}. Ejecuta antes «python build.py» en la carpeta del manual.`); });
  const code = files.map((f) => readFileSync(f, 'utf8')).join('\n;\n') +
    '\n;({ MANUAL, BLOCKS, GLOSS, TOPICS, BOOK, INDIC: typeof INDIC === "undefined" ? [] : INDIC, INDFAM: typeof INDFAM === "undefined" ? [] : INDFAM })';
  const d = vm.runInNewContext(code, {}, { timeout: 5000 });
  const g = join(src, 'glosario.js');
  d.GLOSARIO = null;
  if (existsSync(g)) {
    const sb = {}; sb.window = sb;
    vm.runInNewContext(readFileSync(g, 'utf8'), sb, { timeout: 5000 });
    d.GLOSARIO = { GFAM: sb.GFAM || [], SIGLAS: sb.SIGLAS || [], GTERMS: sb.GTERMS || [], GVIS: sb.GVIS || {}, GMERGE: sb.GMERGE || {} };
    d.GLOSARIO.IMG = svgImages(src, d.GLOSARIO.GVIS);
    mergeContext(src, d);
  }
  const x = join(src, 'docs-extra.json');
  d.EXTRA = existsSync(x) ? JSON.parse(readFileSync(x, 'utf8')) : [];
  return d;
}

/* Contexto ampliado del glosario (opcional): glosario-contexto.js define GCTX = { <id>: { k, c, e, r } }.
   c = «En contexto», e = «Ejemplo», r = ids de entradas relacionadas, q = frases solo para buscar. Se añade a la entrada completa (gterm) por id,
   y a las fichas de capítulo (gloss) y al vocabulario de cada capítulo por término, que es como el motor las fusiona.
   En el vocabulario va en la 5.ª posición [término, definición, figura, enlace oficial, contexto]: la figura (HTML)
   y el enlace oficial del manual se conservan.
   Así no hace falta ningún tipo de documento nuevo en la tabla. */
const nk = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export function mergeContext(src, d) {
  const f = join(src, 'glosario-contexto.js');
  d.GLOSARIO.CTX = 0;
  if (!existsSync(f)) return;
  const sb = {}; sb.window = sb;
  vm.runInNewContext(readFileSync(f, 'utf8'), sb, { timeout: 5000 });
  const ctx = sb.GCTX || {};
  const pick = (x) => { const o = {}; if (x.c) o.c = String(x.c); if (x.e) o.e = String(x.e); if (Array.isArray(x.r) && x.r.length) o.r = x.r.filter((r) => SLUG.test(r)); if (Array.isArray(x.q) && x.q.length) o.q = x.q.map(String); return o; };
  const byK = {};
  Object.values(ctx).forEach((x) => { if (x && x.k) byK[nk(x.k)] = x; });
  d.GLOSARIO.GTERMS.forEach((g) => { if (ctx[g.id]) { Object.assign(g, pick(ctx[g.id])); d.GLOSARIO.CTX++; } });
  d.GLOSS.forEach((g) => { const x = byK[nk(g.k)]; if (x) { Object.assign(g, pick(x)); d.GLOSARIO.CTX++; } });
  d.TOPICS.forEach((t) => (t.vocab || []).forEach((v, i) => { const x = byK[nk(v[0])]; if (x) { t.vocab[i] = [v[0], v[1], v[2] || '', v[3] || '', pick(x)]; d.GLOSARIO.CTX++; } }));
}

/* Los esquemas del glosario son SVG que en la web local toman los colores del tema por CSS.
   El área privada no admite SVG en línea (clean() lo descarta), así que cada esquema se publica como
   imagen autónoma (data:image/svg+xml): fondo blanco y colores del tema claro, resueltos aquí a partir de
   styles.css (:root) y de las reglas .gvis svg / .gv-* de libro.css. Una imagen SVG no ejecuta scripts. */
export function svgImages(src, GVIS) {
  const read = (f) => (existsSync(join(src, f)) ? readFileSync(join(src, f), 'utf8') : '');
  // Variables del tema claro: todos los bloques «:root{…}» de styles.css (los temas oscuros van en
  // «:root[data-theme…]» o dentro de @media y no entran). Los tokens se apoyan unos en otros
  // (--accent → --color-purple), así que se resuelven en cadena; lo que no se resuelva queda en #000.
  const vars = {};
  for (const m of read('styles.css').matchAll(/(?:^|[}\s]):root\s*\{([^}]*)\}/g)) {
    m[1].replace(/--([\w-]+)\s*:\s*([^;]+);/g, (x, k, v) => { vars[k] = v.trim(); return x; });
  }
  const resolve = (v, depth = 0) => (depth > 12 ? '#000'
    : v.replace(/var\(--([\w-]+)\s*(?:,\s*([^)]+))?\)/g, (m, k, fb) => (vars[k] !== undefined ? resolve(vars[k], depth + 1) : (fb ? fb.trim() : '#000'))));
  const css = read('libro.css').replace(/@media[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '')
    .split('\n').filter((l) => /^\.(gvis svg|gv-)/.test(l.trim()))
    .map((l) => resolve(l.trim().replace(/\.gvis svg /g, ''))).join('');
  const out = {};
  Object.keys(GVIS).forEach((id) => {
    const svg = GVIS[id] && GVIS[id].svg; if (!svg) return;
    const doc = svg.replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replace(/(<svg[^>]*>)/, `$1<style>text{font-family:'Renfe Vialog','Segoe UI',Arial,sans-serif}${css}</style><rect width="100%" height="100%" fill="#FFFFFF"/>`);
    out[id] = 'data:image/svg+xml;base64,' + Buffer.from(doc, 'utf8').toString('base64');
  });
  return out;
}

/* Parte el HTML de un capítulo en trozos (uno por apartado de primer nivel, el anexo y cada visor de redes, que lleva
   dentro sus datos y su mapa base) y reparte sus apartados. El motor los vuelve a unir en orden. */
export function chunksOf(tid, book) {
  const parts = String(book.html).split(/(?=<h3 class="s1"|<details class="note"|<figure class="fig fig-w visor-fig")/).filter(Boolean);
  return parts.map((html, i) => {
    const secs = book.secs.filter((s) => html.indexOf(`id="${s.id}"`) > -1);
    return { t: tid, i, html, secs };
  });
}

export function toRows(d) {
  const rows = [];
  const M = d.MANUAL;
  rows.push({ id: 'meta:manual', kind: 'meta', pos: 0, data: { title: M.title, edition: M.edition, heroTitle: M.heroTitle, lead: M.lead, sources: M.sources } });
  d.BLOCKS.forEach((b, i) => rows.push({ id: `block:${b.id}`, kind: 'block', pos: i, data: b }));
  d.TOPICS.forEach((t, i) => {
    rows.push({ id: `topic:${t.id}`, kind: 'topic', pos: i, data: t });
    chunksOf(t.id, d.BOOK[t.id]).forEach((c) => rows.push({ id: `chunk:${t.id}:${String(c.i).padStart(3, '0')}`, kind: 'chunk', pos: i * 1000 + c.i, data: c }));
  });
  const seen = {};
  d.GLOSS.forEach((g, i) => { let k = slugify(g.k); while (seen[k]) k += '-2'; seen[k] = 1; rows.push({ id: `gloss:${k}`, kind: 'gloss', pos: i, data: g }); });
  d.INDFAM.forEach((f, i) => rows.push({ id: `fam:${f.id}`, kind: 'fam', pos: i, data: f }));
  d.INDIC.forEach((x, i) => rows.push({ id: `indic:${x.id}`, kind: 'indic', pos: i, data: x }));
  const G = d.GLOSARIO;
  if (G && G.GTERMS.length) {
    rows.push({ id: 'gconf:main', kind: 'gconf', pos: 0, data: { famT: G.GMERGE.famT || {}, famK: G.GMERGE.famK || {}, dup: G.GMERGE.dup || {} } });
    G.GFAM.forEach((f, i) => rows.push({ id: `gfam:${f.id}`, kind: 'gfam', pos: i, data: f }));
    G.SIGLAS.forEach((r, i) => rows.push({ id: `gsig:${String(i).padStart(3, '0')}`, kind: 'gsig', pos: i, data: r }));
    G.GTERMS.forEach((g, i) => rows.push({ id: `gterm:${g.id}`, kind: 'gterm', pos: i, data: g }));
    Object.keys(G.GVIS).forEach((id, i) => {
      const v = G.GVIS[id];
      rows.push({ id: `gvis:${id}`, kind: 'gvis', pos: i, data: { id, t: v.t, alt: v.alt, img: G.IMG[id] || null, html: v.svg ? null : (v.html || null) } });
    });
  }
  (d.EXTRA || []).forEach((r) => rows.push({ id: r.id, kind: r.kind, pos: r.pos, data: r.data }));
  return rows;
}

/* Familias y fusiones de las fichas de capítulo y del vocabulario (GMERGE), recorridas en el mismo orden que la página
   (buildFullGloss). Una familia mal escrita haría desaparecer la ficha sin aviso, y una sin asignar acabaría en la primera. */
export function familyErrors(G, rows) {
  const errors = [], { famT = {}, famK = {}, dup = {} } = G.GMERGE, fam = new Set(G.GFAM.map((f) => f.id)), alias = new Set(), usadas = new Set();
  const of = (kind) => rows.filter((r) => r.kind === kind).map((r) => r.data);
  for (const [k, f] of [...Object.entries(famT), ...Object.entries(famK)]) if (!fam.has(f)) errors.push(`GMERGE, ${k}: familia desconocida ${f}`);
  G.GTERMS.forEach((g) => [g.k, ...(g.al || [])].forEach((a) => alias.add(nk(a))));
  const ficha = (k, t) => {
    if (dup[k]) { usadas.add(k); if (!alias.has(nk(dup[k]))) errors.push(`GMERGE.dup, ${k}: «${dup[k]}» no existe o va después, así que no se fusiona`); }
    if (alias.has(nk(k)) || (dup[k] && alias.has(nk(dup[k])))) return;
    usadas.add(k); alias.add(nk(k)); if (!famK[k] && !famT[t]) errors.push(`Ficha «${k}» (${t}): sin familia en GMERGE`);
  };
  of('gloss').forEach((g) => ficha(g.k, g.t));
  of('topic').sort((a, b) => (a.num || 0) - (b.num || 0)).forEach((t) => (t.vocab || []).forEach((v) => { if (v && v[0]) ficha(v[0], t.id); }));
  [...Object.keys(famK), ...Object.keys(dup)].forEach((k) => { if (!usadas.has(k)) errors.push(`GMERGE, ${k}: no corresponde a ninguna ficha`); });
  return errors;
}

export function validate(d, rows) {
  const errors = [];
  if (!d.MANUAL || !d.MANUAL.title) errors.push('Falta MANUAL.title en content.js.');
  d.TOPICS.forEach((t) => {
    if (!SLUG.test(t.id)) errors.push(`Capítulo con id no válido: ${t.id}`);
    if (!d.BOOK[t.id]) errors.push(`Falta el texto del capítulo ${t.id} en capitulos.js.`);
  });
  d.BLOCKS.forEach((b) => { if (!SLUG.test(b.id)) errors.push(`Bloque con id no válido: ${b.id}`); });
  d.INDIC.forEach((x) => { if (!SLUG.test(x.id)) errors.push(`Indicador con id no válido: ${x.id}`); });
  d.INDFAM.forEach((f) => { if (!SLUG.test(f.id)) errors.push(`Familia con id no válido: ${f.id}`); });
  const G = d.GLOSARIO;
  if (G && G.GTERMS.length) {
    const fam = new Set(G.GFAM.map((f) => f.id)), ent = new Set(G.GTERMS.map((g) => g.id));
    G.GFAM.forEach((f) => { if (!SLUG.test(f.id)) errors.push(`Familia del glosario con id no válido: ${f.id}`); if (f.v && !G.GVIS[f.v]) errors.push(`Familia ${f.id}: no existe el esquema ${f.v}`); });
    G.GTERMS.forEach((g) => {
      if (!SLUG.test(g.id)) errors.push(`Entrada del glosario con id no válido: ${g.id}`);
      if (!fam.has(g.fam)) errors.push(`Entrada ${g.id}: familia desconocida ${g.fam}`);
      if (g.v && !G.GVIS[g.v]) errors.push(`Entrada ${g.id}: no existe el esquema ${g.v}`);
      (g.cf || []).forEach((c) => { if (!ent.has(c[0])) errors.push(`Entrada ${g.id}: «se confunde con» apunta a ${c[0]}, que no existe`); });
      (g.s || []).forEach((s) => { if (!/^https:\/\//.test(s[1])) errors.push(`Entrada ${g.id}: fuente sin https (${s[1]})`); });
      (g.m || []).forEach((m) => { if (!d.BOOK[m[0]] || !d.BOOK[m[0]].secs.some((s) => s.id === m[1])) errors.push(`Entrada ${g.id}: el apartado ${m[0]}/${m[1]} no existe`); });
    });
    G.SIGLAS.forEach((r) => { if (r.g && !ent.has(r.g)) errors.push(`Sigla ${r.s}: la entrada ${r.g} no existe`); });
    errors.push(...familyErrors(G, rows));
    Object.keys(G.GVIS).forEach((id) => { if (!SLUG.test(id)) errors.push(`Esquema con id no válido: ${id}`); if (G.GVIS[id].svg && !G.IMG[id]) errors.push(`Esquema ${id}: no se pudo convertir en imagen`); });
  }
  if (!Array.isArray(d.EXTRA)) errors.push('docs-extra.json debe ser una lista de documentos.');
  else d.EXTRA.forEach((r, i) => {
    if (!r || typeof r.id !== 'string' || !/^[a-z]+:[a-z0-9:-]+$/.test(r.id)) errors.push(`docs-extra.json, documento ${i}: id no válido`);
    else if (!r.kind || r.id.split(':')[0] !== r.kind || !Number.isFinite(r.pos) || !r.data || typeof r.data !== 'object') errors.push(`docs-extra.json, ${r.id}: falta kind (igual al prefijo del id), pos o data`);
  });
  const ids = new Set();
  rows.forEach((r) => {
    if (ids.has(r.id)) errors.push(`Id repetido: ${r.id}`); ids.add(r.id);
    const n = Buffer.byteLength(JSON.stringify(r.data), 'utf8');
    if (n > MAX_BYTES) errors.push(`${r.id} ocupa ${n} bytes (máximo ${MAX_BYTES}).`);
  });
  return errors;
}

export async function login(env) {
  const url = (env.ME_SUPABASE_URL || fromShell('SUPABASE_URL') || '').replace(/\/$/, '');
  const key = env.ME_SUPABASE_KEY || fromShell('SUPABASE_KEY');
  const email = env.ME_EMAIL || fromShell('OWNER_EMAIL');
  const password = env.ME_PASSWORD;
  if (!url || !key) throw new Error('Falta la URL o la clave pública de Supabase.');
  if (!email) throw new Error('Falta el correo de la cuenta: defínelo en ME_EMAIL (el correo ya no está en el código público).');
  if (!password) throw new Error('Falta la contraseña: ejecuta el comando en tu terminal (te la pedirá sin mostrarla) o define ME_PASSWORD.');
  const auth = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const a = await j(auth);
  if (!auth.ok || !a.access_token) throw new Error(`Inicio de sesión rechazado (HTTP ${auth.status}).`);
  const token = await segundoFactor({ url, key, token: a.access_token, code: env.ME_CODE });   // ME_CODE o se pide en el terminal
  return { url, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
}

async function upload(url, headers, rows, log) {
  let sent = 0;
  for (let i = 0; i < rows.length; i += 25) {
    const chunk = rows.slice(i, i + 25);
    const r = await fetch(`${url}/rest/v1/me_docs?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(chunk) });
    if (!r.ok) { const d = await j(r); throw new Error(`La base rechazó la subida (HTTP ${r.status}${d.code ? `, ${d.code}` : ''}). ¿Ejecutaste supabase/manual-estudio.sql?`); }
    sent += chunk.length; log(`  subidos ${sent}/${rows.length}`);
  }
  return sent;
}

/* Resumen de lo que --prune borraría: capítulos por nombre y el resto contado por tipo. */
export function pruneSummary(stale) {
  const topics = stale.filter((x) => x.kind === 'topic').map((x) => `${x.id}${x.data && x.data.title ? ` («${x.data.title}»)` : ''}`);
  const byKind = {}; stale.forEach((x) => { byKind[x.kind] = (byKind[x.kind] || 0) + 1; });
  return { topics, byKind, text: [
    `--prune borraría ${stale.length} documentos que están en la base y no en tus archivos:`,
    ...Object.entries(byKind).map(([k, n]) => `  ${k}: ${n}`),
    ...(topics.length ? ['  Capítulos completos:', ...topics.map((t) => `    · ${t}`)] : []),
  ].join('\n') };
}

/* Publica. Con --prune, ANTES de escribir nada: lee la base, enseña lo que se borraría, guarda una copia completa
   de esos documentos en <origen>/.publicaciones/ y pide confirmación (para borrar capítulos completos hace falta
   además --borrar-capitulos y, con terminal, escribir BORRAR). La copia se restaura con --restaurar <archivo>. */
async function publish(rows, { prune, env, log, src, confirm, allowTopics }) {
  const { url, headers } = await login(env);
  let stale = [];
  if (prune) {
    const r = await fetch(`${url}/rest/v1/me_docs?select=id,kind,pos,data&limit=10000`, { headers });
    if (!r.ok) throw new Error(`No se pudo leer la base para podar (HTTP ${r.status}).`);
    const keep = new Set(rows.map((x) => x.id));
    stale = (await j(r)).filter((x) => !keep.has(x.id));
    if (stale.length) {
      const s = pruneSummary(stale); log(s.text);
      if (s.topics.length && !allowTopics) throw new Error(`Se borrarían ${s.topics.length} capítulos completos. No se ha tocado la base. Si de verdad sobran, repite con --borrar-capitulos.`);
      const ok = await confirm(s);
      if (!ok) throw new Error('Cancelado: no se ha tocado la base.');
      const dir = join(src, '.publicaciones'); mkdirSync(dir, { recursive: true });
      const file = join(dir, `borrados-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      writeFileSync(file, JSON.stringify(stale, null, 1));
      log(`  copia de lo que se borra: ${file}`);
    } else log('--prune: no hay nada que borrar.');
  }
  const sent = await upload(url, headers, rows, log);
  let pruned = 0;
  for (const { id } of stale) {
    const d = await fetch(`${url}/rest/v1/me_docs?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers });
    if (!d.ok) throw new Error(`No se pudo borrar «${id}» (HTTP ${d.status}).`);
    pruned++; log(`  borrado ${id}`);
  }
  return { sent, pruned };
}

/* Confirmación por terminal. Sin terminal interactivo vale --yes; con capítulos en la lista hay que escribir BORRAR. */
async function askConfirm(s, yes) {
  if (!process.stdin.isTTY) return yes;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const word = s.topics.length ? 'BORRAR' : 's';
  const a = await new Promise((res) => rl.question(s.topics.length ? '¿Borrar también esos capítulos? Escribe BORRAR para seguir: ' : '¿Borrar esos documentos? (s/N) ', res));
  rl.close();
  return s.topics.length ? a.trim() === word : /^s(i|í)?$/i.test(a.trim());
}

/* Pide la contraseña sin mostrarla. Solo con terminal interactivo: una sesión de Claude Code no puede publicar sola. */
export async function askPassword() {
  if (!process.stdin.isTTY) return '';
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const write = rl._writeToOutput.bind(rl); let muted = false;
  rl._writeToOutput = (s) => { if (!muted) write(s); };
  // Con salto de línea: al pedir el dato, readline borra la línea en la que está el cursor y se llevaba el aviso.
  process.stdout.write('Contraseña del área privada (no se muestra al escribir; pulsa Intro al acabar):\n'); muted = true;
  const pw = await new Promise((res) => rl.question('', res));
  rl.close(); process.stdout.write('\n');
  return pw;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), dry = args.includes('--dry-run'), prune = args.includes('--prune'), yes = args.includes('--yes');
  const ri = args.indexOf('--restaurar');
  if (ri > -1) {
    // Vuelve a subir (upsert por id) una copia que guardó --prune antes de borrar. No borra nada.
    try {
      const file = resolve(args[ri + 1] || ''), rows = JSON.parse(readFileSync(file, 'utf8'));
      if (!Array.isArray(rows) || rows.some((x) => !x || typeof x.id !== 'string' || !x.kind || !('data' in x))) throw new Error('La copia no tiene el formato esperado (lista de {id, kind, pos, data}).');
      console.log(`Restaurar ${rows.length} documentos desde ${file}`);
      const env = { ...process.env };
      if (!env.ME_PASSWORD) env.ME_PASSWORD = await askPassword();
      const { url, headers } = await login(env);
      const n = await upload(url, headers, rows.map(({ id, kind, pos, data }) => ({ id, kind, pos, data })), console.log);
      console.log(`✓ Restaurados ${n} documentos. Recarga el manual en el área privada (los datos se cachean 5 min).`);
    } catch (e) { console.error('✗ ' + e.message); process.exitCode = 1; }
  } else {
  // exitCode y no process.exit() tras usar la red: en Windows, salir con conexiones abiertas puede abortar Node.
  const si = args.indexOf('--src');
  const srcArg = si > -1 ? args[si + 1] : process.env.ME_SRC;
  if (!srcArg) { console.error('✗ Indica la carpeta del manual: --src <ruta> (o la variable ME_SRC).'); process.exit(1); }
  const src = resolve(srcArg);
  try {
    if (src.startsWith(ROOT + '\\') || src.startsWith(ROOT + '/')) throw new Error('La carpeta de origen está dentro del repositorio público: muévela fuera antes de publicar.');
    const d = loadSource(src), rows = toRows(d), errors = validate(d, rows);
    console.log(`Origen: ${src}`);
    if (errors.length) { errors.forEach((e) => console.error('✗ ' + e)); console.error('\n✗ El contenido no valida: no se sube nada.'); process.exit(1); }
    const count = (k) => rows.filter((r) => r.kind === k).length;
    const big = rows.reduce((m, r) => Math.max(m, Buffer.byteLength(JSON.stringify(r.data))), 0);
    console.log(`${rows.length} documentos: ${count('topic')} capítulos en ${count('chunk')} trozos, ${count('block')} bloques, ${count('gloss')} términos, ${count('indic')} indicadores en ${count('fam')} familias${count('gterm') ? `; glosario: ${count('gterm')} entradas, ${count('gsig')} siglas y ${count('gvis')} esquemas${d.GLOSARIO && d.GLOSARIO.CTX ? `; contexto ampliado en ${d.GLOSARIO.CTX} términos` : ''}` : ''}. El mayor ocupa ${Math.round(big / 1024)} KB.`);
    if (d.EXTRA.length) console.log(`Incluye ${d.EXTRA.length} documentos ya preparados de docs-extra.json.`);
    if (dry) { console.log('\nSimulacro: no se ha tocado la base (sin red).'); process.exit(0); }
    if (prune && !yes) throw new Error('--prune borra de la base lo que no esté en tus archivos. Repite con --yes si es lo que quieres.');
    const env = { ...process.env };
    if (!env.ME_PASSWORD) env.ME_PASSWORD = await askPassword();
    const r = await publish(rows, { prune, env, log: console.log, src, allowTopics: args.includes('--borrar-capitulos'), confirm: (s) => askConfirm(s, yes) });
    console.log(`✓ Publicado: ${r.sent} documentos${prune ? `, ${r.pruned} borrados` : ''}. Recarga el manual en el área privada (los datos se cachean 5 min).`);
  } catch (e) { console.error('✗ ' + e.message); process.exitCode = 1; }
  }
}
