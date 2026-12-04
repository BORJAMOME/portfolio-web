// Lógica pura del teleindicador (sin red ni base de datos), para poder probarla con `deno test`.
//   · readZip: lee un ZIP en memoria (solo «stored» y «deflate», lo que usa Renfe) sin dependencias.
//   · dayEvents: de los ficheros GTFS saca los paso por estación de los viajes que circulan un día.
//   · board: arma el panel de una estación (salidas o llegadas) con el retraso en directo.

export const DAY = 86_400;

export type Event = {
  dia: string; parada: string; viaje: string; numero: string; producto: string;
  llegada: number; salida: number; primero: boolean; ultimo: boolean; origen: string; destino: string;
};

// ---------- ZIP ----------
export async function readZip(buf: Uint8Array, names: string[]): Promise<Record<string, string>> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("ZIP sin directorio central");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out: Record<string, string> = {};
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("ZIP dañado");
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commLen;
    if (!names.includes(name)) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const raw = buf.subarray(start, start + size);
    if (method === 0) out[name] = dec.decode(raw);
    else if (method === 8) {
      const stream = new Blob([raw.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      out[name] = await new Response(stream).text();
    } else throw new Error(`Compresión ${method} no soportada`);
  }
  return out;
}

// ---------- CSV ----------
// Renfe rellena las líneas con espacios; los nombres de estación pueden ir entre comillas.
function splitCsv(line: string): string[] {
  if (!line.includes('"')) return line.split(",").map((s) => s.trim());
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}
function* rows(text: string): Generator<Record<string, string>> {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const head = splitCsv(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const v = splitCsv(lines[i]), r: Record<string, string> = {};
    head.forEach((h, j) => { if (h) r[h] = v[j] ?? ""; });
    yield r;
  }
}
const secs = (hms: string) => { const [h, m, s] = hms.split(":").map(Number); return h * 3600 + m * 60 + (s || 0); };

// ---------- Viajes de un día ----------
export function activeServices(files: Record<string, string>, dia: string): Set<string> {
  const key = dia.replaceAll("-", "");
  const wd = (new Date(dia + "T12:00:00Z").getUTCDay() + 6) % 7;  // 0 = lunes
  const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  const act = new Set<string>();
  for (const r of rows(files["calendar.txt"])) {
    if (r.start_date <= key && key <= r.end_date && r[DAYS[wd]] === "1") act.add(r.service_id);
  }
  for (const r of rows(files["calendar_dates.txt"])) {
    if (r.date !== key) continue;
    if (r.exception_type === "1") act.add(r.service_id); else act.delete(r.service_id);
  }
  return act;
}

export function stationNames(files: Record<string, string>): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows(files["stops.txt"])) m.set(r.stop_id, r.stop_name);
  return m;
}

export function dayEvents(files: Record<string, string>, dias: string[]): Event[] {
  const names = stationNames(files);
  const routes = new Map<string, string>();
  for (const r of rows(files["routes.txt"])) routes.set(r.route_id, r.route_short_name);
  const byDay = dias.map((d) => activeServices(files, d));
  const trips = new Map<string, { producto: string; numero: string; dias: string[] }>();
  for (const r of rows(files["trips.txt"])) {
    const ds = dias.filter((_, i) => byDay[i].has(r.service_id));
    if (ds.length) trips.set(r.trip_id, { producto: routes.get(r.route_id) ?? "", numero: r.trip_short_name, dias: ds });
  }
  // stop_times es el fichero grande: se recorre a mano y solo se guardan los viajes del día
  const per = new Map<string, [number, string, number, number][]>();
  const text = files["stop_times.txt"];
  let i = text.indexOf("\n") + 1;
  while (i > 0 && i < text.length) {
    const j = text.indexOf("\n", i), line = text.slice(i, j < 0 ? undefined : j);
    i = j < 0 ? -1 : j + 1;
    const c1 = line.indexOf(",");
    if (c1 < 0) continue;
    const tid = line.slice(0, c1);
    if (!trips.has(tid)) continue;
    const v = line.split(",");
    let list = per.get(tid);
    if (!list) per.set(tid, list = []);
    list.push([Number(v[4]), v[3].trim(), secs(v[1]), secs(v[2])]);
  }
  const out: Event[] = [];
  for (const [tid, st] of per) {
    st.sort((a, b) => a[0] - b[0]);
    const t = trips.get(tid)!;
    const origen = names.get(st[0][1]) ?? st[0][1], destino = names.get(st[st.length - 1][1]) ?? st[st.length - 1][1];
    for (const dia of t.dias) {
      st.forEach(([, parada, llegada, salida], k) => out.push({
        dia, parada, viaje: tid, numero: t.numero, producto: t.producto, llegada, salida,
        primero: k === 0, ultimo: k === st.length - 1, origen, destino,
      }));
    }
  }
  return out;
}

// ---------- Panel ----------
export const hhmm = (t: number) => {
  t = ((t % DAY) + DAY) % DAY;
  return String(Math.floor(t / 3600)).padStart(2, "0") + ":" + String(Math.floor((t % 3600) / 60)).padStart(2, "0");
};

export type Row = { time: string; place: string; product: string; number: string; live: boolean; delayMin: number | null; est: string | null };

/** events: los pasos por la estación de ayer, hoy y mañana; today: fecha de Madrid (AAAA-MM-DD); nowS: segundos desde las 00:00 de Madrid. */
export function board(events: Event[], kind: "dep" | "arr", today: string, nowS: number, delays: Map<string, number>, limit = 10, windowH = 12): Row[] {
  const base = Date.parse(today + "T00:00:00Z");
  const found = new Map<string, { t: number; product: string; number: string; places: string[]; live: boolean; delay: number | null }>();
  for (const e of events) {
    if ((kind === "dep" && e.ultimo) || (kind === "arr" && e.primero)) continue;
    const offset = Math.round((Date.parse(e.dia + "T00:00:00Z") - base) / 1000);
    const t = (kind === "dep" ? e.salida : e.llegada) + offset;
    const live = delays.has(e.viaje), delay = delays.get(e.viaje) ?? 0;
    if (t + delay < nowS - 60 || t > nowS + windowH * 3600) continue;
    const place = kind === "dep" ? e.destino : e.origen;
    const key = t + "|" + e.numero;   // los trenes acoplados son dos viajes con el mismo número y hora
    const f = found.get(key);
    if (f) {
      if (!f.places.includes(place)) f.places.push(place);
      if (live && !f.live) { f.live = true; f.delay = delay; }
      continue;
    }
    found.set(key, { t, product: e.producto, number: e.numero, places: [place], live, delay: live ? delay : null });
  }
  return [...found.values()].sort((a, b) => a.t - b.t || a.number.localeCompare(b.number)).slice(0, limit).map((r) => ({
    time: hhmm(r.t), place: r.places.join(" / "), product: r.product, number: r.number, live: r.live,
    delayMin: r.delay == null ? null : Math.round(r.delay / 60),
    est: r.delay && r.delay >= 60 ? hhmm(r.t + r.delay) : null,
  }));
}

/** Fecha (AAAA-MM-DD) y segundos desde medianoche en Madrid. */
export function madridNow(d = new Date()): { today: string; nowS: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { today: `${p.year}-${p.month}-${p.day}`, nowS: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second) };
}
export const addDays = (dia: string, n: number) => new Date(Date.parse(dia + "T12:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
