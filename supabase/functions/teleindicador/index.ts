// Teleindicador del Manual de ferrocarriles: salidas y llegadas de una estación con el retraso en directo.
//
//   GET ?stop=60000&kind=dep|arr   → panel (mismo formato que el prototipo)
//   GET ?stations=1                → estaciones con trenes (para el buscador)
//
// Datos abiertos de Renfe (data.renfe.com, reutilización permitida citando la fuente):
//   · horario Larga y Media Distancia (GTFS): se carga en public.tl_eventos la primera vez que se pide un día
//     (y el del día siguiente, en segundo plano). Sin pg_cron ni secretos: la carga es idempotente.
//   · tiempo real (GTFS-RT, JSON): se consulta como mucho cada 30 s por instancia.
// Solo para miembros del área privada (acceso.ts); verify_jwt = true, además, en la pasarela.
import { addDays, board, dayEvents, type Event, madridNow, readZip, stationNames } from "./gtfs.ts";
import { createCurrentReader } from "./delays.ts";
import { enEspera, esMiembro } from "./acceso.ts";
const currentDelays = createCurrentReader();

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GTFS_URL = "https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip";
const RT_URL = "https://gtfsrt.renfe.com/trip_updates_LD.json";
const FILES = ["calendar.txt", "calendar_dates.txt", "routes.txt", "stops.txt", "trips.txt", "stop_times.txt"];
const COLS = "dia,parada,viaje,numero,producto,llegada,salida,primero,ultimo,origen,destino";

const ORIGINS = ["https://borjamora.es", "https://www.borjamora.es"];
const cors = (req: Request) => {
  const o = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
};

