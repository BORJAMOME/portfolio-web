-- Revierte supabase/gastos.sql. DESTRUCTIVO: borra todos los gastos y sus productos.
-- Las fotos de los tickets no están aquí: siguen en el equipo donde corre SANCHO.
drop function if exists public.gasto_registrar(jsonb);
drop table if exists public.gasto_lineas, public.gastos cascade;
drop function if exists public.gastos_touch();
