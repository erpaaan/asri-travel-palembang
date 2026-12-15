drop policy if exists "armadas_admin_insert" on public.armadas;
drop policy if exists "armadas_admin_update" on public.armadas;
drop policy if exists "armadas_admin_delete" on public.armadas;
drop policy if exists "schedules_admin_insert" on public.schedules;
drop policy if exists "schedules_admin_update" on public.schedules;
drop policy if exists "schedules_admin_delete" on public.schedules;

drop policy if exists "Akses penuh tabel armadas" on public.armadas;
drop policy if exists "Akses penuh tabel jadwal" on public.schedules;
drop policy if exists "armadas_public_insert" on public.armadas;
drop policy if exists "armadas_public_update" on public.armadas;
drop policy if exists "armadas_public_delete" on public.armadas;
drop policy if exists "schedules_public_insert" on public.schedules;
drop policy if exists "schedules_public_update" on public.schedules;
drop policy if exists "schedules_public_delete" on public.schedules;

revoke insert, update, delete on public.armadas, public.schedules from anon, authenticated;
grant select on public.armadas, public.schedules to anon, authenticated;
grant insert, update, delete on public.armadas, public.schedules to service_role;

do $$
declare
  sequence_name regclass;
begin
  sequence_name := pg_get_serial_sequence('public.armadas', 'id');
  if sequence_name is not null then
    execute format('grant usage, select on sequence %s to service_role', sequence_name);
  end if;

  sequence_name := pg_get_serial_sequence('public.schedules', 'id');
  if sequence_name is not null then
    execute format('grant usage, select on sequence %s to service_role', sequence_name);
  end if;
end;
$$;
