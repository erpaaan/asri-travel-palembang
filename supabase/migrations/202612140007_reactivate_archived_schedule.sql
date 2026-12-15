begin;

create or replace function public.reactivate_archived_schedule(p_schedule_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule public.schedules%rowtype;
  v_archive_copy_id uuid;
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
    v_schedule.surat_jalan_terbit,
    'Selesai',
    true
  )
  returning id into v_archive_copy_id;

  update public.bookings
    set schedule_id = v_archive_copy_id
    where schedule_id = p_schedule_id;

  update public.schedules
    set status = 'Menunggu Penjadwalan',
        driver_id = null,
        surat_jalan_terbit = false,
        is_archived = false
    where id = p_schedule_id;

  update public.armadas as a
    set status = 'Tersedia'
    where (
      (v_schedule.armada_id is not null and a.id = v_schedule.armada_id)
      or (v_schedule.armada_id is null and a.plat_nomor = v_schedule.plat_nomor)
    )
      and not exists (
        select 1
          from public.schedules as other_schedule
          where other_schedule.id <> p_schedule_id
            and other_schedule.status = 'Dalam Perjalanan'
            and (
              other_schedule.armada_id = a.id
              or (
                other_schedule.armada_id is null
                and other_schedule.plat_nomor = a.plat_nomor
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
