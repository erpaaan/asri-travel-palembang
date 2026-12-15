alter table public.schedules enable row level security;

drop policy if exists "schedules_public_read" on public.schedules;
create policy "schedules_public_read"
  on public.schedules
  for select
  to anon, authenticated
  using (true);

drop policy if exists "schedules_public_insert" on public.schedules;
drop policy if exists "schedules_public_update" on public.schedules;
drop policy if exists "schedules_public_delete" on public.schedules;
drop policy if exists "Akses penuh tabel jadwal" on public.schedules;
