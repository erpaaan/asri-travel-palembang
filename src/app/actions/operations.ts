'use server';

import { revalidatePath } from 'next/cache';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getAdminSupabaseClient } from '@/lib/admin-supabase';

export type OperationState = { error: string | null };

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function updateBookingStatus(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };

  const id = Number(formData.get('id'));
  const status = String(formData.get('status'));
  const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
  if (error) return { error: error.message };

  revalidatePath('/admin');
  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  return { error: null };
}

export async function createArmada(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const name = String(formData.get('name') ?? '').trim();
  const plateNumber = String(formData.get('plate_number') ?? '').trim().toUpperCase();
  const vehicleType = String(formData.get('vehicle_type') ?? '').trim();
  const seatCapacity = Number(formData.get('seat_capacity'));

  if (!name || !plateNumber || !vehicleType || !Number.isFinite(seatCapacity) || seatCapacity < 1) {
    return { error: 'Lengkapi nama armada, plat, jenis mobil, dan jumlah kursi.' };
  }

  const armada = {
    nama_armada: name,
    plat_nomor: plateNumber,
    kapasitas: seatCapacity,
    name,
    plate_number: plateNumber,
    capacity: seatCapacity,
    jenis_mobil: vehicleType,
    vehicle_type: vehicleType,
    nama_supir: String(formData.get('driver_name') ?? '').trim() || null,
    driver_name: String(formData.get('driver_name') ?? '').trim() || null,
  };

  const { error } = await admin.client.from('armadas').insert(armada);
  if (error) {
    if (error.code === 'PGRST205') {
      return {
        error: 'Tabel armadas belum ada di Supabase. Jalankan migration 202612140001_create_armadas.sql terlebih dahulu.',
      };
    }
    if (error.code === '23505') {
      return { error: 'Nomor plat armada sudah terdaftar.' };
    }
    return { error: error.message };
  }

  revalidatePath('/admin/jadwal-armada');
  return { error: null };
}

export async function createSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const armadaId = String(formData.get('armada_id') ?? '').trim();
  const submittedPlate = String(formData.get('plat_nomor') ?? '').trim().toUpperCase();
  const travelDate = String(formData.get('travel_date') ?? '').trim();
  const departureTime = String(formData.get('departure_time') ?? '').trim();
  if (!travelDate || !departureTime) return { error: 'Tanggal dan jam keberangkatan wajib diisi.' };

  const asal = String(formData.get('asal') ?? '').trim();
  const tujuan = String(formData.get('tujuan') ?? '').trim();
  const kuota = Number(formData.get('kuota'));
  const tarif = Number(formData.get('tarif'));

  if (!asal || !tujuan || !armadaId || kuota < 1 || tarif < 0) {
    return { error: 'Lengkapi seluruh data jadwal dengan nilai yang valid.' };
  }

  const { data: armada, error: armadaError } = await admin.client
    .from('armadas')
    .select('name, plate_number, status')
    .eq('id', armadaId)
    .maybeSingle();

  if (armadaError) return { error: armadaError.message };
  if (!armada) return { error: 'Armada yang dipilih tidak ditemukan.' };
  if (armada.status === 'Dalam Perjalanan') {
    return { error: 'Armada sedang dalam perjalanan dan belum dapat dijadwalkan kembali.' };
  }
  if (submittedPlate !== armada.plate_number) {
    return { error: 'Nomor plat tidak sesuai dengan armada yang dipilih.' };
  }

  const schedule = {
    asal,
    tujuan,
    armada_id: armadaId,
    waktu_berangkat: new Date(`${travelDate}T${departureTime}:00`).toISOString(),
    armada: armada.name,
    plat_nomor: armada.plate_number,
    kuota,
    tarif,
  };

  const { error } = await admin.client.from('schedules').insert(schedule);
  if (error) return { error: error.message };

  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/pelanggan');
  return { error: null };
}

