-- Revierte supabase/avisos.sql. Borra la captura de avisos acumulada en Supabase; los archivos de capas/avisos/ no se tocan.
-- Antes, quita la función: npx supabase functions delete avisos-captura --project-ref rvizmzjkxunkbqomsvcv
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobname) from cron.job where jobname in ('avisos-captura', 'avisos-limpiar');
  end if;
end $$;
drop function if exists public.rt_av_anotar(timestamptz, timestamptz, boolean, text, text, jsonb);
drop function if exists public.rt_av_limpiar();
drop table if exists public.rt_av_capturas;
drop table if exists public.rt_av_cuerpos;
