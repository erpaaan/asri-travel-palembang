'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';

export default function MapPinPicker({
  name = 'pickup_location',
}: {
  name?: string;
}) {
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);

  const getLocation = () => {
    if (!navigator.geolocation) {
      setLocation('Lokasi GPS tidak didukung perangkat ini');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation(`${coords.latitude},${coords.longitude}`);
        setBusy(false);
      },
      () => {
        setLocation('Izin lokasi ditolak');
        setBusy(false);
      },
    );
  };

  return (
    <div>
      <input type="hidden" name={name} value={location} />
      <button type="button" onClick={getLocation} className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700">
        <MapPin size={16} className="text-[#ef5a2f]" />
        {busy ? 'Mengambil lokasi...' : location || 'Ambil lokasi jemput'}
      </button>
    </div>
  );
}
