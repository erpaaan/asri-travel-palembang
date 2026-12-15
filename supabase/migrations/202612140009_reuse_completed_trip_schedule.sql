begin;

create or replace function public.reuse_completed_trip_schedule(
  p_history_id uuid,
  p_driver_id uuid,
  p_waktu_berangkat timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_history public.trip_history%rowtype;
  v_schedule public.schedules%rowtype;
  v_driver_role text;
  v_armada_id uuid;
  v_armada_status text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Akses pemakaian ulang jadwal ditolak.';
  end if;

  if p_waktu_berangkat <= now() then
    raise exception 'Tanggal dan jam keberangkatan harus di masa mendatang.';
  end if;

  select *
    into v_history
    from public.trip_history
    where id = p_history_id;

  if not found then
    raise exception 'Arsip perjalanan tidak ditemukan.';
  end if;

  select *
    into v_schedule
    from public.schedules
    where id = v_history.schedule_id
    for update;

  if not found then
    raise exception 'Jadwal operasional untuk arsip ini tidak ditemukan.';
  end if;

  if exists (
    select 1
      from public.trip_history as newer
      where newer.schedule_id = v_history.schedule_id
        and (
          newer.completed_at > v_history.completed_at
          or (newer.completed_at = v_history.completed_at and newer.id > v_history.id)
        )
  ) then
    raise exception 'Gunakan arsip perjalanan terbaru untuk jadwal ini.';
  end if;

  if not (
    (v_schedule.status = 'Menunggu Penjadwalan' and not v_schedule.is_archived)
    or (v_schedule.status = 'Selesai' and v_schedule.is_archived)
  ) then
    raise exception 'Jadwal ini tidak sedang menunggu untuk digunakan kembali.';
  end if;

  if p_driver_id = v_history.driver_id then
    raise exception 'Pilih driver selain driver pada perjalanan sebelumnya.';
  end if;

  select role
    into v_driver_role
    from public.users
    where id = p_driver_id;

  if v_driver_role is distinct from 'driver' then
    raise exception 'Akun yang dipilih bukan driver.';
  end if;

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

  if v_armada_status = 'Dalam Perjalanan' then
    raise exception 'Armada sedang digunakan pada perjalanan lain.';
  end if;

  update public.schedules
    set waktu_berangkat = p_waktu_berangkat,
        driver_id = p_driver_id,
        status = 'Terjadwal',
        surat_jalan_terbit = false,
        is_archived = false
    where id = v_schedule.id;
end;
$$;

revoke all on function public.reuse_completed_trip_schedule(uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.reuse_completed_trip_schedule(uuid, uuid, timestamptz)
  to service_role;

commit;
