'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import SeatPicker from '@/components/SeatPicker';
import {
  ArrowRight, ArrowUpRight, LocateFixed,
  LogOut, MapPin, QrCode, Ticket, Upload, User, X, XCircle
} from 'lucide-react';

export default function PortalPelangganPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeNav, setActiveNav] = useState<'pesan' | 'cek' | 'tentang'>('pesan');

  // Data dari Supabase
  const [schedules, setSchedules] = useState<any[]>([]);
  const [allActiveBookings, setAllActiveBookings] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // State Pencarian & Filter
  const [asal, setAsal] = useState('Palembang');
  const [tujuan, setTujuan] = useState('Lampung');
  const [tanggal, setTanggal] = useState('');
  const [jumlahPenumpang, setJumlahPenumpang] = useState(1);
  const [filterArmada, setFilterArmada] = useState('Semua armada');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // State Modal Pilih Kursi & Pemesanan
  const [selectedSchedule, setSelectedSchedule] = useState<any | null>(null);
  const selectedScheduleRef = useRef<any | null>(null);
  const [bookedSeatsForModal, setBookedSeatsForModal] = useState<number[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [pickupCoords, setPickupCoords] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [gettingGps, setGettingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // State Upload Bukti & Cek Pesanan
  const [searchCode, setSearchCode] = useState('');
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  function updateSelectedSchedule(schedule: typeof selectedSchedule) {
    selectedScheduleRef.current = schedule;
    setSelectedSchedule(schedule);
  }

  useEffect(() => {
    const raw = localStorage.getItem('asri_user');
    let phone = '';
    if (raw) {
      const parsed = JSON.parse(raw);
      setUser(parsed);
      setCustomerName(parsed.nama || '');
      setCustomerPhone(parsed.no_hp || '');
      phone = parsed.no_hp || '';
      fetchUserBookings(parsed.no_hp);
    }
    fetchSchedules();

    const refreshData = () => {
      void fetchSchedules(false);
      if (phone) void fetchUserBookings(phone);
    };
    const refreshTimer = window.setInterval(refreshData, 10000);
    window.addEventListener('focus', refreshData);
    return () => {
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', refreshData);
    };
  }, []);

  async function fetchSchedules(showLoading = true) {
    if (showLoading) setLoading(true);
    const [scheduleResult, armadaResult, bookingResult] = await Promise.all([
      supabase
        .from('schedules')
        .select('*, users(nama, no_hp)')
        .order('waktu_berangkat', { ascending: true }),
      supabase.from('armadas').select('id, plat_nomor, status'),
      supabase
        .from('bookings')
        .select('schedule_id, seat_numbers')
        .is('trip_history_id', null)
        .not('status', 'in', '("Dibatalkan","Kedaluwarsa")'),
    ]);

    if (scheduleResult.data) {
      const refreshedSchedules = scheduleResult.data
        .filter((schedule) =>
          !schedule.is_archived &&
          !['Selesai', 'Menunggu Penjadwalan'].includes(schedule.status)
        )
        .map((schedule) => {
        const armada = (armadaResult.data || []).find((item) =>
          schedule.armada_id
            ? item.id === schedule.armada_id
            : item.plat_nomor === schedule.plat_nomor
        );
        return { ...schedule, armada_status: armada?.status ?? null };
      });
      setSchedules(refreshedSchedules);

      const openSchedule = selectedScheduleRef.current;
      const refreshedSelection = refreshedSchedules.find(
        (schedule) => schedule.id === openSchedule?.id
      );
      if (
        openSchedule &&
        (
          !refreshedSelection ||
          ['Dalam Perjalanan', 'Selesai', 'Menunggu Penjadwalan'].includes(refreshedSelection.status) ||
          refreshedSelection.armada_status === 'Dalam Perjalanan'
        )
      ) {
        updateSelectedSchedule(null);
        setSelectedSeats([]);
        alert('Status jadwal berubah dan tidak lagi menerima pemesanan.');
      }
    }
    if (bookingResult.data) setAllActiveBookings(bookingResult.data);

    if (showLoading) setLoading(false);
  }

  async function fetchUserBookings(phone: string) {
    if (!phone) return;
    const { data } = await supabase
      .from('bookings')
      .select('*, schedules(*, users(nama, no_hp)), trip_history(*)')
      .eq('customer_phone', phone)
      .order('created_at', { ascending: false });
    if (data) setBookings(data);
  }

  async function getScheduleAvailabilityError(scheduleId: string): Promise<string | null> {
    const { data: schedule, error: scheduleError } = await supabase
      .from('schedules')
      .select('status, armada_id, plat_nomor, is_archived')
      .eq('id', scheduleId)
      .maybeSingle();

    if (scheduleError) return `Gagal memeriksa status jadwal: ${scheduleError.message}`;
    if (!schedule) return 'Jadwal tidak ditemukan.';
    if (
      schedule.is_archived ||
      ['Dalam Perjalanan', 'Selesai', 'Menunggu Penjadwalan'].includes(schedule.status)
    ) {
      return 'Jadwal ini sedang dalam perjalanan, selesai, atau menunggu penjadwalan ulang.';
    }

    let armadaQuery = supabase.from('armadas').select('status');
    armadaQuery = schedule.armada_id
      ? armadaQuery.eq('id', schedule.armada_id)
      : armadaQuery.eq('plat_nomor', schedule.plat_nomor);
    const { data: armada, error: armadaError } = await armadaQuery.maybeSingle();

    if (armadaError) return `Gagal memeriksa status armada: ${armadaError.message}`;
    if (!armada) return 'Armada untuk jadwal ini tidak ditemukan.';
    if (armada.status === 'Dalam Perjalanan') {
      return 'Armada sedang dalam perjalanan dan tidak menerima pesanan.';
    }

    return null;
  }

  // Buka Modal Pilih Kursi & Ambil Kursi yang Sudah Terisi
  async function handleOpenSeatModal(schedule: any) {
    if (!user) {
      alert('Silakan masuk atau daftar akun terlebih dahulu untuk memilih kursi.');
      router.push('/login');
      return;
    }

    const availabilityError = await getScheduleAvailabilityError(schedule.id);
    if (availabilityError) {
      alert(availabilityError);
      await fetchSchedules(false);
      return;
    }

    updateSelectedSchedule(schedule);
    setSelectedSeats([]);

    const { data } = await supabase
      .from('bookings')
      .select('seat_numbers')
      .eq('schedule_id', schedule.id)
      .is('trip_history_id', null)
      .not('status', 'in', '("Dibatalkan","Kedaluwarsa")');

    const occupied = data ? data.flatMap((b) => b.seat_numbers || []) : [];
    setBookedSeatsForModal(occupied);
  }

  const handleGetGPS = () => {
    if (!navigator.geolocation) return alert('Browser tidak mendukung GPS.');
    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        setPickupCoords(coords);
        if (!pickupPoint) setPickupPoint(`Titik Pin GPS (${coords})`);
        setGettingGps(false);
      },
      () => {
        setGettingGps(false);
        alert('Gagal mengakses GPS. Izinkan akses lokasi pada browser.');
      }
    );
  };

  async function handleCreateBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSchedule) return;
    if (selectedSeats.length === 0) return alert('Pilih minimal 1 nomor kursi pada denah.');

    setSubmitting(true);

    const availabilityError = await getScheduleAvailabilityError(selectedSchedule.id);
    if (availabilityError) {
      setSubmitting(false);
      alert(availabilityError);
      updateSelectedSchedule(null);
      await fetchSchedules(false);
      return;
    }

    // Cek Blacklist Nomor
    const { data: bl } = await supabase
      .from('blacklists')
      .select('*')
      .eq('phone', customerPhone.trim())
      .maybeSingle();

    if (bl) {
      alert(`Maaf, nomor WhatsApp ini dibatasi sistem: ${bl.reason || 'Pelanggaran kebijakan'}`);
      setSubmitting(false);
      return;
    }

    const bookingCode = `ATR-${Math.floor(100000 + Math.random() * 900000)}`;
    const totalPrice = selectedSeats.length * Number(selectedSchedule.tarif);

    const { error } = await supabase.from('bookings').insert({
      booking_code: bookingCode,
      user_id: user?.id || null,
      schedule_id: selectedSchedule.id,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      seat_numbers: selectedSeats,
      pickup_point: pickupPoint.trim(),
      pickup_coords: pickupCoords || null,
      dropoff_point: dropoffPoint.trim(),
      channel: 'Web',
      status: 'Menunggu Pembayaran',
      total_price: totalPrice,
    });

    setSubmitting(false);
    if (error) {
      alert('Gagal membuat pesanan: ' + error.message);
    } else {
      alert(
        `Pesanan ${bookingCode} berhasil dibuat! Silakan unggah bukti transfer pada tab Cek Pesanan.`
      );
      updateSelectedSchedule(null);
      setActiveNav('cek');
      fetchUserBookings(customerPhone.trim());
      fetchSchedules();
    }
  }

  async function handleUploadProof(bookingId: string, bookingCode: string, file: File) {
    setUploadingId(bookingId);
    const ext = file.name.split('.').pop() || 'jpg';
    const filePath = `${bookingCode}_${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('bukti_transfer')
      .upload(filePath, file, { upsert: true });

    let finalUrl = '';
    if (!upErr) {
      const { data: pub } = supabase.storage.from('bukti_transfer').getPublicUrl(filePath);
      finalUrl = pub.publicUrl;
    } else {
      // Fallback preview jika storage bucket belum diset public
      finalUrl = URL.createObjectURL(file);
    }

    await supabase
      .from('bookings')
      .update({
        payment_proof_url: finalUrl,
        payment_method: 'Transfer Bank / QRIS',
        status: 'Menunggu Verifikasi Admin',
      })
      .eq('id', bookingId);

    setUploadingId(null);
    alert('Bukti transfer berhasil diunggah! Admin operasional akan segera memverifikasi.');
    fetchUserBookings(customerPhone || searchCode);
  }

  async function handleCancelBooking(b: any) {
    const isSuratJalan =
      b.trip_history?.surat_jalan_terbit ?? b.schedules?.surat_jalan_terbit;
    const fee = isSuratJalan ? Math.round(Number(b.total_price) * 0.15) : 0;
    const refund = Number(b.total_price) - fee;

    const msg = isSuratJalan
      ? `Surat jalan telah diterbitkan. Pembatalan dikenakan potongan komisi 15% (Rp ${fee.toLocaleString(
          'id-ID'
        )}). Dana dikembalikan: Rp ${refund.toLocaleString('id-ID')}. Lanjutkan?`
      : 'Batalkan pesanan tiket ini?';

    if (!confirm(msg)) return;

    await supabase
      .from('bookings')
      .update({ status: 'Dibatalkan', cancellation_fee: fee })
      .eq('id', b.id);

    alert('Pesanan berhasil dibatalkan.');
    fetchUserBookings(customerPhone || searchCode);
    fetchSchedules();
  }

  // Filter & Urutkan Jadwal
  const filteredSchedules = schedules
    .filter((s) => {
      const matchAsal = !asal || s.asal.toLowerCase().includes(asal.toLowerCase());
      const matchTujuan = !tujuan || s.tujuan.toLowerCase().includes(tujuan.toLowerCase());
      const matchTanggal =
        !tanggal || new Date(s.waktu_berangkat).toISOString().slice(0, 10) === tanggal;
      const matchArmada =
        filterArmada === 'Semua armada' ||
        s.armada.toLowerCase().includes(filterArmada.toLowerCase());
      return matchAsal && matchTujuan && matchTanggal && matchArmada;
    })
    .sort((a, b) => {
      const tA = new Date(a.waktu_berangkat).getTime();
      const tB = new Date(b.waktu_berangkat).getTime();
      return sortOrder === 'asc' ? tA - tB : tB - tA;
    });

  // Helper Hitung Jam Tiba (+8 jam estimasi perjalanan)
  const formatJamTiba = (isoString: string) => {
    const start = new Date(isoString);
    const end = new Date(start.getTime() + 8 * 60 * 60 * 1000);
    const jam = end
      .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      .replace(':', '.');
    const isNextDay = end.getDate() !== start.getDate();
    return { jam, isNextDay };
  };

  const logout = () => {
    localStorage.removeItem('asri_user');
    setUser(null);
    router.push('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#182032] font-sans">
      {/* 1. TOP NAVBAR (Desktop & Mobile) */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          {/* Logo */}
          <button onClick={() => setActiveNav('pesan')} className="text-left leading-none">
            <span className="block text-[#CE322B] font-extrabold text-xl tracking-tight">
              asri travel
            </span>
            <span className="block text-[9px] font-bold tracking-[0.22em] text-[#182032] uppercase mt-0.5">
              PALEMBANG
            </span>
          </button>

          {/* Menu Tengah Desktop */}
          <nav className="hidden md:flex items-center gap-8 text-xs font-semibold">
            <button
              onClick={() => setActiveNav('pesan')}
              className={`h-16 inline-flex items-center border-b-2 transition ${
                activeNav === 'pesan'
                  ? 'border-[#CE322B] text-[#CE322B]'
                  : 'border-transparent text-slate-500 hover:text-[#182032]'
              }`}
            >
              Pesan perjalanan
            </button>
            <button
              onClick={() => setActiveNav('cek')}
              className={`h-16 inline-flex items-center gap-1.5 border-b-2 transition ${
                activeNav === 'cek'
                  ? 'border-[#CE322B] text-[#CE322B]'
                  : 'border-transparent text-slate-500 hover:text-[#182032]'
              }`}
            >
              Cek pesanan
              {bookings.length > 0 && (
                <span className="bg-red-50 text-[#CE322B] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  {bookings.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveNav('tentang')}
              className={`h-16 inline-flex items-center border-b-2 transition ${
                activeNav === 'tentang'
                  ? 'border-[#CE322B] text-[#CE322B]'
                  : 'border-transparent text-slate-500 hover:text-[#182032]'
              }`}
            >
              Tentang kami
            </button>
            <a
              href="https://wa.me/6281200000000"
              target="_blank"
              rel="noreferrer"
              className="text-slate-500 hover:text-[#182032]"
            >
              Bantuan
            </a>
          </nav>

          {/* Tombol Kanan: Masuk / Daftar atau Profil Aktif */}
          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold bg-slate-100 px-3 py-2 rounded-xl">
                  <User className="w-3.5 h-3.5 text-[#CE322B]" /> {user.nama}
                </span>
                <button
                  onClick={logout}
                  className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Keluar
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="bg-[#CE322B] hover:bg-[#B52822] text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-sm transition"
              >
                Masuk / Daftar
              </Link>
            )}
          </div>
        </div>

        {/* Sub-Navigasi Khusus Mobile (< md) */}
        <div className="md:hidden flex border-t border-slate-100 bg-white px-4 text-xs font-bold">
          <button
            onClick={() => setActiveNav('pesan')}
            className={`flex-1 py-2.5 text-center border-b-2 ${
              activeNav === 'pesan' ? 'border-[#CE322B] text-[#CE322B]' : 'border-transparent text-slate-500'
            }`}
          >
            Pesan perjalanan
          </button>
          <button
            onClick={() => setActiveNav('cek')}
            className={`flex-1 py-2.5 text-center border-b-2 ${
              activeNav === 'cek' ? 'border-[#CE322B] text-[#CE322B]' : 'border-transparent text-slate-500'
            }`}
          >
            Cek pesanan ({bookings.length})
          </button>
          <button
            onClick={() => setActiveNav('tentang')}
            className={`flex-1 py-2.5 text-center border-b-2 ${
              activeNav === 'tentang' ? 'border-[#CE322B] text-[#CE322B]' : 'border-transparent text-slate-500'
            }`}
          >
            Tentang
          </button>
        </div>
      </header>

      {/* KONTEN UTAMA: PESAN PERJALANAN */}
      {activeNav === 'pesan' && (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
          {/* 2. HERO SECTION (Kiri Teks Besar, Kanan Kartu Dark Navy) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-[#CE322B]">
                NYAMAN DI JALAN, TENANG SAMPAI TUJUAN.
              </p>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-[#182032] leading-[1.12] tracking-tight">
                Perjalanan antar kota,
                <br />
                sesimpel itu.
              </h1>
              <p className="text-sm text-slate-500 max-w-xl">
                Dari Palembang ke kota tujuanmu. Pilih jadwal, tentukan kursi, kami jemput.
              </p>
            </div>

            {/* Kartu Gelap Kanan: Dari Pintu ke Pintu */}
            <div className="lg:col-span-4 bg-[#182032] text-white rounded-3xl p-6 shadow-md space-y-3">
              <span className="inline-block text-[10px] font-bold tracking-[0.15em] uppercase text-slate-400">
                DARI PINTU KE PINTU
              </span>
              <h2 className="text-xl font-extrabold tracking-tight">Berangkat tanpa repot.</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Armada nyaman, driver berpengalaman, dan titik jemput yang kamu tentukan.
              </p>
              <div className="pt-2 border-t border-slate-700/70 flex items-center gap-2 text-xs font-semibold text-slate-200">
                <span>Palembang</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F28B82]" />
                <span>Lampung / Jakarta</span>
              </div>
            </div>
          </div>

          {/* 3. BAR PENCARIAN HORIZONTAL 4 KOLOM + TOMBOL MERAH */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
            <div className="lg:col-span-3 border border-slate-200 rounded-xl px-4 py-2.5">
              <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400">
                DARI
              </label>
              <input
                type="text"
                value={asal}
                onChange={(e) => setAsal(e.target.value)}
                className="w-full text-sm font-bold text-[#182032] focus:outline-none mt-0.5"
              />
            </div>

            <div className="lg:col-span-3 border border-slate-200 rounded-xl px-4 py-2.5">
              <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400">
                TUJUAN
              </label>
              <select
                value={tujuan}
                onChange={(e) => setTujuan(e.target.value)}
                className="w-full text-sm font-bold text-[#182032] bg-white focus:outline-none mt-0.5"
              >
                <option value="">Semua Tujuan</option>
                <option value="Lampung">Lampung</option>
                <option value="Jakarta">Jakarta</option>
                <option value="Jambi">Jambi</option>
              </select>
            </div>

            <div className="lg:col-span-3 border border-slate-200 rounded-xl px-4 py-2.5">
              <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400">
                TANGGAL BERANGKAT
              </label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full text-sm font-bold text-[#182032] focus:outline-none mt-0.5"
              />
            </div>

            <div className="lg:col-span-1 border border-slate-200 rounded-xl px-3 py-2.5">
              <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400">
                PENUMPANG
              </label>
              <select
                value={jumlahPenumpang}
                onChange={(e) => setJumlahPenumpang(Number(e.target.value))}
                className="w-full text-sm font-bold text-[#182032] bg-white focus:outline-none mt-0.5"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} orang
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <button
                type="button"
                onClick={() => fetchSchedules()}
                className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3.5 px-4 rounded-xl text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                Cari perjalanan <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4. HASIL JADWAL KEBERANGKATAN + SIDEBAR KANAN */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
            {/* Kolom Kiri (8 cols): Daftar Jadwal */}
            <div className="lg:col-span-8 space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#182032]">
                  {asal || 'Semua Kota'} → {tujuan || 'Semua Tujuan'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tanggal
                    ? new Date(tanggal).toLocaleDateString('id-ID', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })
                    : 'Semua tanggal keberangkatan'}{' '}
                  • {filteredSchedules.length} jadwal tersedia
                </p>
              </div>

              {/* Filter Chip Armada & Sortir */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {['Semua armada', 'Hiace Premio', 'Innova Reborn'].map((chip) => (
                    <button
                      key={chip}
                      onClick={() => setFilterArmada(chip)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                        filterArmada === chip
                          ? 'bg-red-50 text-[#CE322B] border border-red-200'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                  className="text-xs text-slate-500 font-medium hover:text-[#182032]"
                >
                  Urutkan: Keberangkatan {sortOrder === 'asc' ? '↓' : '↑'}
                </button>
              </div>

              {/* Kartu Jadwal Perjalanan */}
              {loading ? (
                <div className="bg-white p-8 rounded-2xl border text-center text-xs text-slate-500">
                  Memuat jadwal perjalanan...
                </div>
              ) : filteredSchedules.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border text-center text-sm text-slate-500">
                  Tidak ada jadwal tersedia untuk filter rute/armada ini.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredSchedules.map((sch) => {
                    const tripUnavailable =
                      ['Dalam Perjalanan', 'Selesai'].includes(sch.status) ||
                      sch.armada_status === 'Dalam Perjalanan';
                    const jamBerangkat = new Date(sch.waktu_berangkat)
                      .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                      .replace(':', '.');
                    const tiba = formatJamTiba(sch.waktu_berangkat);

                    // Hitung sisa kursi real-time
                    const terisi = allActiveBookings
                      .filter((b) => b.schedule_id === sch.id)
                      .reduce((acc, b) => acc + (b.seat_numbers?.length || 0), 0);
                    const sisaKursi = Math.max(0, Number(sch.kuota) - terisi);

                    return (
                      <div
                        key={sch.id}
                        className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-sm hover:border-slate-300 transition space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="bg-slate-100 text-slate-700 text-xs font-bold px-3 py-1 rounded-lg">
                              {sch.armada}
                            </span>
                            <span className="text-[11px] text-slate-400">{sch.plat_nomor}</span>
                            {tripUnavailable && (
                              <span className="bg-amber-50 text-amber-700 text-[10px] font-bold px-2 py-1 rounded-md">
                                {sch.status === 'Selesai' ? 'Perjalanan selesai' : 'Dalam perjalanan'}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-xs font-bold px-3 py-1 rounded-lg ${
                              sisaKursi > 0
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-[#CE322B]'
                            }`}
                          >
                            {sisaKursi > 0 ? `${sisaKursi} kursi tersisa` : 'Kursi penuh'}
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          {/* Timeline Jam Berangkat -> Tiba */}
                          <div className="flex items-center gap-5">
                            <div>
                              <p className="text-2xl font-extrabold text-[#182032]">{jamBerangkat}</p>
                              <p className="text-xs text-slate-400 mt-0.5">{sch.asal}</p>
                            </div>

                            <div className="flex flex-col items-center px-2">
                              <span className="text-[11px] text-slate-400 mb-1">
                                8 jam • Langsung
                              </span>
                              <div className="w-24 sm:w-32 border-t border-slate-300 relative flex items-center justify-end">
                                <ArrowRight className="w-3.5 h-3.5 text-[#CE322B] -mr-1" />
                              </div>
                            </div>

                            <div>
                              <p className="text-2xl font-extrabold text-[#182032]">
                                {tiba.jam}{' '}
                                {tiba.isNextDay && (
                                  <span className="text-sm font-bold text-slate-500">+1</span>
                                )}
                              </p>
                              <p className="text-xs text-slate-400 mt-0.5">{sch.tujuan}</p>
                            </div>
                          </div>

                          {/* Harga & Tombol Pilih Kursi */}
                          <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 pt-3 sm:pt-0">
                            <div>
                              <p className="text-xl font-extrabold text-[#CE322B]">
                                Rp {Number(sch.tarif).toLocaleString('id-ID')}
                              </p>
                              <p className="text-[11px] text-slate-400">per penumpang</p>
                            </div>
                            <button
                              disabled={sisaKursi === 0 || tripUnavailable}
                              onClick={() => handleOpenSeatModal(sch)}
                              className="mt-0 sm:mt-2.5 bg-[#CE322B] hover:bg-[#B52822] disabled:bg-slate-300 text-white text-xs font-bold px-5 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition"
                            >
                              {tripUnavailable ? 'Tidak menerima pesanan' : 'Pilih kursi'} <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Kolom Kanan (4 cols): Kartu Informasi "Perjalanan lebih tenang" */}
            <div className="lg:col-span-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-6">
                <h3 className="text-base font-extrabold text-[#182032]">
                  Perjalanan lebih tenang
                </h3>

                <div className="space-y-5">
                  <div className="flex items-start gap-3.5">
                    <span className="w-7 h-7 rounded-lg bg-red-50 text-[#CE322B] text-xs font-extrabold flex items-center justify-center shrink-0">
                      01
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#182032]">Jemput di lokasi pilihan</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Tentukan titik jemput langsung di peta.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className="w-7 h-7 rounded-lg bg-red-50 text-[#CE322B] text-xs font-extrabold flex items-center justify-center shrink-0">
                      02
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#182032]">Kursi sesuai keinginan</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Pilih kursi sebelum menyelesaikan pesanan.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className="w-7 h-7 rounded-lg bg-red-50 text-[#CE322B] text-xs font-extrabold flex items-center justify-center shrink-0">
                      03
                    </span>
                    <div>
                      <p className="text-xs font-bold text-[#182032]">Tiket langsung di WhatsApp</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Verifikasi OTP, simpan e-tiket, siap berangkat.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <a
                    href="https://wa.me/6281200000000"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-[#CE322B] inline-flex items-center gap-1 hover:underline"
                  >
                    Butuh bantuan? Hubungi kami <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* TAB CEK PESANAN & E-TIKET BOARDING PASS */}
      {activeNav === 'cek' && (
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
            <h2 className="text-lg font-extrabold">Cek Pesanan & E-Tiket</h2>
            <p className="text-xs text-slate-500">
              Unggah bukti transfer untuk mengunci kursi atau pantau status penjemputan armada.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Masukkan Nomor HP atau Kode Booking (ATR-XXXXXX)..."
                className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-sm"
              />
              <button
                onClick={async () => {
                  const q = searchCode.trim();
                  if (!q) return;
                  const { data } = await supabase
                    .from('bookings')
                    .select('*, schedules(*, users(nama, no_hp)), trip_history(*)')
                    .or(`booking_code.ilike.${q},customer_phone.eq.${q}`)
                    .order('created_at', { ascending: false });
                  if (data) setBookings(data);
                }}
                className="bg-[#CE322B] hover:bg-[#B52822] text-white px-5 py-2.5 rounded-xl text-xs font-bold"
              >
                Cari Tiket
              </button>
            </div>
          </div>

          {bookings.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200/80 text-center space-y-3">
              <p className="text-xs text-slate-400">Belum ada riwayat pesanan ditemukan.</p>
              <button
                onClick={() => setActiveNav('pesan')}
                className="bg-[#CE322B] text-white text-xs font-bold px-4 py-2 rounded-xl"
              >
                Cari Jadwal Perjalanan
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => {
                const isConfirmed = [
                  'Terkonfirmasi',
                  'Dijemput',
                  'Dalam Perjalanan',
                  'Selesai',
                ].includes(b.status);
                const trip = b.trip_history ?? b.schedules;

                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden"
                  >
                    <div className="h-2 bg-[#CE322B]" />
                    <div className="p-5 sm:p-6 space-y-4">
                      {/* Header Boarding Pass */}
                      <div className="flex flex-wrap justify-between items-center gap-2 border-b border-dashed border-slate-200 pb-3">
                        <div>
                          <span className="text-[10px] font-extrabold tracking-widest uppercase text-[#CE322B] block">
                            BOARDING PASS • {b.booking_code}
                          </span>
                          <h3 className="font-extrabold text-lg text-[#182032]">
                            {trip?.asal} → {trip?.tujuan} ({trip?.armada})
                          </h3>
                        </div>

                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full ${
                            isConfirmed
                              ? 'bg-emerald-50 text-emerald-700'
                              : b.status === 'Dibatalkan'
                              ? 'bg-red-50 text-[#CE322B]'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>

                      {/* Detail Penumpang & QR */}
                      <div className="flex flex-col sm:flex-row justify-between gap-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs text-slate-600">
                          <p>
                            Penumpang: <strong className="text-[#182032]">{b.customer_name}</strong> ({b.customer_phone})
                          </p>
                          <p>
                            Kursi: <strong className="text-[#182032]">{b.seat_numbers?.join(', ')}</strong> • Total:{' '}
                            <strong className="text-[#CE322B]">
                              Rp {Number(b.total_price).toLocaleString('id-ID')}
                            </strong>
                          </p>
                          <p>Titik Jemput: {b.pickup_point}</p>
                          <p>Tujuan Antar: {b.dropoff_point}</p>
                          {(b.trip_history?.driver_name || b.schedules?.users?.nama) && (
                            <p className="text-emerald-700 font-semibold">
                              Driver: {b.trip_history?.driver_name || b.schedules?.users?.nama} ({trip?.plat_nomor})
                            </p>
                          )}
                        </div>

                        {isConfirmed && (
                          <div className="flex items-center gap-2 self-start sm:self-center bg-slate-50 border border-slate-200 p-2.5 rounded-2xl">
                            <QrCode className="w-11 h-11 text-[#182032]" />
                            <div className="text-[10px] text-slate-500">
                              <span className="font-bold text-[#182032] block">E-TIKET AKTIF</span>
                              Tunjukkan ke driver
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Tombol Aksi */}
                      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                        {b.status === 'Menunggu Pembayaran' && (
                          <label className="cursor-pointer bg-[#CE322B] hover:bg-[#B52822] text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm">
                            <Upload className="w-3.5 h-3.5" />
                            {uploadingId === b.id ? 'Mengunggah...' : 'Unggah Bukti Transfer'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                e.target.files?.[0] &&
                                handleUploadProof(b.id, b.booking_code, e.target.files[0])
                              }
                            />
                          </label>
                        )}

                        {isConfirmed && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              b.pickup_coords || b.pickup_point
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Ticket className="w-3.5 h-3.5" /> Lacak Penjemputan{' '}
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {!['Dibatalkan', 'Selesai', 'Dalam Perjalanan'].includes(b.status) && (
                          <button
                            onClick={() => handleCancelBooking(b)}
                            className="text-xs font-bold text-slate-500 hover:text-[#CE322B] inline-flex items-center gap-1 ml-auto"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Batalkan Pesanan
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* TAB TENTANG KAMI */}
      {activeNav === 'tentang' && (
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
          <div className="bg-white p-8 rounded-3xl border border-slate-200/80 space-y-4">
            <h2 className="text-2xl font-extrabold text-[#182032]">
              Tentang Asri Travel Palembang
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Asri Travel (CV. Bidik Karya Mandiri) melayani transportasi antar kota pintu ke pintu
              (Door-to-Door) dari Palembang menuju Lampung, Jakarta, dan kota-kota di Sumatera
              dengan armada Toyota Hiace Premio dan Innova Reborn yang terawat.
            </p>
          </div>
        </main>
      )}

      {/* MODAL PILIH KURSI & FORM JEMPUT */}
      {selectedSchedule && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-extrabold text-base text-[#182032]">
                  Pilih Kursi & Titik Jemput
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedSchedule.asal} → {selectedSchedule.tujuan} • {selectedSchedule.armada}
                </p>
              </div>
              <button
                onClick={() => updateSelectedSchedule(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SeatPicker
              capacity={Number(selectedSchedule.kuota)}
              selectedSeats={selectedSeats}
              onSelectedSeatsChange={setSelectedSeats}
              occupiedSeats={bookedSeatsForModal}
              maxSeats={Math.min(jumlahPenumpang, Number(selectedSchedule.kuota))}
            />

            <form onSubmit={handleCreateBooking} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Nama Penumpang</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Nomor WhatsApp</label>
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full border rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold">Alamat / Titik Jemput *</label>
                  <button
                    type="button"
                    onClick={handleGetGPS}
                    className="text-[11px] font-bold text-[#CE322B] inline-flex items-center gap-1 hover:underline"
                  >
                    <LocateFixed className="w-3 h-3" />{' '}
                    {gettingGps ? 'Mendeteksi...' : 'Gunakan GPS'}
                  </button>
                </div>
                <input
                  required
                  value={pickupPoint}
                  onChange={(e) => setPickupPoint(e.target.value)}
                  placeholder="Contoh: Jl. Soekarno Hatta No. 10, Palembang"
                  className="w-full border rounded-xl px-3 py-2 text-xs"
                />
                {pickupCoords && (
                  <p className="text-[10px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Pin GPS tersimpan: {pickupCoords}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Alamat Tujuan Antar *</label>
                <input
                  required
                  value={dropoffPoint}
                  onChange={(e) => setDropoffPoint(e.target.value)}
                  placeholder="Contoh: Tanjung Karang, Bandar Lampung"
                  className="w-full border rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="bg-slate-50 p-3.5 rounded-xl flex items-center justify-between text-xs font-bold">
                <span>
                  Total ({selectedSeats.length} kursi
                  {selectedSeats.length > 0 ? `: #${selectedSeats.join(', #')}` : ''})
                </span>
                <span className="text-base text-[#CE322B]">
                  Rp {(selectedSeats.length * Number(selectedSchedule.tarif)).toLocaleString('id-ID')}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3 rounded-xl text-xs sm:text-sm shadow-sm transition"
              >
                {submitting ? 'Memproses Pesanan...' : 'Selesaikan Pemesanan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 5. FOOTER */}
      <footer className="bg-white border-t border-slate-100 py-5 px-8 mt-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 Asri Travel Palembang</span>
          <div className="flex items-center gap-4">
            <a href="#syarat" className="hover:text-slate-600">
              Syarat & Ketentuan
            </a>
            <span>•</span>
            <a href="#privasi" className="hover:text-slate-600">
              Kebijakan Privasi
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}