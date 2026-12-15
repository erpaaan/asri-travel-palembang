'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { reuseCompletedTripSchedule, type OperationState } from '@/app/actions/operations';

export type TripHistoryRecord = {
  id: string;
  schedule_id: string;
  driver_id: string | null;
  asal: string;
  tujuan: string;
  armada: string;
  plat_nomor: string;
  driver_name: string | null;
  waktu_berangkat: string;
  completed_at: string;
  tarif: number;
  kuota: number;
};

export type ArchiveDriver = {
  id: string;
  nama: string;
  no_hp: string | null;
};

const initialState: OperationState = { error: null };

function localDateTimeValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function ReuseScheduleForm({
  trip,
  drivers,
}: {
  trip: TripHistoryRecord;
  drivers: ArchiveDriver[];
}) {
  const [state, formAction, pending] = useActionState(
    reuseCompletedTripSchedule,
    initialState,
  );
  const [timezoneOffset, setTimezoneOffset] = useState<number | null>(null);

  if (state !== initialState && state.error === null) {
    return (
      <div className="min-w-52 space-y-2 text-xs">
        <p className="font-semibold text-emerald-700">
          Jadwal diperbarui dan driver baru sudah ditugaskan.
        </p>
        <Link href="/admin" className="font-bold text-[#173a32] underline">
          Buka dashboard operasional
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="min-w-64 space-y-2">
      <input type="hidden" name="history_id" value={trip.id} />
      <input type="hidden" name="timezone_offset" value={timezoneOffset ?? ''} />
      <label className="block text-[11px] font-semibold text-slate-500">
        Keberangkatan berikutnya
        <input
          required
          min={localDateTimeValue(new Date())}
          name="waktu_berangkat"
          type="datetime-local"
          onChange={(event) => {
            const selectedDeparture = new Date(event.currentTarget.value);
            if (!Number.isNaN(selectedDeparture.getTime())) {
              setTimezoneOffset(selectedDeparture.getTimezoneOffset());
            }
          }}
          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
        />
      </label>
      <label className="block text-[11px] font-semibold text-slate-500">
        Driver pengganti
        <select
          required
          name="driver_id"
          defaultValue=""
          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
        >
          <option value="" disabled>Pilih driver</option>
          {drivers
            .filter((driver) => driver.id !== trip.driver_id)
            .map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.nama}{driver.no_hp ? ` (${driver.no_hp})` : ''}
              </option>
            ))}
        </select>
      </label>
      {state.error && (
        <p role="alert" className="text-xs font-medium text-red-700">{state.error}</p>
      )}
      {drivers.every((driver) => driver.id === trip.driver_id) ? (
        <p className="text-xs text-amber-700">Belum ada driver lain yang dapat ditugaskan.</p>
      ) : (
        <button
          disabled={pending}
          className="w-full rounded-lg bg-[#173a32] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#244d43] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? 'Memperbarui jadwal...' : 'Perbarui status & tugaskan'}
        </button>
      )}
    </form>
  );
}

export function TripArchiveRecords({
  trips,
  drivers = [],
  reusableHistoryIds = [],
  allowReuse = false,
}: {
  trips: TripHistoryRecord[];
  drivers?: ArchiveDriver[];
  reusableHistoryIds?: string[];
  allowReuse?: boolean;
}) {
  if (trips.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
        <p className="font-bold text-slate-700">Belum ada perjalanan selesai</p>
        <p className="mt-1 text-sm text-slate-500">
          Perjalanan yang sudah diselesaikan driver akan tersimpan di sini.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-bold">Waktu perjalanan</th>
              <th className="px-4 py-3 font-bold">Rute</th>
              <th className="px-4 py-3 font-bold">Armada</th>
              <th className="px-4 py-3 font-bold">Driver sebelumnya</th>
              <th className="px-4 py-3 font-bold">Kapasitas & tarif</th>
              {allowReuse && <th className="px-4 py-3 font-bold">Gunakan kembali jadwal</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {trips.map((trip) => {
              const canReuse = reusableHistoryIds.includes(trip.id);

              return (
                <tr key={trip.id} className="align-top text-sm text-slate-700">
                  <td className="whitespace-nowrap px-4 py-4">
                    <p className="font-semibold">
                      {new Date(trip.waktu_berangkat).toLocaleString('id-ID')}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Selesai {new Date(trip.completed_at).toLocaleString('id-ID')}
                    </p>
                    <span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                      Selesai
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-bold text-slate-900">{trip.asal} → {trip.tujuan}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-semibold">{trip.armada}</p>
                    <p className="mt-1 text-xs text-slate-500">{trip.plat_nomor}</p>
                  </td>
                  <td className="px-4 py-4">{trip.driver_name || 'Tidak tercatat'}</td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <p>{trip.kuota} kursi</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Rp {Number(trip.tarif).toLocaleString('id-ID')}
                    </p>
                  </td>
                  {allowReuse && (
                    <td className="px-4 py-4">
                      {canReuse ? (
                        <ReuseScheduleForm trip={trip} drivers={drivers} />
                      ) : (
                        <p className="max-w-56 text-xs leading-relaxed text-slate-500">
                          Jadwal ini sudah digunakan kembali atau bukan arsip terbaru.
                        </p>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
        {allowReuse
          ? 'Pemakaian ulang mempertahankan rute, armada, kursi, dan tarif. Hanya tanggal/jam dan driver yang perlu dipilih.'
          : 'Arsip ini hanya untuk melihat riwayat; detail perjalanan tersimpan sesuai data saat perjalanan selesai.'}
      </p>
    </div>
  );
}
