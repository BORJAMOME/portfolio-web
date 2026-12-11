# Edge Function `retrasos-captura`

Captura cada 5 minutos el tiempo real de Renfe para las cancelaciones y retrasos por ruta de la tabla de rutas del visor ferroviario.
Tablas, función SQL y programación: `supabase/retrasos.sql`. Cierre diario y agregados: `tools/rutas/retrasos.mjs` y
`.github/workflows/retrasos-rt.yml`. Contexto y definiciones: `visor-ferroviario/RUTAS_ESTADO.md`.

## Fuentes (datos abiertos de Renfe, CC BY 4.0)
- AV/LD/MD: `https://gtfsrt.renfe.com/trip_updates_LD.json`
- Cercanías: `https://gtfsrt.renfe.com/trip_updates.json`

## Qué guarda
Por viaje (`trip_id`) y día operativo (04:00 a 04:00, hora peninsular), en `public.rt_obs`:
- en cuántas capturas sale en circulación y en cuántas cancelado;
- la última captura en circulación, con su retraso.

Cada captura deja una fila en `public.rt_capturas`. No cuenta (`ok = false`) si falla, si el feed tiene más de 15 minutos, si se repite (misma cabecera que una captura anterior) o si no trae ningún tren en circulación.

## Desplegar
1. `supabase/retrasos.sql` en SQL Editor.
2. `npx supabase functions deploy retrasos-captura --no-verify-jwt --project-ref rvizmzjkxunkbqomsvcv` (usa el secreto `CRON_SECRET` que ya tienen calendario-sync e interview-intel).
3. El bloque «PROGRAMACIÓN» del final de `supabase/retrasos.sql`.

Comprobar: `select dia, feed, count(*) filter (where ok) as validas, count(*) from public.rt_capturas group by 1, 2 order by 1 desc, 2;`

## Pruebas
`deno test --allow-read supabase/functions/retrasos-captura/`

## Revertir
`supabase/retrasos-rollback.sql` y `npx supabase functions delete retrasos-captura --project-ref rvizmzjkxunkbqomsvcv`.
