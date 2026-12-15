'use client';

import { useActionState, useState } from 'react';
import { submitArmada, submitSchedule, type OperationState } from '@/app/actions/operations';

type Armada = {
  id: number | string;
  name: string;
  plate_number: string;
  vehicle_type: string;
  capacity: number;
  driver_name: string | null;
  status: string;
};

const initialState: OperationState = { error: null };

export function AdminArmadaScheduleForms({ armadas }: { armadas: Armada[] }) {
  const [armadaState, armadaAction] = useActionState(submitArmada, initialState);
  const [scheduleState, scheduleAction] = useActionState(submitSchedule, initialState);
  const [selectedArmadaId, setSelectedArmadaId] = useState('');
  const [selectedPlate, setSelectedPlate] = useState('');

  function handleArmadaChange(id: string) {
    setSelectedArmadaId(id);
    const selected = armadas.find((item) => String(item.id) === id);
    setSelectedPlate(selected?.plate_number ?? '');
  }

  function handlePlateChange(plate: string) {
    setSelectedPlate(plate);
    const selected = armadas.find((item) => item.plate_number === plate);
    setSelectedArmadaId(selected ? String(selected.id) : '');
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <form action={armadaAction} className="rounded-[20px] border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-black">Tambah armada</h2>
        {[
          ['name', 'Nama armada'],
          ['plate_number', 'Nomor plat'],
          ['vehicle_type', 'Jenis mobil'],
          ['seat_capacity', 'Jumlah kursi'],
          ['driver_name', 'Nama supir'],
        ].map(([name, label]) => (
          <label key={name} className="block text-xs font-bold text-slate-500">
            {label}
            <input
              name={name}
              required={name !== 'driver_name'}
              type={name === 'seat_capacity' ? 'number' : 'text'}
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3"
            />
          </label>
        ))}
        {armadaState.error !== null && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {armadaState.error}
          </p>
        )}
        {armadaState.error === null && armadaState !== initialState && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Armada berhasil disimpan.
          </p>
        )}
        <button className="h-11 w-full rounded-xl bg-[#173a32] text-sm font-bold text-white">
          Simpan armada
        </button>
      </form>

      <form action={scheduleAction} className="rounded-[20px] border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-black">Terbitkan jadwal</h2>
        <label className="block text-xs font-bold text-slate-500">
          Asal
          <input name="asal" required className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Tujuan
          <input name="tujuan" required className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Tanggal
          <input name="travel_date" required type="date" className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Jam berangkat
          <input name="departure_time" required type="time" className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Armada
          <select
            name="armada_id"
            required
            value={selectedArmadaId}
            onChange={(event) => handleArmadaChange(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3"
          >
            <option value="">-- Pilih armada --</option>
            {armadas.map((item) => (
              <option
                key={item.id}
                value={item.id}
                disabled={item.status === 'Dalam Perjalanan'}
              >
                {item.name} ({item.status || 'Tersedia'})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Nomor plat
          <select
            name="plat_nomor"
            required
            value={selectedPlate}
            onChange={(event) => handlePlateChange(event.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3"
          >
            <option value="">-- Pilih nomor plat --</option>
            {armadas.map((item) => (
              <option
                key={item.id}
                value={item.plate_number}
                disabled={item.status === 'Dalam Perjalanan'}
              >
                {item.plate_number} ({item.status || 'Tersedia'})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Harga
          <input name="tarif" required type="number" min="0" className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        <label className="block text-xs font-bold text-slate-500">
          Kursi tersedia
          <input name="kuota" required type="number" min="1" className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
        </label>
        {scheduleState.error !== null && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {scheduleState.error}
          </p>
        )}
        {scheduleState.error === null && scheduleState !== initialState && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Jadwal berhasil diterbitkan.
          </p>
        )}
        <button className="h-11 w-full rounded-xl bg-[#ef5a2f] text-sm font-bold text-white">
          Terbitkan jadwal
        </button>
      </form>
    </div>
  );
}
