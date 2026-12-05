-- Revierte supabase/teleindicador.sql. La Edge Function se borra aparte:
--   npx supabase functions delete teleindicador --project-ref rvizmzjkxunkbqomsvcv
drop table if exists public.tl_eventos;
drop table if exists public.tl_paradas;
drop table if exists public.tl_dias;