export async function assignDriverToSchedule(
  scheduleId: string,
  driverId: string,
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };
  if (!isUuid(scheduleId) || !isUuid(driverId)) {
    return { error: 'ID jadwal atau driver tidak valid.' };
  }

  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const { data: driver, error: driverError } = await admin.client
    .from('users')
    .select('id')
    .eq('id', driverId)
    .eq('role', 'driver')
    .maybeSingle();

  if (driverError) return { error: driverError.message };
  if (!driver) return { error: 'Akun yang dipilih bukan driver aktif.' };

  const { data: schedule, error: scheduleError } = await admin.client
    .from('schedules')
    .select('status, waktu_berangkat, is_archived')
    .eq('id', scheduleId)
    .maybeSingle();

  if (scheduleError) return { error: scheduleError.message };
  if (!schedule) return { error: 'Jadwal tidak ditemukan.' };
  if (schedule.is_archived) {
    return { error: 'Riwayat perjalanan selesai tidak dapat ditugaskan kembali.' };
  }
  if (schedule.status === 'Selesai') {
    return { error: 'Jadwal ini sudah selesai dan hanya disimpan sebagai riwayat.' };
  }
  if (schedule.status === 'Dalam Perjalanan') {
    return { error: 'Driver tidak dapat diganti saat perjalanan sedang berlangsung.' };
  }
  if (
    schedule.status === 'Menunggu Penjadwalan' &&
    new Date(schedule.waktu_berangkat).getTime() <= Date.now()
  ) {
    return { error: 'Perbarui tanggal dan jam keberangkatan ke waktu mendatang sebelum menugaskan driver.' };
  }

  const updates = {
    driver_id: driverId,
    ...(schedule.status === 'Menunggu Penjadwalan' ? { status: 'Terjadwal' } : {}),
  };
  const { data: updatedSchedule, error } = await admin.client
    .from('schedules')
    .update(updates)
    .eq('id', scheduleId)
    .eq('status', schedule.status)
    .select('id')
    .maybeSingle();

  if (error) return { error: error.message };
  if (!updatedSchedule) return { error: 'Status jadwal berubah. Muat ulang halaman lalu coba kembali.' };

  revalidatePath('/admin');
  revalidatePath('/driver');
  return { error: null };
}

export async function reactivateArchivedSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };

  const scheduleId = String(formData.get('id') ?? '').trim();
  if (!isUuid(scheduleId)) return { error: 'ID jadwal tidak valid.' };

  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const { error } = await admin.client.rpc('reactivate_archived_schedule', {
    p_schedule_id: scheduleId,
  });

  if (error) return { error: error.message };
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/admin');
  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/owner');
  return { error: null };
}

export async function reuseCompletedTripSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  const historyId = String(formData.get('history_id') ?? '').trim();
  const driverId = String(formData.get('driver_id') ?? '').trim();
  const departureValue = String(formData.get('waktu_berangkat') ?? '').trim();
  const timezoneOffsetValue = String(formData.get('timezone_offset') ?? '');
  const timezoneOffset = Number(timezoneOffsetValue);

  if (
    !isUuid(historyId) ||
    !isUuid(driverId) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(departureValue) ||
    !/^-?\d+$/.test(timezoneOffsetValue) ||
    !Number.isInteger(timezoneOffset) ||
    Math.abs(timezoneOffset) > 840
  ) {
    return { error: 'Pilih waktu keberangkatan dan driver yang valid.' };
  }

  const offsetMinutes = -timezoneOffset;
  const offsetSign = offsetMinutes >= 0 ? '+' : '-';
  const absoluteOffset = Math.abs(offsetMinutes);
  const offset = `${offsetSign}${String(Math.floor(absoluteOffset / 60)).padStart(2, '0')}:${String(absoluteOffset % 60).padStart(2, '0')}`;
  const departureDate = new Date(`${departureValue}:00${offset}`);

  if (Number.isNaN(departureDate.getTime()) || departureDate.getTime() <= Date.now()) {
    return { error: 'Tanggal dan jam keberangkatan harus di masa mendatang.' };
  }

  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const { error } = await admin.client.rpc('reuse_completed_trip_schedule', {
    p_history_id: historyId,
    p_driver_id: driverId,
    p_waktu_berangkat: departureDate.toISOString(),
  });

  if (error) return { error: error.message };
  revalidatePath('/admin/arsip-perjalanan');
  revalidatePath('/admin');
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/owner/arsip-perjalanan');
  revalidatePath('/owner');
  return { error: null };
}