const db = (path: string, init: RequestInit = {}) =>
  fetch(SUPABASE_URL + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
async function ok(r: Response) { if (!r.ok) throw new Error(`Base de datos ${r.status}: ${await r.text()}`); return r; }

// ---------- Carga del horario ----------
const loading = new Map<string, Promise<void>>();

async function loadDays(dias: string[]) {
  const res = await fetch(GTFS_URL, { headers: { "User-Agent": "borjamora.es-teleindicador" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Renfe respondió ${res.status}`);
  const files = await readZip(new Uint8Array(await res.arrayBuffer()), FILES);
  const events = dayEvents(files, dias);
  const names = stationNames(files);
  const used = new Set(events.map((e) => e.parada));
  await ok(await db("tl_paradas", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([...used].map((p) => ({ parada: p, nombre: names.get(p) ?? p }))),
  }));
  const lote = new Date().toISOString();
  for (const dia of dias) {
    // Se sobrescribe y después se borra lo que ya no está: el panel nunca se queda vacío durante la recarga.
    const mine = events.filter((e) => e.dia === dia).map((e) => ({ ...e, lote }));
    for (let i = 0; i < mine.length; i += 3000) {
      await ok(await db("tl_eventos?columns=" + COLS + ",lote", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(mine.slice(i, i + 3000)),
      }));
    }
    await ok(await db(`tl_eventos?dia=eq.${dia}&lote=lt.${encodeURIComponent(lote)}`, { method: "DELETE" }));
    await ok(await db("tl_dias", {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ dia, estado: "ok", cargado: new Date().toISOString(), filas: mine.length, error: null }),
    }));
  }
  // Se guardan ayer, hoy y mañana; lo anterior sobra.
  const { today } = madridNow();
  await db(`tl_eventos?dia=lt.${addDays(today, -1)}`, { method: "DELETE" });
  await db(`tl_dias?dia=lt.${addDays(today, -1)}`, { method: "DELETE" });
}

function load(dias: string[]) {
  const key = dias.join(",");
  if (!loading.has(key)) {
    loading.set(key, loadDays(dias).catch(async (e) => {
      for (const dia of dias) {
        await db("tl_dias", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({ dia, estado: "error", cargado: new Date().toISOString(), error: String(e).slice(0, 500) }) });
      }
      throw e;
    }).finally(() => loading.delete(key)));
  }
  return loading.get(key)!;
}

/** Garantiza hoy y mañana. Si hoy no está, se espera a cargarlo; si algo se cargó otro día
    (Renfe publica cambios a diario), se renueva una vez en segundo plano. */
async function ensure(today: string) {
  const tomorrow = addDays(today, 1);
  const r = await ok(await db(`tl_dias?select=dia,estado,cargado&dia=in.(${today},${tomorrow})`));
  const st = new Map((await r.json() as { dia: string; estado: string; cargado: string }[]).map((x) => [x.dia, x]));
  if (enEspera(st.get(today))) throw new Error("La última carga del horario falló hace menos de 10 minutos");
  if (st.get(today)?.estado !== "ok") { await load([today, tomorrow]); return; }
  const later = [today, tomorrow].filter((d) => !enEspera(st.get(d))).filter((d) => st.get(d)?.estado !== "ok" || madridNow(new Date(st.get(d)!.cargado)).today < today);
  if (later.length) {
    // @ts-ignore: EdgeRuntime existe en Supabase
    (globalThis.EdgeRuntime?.waitUntil ?? ((p: Promise<unknown>) => p))(load(later).catch(() => {}));
  }
}

// ---------- Tiempo real ----------
let rt = { delays: new Map<string, number>(), stamp: 0, fetched: 0, error: null as string | null };
async function realtime() {
  if (Date.now() - rt.fetched > 30_000) {
    rt.fetched = Date.now();
    try {
      const res = await fetch(RT_URL, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`Renfe respondió ${res.status}`);
      const data = JSON.parse((await res.text()).replace(/^\uFEFF/, ""));
      const delays = new Map<string, number>();
      for (const e of data.entity ?? []) if (e.tripUpdate) delays.set(e.tripUpdate.trip.tripId, Number(e.tripUpdate.delay ?? 0));
      rt = { delays, stamp: Number(data.header?.timestamp ?? 0), fetched: rt.fetched, error: null };
    } catch (e) { rt.error = String(e); }   // se conserva el último dato bueno
  }
  return rt;
}

const madridClock = (unix: number) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(unix * 1000));

Deno.serve(async (req) => {
  const headers = { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "GET") return json(405, { error: "Solo GET" });
  if (!(await esMiembro(req, SUPABASE_URL, SERVICE_KEY))) return json(401, { error: "No autorizado" });
  const url = new URL(req.url);
  const { today, nowS } = madridNow();
  try {
    if (url.searchParams.has("delays")) return json(200, await currentDelays());
    await ensure(today);
    if (url.searchParams.has("stations")) {
      const r = await ok(await db("tl_paradas?select=id:parada,name:nombre&order=nombre"));
      return json(200, await r.json());
    }
    const stop = (url.searchParams.get("stop") ?? "60000").replace(/[^0-9A-Za-z_-]/g, "").slice(0, 20);
    const kind = url.searchParams.get("kind") === "arr" ? "arr" : "dep";
    const [evR, stR, live] = await Promise.all([
      db(`tl_eventos?select=${COLS}&parada=eq.${stop}&dia=in.(${addDays(today, -1)},${today},${addDays(today, 1)})`).then(ok),
      db(`tl_paradas?select=nombre&parada=eq.${stop}`).then(ok),
      realtime(),
    ]);
    const events = await evR.json() as Event[];
    const station = ((await stR.json()) as { nombre: string }[])[0]?.nombre ?? stop;
    return json(200, {
      station, kind, now: madridClock(Date.now() / 1000).slice(0, 5),
      feedTime: live.stamp ? madridClock(live.stamp) : null,
      feedAgeS: live.stamp ? Math.round(Date.now() / 1000 - live.stamp) : null,
      rtError: live.error, rows: board(events, kind, today, nowS, live.delays),
    });
  } catch (e) {
    console.error(e);
    return json(502, { error: "No se pudieron leer los horarios de Renfe." });
  }
});
