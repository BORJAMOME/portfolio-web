-- ═══════════════════════════════════════════════
-- supabase/manual-estudio-notas.sql: marcas, notas y progreso del «Manual de estudio», guardados en la cuenta
-- ───────────────────────────────────────────────
-- Requiere area-privada.sql (is_member). Se ejecuta UNA vez en Supabase → SQL Editor. Es idempotente y no borra datos.
-- Sin esta tabla el manual funciona igual, pero las notas solo se guardan en cada navegador.
--
-- me_notas  una fila por marca («marca:<capítulo>:<id>») o por progreso de un capítulo («prog:<capítulo>»).
--           data = la marca o { v: 0 | 1 | 2 }; vacío = se quitó (así el borrado llega a los demás dispositivos).
--           mod = cuándo se cambió, en milisegundos y según el dispositivo: entre dos versiones gana la más reciente.
-- Cada fila pertenece a quien la crea y solo la ve esa cuenta. No hay política de borrado: quitar una marca la vacía.
-- Lo leen y escriben area-privada-estudio.js y manual-estudio/notas.js. Revertir: manual-estudio-notas-rollback.sql
-- ═══════════════════════════════════════════════

create table if not exists public.me_notas (
  owner      uuid not null default auth.uid() references auth.users on delete cascade,
  id         text not null check (id ~ '^(marca:[A-Za-z0-9._-]{1,80}:m[a-z0-9]{1,40}|prog:[A-Za-z0-9._-]{1,80})$'),
  data       jsonb check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) < 400000)),
  mod        bigint not null check (mod > 0),
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

-- Un dispositivo atrasado no pisa un cambio más nuevo: la fila se queda como estaba.
create or replace function public.me_notas_reciente() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.mod < old.mod then return old; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists me_notas_reciente on public.me_notas;
create trigger me_notas_reciente before update on public.me_notas
  for each row execute function public.me_notas_reciente();

alter table public.me_notas enable row level security;
revoke all on public.me_notas from anon;
drop policy if exists "me_notas: leer"   on public.me_notas;
drop policy if exists "me_notas: crear"  on public.me_notas;
drop policy if exists "me_notas: editar" on public.me_notas;
create policy "me_notas: leer"   on public.me_notas for select to authenticated using (owner = (select auth.uid()) and public.is_member());
create policy "me_notas: crear"  on public.me_notas for insert to authenticated with check (owner = (select auth.uid()) and public.is_member());
create policy "me_notas: editar" on public.me_notas for update to authenticated
  using (owner = (select auth.uid()) and public.is_member()) with check (owner = (select auth.uid()) and public.is_member());