export async function updateArmada(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const id = String(formData.get('id') ?? '').trim();
  const name = String(formData.get('name') ?? '').trim();
  const plateNumber = String(formData.get('plate_number') ?? '').trim().toUpperCase();
  const vehicleType = String(formData.get('vehicle_type') ?? '').trim();
  const seatCapacity = Number(formData.get('seat_capacity'));
  const driverName = String(formData.get('driver_name') ?? '').trim();

  if (
    !isUuid(id) || !name || !plateNumber || !vehicleType ||
    !Number.isFinite(seatCapacity) || seatCapacity < 1
  ) {
    return { error: 'Periksa kembali data armada.' };
  }

  const { error } = await admin.client
    .from('armadas')
    .update({
      nama_armada: name,
      plat_nomor: plateNumber,
      kapasitas: seatCapacity,
      name,
      plate_number: plateNumber,
      capacity: seatCapacity,
      jenis_mobil: vehicleType,
      vehicle_type: vehicleType,
      nama_supir: driverName || null,
      driver_name: driverName || null,
    })
    .eq('id', id);

  if (error) return { error: error.message };
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/pelanggan');
  return { error: null };
}

export async function deleteArmada(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const id = String(formData.get('id') ?? '').trim();
  if (!isUuid(id)) return { error: 'ID armada tidak valid.' };

  const { data, error } = await admin.client
    .from('armadas')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) return { error: error.message };
  if (!data) return { error: 'Armada tidak ditemukan.' };
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/pelanggan');
  return { error: null };
}

export async function updateSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const id = String(formData.get('id') ?? '').trim();
  const armadaId = String(formData.get('armada_id') ?? '').trim();
  const submittedPlate = String(formData.get('plat_nomor') ?? '').trim().toUpperCase();
  const asal = String(formData.get('asal') ?? '').trim();
  const tujuan = String(formData.get('tujuan') ?? '').trim();
  const departureValue = String(formData.get('waktu_berangkat') ?? '').trim();
  const departureDate = new Date(departureValue);
  const kuota = Number(formData.get('kuota'));
  const tarif = Number(formData.get('tarif'));

  if (
    !isUuid(id) || !isUuid(armadaId) || !asal || !tujuan ||
    !departureValue || Number.isNaN(departureDate.getTime()) ||
    !Number.isFinite(kuota) || kuota < 1 || !Number.isFinite(tarif) || tarif < 0
  ) {
    return { error: 'Periksa kembali data jadwal.' };
  }

  const { data: currentSchedule, error: currentScheduleError } = await admin.client
    .from('schedules')
    .select('status, is_archived')
    .eq('id', id)
    .maybeSingle();

  if (currentScheduleError) return { error: currentScheduleError.message };
  if (!currentSchedule) return { error: 'Jadwal tidak ditemukan.' };
  if (currentSchedule.status === 'Dalam Perjalanan') {
    return { error: 'Jadwal yang sedang dalam perjalanan tidak dapat diubah.' };
  }

  const { data: armada, error: armadaError } = await admin.client
    .from('armadas')
    .select('name, plate_number, status')
    .eq('id', armadaId)
    .maybeSingle();
  if (armadaError) return { error: armadaError.message };
  if (!armada) return { error: 'Armada yang dipilih tidak ditemukan.' };
  if (!currentSchedule.is_archived && armada.status === 'Dalam Perjalanan') {
    return { error: 'Armada sedang dalam perjalanan dan belum dapat dijadwalkan kembali.' };
  }
  if (submittedPlate !== armada.plate_number) {
    return { error: 'Nomor plat tidak sesuai dengan armada yang dipilih.' };
  }

  const { error } = await admin.client
    .from('schedules')
    .update({
      asal,
      tujuan,
      armada_id: armadaId,
      waktu_berangkat: departureDate.toISOString(),
      armada: armada.name,
      plat_nomor: armada.plate_number,
      kuota,
      tarif,
    })
    .eq('id', id)
    .eq('status', currentSchedule.status)
    .eq('is_archived', currentSchedule.is_archived);

  if (error) return { error: error.message };
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/admin');
  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/owner');
  return { error: null };
}

