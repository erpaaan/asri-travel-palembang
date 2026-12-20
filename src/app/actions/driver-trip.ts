'use server';

import { revalidatePath } from 'next/cache';
import { getDriverSupabaseClient } from '@/lib/admin-supabase';

type TripTransition = 'depart' | 'complete';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function transitionDriverTrip(
  scheduleId: string,
  transition: TripTransition,
): Promise<{ error: string | null }> {
  const driver = await getDriverSupabaseClient();
  if (!driver.client) return { error: driver.error };
  if (!uuidPattern.test(scheduleId)) return { error: 'ID jadwal tidak valid.' };
  if (transition !== 'depart' && transition !== 'complete') {
    return { error: 'Perintah perjalanan tidak valid.' };
  }

  const { data: schedule, error: scheduleError } = await driver.client
    .from('schedules')
    .select('id')
    .eq('id', scheduleId)
    .eq('driver_id', driver.userId)
    .maybeSingle();

  if (scheduleError) return { error: scheduleError.message };
  if (!schedule) return { error: 'Jadwal ini tidak ditugaskan kepada akun driver Anda.' };

  const { error } = await driver.client.rpc('transition_driver_trip', {
    p_schedule_id: scheduleId,
    p_driver_id: driver.userId,
    p_transition: transition,
  });

  if (error) return { error: error.message };

  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/admin');
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/owner');
  return { error: null };
}

export async function recordDriverCashPayment(
  bookingId: string,
  paymentNote: string,
): Promise<{ error: string | null }> {
  const driver = await getDriverSupabaseClient();
  if (!driver.client) return { error: driver.error };

  const cleanBookingId = bookingId.trim();
  const cleanNote = paymentNote.trim();
  if (!cleanBookingId) return { error: 'ID pesanan tidak valid.' };
  if (cleanNote.length > 36) return { error: 'Catatan pembayaran maksimal 36 karakter.' };

  const { data: booking, error: bookingError } = await driver.client
    .from('bookings')
    .select('id, schedule_id, status, is_cash_paid')
    .eq('id', cleanBookingId)
    .maybeSingle();

  if (bookingError) return { error: bookingError.message };
  if (!booking) return { error: 'Pesanan tidak ditemukan.' };
  if (booking.is_cash_paid) return { error: 'Pembayaran tunai pesanan ini sudah dicatat.' };
  if (['Dibatalkan', 'Kedaluwarsa', 'Tidak Ditemukan'].includes(booking.status)) {
    return { error: 'Pesanan yang dibatalkan atau tidak ditemukan tidak dapat dibayar.' };
  }

  const { data: schedule, error: scheduleError } = await driver.client
    .from('schedules')
    .select('id')
    .eq('id', booking.schedule_id)
    .eq('driver_id', driver.userId)
    .maybeSingle();

  if (scheduleError) return { error: scheduleError.message };
  if (!schedule) return { error: 'Pesanan ini bukan bagian dari jadwal Anda.' };

  const updates = {
    is_cash_paid: true,
    payment_method: cleanNote ? `Tunai Driver: ${cleanNote}` : 'Tunai Driver',
    ...(booking.status === 'Menunggu Pembayaran' ? { status: 'Terkonfirmasi' } : {}),
  };
  let updateQuery = driver.client
    .from('bookings')
    .update(updates)
    .eq('id', cleanBookingId)
    .eq('schedule_id', booking.schedule_id);

  updateQuery = booking.is_cash_paid === null
    ? updateQuery.is('is_cash_paid', null)
    : updateQuery.eq('is_cash_paid', false);

  const { data: updatedBooking, error: updateError } = await updateQuery
    .select('id')
    .maybeSingle();

  if (updateError) return { error: updateError.message };
  if (!updatedBooking) {
    return { error: 'Pesanan berubah atau pembayaran sudah dicatat. Muat ulang lalu periksa kembali.' };
  }

  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/admin');
  revalidatePath('/owner');
  return { error: null };
}
