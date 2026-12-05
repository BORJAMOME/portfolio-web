# Edge Function `teleindicador`

Panel de llegadas y salidas de Renfe (Larga y Media Distancia) en el inicio del Manual de ferrocarriles.
La web (`teleindicador/panel.js`) la llama con la sesión del área privada (`verify_jwt` activo).

## Fuentes (datos abiertos de Renfe, data.renfe.com)
- Horario programado (GTFS): `https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip`
- Tiempo real (GTFS-RT en JSON): `https://gtfsrt.renfe.com/trip_updates_LD.json` (caché de 30 s por instancia)

## Peticiones
- `GET ?stop=<id>&kind=arr|dep` → `{station, kind, now, feedTime, feedAgeS, rtError, rows}`
- `GET ?stations=1` → `[{id, name}]` para el buscador

## Caché en la base (`supabase/teleindicador.sql`)
`tl_dias`, `tl_paradas`, `tl_eventos`: solo las usa la función con la clave de servicio (RLS sin políticas para la web).
Carga perezosa, sin pg_cron: la primera petición de un día descarga el GTFS y carga hoy y mañana (~12 000 pasos por día);
después, un día cargado en una fecha anterior se renueva en segundo plano (`EdgeRuntime.waitUntil`).
Cada carga escribe con un `lote` nuevo y luego borra el anterior: el panel nunca se queda vacío.

Comprobar: `select dia, estado, cargado, filas, error from public.tl_dias order by dia;`

## Lógica y pruebas
`gtfs.ts` es lógica pura (lector zip con `DecompressionStream`, calendario, ventana de 12 h, trenes acoplados, hora de Madrid).
`deno test --allow-read supabase/functions/teleindicador/`

## Desplegar y revertir
`npx supabase functions deploy teleindicador --project-ref rvizmzjkxunkbqomsvcv`
Revertir: `supabase/teleindicador-rollback.sql` y `npx supabase functions delete teleindicador --project-ref rvizmzjkxunkbqomsvcv`.