export async function deleteSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const id = String(formData.get('id') ?? '').trim();
  if (!isUuid(id)) return { error: 'ID jadwal tidak valid.' };

  const { data, error } = await admin.client
    .from('schedules')
    .delete()
    .eq('id', id)
    .neq('status', 'Dalam Perjalanan')
    .select('id')
    .maybeSingle();

  if (error) return { error: error.message };
  if (!data) return { error: 'Jadwal tidak ditemukan atau sedang dalam perjalanan.' };
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/admin');
  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/owner');
  return { error: null };
}

export async function uploadPaymentProof(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };

  const bookingCode = String(formData.get('booking_code') ?? '');
  const file = formData.get('proof') as File | null;
  if (!bookingCode || !file || file.size === 0) {
    return { error: 'Pilih bukti pembayaran terlebih dahulu.' };
  }

  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${bookingCode}-${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from('payment-proofs')
    .upload(path, file);

  if (uploadError) return { error: `Upload gagal: ${uploadError.message}` };

  const { data } = supabase.storage.from('payment-proofs').getPublicUrl(path);
  const { error } = await supabase
    .from('bookings')
    .update({ payment_proof_url: data.publicUrl, status: 'menunggu_verifikasi' })
    .eq('booking_code', bookingCode);

  if (error) return { error: error.message };

  revalidatePath(`/pelanggan/pesanan/${bookingCode}`);
  revalidatePath('/admin');
  return { error: null };
}

export async function submitPaymentProof(formData: FormData): Promise<void> {
  await uploadPaymentProof({ error: null }, formData);
}

export async function verifyBooking(formData: FormData): Promise<void> {
  await updateBookingStatus({ error: null }, formData);
}

export async function submitArmada(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  return createArmada(_previousState, formData);
}

export async function submitSchedule(
  _previousState: OperationState,
  formData: FormData,
): Promise<OperationState> {
  return createSchedule(_previousState, formData);
}

export async function addBlacklist(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured) return;
  const phone = String(formData.get('phone') ?? '').trim();
  const reason = String(formData.get('reason') ?? '').trim();
  if (phone) {
    await supabase.from('blacklists').upsert(
      { phone, reason, is_active: true },
      { onConflict: 'phone' },
    );
  }
  revalidatePath('/owner');
}

export async function blockBookingCustomer(
  bookingCode: string,
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured) return { error: 'Supabase belum dikonfigurasi.' };

  const cleanBookingCode = bookingCode.trim();
  if (!cleanBookingCode) return { error: 'Kode booking tidak valid.' };

  const admin = await getAdminSupabaseClient();
  if (!admin.client) return { error: admin.error };

  const { data: booking, error: bookingError } = await admin.client
    .from('bookings')
    .select('customer_phone')
    .eq('booking_code', cleanBookingCode)
    .maybeSingle();

  if (bookingError) return { error: bookingError.message };
  if (!booking?.customer_phone) return { error: 'Nomor telepon booking tidak ditemukan.' };

  const { error } = await admin.client.from('blacklists').upsert(
    {
      phone: booking.customer_phone,
      reason: `Diblokir dari antrean pesanan ${cleanBookingCode}`,
      is_active: true,
    },
    { onConflict: 'phone' },
  );

  if (error) return { error: error.message };

  revalidatePath('/admin');
  revalidatePath('/owner');
  return { error: null };
}
