import Link from 'next/link';
import { getAdminSupabaseClient } from '@/lib/admin-supabase';
import {
  TripArchiveRecords,
  type ArchiveDriver,
  type TripHistoryRecord,
} from '@/components/TripArchiveRecords';

export const instant = false;

export default async function AdminTripArchivePage() {
  const admin = await getAdminSupabaseClient();
  if (!admin.client) {
    return (
      <main className="min-h-screen bg-[#f7f8f6] px-5 py-12">
        <section className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-white p-6">
          <h1 className="text-xl font-black text-slate-900">Arsip perjalanan</h1>
          <p className="mt-2 text-sm text-amber-800">{admin.error}</p>
          <Link href="/login" className="mt-4 inline-block text-sm font-bold text-[#173a32] underline">
            Masuk sebagai admin
          </Link>
        </section>
      </main>
    );
  }

  const [historyResult, schedulesResult, driversResult] = await Promise.all([
    admin.client.from('trip_history').select('*').order('completed_at', { ascending: false }),
    admin.client.from('schedules').select('id, status, is_archived'),
    admin.client.from('users').select('id, nama, no_hp').eq('role', 'driver').order('nama'),
  ]);
  const trips = (historyResult.data ?? []) as TripHistoryRecord[];
  const schedules = schedulesResult.data ?? [];
  const drivers = (driversResult.data ?? []) as ArchiveDriver[];
  const schedulesById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  const latestHistoryBySchedule = new Map<string, string>();

  for (const trip of trips) {
    if (!latestHistoryBySchedule.has(trip.schedule_id)) {
      latestHistoryBySchedule.set(trip.schedule_id, trip.id);
    }
  }

  const reusableHistoryIds = trips
    .filter((trip) => latestHistoryBySchedule.get(trip.schedule_id) === trip.id)
    .filter((trip) => {
      const schedule = schedulesById.get(trip.schedule_id);
      return (
        (schedule?.status === 'Menunggu Penjadwalan' && !schedule.is_archived) ||
        (schedule?.status === 'Selesai' && schedule.is_archived)
      );
    })
    .map((trip) => trip.id);

  return (
    <main className="min-h-screen bg-[#f7f8f6] px-5 py-10">
      <div className="mx-auto max-w-7xl">
        <Link href="/admin" className="text-sm font-bold text-[#173a32] hover:underline">
          ← Kembali ke dashboard admin
        </Link>
        <div className="mb-6 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef5a2f]">
              Operasional admin
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-900">Arsip perjalanan</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Tinjau perjalanan yang selesai. Jadwal terbaru dapat dipakai kembali tanpa mengisi ulang detail rute.
            </p>
          </div>
          <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
            {trips.length} perjalanan
          </span>
        </div>
        {(historyResult.error || schedulesResult.error || driversResult.error) && (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Gagal memuat sebagian data arsip: {
              [historyResult.error, schedulesResult.error, driversResult.error]
                .filter(Boolean)
                .map((error) => error?.message)
                .join(' ')
            }
          </p>
        )}
        {drivers.length === 0 && !driversResult.error && trips.length > 0 && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Belum ada akun driver untuk penugasan jadwal berikutnya.
          </p>
        )}
        <TripArchiveRecords
          trips={trips}
          drivers={drivers}
          reusableHistoryIds={reusableHistoryIds}
          allowReuse
        />
      </div>
    </main>
  );
}
