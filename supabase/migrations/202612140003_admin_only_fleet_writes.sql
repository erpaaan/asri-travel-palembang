create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'pelanggan'
    check (role in ('pelanggan', 'admin', 'driver', 'owner')),
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_read_own" on public.profiles;
create policy "profiles_read_own"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    'pelanggan'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

insert into public.profiles (id, full_name, phone, role)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  nullif(raw_user_meta_data ->> 'phone', ''),
  'pelanggan'
from auth.users
on conflict (id) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.armadas enable row level security;
drop policy if exists "Akses penuh tabel armadas" on public.armadas;
drop policy if exists "armadas_public_insert" on public.armadas;
drop policy if exists "armadas_public_update" on public.armadas;
drop policy if exists "armadas_public_delete" on public.armadas;
drop policy if exists "armadas_admin_insert" on public.armadas;
drop policy if exists "armadas_admin_update" on public.armadas;
drop policy if exists "armadas_admin_delete" on public.armadas;

drop policy if exists "armadas_public_read" on public.armadas;
create policy "armadas_public_read"
  on public.armadas
  for select
  to anon, authenticated
  using (true);

create policy "armadas_admin_insert"
  on public.armadas
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "armadas_admin_update"
  on public.armadas
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "armadas_admin_delete"
  on public.armadas
  for delete
  to authenticated
  using ((select public.is_admin()));

alter table public.schedules enable row level security;
drop policy if exists "Akses penuh tabel jadwal" on public.schedules;
drop policy if exists "schedules_public_insert" on public.schedules;
drop policy if exists "schedules_public_update" on public.schedules;
drop policy if exists "schedules_public_delete" on public.schedules;
drop policy if exists "schedules_admin_insert" on public.schedules;
drop policy if exists "schedules_admin_update" on public.schedules;
drop policy if exists "schedules_admin_delete" on public.schedules;

drop policy if exists "schedules_public_read" on public.schedules;
create policy "schedules_public_read"
  on public.schedules
  for select
  to anon, authenticated
  using (true);

create policy "schedules_admin_insert"
  on public.schedules
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "schedules_admin_update"
  on public.schedules
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "schedules_admin_delete"
  on public.schedules
  for delete
  to authenticated
  using ((select public.is_admin()));

grant select on public.armadas, public.schedules to anon, authenticated;
grant insert, update, delete on public.armadas, public.schedules to authenticated;

do $$
declare
  sequence_name regclass;
begin
  sequence_name := pg_get_serial_sequence('public.armadas', 'id');
  if sequence_name is not null then
    execute format('grant usage, select on sequence %s to authenticated', sequence_name);
  end if;

  sequence_name := pg_get_serial_sequence('public.schedules', 'id');
  if sequence_name is not null then
    execute format('grant usage, select on sequence %s to authenticated', sequence_name);
  end if;
end;
$$;
