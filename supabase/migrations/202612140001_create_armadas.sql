create table if not exists public.armadas (
  id uuid primary key default gen_random_uuid(),
  nama_armada text not null,
  plat_nomor text not null,
  kapasitas integer not null default 9 check (kapasitas > 0),
  status text not null default 'Tersedia',
  created_at timestamptz default now(),
  name text,
  plate_number text,
  capacity integer default 9 check (capacity > 0),
  jenis_mobil text,
  vehicle_type text,
  nama_supir text,
  driver_name text
);

alter table public.armadas enable row level security;

drop policy if exists "armadas_public_read" on public.armadas;
create policy "armadas_public_read"
  on public.armadas
  for select
  to anon, authenticated
  using (true);

drop policy if exists "armadas_public_insert" on public.armadas;
drop policy if exists "armadas_public_update" on public.armadas;
drop policy if exists "armadas_public_delete" on public.armadas;
drop policy if exists "Akses penuh tabel armadas" on public.armadas;
