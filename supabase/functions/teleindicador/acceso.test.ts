// deno test supabase/functions/teleindicador/
import { assert, assertEquals } from "jsr:@std/assert@1";
import { enEspera, esMiembro } from "./acceso.ts";

const pide = (auth?: string) => new Request("https://x/functions/v1/teleindicador", { headers: auth ? { Authorization: auth } : {} });
const rpc = (status: number, body: unknown, calls: string[] = []) => ((u: string | URL | Request, i?: RequestInit) => {
  calls.push(String(u) + " " + new Headers(i?.headers).get("Authorization"));
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}) as typeof fetch;

Deno.test("acceso: sin sesión o con la clave pública → fuera, y sin llegar a la base", async () => {
  const calls: string[] = [];
  for (const a of [undefined, "", "Bearer ", "Bearer sb_publishable_abc", "Bearer undefined"]) assert(!await esMiembro(pide(a), "https://db", "k", rpc(200, true, calls)), String(a));
  assertEquals(calls, []);
});
Deno.test("acceso: decide is_member() con la sesión de quien llama", async () => {
  const calls: string[] = [];
  assert(await esMiembro(pide("Bearer a.b.c"), "https://db", "k", rpc(200, true, calls)));
  assertEquals(calls, ["https://db/rest/v1/rpc/is_member Bearer a.b.c"]);
  assert(!await esMiembro(pide("Bearer a.b.c"), "https://db", "k", rpc(200, false)));      // con sesión, pero no es miembro
  assert(!await esMiembro(pide("Bearer a.b.c"), "https://db", "k", rpc(401, { message: "JWT expired" })));
  assert(!await esMiembro(pide("Bearer a.b.c"), "https://db", "k", (() => Promise.reject(new Error("red"))) as typeof fetch));
});
Deno.test("tras un fallo se espera antes de volver a descargar el horario", () => {
  const t = Date.parse("2026-12-26T10:00:00Z");
  assert(enEspera({ estado: "error", cargado: "2026-12-26T09:55:00Z" }, t));
  assert(!enEspera({ estado: "error", cargado: "2026-12-26T09:45:00Z" }, t));
  assert(!enEspera({ estado: "ok", cargado: "2026-12-26T09:59:00Z" }, t));
  assert(!enEspera(undefined, t));
});
