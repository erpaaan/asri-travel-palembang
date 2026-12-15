'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  TripArchiveRecords,
  type TripHistoryRecord,
} from '@/components/TripArchiveRecords';

export default function OwnerTripArchivePage() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem('asri_user');
    if (!raw || JSON.parse(raw).role !== 'owner') {
      router.replace('/login');
      return;
    }

    if (!isSupabaseConfigured) {
      return;
    }

    let active = true;
    void supabase
      .from('trip_history')
      .select('*')
      .order('completed_at', { ascending: false })
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setTrips((data ?? []) as TripHistoryRecord[]);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="min-h-screen bg-[#f7f8f6] px-5 py-10">
      <div className="mx-auto max-w-7xl">
        <Link href="/owner" className="text-sm font-bold text-[#173a32] hover:underline">
          ← Kembali ke dashboard owner
        </Link>
        <div className="mb-6 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef5a2f]">
              Ringkasan owner
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-900">Arsip perjalanan</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Riwayat perjalanan selesai beserta rute, armada, driver, waktu, dan tarif.
            </p>
          </div>
          {!loading && (
            <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
              {trips.length} perjalanan
            </span>
          )}
        </div>
        {!isSupabaseConfigured ? (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Konfigurasi Supabase belum diisi.
          </p>
        ) : loading ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            Memuat arsip perjalanan...
          </p>
        ) : error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Gagal memuat arsip perjalanan: {error}
          </p>
        ) : (
          <TripArchiveRecords trips={trips} />
        )}
      </div>
    </main>
  );
}
