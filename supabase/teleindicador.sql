-- ═══════════════════════════════════════════════════════════════════════════
-- Teleindicador del Manual de ferrocarriles (Edge Function `teleindicador`)
--
-- Caché del horario de Larga y Media Distancia de Renfe (datos abiertos, data.renfe.com):
-- un paso por estación de cada viaje que circula ayer, hoy y mañana. La escribe y la lee
-- solo la función, con la clave de servicio; la web nunca consulta estas tablas.
-- La función carga un día la primera vez que se pide y lo renueva una vez al día: sin pg_cron.
-- Revertir: supabase/teleindicador-rollback.sql
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.tl_dias (
  dia      date primary key,
  estado   text not null check (estado in ('ok', 'error')),
  cargado  timestamptz not null default now(),
  filas    integer,
  error    text
);

create table if not exists public.tl_paradas (
  parada  text primary key,
  nombre  text not null
);

create table if not exists public.tl_eventos (
  dia       date    not null,
  parada    text    not null,
  viaje     text    not null,
  numero    text    not null,
  producto  text    not null,
  llegada   integer not null,   -- segundos desde las 00:00 del día (pueden pasar de 86 400)
  salida    integer not null,
  primero   boolean not null,
  ultimo    boolean not null,
  origen    text    not null,
  destino   text    not null,
  lote      timestamptz not null default now(),   -- carga que escribió la fila (renovar sin dejar huecos)
  primary key (dia, parada, viaje)
);
create index if not exists tl_eventos_parada on public.tl_eventos (parada, dia);

-- RLS sin políticas para la web: solo la clave de servicio (la función) entra.
alter table public.tl_dias    enable row level security;
alter table public.tl_paradas enable row level security;
alter table public.tl_eventos enable row level security;

-- SANCHO puede consultarlas (mismo criterio que supabase/sancho-acceso.sql, donde también están listadas).
do $$
declare t text;
begin
  if to_regprocedure('public.is_sancho()') is null then return; end if;
  foreach t in array array['tl_dias', 'tl_paradas', 'tl_eventos'] loop
    execute format('drop policy if exists "sancho: leer" on public.%I', t);
    execute format('create policy "sancho: leer" on public.%I for select to authenticated using (public.is_sancho())', t);
  end loop;
end $$;

-- Comprobación tras la primera visita al manual:
--   select dia, estado, cargado, filas, error from public.tl_dias order by dia;
