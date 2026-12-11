-- ═══════════════════════════════════════════════════════════════════════════
-- Cancelaciones y retrasos por ruta (tabla de rutas del visor ferroviario)
--
-- Captura del tiempo real de Renfe (GTFS-RT trip_updates de AV/LD/MD y de Cercanías, CC BY 4.0) cada 5 minutos:
--   pg_cron ──▶ Edge Function «retrasos-captura» ──▶ public.rt_anotar() ──▶ rt_obs y rt_capturas.
-- El programador de GitHub Actions no servía para esto: en 53 horas lanzó la tarea cada 5 min solo 3 veces.
-- Una vez al día, .github/workflows/retrasos-rt.yml lee estas tablas con la clave pública, cruza cada viaje con el
-- programa de ese día (GTFS estático) y publica los agregados en visor-ferroviario/capas/retrasos.json.
--
-- Datos públicos de Renfe: lectura abierta (anon); escritura solo de la función (clave de servicio).
-- Día operativo: de 04:00 a 04:00 en hora peninsular (un tren que llega a la 01:30 cuenta en el día en que salió).
-- No confundir con capas/incidencias.json (avisos de Cercanías de Cabina).
--
-- Pasos (una vez)
--   1. Ejecuta este archivo en SQL Editor.
--   2. Despliega la función: supabase/functions/retrasos-captura/README.md
--   3. Ejecuta el bloque «PROGRAMACIÓN» del final.
-- Revertir: supabase/retrasos-rollback.sql
-- ═══════════════════════════════════════════════════════════════════════════

-- Una fila por viaje (trip_id del GTFS-RT) y día operativo, con contadores acumulados captura a captura.
create table if not exists public.rt_obs (
  dia          date        not null,
  feed         text        not null check (feed in ('ld', 'cer')),
  viaje        text        not null,
  sched        integer     not null default 0,   -- capturas en las que sale en circulación (SCHEDULED)
  canc         integer     not null default 0,   -- capturas en las que sale cancelado (CANCELED)
  ult_sched    timestamptz,                      -- última captura en circulación
  ult_retraso  integer,                          -- retraso (s) informado en esa última captura
  primary key (dia, feed, viaje)
);

-- Una fila por captura de cada feed. feed_ts = marca de tiempo de la cabecera del feed: si se repite, el feed está
-- congelado y la captura no suma (contaría dos veces lo mismo).
create table if not exists public.rt_capturas (
  ts       timestamptz not null,
  feed     text        not null check (feed in ('ld', 'cer')),
  dia      date        not null,
  feed_ts  timestamptz,
  ok       boolean     not null,   -- false: error, feed degradado (ningún tren en circulación) o feed repetido
  motivo   text,
  primary key (ts, feed)
);
create index if not exists rt_capturas_dia on public.rt_capturas (dia, feed);

alter table public.rt_obs      enable row level security;
alter table public.rt_capturas enable row level security;
drop policy if exists "lectura pública" on public.rt_obs;
create policy "lectura pública" on public.rt_obs for select to anon, authenticated using (true);
drop policy if exists "lectura pública" on public.rt_capturas;
create policy "lectura pública" on public.rt_capturas for select to anon, authenticated using (true);

-- Día operativo de un instante: fecha peninsular de (instante − 4 h).
create or replace function public.rt_dia(p_ts timestamptz) returns date
language sql immutable set search_path = '' as $$ select ((p_ts at time zone 'Europe/Madrid') - interval '4 hours')::date $$;

-- Anota una captura. p_filas: [{"v": trip_id, "s": 0|1, "c": 0|1, "r": retraso_s|null}], un elemento por viaje.
-- Devuelve 'ok', 'repetida' (misma cabecera que una captura anterior del feed) o 'no válida'.
create or replace function public.rt_anotar(p_ts timestamptz, p_feed text, p_feed_ts timestamptz, p_ok boolean,
                                            p_motivo text, p_filas jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare d date := public.rt_dia(p_ts);
begin
  if p_feed_ts is not null and exists (select 1 from rt_capturas where feed = p_feed and feed_ts = p_feed_ts) then
    insert into rt_capturas (ts, feed, dia, feed_ts, ok, motivo) values (p_ts, p_feed, d, p_feed_ts, false, 'feed repetido')
      on conflict do nothing;
    return 'repetida';
  end if;
  insert into rt_capturas (ts, feed, dia, feed_ts, ok, motivo) values (p_ts, p_feed, d, p_feed_ts, p_ok, p_motivo)
    on conflict do nothing;
  if not p_ok then return 'no válida'; end if;
  insert into rt_obs as o (dia, feed, viaje, sched, canc, ult_sched, ult_retraso)
  select d, p_feed, x->>'v', (x->>'s')::int, (x->>'c')::int,
         case when (x->>'s')::int = 1 then p_ts end,
         case when (x->>'s')::int = 1 then (x->>'r')::int end
  from jsonb_array_elements(coalesce(p_filas, '[]'::jsonb)) x
  where coalesce(x->>'v', '') <> ''
  on conflict (dia, feed, viaje) do update set
    sched       = o.sched + excluded.sched,
    canc        = o.canc + excluded.canc,
    ult_sched   = greatest(o.ult_sched, excluded.ult_sched),
    ult_retraso = case when excluded.ult_sched is not null and (o.ult_sched is null or excluded.ult_sched >= o.ult_sched)
                       then excluded.ult_retraso else o.ult_retraso end;
  return 'ok';
end $$;
revoke execute on function public.rt_anotar(timestamptz, text, timestamptz, boolean, text, jsonb) from public, anon, authenticated;
grant  execute on function public.rt_anotar(timestamptz, text, timestamptz, boolean, text, jsonb) to service_role;

-- Retención: el resumen diario se guarda en el repositorio; aquí basta con unas semanas para poder recalcular.
create or replace function public.rt_limpiar() returns void language sql security definer set search_path = public as $$
  delete from rt_obs where dia < current_date - 21;
  delete from rt_capturas where dia < current_date - 21;
$$;
revoke execute on function public.rt_limpiar() from public, anon, authenticated;

-- ─── PROGRAMACIÓN (cada 5 minutos) ───
-- Ejecuta esto DESPUÉS de desplegar la función. Reutiliza el secreto del cron del calendario
-- (vault «calendario_cron_secret» = secreto CRON_SECRET de las funciones), como interview-intel.
--
-- select cron.schedule('retrasos-captura', '*/5 * * * *', $cron$
--   select net.http_post(
--     url     := 'https://rvizmzjkxunkbqomsvcv.supabase.co/functions/v1/retrasos-captura',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'calendario_cron_secret')
--     ),
--     body    := '{}'::jsonb,
--     timeout_milliseconds := 25000
--   );
-- $cron$);
-- select cron.schedule('retrasos-limpiar', '41 4 * * 1', $$ select public.rt_limpiar() $$);
--
-- Comprobar:  select * from cron.job_run_details where jobid in (select jobid from cron.job where jobname = 'retrasos-captura')
--               order by start_time desc limit 5;
--             select dia, feed, count(*) filter (where ok) as validas, count(*) as capturas from public.rt_capturas
--               group by 1, 2 order by 1 desc, 2;
-- Pausar:     select cron.unschedule('retrasos-captura');
