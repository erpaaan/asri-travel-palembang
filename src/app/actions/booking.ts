'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type BookingActionState = {
  error: string | null;
};

function createBookingCode() {
  const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
  return `AT-${suffix}`;
}

export async function createBooking(
  _previousState: BookingActionState,
  formData: FormData,
): Promise<BookingActionState> {
  if (!isSupabaseConfigured) {
    return {
      error: 'Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local.',
    };
  }

  const seats = String(formData.get('seats') ?? '')
    .split(',')
    .filter(Boolean);
  const customerName = String(formData.get('customer_name') ?? '').trim();
  const customerPhone = String(formData.get('customer_phone') ?? '').trim();
  const scheduleId = Number(formData.get('schedule_id'));
  const travelDate = String(formData.get('date'));

  if (seats.length === 0) {
    return { error: 'Pilih minimal satu kursi sebelum melanjutkan.' };
  }

  if (!customerName || !customerPhone) {
    return { error: 'Nama dan nomor telepon pelanggan wajib diisi.' };
  }

  const { data: blacklist, error: blacklistError } = await supabase
    .from('blacklists')
    .select('id')
    .eq('phone', customerPhone)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  if (blacklistError) {
    return { error: `Pengecekan blacklist gagal: ${blacklistError.message}` };
  }

  if (blacklist) {
    return {
      error: 'Pemesanan ditolak karena pelanggan tercatat dalam blacklist.',
    };
  }

  const { data: existingBookings, error: seatError } = await supabase
    .from('bookings')
    .select('seats')
    .eq('schedule_id', scheduleId)
    .is('trip_history_id', null)
    .eq('travel_date', travelDate)
    .neq('status', 'dibatalkan');

  if (seatError) {
    return { error: `Pengecekan kursi gagal: ${seatError.message}` };
  }

  const occupiedSeats = new Set(
    (existingBookings ?? []).flatMap((booking) =>
      Array.isArray(booking.seats) ? booking.seats : [],
    ),
  );
  const occupiedSelectedSeats = seats.filter((seat) => occupiedSeats.has(seat));

  if (occupiedSelectedSeats.length > 0) {
    return {
      error: `Kursi ${occupiedSelectedSeats.join(', ')} sudah dipesan. Pilih kursi lain.`,
    };
  }

  const bookingCode = createBookingCode();
  const { error } = await supabase.from('bookings').insert({
    booking_code: bookingCode,
    customer_name: customerName,
    customer_phone: customerPhone,
    origin: String(formData.get('origin')),
    destination: String(formData.get('destination')),
    travel_date: travelDate,
    schedule_id: scheduleId,
    vehicle: String(formData.get('vehicle')),
    departure_time: String(formData.get('departure_time')),
    seats,
    total: Number(formData.get('total')),
    status: 'menunggu_pembayaran',
  });

  if (error) {
    return { error: `Pemesanan gagal disimpan: ${error.message}` };
  }

  revalidatePath('/admin');
  redirect(`/pelanggan/pesanan/${bookingCode}`);
}

export async function cancelBooking(formData: FormData): Promise<void> {
  const bookingCode = String(formData.get('booking_code') ?? '');

  if (!bookingCode || !isSupabaseConfigured) {
    return;
  }

  const { data: booking } = await supabase
    .from('bookings')
    .select('total,status')
    .eq('booking_code', bookingCode)
    .maybeSingle();

  if (!booking || booking.status === 'dibatalkan') {
    redirect(`/pelanggan/pesanan/${bookingCode}`);
  }

  const total = Number(booking.total || 0);
  const cancellationFee = Math.round(total * 0.15);

  await supabase
    .from('bookings')
    .update({
      status: 'dibatalkan',
      cancellation_fee: cancellationFee,
      refund_amount: Math.max(total - cancellationFee, 0),
    })
    .eq('booking_code', bookingCode);

  revalidatePath(`/pesanan/${bookingCode}`);
  redirect(`/pesanan/${bookingCode}`);
}
