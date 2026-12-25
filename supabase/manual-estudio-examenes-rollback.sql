-- Revierte supabase/manual-estudio-examenes.sql. BORRA las notas de los exámenes (no se recuperan). Las respuestas siguen en fc_intentos.
drop table if exists public.fc_examenes;
