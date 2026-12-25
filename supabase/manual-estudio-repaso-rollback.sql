-- Revierte supabase/manual-estudio-repaso.sql. BORRA las tarjetas (se pueden volver a subir) y TODAS las respuestas (no se recuperan).
-- Para empezar de cero sin quitar las tarjetas: delete from public.fc_intentos;
drop table if exists public.fc_intentos;
drop table if exists public.fc_tarjetas;
