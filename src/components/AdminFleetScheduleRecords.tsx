'use client';

import { useActionState, useState } from 'react';
import {
  deleteArmada,
  deleteSchedule,
  reactivateArchivedSchedule,
  updateArmada,
  updateSchedule,
  type OperationState,
} from '@/app/actions/operations';

type Armada = {
  id: number | string;
  name: string;
  plate_number: string;
  vehicle_type: string;
  capacity: number;
  driver_name: string | null;
};

type Schedule = {
  id: number | string;
  is_archived: boolean;
  asal: string;
  tujuan: string;
  waktu_berangkat: string;
  armada: string;
  plat_nomor: string;
  kuota: number;
  tarif: number;
  status: string;
};

const initialState: OperationState = { error: null };

function ActionMessage({ state }: { state: OperationState }) {
  if (state === initialState) return null;
  return (
    <p className={`mt-2 text-sm ${state.error ? 'text-red-700' : 'text-emerald-700'}`}>
      {state.error ?? 'Perubahan berhasil disimpan.'}
    </p>
  );
}

function ArmadaRecord({ armada }: { armada: Armada }) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState(updateArmada, initialState);
  const [deleteState, deleteAction] = useActionState(deleteArmada, initialState);

  return (
    <article className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-slate-300">
      <p className="text-sm font-bold text-slate-800">
        {armada.name} - {armada.plate_number}
      </p>
      <p className="mt-1 text-xs text-slate-500">
        {armada.vehicle_type} | {armada.capacity} kursi
        {armada.driver_name ? ` | Supir: ${armada.driver_name}` : ''}
      </p>
      <button
        type="button"
        onClick={() => setEditing((value) => !value)}
        className="mt-3 mr-3 text-xs font-bold text-[#173a32] underline"
      >
        {editing ? 'Tutup edit' : 'Edit armada'}
      </button>
      <form
        action={deleteAction}
        className="inline"
        onSubmit={(event) => {
          if (!window.confirm(`Hapus armada ${armada.name}?`)) event.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={armada.id} />
        <button className="text-xs font-bold text-red-600 underline">Hapus</button>
      </form>
      <ActionMessage state={deleteState} />
      {editing && (
        <form action={updateAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={armada.id} />
          <label className="text-xs font-semibold text-slate-500">Nama armada
            <input name="name" required defaultValue={armada.name} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Nomor plat
            <input name="plate_number" required defaultValue={armada.plate_number} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Jenis mobil
            <input name="vehicle_type" required defaultValue={armada.vehicle_type} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Jumlah kursi
            <input name="seat_capacity" required type="number" min="1" defaultValue={armada.capacity} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Nama supir
            <input name="driver_name" defaultValue={armada.driver_name ?? ''} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <div className="sm:col-span-2">
            <button className="rounded-lg bg-[#173a32] px-4 py-2 text-xs font-bold text-white">
              Simpan perubahan
            </button>
            <ActionMessage state={updateState} />
          </div>
        </form>
      )}
    </article>
  );
}

function ScheduleRecord({ schedule, armadas }: { schedule: Schedule; armadas: Armada[] }) {
  const [editing, setEditing] = useState(false);
  const matchingArmada = armadas.find(
    (item) => item.plate_number === schedule.plat_nomor || schedule.armada.includes(item.name),
  );
  const [selectedArmadaId, setSelectedArmadaId] = useState(
    matchingArmada ? String(matchingArmada.id) : '',
  );
  const [selectedPlate, setSelectedPlate] = useState(matchingArmada?.plate_number ?? '');
  const [updateState, updateAction] = useActionState(updateSchedule, initialState);
  const [deleteState, deleteAction] = useActionState(deleteSchedule, initialState);
  const [reactivateState, reactivateAction] = useActionState(
    reactivateArchivedSchedule,
    initialState,
  );
  const isCompletedHistory = schedule.is_archived || schedule.status === 'Selesai';
  const isTripInProgress = schedule.status === 'Dalam Perjalanan';

  function setArmada(id: string) {
    setSelectedArmadaId(id);
    const selected = armadas.find((item) => String(item.id) === id);
    setSelectedPlate(selected?.plate_number ?? '');
  }

  function setPlate(plate: string) {
    setSelectedPlate(plate);
    const selected = armadas.find((item) => item.plate_number === plate);
    setSelectedArmadaId(selected ? String(selected.id) : '');
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-sm">
      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(170px,0.9fr)_minmax(170px,0.9fr)_minmax(145px,0.7fr)_auto] lg:items-center">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Rute perjalanan</p>
          <p className="mt-1 text-sm font-extrabold text-slate-900">{schedule.asal} <span className="text-[#ef5a2f]">→</span> {schedule.tujuan}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Keberangkatan</p>
          <p className="mt-1 text-xs font-semibold text-slate-700">
            {new Date(schedule.waktu_berangkat).toLocaleString('id-ID')}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Armada</p>
          <p className="mt-1 text-xs font-bold text-slate-800">{schedule.armada}</p>
          <p className="mt-0.5 text-xs text-slate-500">{schedule.plat_nomor} · {schedule.kuota} kursi</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Status</p>
          <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${
            isCompletedHistory
              ? 'bg-slate-100 text-slate-500'
              : schedule.status === 'Menunggu Penjadwalan'
                ? 'bg-amber-50 text-amber-800'
                : schedule.status === 'Dalam Perjalanan'
                  ? 'bg-blue-50 text-blue-700'
                  : 'bg-emerald-50 text-emerald-700'
          }`}>
            {isCompletedHistory
              ? 'Selesai'
              : schedule.status === 'Menunggu Penjadwalan'
                ? 'Menunggu jadwal'
                : schedule.status}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 lg:justify-end">
          {isTripInProgress ? (
            <p className="text-xs font-semibold text-amber-700">
              Sedang dalam perjalanan
            </p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-[#173a32] transition hover:bg-slate-50"
              >
                {editing ? 'Tutup edit' : 'Edit'}
              </button>
              <form
                action={deleteAction}
                onSubmit={(event) => {
                  const message = isCompletedHistory
                    ? `Hapus riwayat ${schedule.asal} ke ${schedule.tujuan}? Semua pesanan yang terhubung juga akan dihapus permanen.`
                    : `Hapus jadwal ${schedule.asal} ke ${schedule.tujuan}?`;
                  if (!window.confirm(message)) event.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={schedule.id} />
                <button className="rounded-lg px-2 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50">
                  Hapus
                </button>
              </form>
            </>
          )}
        </div>
      </div>
      <div className="px-4 pb-3">
        <ActionMessage state={deleteState} />
      </div>
      {editing && !isTripInProgress && (
        <form action={updateAction} className="grid gap-3 border-t border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={schedule.id} />
          <label className="text-xs font-semibold text-slate-500">Asal
            <input name="asal" required defaultValue={schedule.asal} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Tujuan
            <input name="tujuan" required defaultValue={schedule.tujuan} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Tanggal dan jam
            <input
              name="waktu_berangkat"
              required
              type="datetime-local"
              defaultValue={new Date(schedule.waktu_berangkat).toISOString().slice(0, 16)}
              className="mt-1 h-10 w-full rounded-lg border px-3"
            />
          </label>
          <label className="text-xs font-semibold text-slate-500">Armada
            <select
              name="armada_id"
              required
              value={selectedArmadaId}
              onChange={(event) => setArmada(event.target.value)}
              className="mt-1 h-10 w-full rounded-lg border px-3"
            >
              <option value="">-- Pilih armada --</option>
              {armadas.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-500">Nomor plat
            <select
              name="plat_nomor"
              required
              value={selectedPlate}
              onChange={(event) => setPlate(event.target.value)}
              className="mt-1 h-10 w-full rounded-lg border px-3"
            >
              <option value="">-- Pilih nomor plat --</option>
              {armadas.map((item) => <option key={item.id} value={item.plate_number}>{item.plate_number}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-500">Kursi tersedia
            <input name="kuota" required type="number" min="1" defaultValue={schedule.kuota} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <label className="text-xs font-semibold text-slate-500">Harga
            <input name="tarif" required type="number" min="0" defaultValue={schedule.tarif} className="mt-1 h-10 w-full rounded-lg border px-3" />
          </label>
          <div className="sm:col-span-2">
            <button className="rounded-lg bg-[#173a32] px-4 py-2 text-xs font-bold text-white">
              Simpan perubahan
            </button>
            <ActionMessage state={updateState} />
          </div>
        </form>
      )}
      {schedule.is_archived && (
        <div className="mt-3">
          <form
            action={reactivateAction}
            onSubmit={(event) => {
              const message =
                `Aktifkan kembali jadwal ${schedule.asal} ke ${schedule.tujuan}? ` +
                'Riwayat dan pesanan lama tetap diarsipkan. Jadwal operasional akan kembali tanpa driver.';
              if (!window.confirm(message)) event.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={schedule.id} />
            <button className="text-xs font-bold text-emerald-700 underline">
              Aktifkan kembali untuk penugasan
            </button>
          </form>
          <ActionMessage state={reactivateState} />
        </div>
      )}
    </article>
  );
}

export function AdminFleetScheduleRecords({
  armadas,
  schedules,
}: {
  armadas: Armada[];
  schedules: Schedule[];
}) {
  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ef5a2f]">Kendaraan</p>
            <h2 className="mt-1 text-lg font-black text-slate-900">Daftar armada</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
            {armadas.length} kendaraan
          </span>
        </div>
        {armadas.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada armada yang ditambahkan.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {armadas.map((armada) => <ArmadaRecord key={armada.id} armada={armada} />)}
          </div>
        )}
      </section>
      <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ef5a2f]">Operasional</p>
            <h2 className="mt-1 text-lg font-black text-slate-900">Jadwal keberangkatan</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">
            {schedules.length} jadwal
          </span>
        </div>
        {schedules.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Belum ada jadwal aktif. Perjalanan selesai dapat dilihat di Arsip Perjalanan.
          </p>
        ) : (
          <>
            <div className="mt-5 hidden grid-cols-[minmax(0,1.3fr)_minmax(170px,0.9fr)_minmax(170px,0.9fr)_minmax(145px,0.7fr)_auto] gap-4 border-b border-slate-100 px-4 pb-2 lg:grid">
              {['Rute perjalanan', 'Keberangkatan', 'Armada', 'Status', 'Aksi'].map((label) => (
                <p key={label} className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
              ))}
            </div>
            <div className="mt-3 space-y-3">
              {schedules.map((schedule) => (
                <ScheduleRecord key={schedule.id} schedule={schedule} armadas={armadas} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
