-- ═════════════════════════════════════════════════════════════════
-- Avisos de Cercanías y Rodalies (GTFS-RT alerts de Renfe, CC BY 4.0): captura cada 5 minutos
--
--   pg_cron ──▶ Edge Function «avisos-captura» ──▶ public.rt_av_anotar() ──▶ rt_av_capturas y rt_av_cuerpos.
--
-- El programador de GitHub Actions lanzaba la tarea de 5 min entre 1 y 6 veces al día (de 288): ningún día era válido.
-- La función solo descarga el feed, lo reduce a los campos que usa el registro (reducir.ts) y lo guarda; no interpreta nada.
-- Una vez al día (en realidad cada hora), tools/avisos/avisos.mjs reproducir lee estas tablas con la clave pública y
-- las pasa por la misma lógica de siempre (anotar → tramos, fin, validez del día). Así las reglas viven en un solo sitio.
--
-- rt_av_cuerpos: un cuerpo por huella (los avisos cambian poco: unos pocos al día). rt_av_capturas: una fila por captura.
-- Lectura abierta (anon); escritura solo de la función (clave de servicio). Revertir: supabase/avisos-rollback.sql
-- ═════════════════════════════════════════════════════════════════

create table if not exists public.rt_av_cuerpos (
  hash   text        primary key,
  cuerpo jsonb       not null,
  creado timestamptz not null default now()
);

create table if not exists public.rt_av_capturas (
  ts      timestamptz primary key,
  feed_ts timestamptz,
  ok      boolean     not null,   -- false: error de descarga o respuesta no válida
  motivo  text,
  hash    text        references public.rt_av_cuerpos (hash)
);

alter table public.rt_av_cuerpos  enable row level security;
alter table public.rt_av_capturas enable row level security;
drop policy if exists "lectura pública" on public.rt_av_cuerpos;
create policy "lectura pública" on public.rt_av_cuerpos for select to anon, authenticated using (true);
drop policy if exists "lectura pública" on public.rt_av_capturas;
create policy "lectura pública" on public.rt_av_capturas for select to anon, authenticated using (true);

create or replace function public.rt_av_anotar(p_ts timestamptz, p_feed_ts timestamptz, p_ok boolean, p_motivo text,
                                               p_hash text, p_cuerpo jsonb)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_ok and p_hash is not null and p_cuerpo is not null then
    insert into rt_av_cuerpos (hash, cuerpo) values (p_hash, p_cuerpo) on conflict do nothing;
  end if;
  insert into rt_av_capturas (ts, feed_ts, ok, motivo, hash)
    values (p_ts, p_feed_ts, p_ok, p_motivo, case when p_ok then p_hash end) on conflict do nothing;
  return case when p_ok then 'ok' else 'no válida' end;
end $$;
revoke execute on function public.rt_av_anotar(timestamptz, timestamptz, boolean, text, text, jsonb) from public, anon, authenticated;
grant  execute on function public.rt_av_anotar(timestamptz, timestamptz, boolean, text, text, jsonb) to service_role;

-- Retención: lo cerrado se guarda en el repositorio (capas/avisos/); aquí bastan dos semanas para poder reproducir.
create or replace function public.rt_av_limpiar() returns void language sql security definer set search_path = public as $$
  delete from rt_av_capturas where ts < now() - interval '14 days';
  delete from rt_av_cuerpos c where not exists (select 1 from rt_av_capturas k where k.hash = c.hash);
$$;
revoke execute on function public.rt_av_limpiar() from public, anon, authenticated;

-- ─── PROGRAMACIÓN (cada 5 minutos) ───
-- Ejecuta esto DESPUÉS de desplegar la función (supabase/functions/avisos-captura). Mismo secreto que retrasos-captura.
--
-- select cron.schedule('avisos-captura', '*/5 * * * *', $cron$
--   select net.http_post(
--     url     := 'https://rvizmzjkxunkbqomsvcv.supabase.co/functions/v1/avisos-captura',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'calendario_cron_secret')
--     ),
--     body    := '{}'::jsonb,
--     timeout_milliseconds := 25000
--   );
-- $cron$);
-- select cron.schedule('avisos-limpiar', '47 4 * * 1', $$ select public.rt_av_limpiar() $$);
--
-- Comprobar:  select date(ts at time zone 'Europe/Madrid') dia, count(*) filter (where ok) validas, count(*) from public.rt_av_capturas group by 1 order by 1 desc;
-- Pausar:     select cron.unschedule('avisos-captura');
