// Lógica pura de la captura (sin red ni base de datos): de un feed GTFS-RT trip_updates en JSON de Renfe a las filas
// que anota public.rt_anotar(). Pruebas: deno test --allow-read supabase/functions/retrasos-captura/

export type Fila = { v: string; s: 0 | 1; c: 0 | 1; r: number | null };
export type Captura = { ok: boolean; motivo: string | null; feedTs: string | null; filas: Fila[] };

// Retrasos de más de 6 h o adelantos de más de 30 min son errores del feed (hay valores de −11 220 s): no se usan.
export const retrasoValido = (d: unknown): number | null => {
  const n = Number(d);
  return d === null || d === undefined || d === "" || !Number.isFinite(n) || n > 21600 || n < -1800 ? null : Math.round(n);
};

// Un feed con más de 15 min de antigüedad no se cuenta: sumaría como «en circulación» trenes que ya no lo están.
export const MAX_EDAD_S = 900;

export function leerFeed(json: unknown, ahoraMs: number): Captura {
  const j = json as { header?: { timestamp?: string | number }; entity?: unknown[] };
  const t = Number(j?.header?.timestamp);
  if (!Number.isFinite(t) || t <= 0 || !Array.isArray(j?.entity)) return { ok: false, motivo: "formato no válido", feedTs: null, filas: [] };
  const feedTs = new Date(t * 1000).toISOString();
  const edad = ahoraMs / 1000 - t;
  if (edad > MAX_EDAD_S) return { ok: false, motivo: `feed con ${Math.round(edad / 60)} min de antigüedad`, feedTs, filas: [] };
  // El mismo viaje puede venir dos veces: cancelado (TUCANCEL_) y en circulación (TUUPDATE_). Cuentan las dos.
  const por = new Map<string, Fila>();
  for (const e of j.entity as Array<Record<string, any>>) {
    const tu = e?.tripUpdate, id = tu?.trip?.tripId;
    if (!id || typeof id !== "string") continue;
    const f = por.get(id) ?? { v: id, s: 0, c: 0, r: null };
    if (tu.trip.scheduleRelationship === "CANCELED") f.c = 1;
    else {
      f.s = 1;
      const d = retrasoValido(tu.delay ?? tu.stopTimeUpdate?.[0]?.arrival?.delay ?? tu.stopTimeUpdate?.[0]?.departure?.delay);
      if (d !== null) f.r = d;
    }
    por.set(id, f);
  }
  const filas = [...por.values()];
  // Feed degradado: Renfe a veces solo publica cancelados durante horas. Esa captura no cuenta.
  if (!filas.some((f) => f.s === 1)) return { ok: false, motivo: "ningún tren en circulación", feedTs, filas: [] };
  return { ok: true, motivo: null, feedTs, filas };
}
