// ═══════════════════════════════════════════════
// supabase/functions/avisos-captura: GTFS-RT alerts de Renfe (Cercanías y Rodalies) → public.rt_av_capturas y rt_av_cuerpos
// ───────────────────────────────────────────────
// Cada 5 minutos (pg_cron, ver supabase/avisos.sql) descarga el feed de avisos, lo reduce (reducir.ts) y lo guarda tal cual,
// sin interpretarlo: las reglas (tramos, fin del aviso, validez del día) las aplica después tools/avisos/avisos.mjs. No usa IA.
// Datos de Renfe (CC BY 4.0 · Origen de los datos: Renfe Operadora).
//
// Quién puede llamarla: solo pg_cron, con «Authorization: Bearer <CRON_SECRET>». Se despliega sin verificación de JWT
// porque la comprobación la hace ella misma. Secretos: CRON_SECRET; SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
// ═══════════════════════════════════════════════
import { huella, reducir } from "./reducir.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const FEED = "https://gtfsrt.renfe.com/alerts.json";

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!safeEqual(token, CRON_SECRET)) return json(401, { error: "no autorizado" });
  const ts = new Date().toISOString();
  let p: Record<string, unknown>;
  try {
    const r = await fetch(FEED, { signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json(), stamp = Number(j?.header?.timestamp), cuerpo = reducir(j);
    if (!cuerpo || !Number.isFinite(stamp) || stamp <= 0) p = { p_ok: false, p_motivo: "respuesta no válida" };
    else p = { p_ok: true, p_motivo: null, p_feed_ts: new Date(stamp * 1000).toISOString(), p_hash: await huella(cuerpo), p_cuerpo: cuerpo };
  } catch (e) {
    p = { p_ok: false, p_motivo: "descarga: " + (e instanceof Error ? e.message : String(e)) };
  }
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/rt_av_anotar`, {
      method: "POST",
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_ts: ts, p_feed_ts: null, p_hash: null, p_cuerpo: null, ...p }),
    });
    if (!r.ok) throw new Error(`rt_av_anotar: HTTP ${r.status} ${await r.text()}`);
    return json(200, { ts, ok: p.p_ok, motivo: p.p_motivo, resultado: await r.json() });
  } catch (e) {
    console.error(e);
    return json(500, { ts, error: e instanceof Error ? e.message : String(e) });
  }
});
