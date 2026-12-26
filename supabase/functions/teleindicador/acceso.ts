// ¿Quien llama es miembro del área privada? verify_jwt no basta: la pasarela también acepta la clave pública, que está
// en el JavaScript de la web. is_member() se pregunta con la sesión del usuario y así cuenta el segundo factor.
export async function esMiembro(req: Request, url: string, apikey: string, f: typeof fetch = fetch): Promise<boolean> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.split(".").length !== 3) return false;   // sin sesión, o una clave sb_… en lugar de un JWT
  try {
    const r = await f(`${url}/rest/v1/rpc/is_member`, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { apikey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}",
    });
    return r.ok && (await r.json()) === true;
  } catch { return false; }
}

/** Tras un fallo de Renfe no se vuelve a descargar el horario hasta pasados unos minutos. */
export const ESPERA_MS = 10 * 60_000;
export const enEspera = (d: { estado: string; cargado: string } | undefined, ahora = Date.now()) =>
  d?.estado === "error" && ahora - Date.parse(d.cargado) < ESPERA_MS;
