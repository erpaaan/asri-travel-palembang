import Link from 'next/link';
import { ArrowLeft, CalendarDays, Clock3, MapPin, TicketCheck } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { cancelBooking } from '@/app/actions/booking';
import { submitPaymentProof } from '@/app/actions/operations';

export const instant = false;

export default async function BookingPage({
  params,
}: {
  params: Promise<{ kode: string }>;
}) {
  const { kode } = await params;

  if (!isSupabaseConfigured) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f8f6] px-5">
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-bold text-amber-800">Konfigurasi Supabase belum diisi di .env.local.</p>
      </main>
    );
  }

  const { data: booking } = await supabase
    .from('bookings')
    .select('*')
    .eq('booking_code', kode)
    .maybeSingle();

  if (!booking) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f8f6] px-5">
        <div className="max-w-md rounded-[24px] border border-slate-200 bg-white p-8 text-center shadow-sm">
          <TicketCheck className="mx-auto text-[#ef5a2f]" size={36} />
          <h1 className="mt-4 text-xl font-black">E-tiket tidak ditemukan</h1>
          <p className="mt-2 text-sm text-slate-500">Kode pemesanan tidak tersedia atau belum disimpan.</p>
          <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-xl bg-[#173a32] px-5 text-sm font-bold text-white">Kembali ke pencarian</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8f6] px-5 py-10">
      <div className="mx-auto max-w-3xl">
        <Link href="/pelanggan" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600"><ArrowLeft size={16} /> Cari jadwal lain</Link>
        <section className="mt-5 overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between bg-[#173a32] px-6 py-5 text-white">
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#b9d6cb]">E-tiket perjalanan</p><h1 className="mt-1 text-xl font-black">{booking.booking_code}</h1></div>
            <TicketCheck size={32} />
          </div>
          <div className="grid gap-6 p-6 sm:grid-cols-2">
            <div className="space-y-4">
              <div className="flex gap-3"><MapPin className="mt-0.5 text-[#ef5a2f]" size={18} /><div><p className="text-xs text-slate-400">Rute</p><p className="font-black">{booking.origin} -&gt; {booking.destination}</p></div></div>
              <div className="flex gap-3"><CalendarDays className="mt-0.5 text-[#ef5a2f]" size={18} /><div><p className="text-xs text-slate-400">Tanggal</p><p className="font-bold">{booking.travel_date}</p></div></div>
            </div>
            <div className="space-y-4">
              <div className="flex gap-3"><Clock3 className="mt-0.5 text-[#ef5a2f]" size={18} /><div><p className="text-xs text-slate-400">Keberangkatan</p><p className="font-bold">{booking.departure_time} - {booking.vehicle}</p></div></div>
              <div><p className="text-xs text-slate-400">Kursi</p><p className="font-bold">{booking.seats?.join(', ')}</p></div>
            </div>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-100 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="text-xs font-bold text-slate-400">Status</p><p className="mt-1 font-black capitalize">{String(booking.status).replaceAll('_', ' ')}</p></div>
            <div className="text-left sm:text-right"><p className="text-xs font-bold text-slate-400">Total pembayaran</p><p className="mt-1 text-xl font-black text-[#ef5a2f]">Rp{Number(booking.total).toLocaleString('id-ID')}</p></div>
          </div>
          {booking.status === 'menunggu_pembayaran' ? (
            <form action={submitPaymentProof} className="border-t border-slate-100 p-6">
              <input type="hidden" name="booking_code" value={booking.booking_code} />
              <label className="block text-sm font-bold text-slate-700">Upload bukti pembayaran
                <input name="proof" type="file" accept="image/*,.pdf" required className="mt-2 block w-full text-sm text-slate-500" />
              </label>
              <button type="submit" className="mt-4 h-11 rounded-xl bg-[#ef5a2f] px-5 text-sm font-bold text-white">Kirim bukti bayar</button>
            </form>
          ) : null}
          {booking.status !== 'dibatalkan' ? (
            <form action={cancelBooking} className="border-t border-slate-100 px-6 py-4 text-right">
              <input type="hidden" name="booking_code" value={booking.booking_code} />
              <button type="submit" className="h-10 rounded-xl border border-red-200 px-4 text-sm font-bold text-red-600 hover:bg-red-50">Batalkan pesanan</button>
            </form>
          ) : null}
        </section>
      </div>
    </main>
  );
}
