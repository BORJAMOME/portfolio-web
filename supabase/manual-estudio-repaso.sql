-- ═══════════════════════════════════════════════
-- supabase/manual-estudio-repaso.sql: tarjetas y respuestas del Repaso del «Manual de estudio» (#/estudio/repaso)
-- ───────────────────────────────────────────────
-- Requiere area-privada.sql (is_member). Se ejecuta UNA vez en Supabase → SQL Editor. Es idempotente y no borra datos.
--
-- fc_tarjetas  una fila por tarjeta («card:<id>») y una de configuración («conf:base»). El contenido es privado: se sube con
--              tools/manual-estudio/publish-repaso.mjs desde una carpeta que no está en el repositorio.
--              Va aparte de me_docs para no alargar la descarga del manual.
-- fc_intentos  una fila por respuesta. Solo se añade: lo contestado no se puede cambiar ni borrar desde la web, y la situación
--              de cada tarjeta se CALCULA con ellas (así dos dispositivos no se contradicen). Lo único editable es `motivo`,
--              que se marca después de contestar. `id` lo pone el navegador: reenviar una respuesta no la duplica.
-- Lo leen y escriben manual-estudio/repaso-datos.js y repaso.js. Revertir: manual-estudio-repaso-rollback.sql
-- ═══════════════════════════════════════════════

create table if not exists public.fc_tarjetas (
  id          text primary key check (id ~ '^(card|conf):[a-z0-9-]{1,80}$'),
  pos         integer not null default 0,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 200000),
  updated_at  timestamptz not null default now()
);

create table if not exists public.fc_intentos (
  id          uuid primary key,
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  tarjeta     text not null check (tarjeta ~ '^[a-z0-9-]{1,80}$'),
  dia         date not null,                          -- día del dispositivo: los intervalos van por días
  hecho_en    timestamptz not null,                   -- cuándo se contestó (puede subirse más tarde)
  ok          boolean not null,
  seguro      boolean not null,
  err         text[] not null default '{}' check (cardinality(err) <= 8),
  variante    smallint not null default 0 check (variante between 0 and 99),
  motivo      text check (char_length(motivo) <= 60),
  created_at  timestamptz not null default now()      -- cuándo llegó a la base: la web pide solo lo nuevo
);
create index if not exists fc_intentos_owner on public.fc_intentos (owner, created_at);

alter table public.fc_tarjetas enable row level security;
alter table public.fc_intentos enable row level security;

-- Permisos por columna: de una respuesta ya guardada solo se puede escribir el motivo.
revoke all on public.fc_tarjetas, public.fc_intentos from anon;
revoke all on public.fc_intentos from authenticated;
grant select, insert on public.fc_intentos to authenticated;
grant update (motivo) on public.fc_intentos to authenticated;

drop policy if exists "fc_tarjetas: miembros" on public.fc_tarjetas;
create policy "fc_tarjetas: miembros" on public.fc_tarjetas for all to authenticated
  using (public.is_member()) with check (public.is_member());

drop policy if exists "fc_intentos: leer"   on public.fc_intentos;
drop policy if exists "fc_intentos: crear"  on public.fc_intentos;
drop policy if exists "fc_intentos: motivo" on public.fc_intentos;
create policy "fc_intentos: leer"   on public.fc_intentos for select to authenticated using (owner = (select auth.uid()) and public.is_member());
create policy "fc_intentos: crear"  on public.fc_intentos for insert to authenticated with check (owner = (select auth.uid()) and public.is_member());
create policy "fc_intentos: motivo" on public.fc_intentos for update to authenticated
  using (owner = (select auth.uid()) and public.is_member()) with check (owner = (select auth.uid()) and public.is_member());
