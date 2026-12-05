// Consulta actual de retrasos: no construye un histórico ni escribe en la base.
type Feed = { header?: { timestamp?: number | string }; entity?: Array<Record<string, any>> };
export type Observation = { trip: string; seconds: number | null; stop: string | null; at: number | null; number: string | null };
const SOURCES = {
  national: { updates: 'https://gtfsrt.renfe.com/trip_updates_LD.json', positions: 'https://gtfsrt.renfe.com/vehicle_positions_LD.json' },
  commuter: { updates: 'https://gtfsrt.renfe.com/trip_updates.json', positions: 'https://gtfsrt.renfe.com/vehicle_positions.json' },
};
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
function timestamp(feed: Feed, now: number) {
  const value = Number(feed.header?.timestamp);
  if (!Number.isFinite(value) || value <= 0 || value > now + 120 || now - value > 300 || !Array.isArray(feed.entity)) throw new Error('Fuente ausente o desactualizada');
  return value;
}
export function normalizeCurrent(updates: Feed, positions: Feed, now: number) {
  const stamp = timestamp(updates, now), positionStamp = timestamp(positions, now);
  const active = new Map<string, { number: string | null; at: number }>();
  for (const entity of positions.entity!) {
    const vehicle = entity.vehicle;
    const trip = vehicle?.trip?.tripId, at = Number(vehicle?.timestamp);
    // Una posición antigua no acredita que el tren siga circulando ahora.
    if (typeof trip !== 'string' || !Number.isFinite(at) || at > now + 120 || now - at > 600) continue;
    if (!active.has(trip) || at > active.get(trip)!.at) active.set(trip, { at, number: vehicle?.vehicle?.label || null });
  }
  const latest = new Map<string, Observation>();
  for (const entity of updates.entity!) {
    const update = entity.tripUpdate, trip = update?.trip?.tripId;
    if (!active.has(trip)) continue;
    if (update.trip.scheduleRelationship === 'CANCELED' || update.trip.scheduleRelationship === 3) { active.delete(trip); latest.delete(trip); continue; }
    const stops = (update.stopTimeUpdate || []).map((s: any) => ({
      stop: typeof s.stopId === 'string' ? s.stopId : null,
      seconds: finite(s.arrival?.delay) ? s.arrival.delay : finite(s.departure?.delay) ? s.departure.delay : null,
      at: Number(s.arrival?.time ?? s.departure?.time) || null,
    })).filter((s: any) => s.seconds !== null);
    // El retraso global explícito prima sobre una parada anterior. Nunca se toma
    // el máximo de todo el recorrido como si fuese el retraso actual.
    stops.sort((a: any, b: any) => Math.abs((a.at ?? now) - now) - Math.abs((b.at ?? now) - now));
    const stop = stops[0];
    const seconds = finite(update.delay) ? update.delay : stop?.seconds ?? null;
    const observation = { trip, seconds, stop: stop?.stop ?? null, at: stop?.at ?? null, number: active.get(trip)!.number };
    if (!latest.has(trip) || Math.abs((observation.at ?? now) - now) < Math.abs((latest.get(trip)!.at ?? now) - now)) latest.set(trip, observation);
  }
  for (const [trip, vehicle] of active) if (!latest.has(trip)) latest.set(trip, {trip,seconds:null,stop:null,at:null,number:vehicle.number});
  return { status: 'ok', scope: 'recent-positions', stamp, positionStamp, active: active.size, withDelay: [...latest.values()].filter(o => o.seconds !== null).length, observations: [...latest.values()] };
}
export function normalizeToday(updates: Feed, now: number) {
  const stamp = timestamp(updates, now);
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now*1000));
  const latest = new Map<string, Observation>();
  for (const entity of updates.entity!) {
    const update=entity.tripUpdate,trip=update?.trip?.tripId;
    if(typeof trip!=='string'||latest.has(trip)||!trip.includes(today)||update.trip.scheduleRelationship==='CANCELED'||update.trip.scheduleRelationship===3)continue;
    const stops=(update.stopTimeUpdate||[]).map((s:any)=>({stop:typeof s.stopId==='string'?s.stopId:null,at:Number(s.arrival?.time??s.departure?.time)||null,
      seconds:finite(s.arrival?.delay)?s.arrival.delay:finite(s.departure?.delay)?s.departure.delay:null})).filter((s:any)=>s.seconds!==null);
    stops.sort((a:any,b:any)=>Math.abs((a.at??now)-now)-Math.abs((b.at??now)-now));
    latest.set(trip,{trip,seconds:finite(update.delay)?update.delay:stops[0]?.seconds??null,stop:stops[0]?.stop??null,at:stops[0]?.at??null,number:null});
  }
  return {status:'ok',scope:'today-updates',stamp,active:latest.size,withDelay:[...latest.values()].filter(o=>o.seconds!==null).length,observations:[...latest.values()]};
}
export function createCurrentReader(fetcher: typeof fetch = fetch, clock: () => number = Date.now) {
  let cached: Promise<unknown> | null = null, fetched = 0;
  return function current() {
    if (cached && clock() - fetched < 30_000) return cached;
    fetched = clock();
    cached = Promise.all(Object.entries(SOURCES).map(async ([name, urls]) => {
      try {
        const [updates, positions] = await Promise.all((name==='national'?[urls.updates]:Object.values(urls)).map(async url => {
          const response = await fetcher(url, { signal: AbortSignal.timeout(8000) });
          if (!response.ok) throw new Error('Renfe no respondió');
          return JSON.parse((await response.text()).replace(/^\uFEFF/, '')) as Feed;
        }));
        const now=Math.floor(clock()/1000);
        return [name, name==='national'?normalizeToday(updates,now):normalizeCurrent(updates, positions,now)];
      } catch {
        return [name, { status: 'unavailable', stamp: null, active: null, withDelay: null, observations: null }];
      }
    })).then(values => ({ version: 1, fetchedAt: new Date(clock()).toISOString(), sources: Object.fromEntries(values) }));
    return cached;
  };
}
