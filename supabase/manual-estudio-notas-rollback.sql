-- Revierte supabase/manual-estudio-notas.sql. BORRA de la cuenta las marcas, las notas y el progreso del Manual de estudio.
-- Antes: Manual → un capítulo → «Mis notas» → «Descargar copia». Lo guardado en cada navegador no se toca.
drop table if exists public.me_notas;
drop function if exists public.me_notas_reciente();
