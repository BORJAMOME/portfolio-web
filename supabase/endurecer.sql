-- ═══════════════════════════════════════════════════════════════════════════
-- ENDURECIMIENTO · permisos que sobran (auditoría de seguridad de diciembre de 2026)
-- Se ejecuta en Supabase → SQL Editor. Es idempotente. Revertir con endurecer-rollback.sql.
--
-- No cambia lo que ve nadie: hoy RLS ya devuelve cero filas en estas tablas a quien no debe verlas.
-- Quita la segunda puerta, para que una política mal escrita en el futuro no baste para abrirlas.
--   1. anon (la clave pública, sin sesión) deja de tener permisos en tablas que no son públicas.
--      rt_* sigue abierta a propósito: son datos públicos de Renfe y la lee el workflow diario.
--   2. Las funciones que solo usan los triggers dejan de poder ejecutarse por la API (el trigger no lo necesita).
--   3. search_path fijo en las funciones que no lo tenían.
-- ═══════════════════════════════════════════════════════════════════════════
do $$
declare t text; f text;
begin
  foreach t in array array['members', 'agents', 'sancho_latido', 'sancho_vigilancia', 'tl_dias', 'tl_paradas', 'tl_eventos'] loop
    if to_regclass('public.' || t) is not null then execute format('revoke all on public.%I from anon', t); end if;
  end loop;
  -- Sin políticas: solo las usan is_sancho() y sancho_minutos_sin_latido(), que son SECURITY DEFINER.
  foreach t in array array['agents', 'sancho_vigilancia'] loop
    if to_regclass('public.' || t) is not null then execute format('revoke all on public.%I from authenticated', t); end if;
  end loop;
  foreach f in array array['kb_tarjetas_before', 'kb_tarjetas_log_insert', 'ps_ideas_log', 'ps_projects_log', 'ps_tasks_after_insert', 'ps_tasks_before'] loop
    if to_regprocedure('public.' || f || '()') is not null then
      execute format('revoke execute on function public.%I() from public, anon, authenticated', f);
    end if;
  end loop;
  foreach f in array array['cs_garments_before()', 'cs_touch()', 'ps_convert_idea(uuid)', 'cs_is_hex(text)', 'cs_valid_palette_colors(jsonb)', 'cs_valid_outfit_items(jsonb)', 'cs_valid_inspiration_palette(jsonb)', 'cs_valid_inspiration_suggestions(jsonb)'] loop
    if to_regprocedure('public.' || f) is not null then
      execute 'alter function public.' || f || ' set search_path = public, pg_temp';
    end if;
  end loop;
end $$;

-- Comprobación: tiene que devolver 0 filas.
select table_name, privilege_type from information_schema.role_table_grants
where grantee = 'anon' and table_schema = 'public' and table_name not like 'rt\_%';
