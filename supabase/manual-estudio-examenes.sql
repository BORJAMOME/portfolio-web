-- ═══════════════════════════════════════════════
-- supabase/manual-estudio-examenes.sql: exámenes del Repaso del «Manual de estudio» (#/estudio/repaso/examenes)
-- ───────────────────────────────────────────────
-- Requiere area-privada.sql (is_member) y manual-estudio-repaso.sql. Se ejecuta UNA vez en Supabase → SQL Editor. Es idempotente y no borra datos.
--
-- fc_examenes  una fila por examen TERMINADO: prueba de nivel (n1 a n4) o Tribunal. Solo se añade: la nota no se cambia ni se borra desde la web.
--              Si un nivel está aprobado, abierto o en espera se CALCULA con estas filas. `id` lo pone el navegador: reenviarla no la duplica.
--              respuestas = [{ id, variante, marcadas: [índices], ok, seguro }]: sirve para volver a ver la corrección. No lleva texto del manual.
-- Cada respuesta se guarda además en fc_intentos, para que lo fallado vuelva al repaso.
-- Lo leen y escriben manual-estudio/repaso-datos.js y repaso-examen.js. Revertir: manual-estudio-examenes-rollback.sql
-- ═══════════════════════════════════════════════

create table if not exists public.fc_examenes (
  id          uuid primary key,
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  tipo        text not null check (tipo in ('n1', 'n2', 'n3', 'n4', 'tribunal')),
  dia         date not null,                          -- día del dispositivo: la espera tras suspender va por días
  hecho_en    timestamptz not null,
  aprobado    boolean not null,
  bien        smallint not null check (bien >= 0 and bien <= total),
  total       smallint not null check (total between 1 and 100),
  respuestas  jsonb not null check (jsonb_typeof(respuestas) = 'array' and octet_length(respuestas::text) < 60000),
  created_at  timestamptz not null default now()
);
create index if not exists fc_examenes_owner on public.fc_examenes (owner, hecho_en);

alter table public.fc_examenes enable row level security;
revoke all on public.fc_examenes from anon, authenticated;
grant select, insert on public.fc_examenes to authenticated;

drop policy if exists "fc_examenes: leer"  on public.fc_examenes;
drop policy if exists "fc_examenes: crear" on public.fc_examenes;
create policy "fc_examenes: leer"  on public.fc_examenes for select to authenticated using (owner = (select auth.uid()) and public.is_member());
create policy "fc_examenes: crear" on public.fc_examenes for insert to authenticated with check (owner = (select auth.uid()) and public.is_member());
