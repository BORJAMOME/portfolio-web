/* ═══════════════════════════════════════════════
   tools/check-segundo-factor.mjs: prueba del segundo factor del área privada y de los publicadores
     npm i --no-save playwright axe-core && npx playwright install chromium
     node tools/check-segundo-factor.mjs            (MFA_SHOTS=<carpeta> guarda capturas)
   Sirve el sitio en local y sustituye Supabase Auth por uno en memoria. NO toca la base real. Con la CSP real.
   La regla de la base (is_member) no se prueba aquí: está en supabase/segundo-factor.sql.
   ═══════════════════════════════════════════════ */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import { chromium } from 'playwright';
import { segundoFactor } from './segundo-factor.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = createServer((req, res) => {
  const f = join(ROOT, normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''));
  if (!existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const BASE = `http://localhost:${server.address().port}/area-privada.html`;

/* ── Supabase Auth en memoria ── Cada dispositivo tiene un código fijo. */
const fakeAuth = (factors = []) => {
  const s = { factors, log: [], n: 0 };
  s.handle = (method, path, auth, body) => {
    const aal = auth === 'Bearer aal2' ? 'aal2' : 'aal1', m = /^\/auth\/v1\/factors(?:\/([^/]+)(?:\/(\w+))?)?$/.exec(path);
    s.log.push(`${method} ${path} ${aal}`);
    if (path === '/auth/v1/token') return body.password === undefined ? [200, { access_token: aal === 'aal2' ? 'aal2' : s.factors.some((f) => f.status === 'verified') ? 'aal2' : 'aal1', refresh_token: 'r', expires_in: 3600 }] : body.password === 'buena' ? [200, { access_token: 'aal1', refresh_token: 'r', expires_in: 3600 }] : [400, { error_code: 'invalid_credentials' }];
    if (path === '/auth/v1/user') return [200, { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'x@ejemplo.org', factors: s.factors.map(({ code, ...f }) => f) }];
    if (!m) return [200, {}];
    if (!m[1]) {
      const f = { id: 'f' + ++s.n, factor_type: 'totp', status: 'unverified', friendly_name: body.friendly_name, created_at: '2026-12-22T10:00:00Z', code: String(s.n).repeat(6) };
      s.factors.push(f);
      return [200, { id: f.id, type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#000" d="M1 1h3v3H1zM6 1h3v3H6zM1 6h3v3H1z"/></svg>', secret: 'CLAVEDEPRUEBA', uri: '' } }];
    }
    const f = s.factors.find((x) => x.id === m[1]);
    if (method === 'DELETE') { if (f.status === 'verified' && aal !== 'aal2') return [403, { error_code: 'insufficient_aal' }]; s.factors = s.factors.filter((x) => x !== f); return [200, {}]; }
    if (m[2] === 'challenge') return [200, { id: 'c-' + f.id }];
    if (body.challenge_id !== 'c-' + f.id || body.code !== f.code) return [422, { error_code: 'mfa_verification_failed' }];
    f.status = 'verified';
    return [200, { access_token: 'aal2', refresh_token: 'r2', expires_in: 3600, user: { email: 'x@ejemplo.org' } }];
  };
  return s;
};
const device = (id, code, name) => ({ id, code, factor_type: 'totp', status: 'verified', friendly_name: name, created_at: '2026-12-01T10:00:00Z' });

const browser = await chromium.launch();
let failed = 0;
const results = [];
async function step(name, fn) { try { await fn(); results.push('✔ ' + name); } catch (e) { failed++; results.push('✖ ' + name + ' → ' + e.message.split('\n')[0]); } }
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: esperado ${JSON.stringify(b)}, recibido ${JSON.stringify(a)}`); };
const shot = async (p, n) => { if (process.env.MFA_SHOTS) await p.screenshot({ path: join(process.env.MFA_SHOTS, n + '.png') }); };
async function open(auth, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', deviceScaleFactor: process.env.MFA_SHOTS ? 2 : 1 });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.route(/supabase\.co/, (r) => {
    const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const path = new URL(q.url()).pathname;
    const [status, body] = path.startsWith('/auth/') ? auth.handle(q.method(), path, q.headers().authorization, JSON.parse(q.postData() || '{}')) : [200, path.endsWith('/rpc/is_member') ? true : []];
    return r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text()) && !/fonts\./.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE);
  return { ctx, page, errors };
}
const login = async (p, pw = 'buena') => { await p.fill('#ap-email', 'x@ejemplo.org'); await p.fill('#ap-pass', pw); await p.click('#ap-login-btn'); };
const remembered = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('bm_ap_recordada') || 'null'));
const stored = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('bm_ap_session') || 'null')?.access_token || null);
const axe = async (p, where) => { await p.evaluate(AXE); const v = await p.evaluate(async (s) => (await window.axe.run(s, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => x.id + ': ' + x.nodes[0].target), where); eq(v, [], 'axe'); };

await step('Sin segundo factor: se entra solo con la contraseña', async () => {
  const c = await open(fakeAuth());
  await login(c.page); await c.page.waitForSelector('#ap-app:not([hidden])');
  eq(await stored(c.page), 'aal1', 'sesión'); eq(c.errors, [], 'errores'); await c.ctx.close();
});
await step('Con segundo factor: no se guarda sesión hasta que el código es correcto', async () => {
  const c = await open(fakeAuth([device('a', '111111', 'Móvil')]), { width: 390, height: 844 });
  await login(c.page); await c.page.waitForSelector('#ap-mfa:not([hidden])');
  eq(await stored(c.page), null, 'sesión antes del código');
  await shot(c.page, 'codigo'); await axe(c.page, '#ap-lock');
  await c.page.fill('#ap-mfa-code', '12'); await c.page.click('#ap-mfa-btn');
  eq(await c.page.textContent('#ap-mfa-msg'), 'Escribe las 6 cifras del código.', 'aviso');
  await c.page.fill('#ap-mfa-code', '999999'); await c.page.click('#ap-mfa-btn');
  await c.page.waitForFunction(() => /incorrecto/.test(document.querySelector('#ap-mfa-msg').textContent));
  eq(await stored(c.page), null, 'sesión con código malo');
  await c.page.fill('#ap-mfa-code', '111 111'); await c.page.click('#ap-mfa-btn');
  await c.page.waitForSelector('#ap-app:not([hidden])');
  eq(await stored(c.page), 'aal2', 'sesión'); eq(c.errors, [], 'errores'); await c.ctx.close();
});
await step('Vale el código del dispositivo de respaldo, y «Volver» descarta el acceso a medias', async () => {
  const auth = fakeAuth([device('a', '111111', 'Móvil'), device('b', '222222', 'Respaldo')]), c = await open(auth);
  await login(c.page); await c.page.waitForSelector('#ap-mfa:not([hidden])');
  await c.page.click('#ap-mfa-back'); await c.page.waitForSelector('#ap-login:not([hidden])');
  await c.page.waitForTimeout(100);
  eq(auth.log.some((l) => l.includes('/logout')), true, 'cierra la sesión a medias');
  await login(c.page); await c.page.fill('#ap-mfa-code', '222222'); await c.page.click('#ap-mfa-btn');
  await c.page.waitForSelector('#ap-app:not([hidden])'); eq(await stored(c.page), 'aal2', 'sesión'); await c.ctx.close();
});
await step('Configuración: activar, añadir respaldo, cancelar y quitar', async () => {
  const auth = fakeAuth(), c = await open(auth), p = c.page;
  const add = async (name) => { await p.click('.apx-section:first-of-type .apx-add'); await p.fill('#ap-dialog-input', name); await p.click('#ap-dialog-ok'); await p.waitForSelector('.apx-mfa-qr'); };
  await login(p); await p.waitForSelector('#ap-app:not([hidden])');
  await p.goto(BASE + '#/configuracion'); await p.waitForSelector('text=Activar segundo factor');
  await add('Móvil');
  eq(await p.evaluate(() => document.querySelector('.apx-mfa-qr').decode().then(() => true, () => false)), true, 'el QR se ve');
  await shot(p, 'activar'); await axe(p, '.apx-section');
  await p.fill('#apx-mfa-code', '999999'); await p.click('.apx-mfa [type=submit]');
  await p.waitForFunction(() => /incorrecto/.test(document.querySelector('#apx-mfa-msg').textContent));
  await p.fill('#apx-mfa-code', '111111'); await p.click('.apx-mfa [type=submit]');
  await p.waitForSelector('text=Si pierdes este dispositivo'); eq(await stored(p), 'aal2', 'sesión tras activar');
  await add('Respaldo'); await p.click('.apx-mfa .btn-outline'); await p.waitForSelector('text=Añadir dispositivo');
  eq(auth.factors.length, 1, 'cancelar quita el intento');
  await add('Respaldo'); await p.fill('#apx-mfa-code', '333333'); await p.click('.apx-mfa [type=submit]');
  await p.waitForSelector('[aria-label="Quitar «Respaldo»"]'); await shot(p, 'dispositivos');
  await p.click('[aria-label="Quitar «Móvil»"]'); await p.click('#ap-dialog-ok');
  await p.waitForSelector('[aria-label="Quitar «Móvil»"]', { state: 'detached' });
  eq(auth.factors.map((f) => f.friendly_name), ['Respaldo'], 'dispositivos'); eq(c.errors, [], 'errores'); await c.ctx.close();
});
await step('Recordar: desmarcado por defecto, guarda tras el código, abre otra pestaña sin pedir nada y no caduca por inactividad', async () => {
  const auth = fakeAuth([device('a', '111111', 'Móvil')]), c = await open(auth), p = c.page;
  eq(await p.isChecked('#ap-remember'), false, 'casilla'); await axe(p, '#ap-lock'); await shot(p, 'entrar');
  await p.check('#ap-remember'); await login(p); await p.waitForSelector('#ap-mfa:not([hidden])');
  eq(await remembered(p), null, 'antes del código');
  await p.fill('#ap-mfa-code', '111111'); await p.click('#ap-mfa-btn'); await p.waitForSelector('#ap-app:not([hidden])');
  const s = await remembered(p), days = (s.remember_until - Date.now()) / 864e5;
  eq([s.access_token, days > 6.99 && days <= 7, await stored(p)], ['aal2', true, null], 'sesión recordada');
  const p2 = await c.ctx.newPage(); await p2.clock.install(); await p2.goto(BASE + '#/configuracion');
  await p2.waitForSelector('text=Este dispositivo está recordado hasta'); await shot(p2, 'recordado'); await axe(p2, '.apx-section');
  await p2.clock.fastForward(31 * 60e3); eq(await p2.isVisible('#ap-app'), true, 'sigue dentro tras 31 minutos');
  // renovar no alarga el plazo, y la otra pestaña usa la sesión ya renovada
  await p.evaluate(() => { const k = 'bm_ap_recordada', v = JSON.parse(localStorage.getItem(k)); v.expires_at = 1; localStorage.setItem(k, JSON.stringify(v)); });
  const n = () => auth.log.filter((l) => l.includes('/token')).length, before = n();
  await p2.reload(); await p2.waitForSelector('text=Este dispositivo está recordado hasta');
  eq([n() - before, (await remembered(p2)).remember_until], [1, s.remember_until], 'renovación');
  // olvidar: esta pestaña sigue; la otra se cierra y una nueva pide la contraseña
  await p2.click('text=Olvidar este dispositivo'); await p2.waitForSelector('text=Este dispositivo no está recordado');
  eq([await remembered(p2), await stored(p2)], [null, 'aal2'], 'olvidado'); await p.waitForSelector('#ap-login:visible');
  const p3 = await c.ctx.newPage(); await p3.goto(BASE); eq(await p3.isVisible('#ap-login'), true, 'pestaña nueva'); eq(c.errors, [], 'errores'); await c.ctx.close();
});
await step('Recordar: vencido pide la contraseña, sin conexión no se pierde, y se puede cerrar en todos los dispositivos', async () => {
  const auth = fakeAuth(), c = await open(auth), p = c.page;
  const put = (until, exp) => p.evaluate(([u, e]) => localStorage.setItem('bm_ap_recordada', JSON.stringify({ access_token: 'aal1', refresh_token: 'r', expires_at: e, remember_until: u })), [until, exp]);
  await put(Date.now() - 1000, 1); await p.reload(); await p.waitForTimeout(300);
  eq([await p.isVisible('#ap-login'), await remembered(p), auth.log.some((l) => l.includes('/logout'))], [true, null, true], 'vencido');
  await put(Date.now() + 864e5, 1); await c.ctx.route(/auth\/v1\/token/, (r) => r.abort()); await p.reload(); await p.waitForTimeout(300);
  eq([await p.isVisible('#ap-app'), !!(await remembered(p))], [true, true], 'sin conexión');
  await c.ctx.unroute(/auth\/v1\/token/); await p.goto(BASE + '#/configuracion'); await p.reload();
  await p.click('text=Cerrar sesión en todos los dispositivos'); await p.click('#ap-dialog-ok'); await p.waitForSelector('#ap-login:visible');
  eq(await remembered(p), null, 'cerrada'); await c.ctx.close();
});
await step('Bóveda: abre con la sesión recordada, la renueva sin alargar el plazo y no la abre si ha vencido', async () => {
  const c = await open(fakeAuth()), p = c.page, until = Date.now() + 864e5;
  const put = (u) => p.evaluate((x) => { localStorage.setItem('bm_ap_recordada', JSON.stringify({ access_token: 'aal2', refresh_token: 'r', expires_at: 1, remember_until: x })); }, u);
  await c.ctx.route(/google/, (r) => r.abort());
  await put(until); await p.goto(BASE.replace('area-privada', 'boveda')); await p.waitForSelector('#app:visible');
  const s = await remembered(p); eq([s.remember_until, s.expires_at > Date.now() / 1000, await stored(p)], [until, true, null], 'sesión');
  await put(Date.now() - 1000); await p.reload(); await p.waitForFunction(() => /Entra en el área privada/.test(document.querySelector('#accessStatus').textContent)); eq(await p.isVisible('#app'), false, 'vencida');
  await c.ctx.close();
});
await step('Publicadores: sin factor, con código, con respaldo, código malo y sin terminal', async () => {
  const run = (factors, code) => { const a = fakeAuth(factors); return segundoFactor({ url: 'https://x', key: 'k', token: 'aal1', code, ask: async () => '', fetchImpl: async (u, i) => { const [s, b] = a.handle(i.method || 'GET', new URL(u).pathname, i.headers.Authorization, JSON.parse(i.body || '{}')); return new Response(JSON.stringify(b), { status: s }); } }); };
  const two = () => [device('a', '111111', 'Móvil'), device('b', '222222', 'Respaldo')], msg = (p) => p.then(() => 'sin error', (e) => e.message);
  eq(await run([]), 'aal1', 'sin factor'); eq(await run(two(), '111111'), 'aal2', 'móvil'); eq(await run(two(), '222 222'), 'aal2', 'respaldo');
  eq(/rechazado/.test(await msg(run(two(), '999999'))), true, 'código malo'); eq(/Falta el código/.test(await msg(run(two()))), true, 'sin código');
});

await browser.close();
server.close();
console.log(results.join('\n') + `\n\n${results.length - failed} de ${results.length} comprobaciones correctas`);
process.exit(failed ? 1 : 0);
