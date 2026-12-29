-- Revierte endurecer.sql: devuelve los permisos que Supabase da por defecto. RLS sigue activo.
do $$
declare t text; f text;
begin
  foreach t in array array['members', 'agents', 'sancho_latido', 'sancho_vigilancia', 'tl_dias', 'tl_paradas', 'tl_eventos'] loop
    if to_regclass('public.' || t) is not null then execute format('grant all on public.%I to anon', t); end if;
  end loop;
  foreach t in array array['agents', 'sancho_vigilancia'] loop
    if to_regclass('public.' || t) is not null then execute format('grant all on public.%I to authenticated', t); end if;
  end loop;
  foreach f in array array['kb_tarjetas_before', 'kb_tarjetas_log_insert', 'ps_ideas_log', 'ps_projects_log', 'ps_tasks_after_insert', 'ps_tasks_before'] loop
    if to_regprocedure('public.' || f || '()') is not null then
      execute format('grant execute on function public.%I() to public, anon, authenticated', f);
    end if;
  end loop;
  foreach f in array array['cs_garments_before()', 'cs_touch()', 'ps_convert_idea(uuid)', 'cs_is_hex(text)', 'cs_valid_palette_colors(jsonb)', 'cs_valid_outfit_items(jsonb)', 'cs_valid_inspiration_palette(jsonb)', 'cs_valid_inspiration_suggestions(jsonb)'] loop
    if to_regprocedure('public.' || f) is not null then execute 'alter function public.' || f || ' reset search_path'; end if;
  end loop;
end $$;
