import { assertEquals } from "jsr:@std/assert@1";
import { huella, reducir } from "./reducir.ts";

const aviso = (id: string, extra: Record<string, unknown> = {}) => ({
  id, alert: {
    headerText: { translation: [{ language: "ca", text: "Avís" }, { language: "es", text: "Aviso" }] },
    informedEntity: [{ routeId: "C5", agencyId: "x" }, { stopId: "10" }, {}],
    activePeriod: [{ start: "100", end: "200" }], cause: "OTHER", ...extra,
  },
});

Deno.test("conserva solo lo que lee leerFeed: id, un texto (el español), líneas, estaciones y periodos", () => {
  const r = reducir({ header: { timestamp: "1" }, entity: [aviso("A"), { id: "SIN_ALERTA", tripUpdate: {} }, { alert: {} }]})!;
  assertEquals(r.entity.length, 1);
  assertEquals(r.entity[0].alert.headerText, { translation: [{ language: "es", text: "Aviso" }] });
  assertEquals(r.entity[0].alert.informedEntity, [{ routeId: "C5", stopId: undefined }, { routeId: undefined, stopId: "10" }]);
  assertEquals(r.entity[0].alert.activePeriod, [{ start: "100", end: "200" }]);
  assertEquals("cause" in r.entity[0].alert, false);
});

Deno.test("sin entity no hay captura; la huella no depende de la cabecera ni de campos que no se guardan", async () => {
  assertEquals(reducir({ header: {} }), null);
  const a = await huella(reducir({ header: { timestamp: "1" }, entity: [aviso("A")] })!);
  const b = await huella(reducir({ header: { timestamp: "2" }, entity: [aviso("A", { cause: "STRIKE" })] })!);
  const c = await huella(reducir({ entity: [aviso("B")] })!);
  assertEquals(a, b);
  assertEquals(a === c, false);
});
