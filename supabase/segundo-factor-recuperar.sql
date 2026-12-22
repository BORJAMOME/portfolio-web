-- Recuperar el acceso si se han perdido TODOS los dispositivos del segundo factor.
-- Se ejecuta en Supabase → SQL Editor. Quita los dispositivos de los miembros (no los de SANCHO) y cierra sus
-- sesiones; después se entra solo con la contraseña y se vuelve a activar en Configuración → Seguridad.
begin;
delete from auth.mfa_factors where user_id in (select user_id from public.members);
delete from auth.sessions    where user_id in (select user_id from public.members);
commit;
