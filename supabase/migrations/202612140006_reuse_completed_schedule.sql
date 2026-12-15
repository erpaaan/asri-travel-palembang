begin;

alter table public.schedules
  add column if not exists is_archived boolean not null default false;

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
  v_completed_schedule_id uuid;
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
    if v_schedule.status in ('Dalam Perjalanan', 'Selesai', 'Menunggu Penjadwalan') then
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
        and status in ('Dijemput', 'Terkonfirmasi');
  elsif p_transition = 'complete' then
    if v_schedule.status <> 'Dalam Perjalanan' then
      raise exception 'Jadwal harus berstatus Dalam Perjalanan sebelum diselesaikan.';
    end if;

    update public.bookings
      set status = 'Selesai'
      where schedule_id = p_schedule_id
        and status not in ('Dibatalkan', 'Kedaluwarsa', 'Tidak Ditemukan');

    insert into public.schedules (
      id,
      asal,
      tujuan,
      armada_id,
      armada,
      plat_nomor,
      driver_id,
      waktu_berangkat,
      tarif,
      kuota,
      surat_jalan_terbit,
      status,
      is_archived
    )
    values (
      gen_random_uuid(),
      v_schedule.asal,
      v_schedule.tujuan,
      v_schedule.armada_id,
      v_schedule.armada,
      v_schedule.plat_nomor,
      v_schedule.driver_id,
      v_schedule.waktu_berangkat,
      v_schedule.tarif,
      v_schedule.kuota,
      true,
      'Selesai',
      true
    )
    returning id into v_completed_schedule_id;

    update public.bookings
      set schedule_id = v_completed_schedule_id
      where schedule_id = p_schedule_id;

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

create or replace function public.reject_booking_for_unavailable_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules%rowtype;
  v_armada_status text;
begin
  select *
    into v_schedule
    from public.schedules
    where id = new.schedule_id
    for update;

  if not found then
    raise exception 'Jadwal pemesanan tidak ditemukan.';
  end if;

  if v_schedule.is_archived or v_schedule.status in (
    'Dalam Perjalanan',
    'Selesai',
    'Menunggu Penjadwalan'
  ) then
    raise exception 'Jadwal ini belum menerima pemesanan baru.';
  end if;

  select a.status
    into v_armada_status
    from public.armadas as a
    where (v_schedule.armada_id is not null and a.id = v_schedule.armada_id)
       or (v_schedule.armada_id is null and a.plat_nomor = v_schedule.plat_nomor)
    order by case when a.id = v_schedule.armada_id then 0 else 1 end
    limit 1
    for update;

  if v_armada_status is null then
    raise exception 'Armada untuk jadwal ini tidak ditemukan.';
  end if;

  if v_armada_status = 'Dalam Perjalanan' then
    raise exception 'Armada sedang dalam perjalanan dan tidak menerima pesanan.';
  end if;

  return new;
end;
$$;

revoke all on function public.reject_booking_for_unavailable_trip()
  from public, anon, authenticated;

drop trigger if exists reject_booking_for_unavailable_trip on public.bookings;
create trigger reject_booking_for_unavailable_trip
  before insert on public.bookings
  for each row
  execute function public.reject_booking_for_unavailable_trip();

do $$
declare
  v_schedule public.schedules%rowtype;
  v_completed_schedule_id uuid;
begin
  for v_schedule in
    select *
      from public.schedules
      where status = 'Selesai'
        and is_archived = false
  loop
    update public.bookings
      set status = 'Selesai'
      where schedule_id = v_schedule.id
        and status not in ('Dibatalkan', 'Kedaluwarsa', 'Tidak Ditemukan');

    insert into public.schedules (
      id,
      asal,
      tujuan,
      armada_id,
      armada,
      plat_nomor,
      driver_id,
      waktu_berangkat,
      tarif,
      kuota,
      surat_jalan_terbit,
      status,
      is_archived
    )
    values (
      gen_random_uuid(),
      v_schedule.asal,
      v_schedule.tujuan,
      v_schedule.armada_id,
      v_schedule.armada,
      v_schedule.plat_nomor,
      v_schedule.driver_id,
      v_schedule.waktu_berangkat,
      v_schedule.tarif,
      v_schedule.kuota,
      true,
      'Selesai',
      true
    )
    returning id into v_completed_schedule_id;

    update public.bookings
      set schedule_id = v_completed_schedule_id
      where schedule_id = v_schedule.id;

    update public.schedules
      set status = 'Menunggu Penjadwalan',
          driver_id = null,
          surat_jalan_terbit = false,
          is_archived = false
      where id = v_schedule.id;

    update public.armadas as a
      set status = 'Tersedia'
      where (
        (v_schedule.armada_id is not null and a.id = v_schedule.armada_id)
        or (v_schedule.armada_id is null and a.plat_nomor = v_schedule.plat_nomor)
      )
        and not exists (
          select 1
            from public.schedules as other_schedule
            where other_schedule.id <> v_schedule.id
              and other_schedule.status = 'Dalam Perjalanan'
              and (
                other_schedule.armada_id = a.id
                or (
                  other_schedule.armada_id is null
                  and other_schedule.plat_nomor = a.plat_nomor
                )
              )
        );
  end loop;
end;
$$;

commit;
