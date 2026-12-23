// Lógica pura (sin red ni base de datos) de la captura de avisos: del feed GTFS-RT alerts de Renfe a la versión reducida que
// se guarda. Se conservan solo los campos que lee leerFeed() de tools/avisos/avisos.mjs (id, textos, líneas, estaciones y
// periodos), con la misma forma, para que esa función la lea sin cambios. Pruebas: reducir.test.ts y tools/avisos/avisos.test.mjs.

type Traduccion = { language?: string; text?: string };
type Texto = { translation?: Traduccion[] };
export type Reducido = { entity: Array<{ id: string; alert: { headerText?: Texto; descriptionText?: Texto; informedEntity: Array<{ routeId?: string; stopId?: string }>; activePeriod: Array<{ start?: string | number; end?: string | number }> } }> };

// Misma elección que leerFeed: la traducción al español y, si no hay, la primera.
const texto = (v?: Texto): Texto | undefined => {
  const t = v?.translation ?? [];
  const e = t.find((x) => x.language === "es") ?? t[0];
  return e ? { translation: [{ language: e.language, text: e.text }] } : undefined;
};

export function reducir(json: unknown): Reducido | null {
  const j = json as { entity?: unknown[] };
  if (!Array.isArray(j?.entity)) return null;
  const entity: Reducido["entity"] = [];
  for (const e of j.entity as Array<Record<string, any>>) {
    const a = e?.alert;
    if (!a || typeof e.id !== "string" || !e.id) continue;
    entity.push({
      id: e.id,
      alert: {
        headerText: texto(a.headerText), descriptionText: texto(a.descriptionText),
        informedEntity: (a.informedEntity ?? []).map((i: any) => ({ routeId: i.routeId, stopId: i.stopId })).filter((i: any) => i.routeId || i.stopId),
        activePeriod: (a.activePeriod ?? []).map((p: any) => ({ start: p.start, end: p.end })),
      },
    });
  }
  return { entity };
}

// Huella del contenido reducido: la misma huella = el mismo cuerpo, que se guarda una sola vez (los avisos cambian poco).
export async function huella(r: Reducido): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(r)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
