// ═══════════════════════════════════════════════
// supabase/functions/retrasos-captura: GTFS-RT de Renfe → public.rt_obs y public.rt_capturas
// ───────────────────────────────────────────────
// Cada 5 minutos (pg_cron, ver supabase/retrasos.sql) descarga trip_updates de AV/LD/MD y de Cercanías y suma, por viaje y
// día operativo, cuántas capturas lo traen en circulación y cuántas cancelado, con el último retraso. No usa IA.
// Datos de Renfe (CC BY 4.0 · Origen de los datos: Renfe Operadora).
//
// Quién puede llamarla: solo pg_cron, con «Authorization: Bearer <CRON_SECRET>». Se despliega con --no-verify-jwt
// porque la comprobación la hace ella misma.
// Secretos: CRON_SECRET (el mismo de calendario-sync e interview-intel). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los
// pone Supabase.
// ═══════════════════════════════════════════════
import { leerFeed } from "./captura.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";
const FEEDS = { ld: "https://gtfsrt.renfe.com/trip_updates_LD.json", cer: "https://gtfsrt.renfe.com/trip_updates.json" } as const;

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function capturar(feed: keyof typeof FEEDS, ts: string) {
  let c;
  try {
    const r = await fetch(FEEDS[feed], { signal: AbortSignal.timeout(15000), headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    c = leerFeed(await r.json(), Date.parse(ts));
  } catch (e) {
    c = { ok: false, motivo: "descarga: " + (e instanceof Error ? e.message : String(e)), feedTs: null, filas: [] };
  }
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/rt_anotar`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_ts: ts, p_feed: feed, p_feed_ts: c.feedTs, p_ok: c.ok, p_motivo: c.motivo, p_filas: c.filas }),
  });
  if (!r.ok) throw new Error(`rt_anotar ${feed}: HTTP ${r.status} ${await r.text()}`);
  return { feed, resultado: await r.json(), viajes: c.filas.length, motivo: c.motivo };
}

Deno.serve(async (req) => {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!safeEqual(token, CRON_SECRET)) return json(401, { error: "no autorizado" });
  const ts = new Date().toISOString();
  try {
    return json(200, { ts, feeds: await Promise.all([capturar("ld", ts), capturar("cer", ts)]) });
  } catch (e) {
    console.error(e);
    return json(500, { ts, error: e instanceof Error ? e.message : String(e) });
  }
});
