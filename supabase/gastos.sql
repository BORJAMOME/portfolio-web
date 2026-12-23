-- ═══════════════════════════════════════════════
-- supabase/gastos.sql: gastos a partir de tickets y facturas (los guarda SANCHO)
-- ───────────────────────────────────────────────
-- Requiere haber ejecutado antes supabase/area-privada.sql (usa public.is_member()).
-- Se ejecuta en Supabase → SQL Editor → New query → pegar → Run. Es idempotente.
-- Después hay que volver a ejecutar supabase/sancho-acceso.sql para que SANCHO llegue
-- a las tablas. Revertir con gastos-rollback.sql (borra los gastos).
--
-- Modelo
--   gastos       → un ticket o factura. «revisar» guarda lo que no cuadraba al leerlo.
--   gasto_lineas → sus productos. Los descuentos van en negativo.
-- La foto no se sube: image_hash es su huella y evita guardar dos veces la misma.
-- Un gasto equivocado se pasa a «anulado» (SANCHO no puede borrar).
-- ═══════════════════════════════════════════════

create table if not exists public.gastos (
  id          uuid primary key default gen_random_uuid(),
  fecha       date not null,
  comercio    text not null check (char_length(comercio) between 1 and 120),
  nif         text check (char_length(nif) <= 20),
  documento   text check (char_length(documento) <= 60),
  base        numeric(10,2),
  iva         numeric(10,2),
  total       numeric(10,2) not null check (total > 0),
  metodo_pago text check (metodo_pago in ('tarjeta', 'efectivo', 'bizum', 'transferencia', 'otro')),
  categoria   text not null default 'otros' check (char_length(categoria) between 1 and 40),
  revisar     text check (char_length(revisar) <= 1000),
  image_hash  text check (image_hash ~ '^[0-9a-f]{64}$'),
  estado      text not null default 'activo' check (estado in ('activo', 'anulado')),
  created_by  uuid default auth.uid() references auth.users on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists gastos_fecha_idx on public.gastos (fecha desc);
create unique index if not exists gastos_imagen_unica
  on public.gastos (image_hash) where estado = 'activo';

create table if not exists public.gasto_lineas (
  id          uuid primary key default gen_random_uuid(),
  gasto_id    uuid not null references public.gastos(id) on delete cascade,
  orden       smallint not null,
  descripcion text not null check (char_length(descripcion) between 1 and 120),
  cantidad    numeric(10,3) not null default 1 check (cantidad > 0),
  importe     numeric(10,2) not null
);
create index if not exists gasto_lineas_gasto_idx on public.gasto_lineas (gasto_id, orden);

create or replace function public.gastos_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists gastos_touch on public.gastos;
create trigger gastos_touch before update on public.gastos
  for each row execute function public.gastos_touch();

-- ─── PERMISOS ───
alter table public.gastos       enable row level security;
alter table public.gasto_lineas enable row level security;
drop policy if exists "gastos: todo" on public.gastos;
create policy "gastos: todo" on public.gastos for all to authenticated
  using (public.is_member()) with check (public.is_member());
drop policy if exists "gasto_lineas: todo" on public.gasto_lineas;
create policy "gasto_lineas: todo" on public.gasto_lineas for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- ─── GUARDAR UN TICKET ───
-- El gasto y sus líneas, o nada. Sin «security definer»: valen los permisos de quien llama.
create or replace function public.gasto_registrar(datos jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  nuevo uuid;
begin
  insert into public.gastos
    (fecha, comercio, nif, documento, base, iva, total, metodo_pago, categoria, revisar, image_hash)
  values (
    (datos ->> 'fecha')::date, datos ->> 'comercio', datos ->> 'nif', datos ->> 'documento',
    (datos ->> 'base')::numeric, (datos ->> 'iva')::numeric, (datos ->> 'total')::numeric,
    datos ->> 'metodo_pago', datos ->> 'categoria', datos ->> 'revisar', datos ->> 'image_hash')
  returning id into nuevo;

  insert into public.gasto_lineas (gasto_id, orden, descripcion, cantidad, importe)
  select nuevo, l.n, l.v ->> 'descripcion', (l.v ->> 'cantidad')::numeric, (l.v ->> 'importe')::numeric
  from jsonb_array_elements(coalesce(datos -> 'lineas', '[]'::jsonb)) with ordinality as l(v, n);

  return nuevo;
end $$;
revoke execute on function public.gasto_registrar(jsonb) from public, anon;
grant  execute on function public.gasto_registrar(jsonb) to authenticated;
