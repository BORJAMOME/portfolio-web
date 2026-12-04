// deno test supabase/functions/teleindicador/gtfs.test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { board, dayEvents, madridNow, readZip } from "./gtfs.ts";

// GTFS mínimo con el formato de Renfe (líneas rellenas de espacios, nombre con comillas y coma).
const FILES: Record<string, string> = {
  "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date   \n" +
    "S1,1,1,1,1,1,1,1,20261201,20261231   \nS2,0,0,0,0,0,1,0,20261201,20261231\n",
  "calendar_dates.txt": "service_id,date,exception_type\nS1,20261206,2\n",
  "routes.txt": "route_id,agency_id,route_short_name\nR1,1071,AVE\nR2,1071,AVANT\n",
  "stops.txt": 'stop_id,stop_code,stop_name\n60000,,Madrid-Puerta de Atocha\n71801,,"Barcelona, Sants"\n04040,,Zaragoza\n35000,,Toledo\n',
  "trips.txt": "route_id,service_id,trip_id,trip_headsign,trip_short_name\nR1,S1,T1,,03063   \nR2,S2,T2,,08082\n",
  "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence\n" +
    "T1,23:30:00,23:30:00,60000,1    \nT1,24:50:00,24:52:00,04040,2\nT1,26:10:00,26:10:00,71801,3\n" +
    "T2,8:15:00,8:15:00,60000,1\nT2,8:48:00,8:48:00,35000,2\n",
};

Deno.test("dayEvents: viajes del día, horas pasadas de medianoche y excepciones", () => {
  const sat = dayEvents(FILES, ["2026-12-05"]);       // sábado: circulan T1 y T2
  assertEquals(sat.length, 5);
  const zgz = sat.find((e) => e.parada === "04040")!;
  assertEquals([zgz.llegada, zgz.salida, zgz.origen, zgz.destino], [89400, 89520, "Madrid-Puerta de Atocha", "Barcelona, Sants"]);
  assertEquals(dayEvents(FILES, ["2026-12-06"]).length, 0);   // domingo: T1 anulado ese día y T2 solo sábados
});

Deno.test("board: salidas, ventana, retraso en directo y paso del día anterior", () => {
  const ev = dayEvents(FILES, ["2026-12-04", "2026-12-05"]);
  const atocha = ev.filter((e) => e.parada === "60000");
  const dep = board(atocha, "dep", "2026-12-05", 8 * 3600, new Map([["T2", 300]]));
  // A las 08:00 la ventana llega a las 20:00: el de las 23:30 todavía no sale
  assertEquals(dep.map((r) => [r.time, r.place, r.est, r.delayMin]), [["08:15", "Toledo", "08:20", 5]]);
  assertEquals(board(atocha, "dep", "2026-12-05", 12 * 3600, new Map()).map((r) => [r.time, r.place, r.live]), [["23:30", "Barcelona, Sants", false]]);
  assertEquals(board(atocha, "arr", "2026-12-05", 8 * 3600, new Map()).length, 0);   // Atocha es origen: no hay llegadas
  // A las 00:30 aún se ve la llegada a Zaragoza del tren que salió ayer a las 23:30
  const zgz = board(ev.filter((e) => e.parada === "04040"), "arr", "2026-12-05", 1800, new Map());
  assertEquals(zgz.map((r) => r.time), ["00:50"]);
});

Deno.test("readZip: lee entradas sin comprimir y comprimidas", async () => {
  const enc = new TextEncoder();
  const deflate = async (b: Uint8Array) => new Uint8Array(await new Response(new Blob([b.slice()]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  const entries = [["a.txt", enc.encode("hola"), 0], ["b.txt", await deflate(enc.encode("adiós ".repeat(50))), 8]] as const;
  const parts: number[] = [], central: number[] = [];
  const u16 = (a: number[], v: number) => a.push(v & 255, v >> 8 & 255);
  const u32 = (a: number[], v: number) => { u16(a, v & 0xffff); u16(a, v >>> 16); };
  for (const [name, data, method] of entries) {
    const off = parts.length, n = enc.encode(name);
    u32(parts, 0x04034b50); u16(parts, 20); u16(parts, 0); u16(parts, method); u32(parts, 0); u32(parts, 0);
    u32(parts, data.length); u32(parts, 0); u16(parts, n.length); u16(parts, 0); parts.push(...n, ...data);
    u32(central, 0x02014b50); u16(central, 20); u16(central, 20); u16(central, 0); u16(central, method); u32(central, 0); u32(central, 0);
    u32(central, data.length); u32(central, 0); u16(central, n.length); u16(central, 0); u16(central, 0); u16(central, 0); u16(central, 0);
    u32(central, 0); u32(central, off); central.push(...n);
  }
  const eocd: number[] = [];
  u32(eocd, 0x06054b50); u16(eocd, 0); u16(eocd, 0); u16(eocd, 2); u16(eocd, 2); u32(eocd, central.length); u32(eocd, parts.length); u16(eocd, 0);
  const files = await readZip(new Uint8Array([...parts, ...central, ...eocd]), ["a.txt", "b.txt"]);
  assertEquals(files["a.txt"], "hola");
  assertEquals(files["b.txt"], "adiós ".repeat(50));
});

Deno.test("madridNow: horario de invierno y de verano", () => {
  assertEquals(madridNow(new Date("2026-12-05T11:00:00Z")), { today: "2026-12-05", nowS: 12 * 3600 });
  assertEquals(madridNow(new Date("2026-07-01T22:30:00Z")), { today: "2026-07-02", nowS: 1800 });
});
