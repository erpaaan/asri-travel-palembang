begin;

create table if not exists public.trip_history (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.schedules(id) on delete cascade,
  legacy_schedule_id uuid unique references public.schedules(id) on delete cascade,
  asal text not null,
  tujuan text not null,
  armada_id uuid,
  armada text not null,
  plat_nomor text not null,
  driver_id uuid,
  driver_name text,
  waktu_berangkat timestamptz not null,
  tarif numeric not null,
  kuota integer not null,
  surat_jalan_terbit boolean not null default false,
  status text not null default 'Selesai',
  completed_at timestamptz not null default now()
);

alter table public.bookings
  add column if not exists trip_history_id uuid
  references public.trip_history(id) on delete cascade;

create index if not exists bookings_trip_history_id_idx
  on public.bookings(trip_history_id);

revoke all on table public.trip_history from public, anon, authenticated;
grant select on table public.trip_history to anon, authenticated;
grant all on table public.trip_history to service_role;

insert into public.trip_history (
  schedule_id,
  legacy_schedule_id,
  asal,
  tujuan,
  armada_id,
  armada,
  plat_nomor,
  driver_id,
  driver_name,
  waktu_berangkat,
  tarif,
  kuota,
  surat_jalan_terbit,
  status
)
select
  s.id,
  s.id,
  s.asal,
  s.tujuan,
  s.armada_id,
  s.armada,
  s.plat_nomor,
  s.driver_id,
  u.nama,
  s.waktu_berangkat,
  s.tarif,
  s.kuota,
  s.surat_jalan_terbit,
  'Selesai'
from public.schedules as s
left join public.users as u on u.id = s.driver_id
where s.is_archived = true
  and s.status = 'Selesai'
on conflict (legacy_schedule_id) do nothing;

update public.bookings as b
  set trip_history_id = h.id
  from public.trip_history as h
  where b.schedule_id = h.legacy_schedule_id
    and b.trip_history_id is null;

