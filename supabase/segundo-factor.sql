-- ═══════════════════════════════════════════════════════════════════════════
-- SEGUNDO FACTOR · el área privada exige el código cuando la cuenta lo tiene activado
-- Requiere area-privada.sql. Se ejecuta en Supabase → SQL Editor. Es idempotente.
-- Revertir con segundo-factor-rollback.sql.
--
-- Qué hace: sustituye is_member(), la función por la que pasan las políticas de tablas y archivos.
--   · Cuenta SIN segundo factor verificado: todo sigue igual, basta la contraseña.
--   · Cuenta CON segundo factor verificado: la sesión tiene que ser «aal2» (contraseña + código).
-- Por eso ejecutarlo antes de activar el factor no deja a nadie fuera.
-- SANCHO no cambia: entra con is_sancho(), que no se toca.
--
-- Orden para activarlo:
--   1. Publicar la web con el paso del código y desplegar las Edge Functions.
--   2. Ejecutar este archivo.
--   3. Área privada → Configuración → Seguridad: añadir el móvil (un segundo dispositivo es opcional).
--   4. Cerrar sesión y volver a entrar con el código.
--
-- Si se pierden todos los dispositivos: segundo-factor-recuperar.sql, desde el SQL Editor. Para eso hace
-- falta entrar en el panel de Supabase, que tiene su propio acceso: que no dependa del mismo móvil.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()))
    and (
      coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors
        where user_id = (select auth.uid()) and status = 'verified'
      )
    )
$$;
revoke execute on function public.is_member() from public, anon;
grant  execute on function public.is_member() to authenticated;
