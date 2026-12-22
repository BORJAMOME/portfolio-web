-- Revierte segundo-factor.sql: is_member() vuelve a la versión de area-privada.sql (basta la contraseña).
-- No borra los dispositivos: la web seguirá pidiendo el código, pero la base ya no lo exigirá.
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_member() from public, anon;
grant  execute on function public.is_member() to authenticated;
