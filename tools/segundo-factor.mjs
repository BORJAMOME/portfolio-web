/* ═══════════════════════════════════════════════
   tools/segundo-factor.mjs: segundo factor para los publicadores (claude-academy, manual-estudio y second-brain)
   ─────────────────────────────────────────────────
   Tras iniciar sesión con la contraseña, si la cuenta tiene una app de autenticación verificada, pide el código de
   6 cifras y devuelve el token completo («aal2»). Sin segundo factor devuelve el mismo token que recibe.
   La base lo exige en is_member() (supabase/segundo-factor.sql). Sin dependencias: solo Node.
   ═══════════════════════════════════════════════ */
import { createInterface } from 'node:readline';

const j = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : {}; } catch { return {}; } };

async function askCode() {
  if (!process.stdin.isTTY) return '';
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const code = await new Promise((res) => rl.question('Código de tu app de autenticación: ', res));
  rl.close();
  return code;
}

export async function segundoFactor({ url, key, token, code, fetchImpl = fetch, ask = askCode }) {
  const headers = { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const u = await fetchImpl(`${url}/auth/v1/user`, { headers });
  if (!u.ok) throw new Error(`No se pudo comprobar el segundo factor (HTTP ${u.status}).`);
  const factors = ((await j(u)).factors || []).filter((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (!factors.length) return token;
  const c = String(code || await ask()).replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) throw new Error('Falta el código de 6 cifras del segundo factor: ejecuta el comando en tu terminal para que te lo pida.');
  let status = 0;
  for (const f of factors) {   // con varios dispositivos no se sabe de cuál es el código
    const ch = await fetchImpl(`${url}/auth/v1/factors/${f.id}/challenge`, { method: 'POST', headers, body: '{}' });
    const { id } = await j(ch);
    if (!ch.ok || !id) throw new Error(`No se pudo comprobar el segundo factor (HTTP ${ch.status}).`);
    const v = await fetchImpl(`${url}/auth/v1/factors/${f.id}/verify`, { method: 'POST', headers, body: JSON.stringify({ challenge_id: id, code: c }) });
    const d = await j(v);
    if (v.ok && d.access_token) return d.access_token;
    status = v.status;
    if (status !== 400 && status !== 422) break;
  }
  throw new Error(`Código del segundo factor rechazado (HTTP ${status}).`);
}
