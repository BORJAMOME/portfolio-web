import { assertEquals } from "jsr:@std/assert@1";
import { leerFeed, retrasoValido } from "./captura.ts";

const ahora = Date.parse("2026-12-11T10:00:00Z");
const feed = (entity: unknown[], edadS = 30) => ({ header: { timestamp: String(ahora / 1000 - edadS) }, entity });
const tu = (id: string, rel: string, delay?: number) => ({ tripUpdate: { trip: { tripId: id, scheduleRelationship: rel }, ...(delay !== undefined ? { delay } : {}) } });

Deno.test("un viaje cancelado y en circulación a la vez cuenta las dos cosas", () => {
  const c = leerFeed(feed([tu("A", "CANCELED"), tu("A", "SCHEDULED", 420), tu("B", "SCHEDULED", 0), tu("C", "CANCELED")]), ahora);
  assertEquals(c.ok, true);
  assertEquals(c.filas.find((f) => f.v === "A"), { v: "A", s: 1, c: 1, r: 420 });
  assertEquals(c.filas.find((f) => f.v === "C"), { v: "C", s: 0, c: 1, r: null });
});

Deno.test("retraso de la primera parada si el viaje no trae el suyo; los imposibles no se usan", () => {
  const c = leerFeed(feed([{ tripUpdate: { trip: { tripId: "A", scheduleRelationship: "SCHEDULED" }, stopTimeUpdate: [{ arrival: { delay: 300 } }] } }, tu("B", "SCHEDULED", -11220)]), ahora);
  assertEquals(c.filas.map((f) => f.r), [300, null]);
  assertEquals(retrasoValido(21600), 21600);
  assertEquals(retrasoValido(21601), null);
  assertEquals(retrasoValido(null), null);
});

Deno.test("feed degradado (solo cancelados), antiguo o mal formado: la captura no cuenta", () => {
  assertEquals(leerFeed(feed([tu("A", "CANCELED")]), ahora).ok, false);
  assertEquals(leerFeed(feed([tu("A", "SCHEDULED", 0)], 1200), ahora).ok, false);
  assertEquals(leerFeed({ entity: [] }, ahora).ok, false);
  assertEquals(leerFeed(feed([tu("A", "SCHEDULED", 0)]), ahora).feedTs, "2026-12-11T09:59:30.000Z");
});