create or replace function public.transition_driver_trip(
  p_schedule_id uuid,
  p_driver_id uuid,
  p_transition text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules%rowtype;
  v_armada_id uuid;
  v_armada_status text;
  v_plate_number text;
  v_history_id uuid;
  v_driver_name text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Akses perubahan status perjalanan ditolak.';
  end if;

  select *
    into v_schedule
    from public.schedules
    where id = p_schedule_id
      and driver_id = p_driver_id
    for update;

  if not found then
    raise exception 'Jadwal tidak ditemukan atau bukan milik driver ini.';
  end if;

  select a.id, a.status, a.plat_nomor
    into v_armada_id, v_armada_status, v_plate_number
    from public.armadas as a
    where (v_schedule.armada_id is not null and a.id = v_schedule.armada_id)
       or (v_schedule.armada_id is null and a.plat_nomor = v_schedule.plat_nomor)
    order by case when a.id = v_schedule.armada_id then 0 else 1 end
    limit 1
    for update;

  if v_armada_id is null then
    raise exception 'Armada untuk jadwal ini tidak ditemukan.';
  end if;

  if p_transition = 'depart' then
    if v_schedule.is_archived
      or v_schedule.status in ('Dalam Perjalanan', 'Selesai', 'Menunggu Penjadwalan')
    then
      raise exception 'Jadwal ini belum siap berangkat.';
    end if;
    if v_armada_status = 'Dalam Perjalanan' then
      raise exception 'Armada sedang digunakan pada perjalanan lain.';
    end if;

    update public.schedules
      set status = 'Dalam Perjalanan',
          surat_jalan_terbit = true
      where id = p_schedule_id;

    update public.armadas
      set status = 'Dalam Perjalanan'
      where id = v_armada_id;

    update public.bookings
      set status = 'Dalam Perjalanan'
      where schedule_id = p_schedule_id
        and trip_history_id is null
        and status in ('Dijemput', 'Terkonfirmasi');
  elsif p_transition = 'complete' then
    if v_schedule.status <> 'Dalam Perjalanan' then
      raise exception 'Jadwal harus berstatus Dalam Perjalanan sebelum diselesaikan.';
    end if;

    select u.nama
      into v_driver_name
      from public.users as u
      where u.id = p_driver_id;

    insert into public.trip_history (
      schedule_id,
      asal,
      tujuan,
      armada_id,
      armada,
      plat_nomor,
      driver_id,
      driver_name,
      waktu_berangkat,
      tarif,
      kuota,
      surat_jalan_terbit,
      status
    )
    values (
      p_schedule_id,
      v_schedule.asal,
      v_schedule.tujuan,
      v_schedule.armada_id,
      v_schedule.armada,
      v_schedule.plat_nomor,
      p_driver_id,
      v_driver_name,
      v_schedule.waktu_berangkat,
      v_schedule.tarif,
      v_schedule.kuota,
      v_schedule.surat_jalan_terbit,
      'Selesai'
    )
    returning id into v_history_id;

    update public.bookings
      set status = 'Selesai'
      where schedule_id = p_schedule_id
        and trip_history_id is null
        and status not in ('Dibatalkan', 'Kedaluwarsa', 'Tidak Ditemukan');

    update public.bookings
      set trip_history_id = v_history_id
      where schedule_id = p_schedule_id
        and trip_history_id is null;

    update public.schedules
      set status = 'Menunggu Penjadwalan',
          driver_id = null,
          surat_jalan_terbit = false,
          is_archived = false
      where id = p_schedule_id;

    update public.armadas as a
      set status = 'Tersedia'
      where a.id = v_armada_id
        and not exists (
          select 1
            from public.schedules as other_schedule
            where other_schedule.id <> p_schedule_id
              and other_schedule.status = 'Dalam Perjalanan'
              and (
                other_schedule.armada_id = v_armada_id
                or (
                  other_schedule.armada_id is null
                  and other_schedule.plat_nomor = v_plate_number
                )
              )
        );
  else
    raise exception 'Perintah perjalanan tidak dikenal.';
  end if;
end;
$$;

revoke all on function public.transition_driver_trip(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.transition_driver_trip(uuid, uuid, text)
  to service_role;

create or replace function public.reactivate_archived_schedule(p_schedule_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules%rowtype;
  v_armada_id uuid;
  v_armada_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Akses pengaktifan jadwal ditolak.';
  end if;

  select *
    into v_schedule
    from public.schedules
    where id = p_schedule_id
    for update;

  if not found or not v_schedule.is_archived or v_schedule.status <> 'Selesai' then
    raise exception 'Jadwal arsip selesai tidak ditemukan.';
  end if;

  update public.schedules
    set status = 'Menunggu Penjadwalan',
        driver_id = null,
        surat_jalan_terbit = false,
        is_archived = false
    where id = p_schedule_id;

  select a.id, a.status
    into v_armada_id, v_armada_status
    from public.armadas as a
    where (v_schedule.armada_id is not null and a.id = v_schedule.armada_id)
       or (v_schedule.armada_id is null and a.plat_nomor = v_schedule.plat_nomor)
    order by case when a.id = v_schedule.armada_id then 0 else 1 end
    limit 1
    for update;

  if v_armada_id is null then
    raise exception 'Armada untuk jadwal ini tidak ditemukan.';
  end if;

  update public.armadas as a
    set status = 'Tersedia'
    where a.id = v_armada_id
      and v_armada_status is distinct from 'Dalam Perjalanan'
      and not exists (
        select 1
          from public.schedules as other_schedule
          where other_schedule.id <> p_schedule_id
            and other_schedule.status = 'Dalam Perjalanan'
            and (
              other_schedule.armada_id = v_armada_id
              or (
                other_schedule.armada_id is null
                and other_schedule.plat_nomor = v_schedule.plat_nomor
              )
            )
      );
end;
$$;

revoke all on function public.reactivate_archived_schedule(uuid)
  from public, anon, authenticated;
grant execute on function public.reactivate_archived_schedule(uuid)
  to service_role;

commit;
