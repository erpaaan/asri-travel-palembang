alter table public.schedules
  add column if not exists status text not null default 'Terjadwal';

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
    if v_schedule.status in ('Dalam Perjalanan', 'Selesai') then
      raise exception 'Jadwal ini sudah berangkat atau selesai.';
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

    update public.schedules
      set status = 'Selesai'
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

  if v_schedule.status in ('Dalam Perjalanan', 'Selesai') then
    raise exception 'Jadwal ini tidak menerima pemesanan baru.';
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
