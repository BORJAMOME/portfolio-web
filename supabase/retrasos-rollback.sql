-- Revierte supabase/retrasos.sql (cancelaciones y retrasos por ruta). Borra la captura acumulada en Supabase;
-- los resúmenes diarios publicados en visor-ferroviario/capas/retrasos/ no se tocan.
-- Antes, quita la función: npx supabase functions delete retrasos-captura --project-ref rvizmzjkxunkbqomsvcv
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('retrasos-captura', 'retrasos-limpiar');
  end if;
end $$;
drop function if exists public.rt_anotar(timestamptz, text, timestamptz, boolean, text, jsonb);
drop function if exists public.rt_limpiar();
drop function if exists public.rt_dia(timestamptz);
drop table if exists public.rt_obs;
drop table if exists public.rt_capturas;
