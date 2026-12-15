'use client';

import { UserRound } from 'lucide-react';

export type SeatPickerProps = {
  capacity: number;
  selectedSeats: number[];
  onSelectedSeatsChange: (seats: number[]) => void;
  occupiedSeats?: number[];
  maxSeats?: number;
};

export default function SeatPicker({
  capacity,
  selectedSeats,
  onSelectedSeatsChange,
  occupiedSeats = [],
  maxSeats = 1,
}: SeatPickerProps) {
  const seats = Array.from({ length: Math.max(0, Math.floor(capacity)) }, (_, index) => index + 1);
  const maxSelection = Math.max(0, Math.min(maxSeats, seats.length));

  function toggleSeat(seat: number) {
    if (occupiedSeats.includes(seat)) return;

    if (selectedSeats.includes(seat)) {
      onSelectedSeatsChange(selectedSeats.filter((item) => item !== seat));
      return;
    }

    if (selectedSeats.length >= maxSelection) {
      onSelectedSeatsChange([...selectedSeats.slice(1), seat]);
      return;
    }

    onSelectedSeatsChange([...selectedSeats, seat]);
  }

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-800">
          Denah Kursi ({seats.length} kursi · Maks. {maxSelection} pilihan)
        </p>
        <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <i className="h-2 w-2 rounded-sm border border-slate-300 bg-white" /> Tersedia
          </span>
          <span className="flex items-center gap-1">
            <i className="h-2 w-2 rounded-sm bg-[#CE322B]" /> Dipilih
          </span>
          <span className="flex items-center gap-1">
            <i className="h-2 w-2 rounded-sm bg-slate-200" /> Terisi
          </span>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border bg-slate-50 p-4">
        <div className="flex items-center justify-between px-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
          <span>Depan</span>
          <span>Sopir</span>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {seats.map((seat) => {
            const occupied = occupiedSeats.includes(seat);
            const selected = selectedSeats.includes(seat);

            return (
              <button
                key={seat}
                type="button"
                disabled={occupied}
                aria-label={`Kursi ${seat}${occupied ? ' sudah terisi' : selected ? ' dipilih' : ' tersedia'}`}
                aria-pressed={selected}
                onClick={() => toggleSeat(seat)}
                className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                  occupied
                    ? 'cursor-not-allowed border-slate-200 bg-slate-200 text-slate-400'
                    : selected
                      ? 'border-[#CE322B] bg-[#CE322B] text-white shadow-sm'
                      : 'border-slate-200 bg-white text-[#182032] hover:border-[#CE322B]'
                }`}
              >
                {occupied ? <span className="inline-flex items-center gap-1"><UserRound size={12} /> Kursi {String(seat).padStart(2, '0')}</span> : `Kursi ${String(seat).padStart(2, '0')}`}
              </button>
            );
          })}
          {seats.length === 0 && (
            <p className="col-span-full py-4 text-center text-xs text-slate-500">
              Kapasitas kursi belum tersedia untuk jadwal ini.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
