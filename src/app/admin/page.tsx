'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { clearAdminSession } from '@/app/actions/auth';
import { assignDriverToSchedule, blockBookingCustomer } from '@/app/actions/operations';
import SeatPicker from '@/components/SeatPicker';
import {
  AlertCircle, ArrowRight, ArrowUpRight, Archive, BarChart3, Bus,
  Calendar, Check, CheckCircle2, ClipboardList, CreditCard,
  FileText, LayoutDashboard, LogOut, MapPin, Plus, Search,
  Settings, ShieldBan, Truck, UserCheck, Users, X
} from 'lucide-react';

type WorkspaceMenu =
  | 'dashboard'
  | 'antrean'
  | 'manual'
  | 'verifikasi'
  | 'penugasan'
  | 'manifes'
  | 'blacklist'
  | 'laporan';

export default function AdminOperationalDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeMenu, setActiveMenu] = useState<WorkspaceMenu>('dashboard');

  // Data dari Supabase
  const [bookings, setBookings] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [blacklists, setBlacklists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingDriverScheduleId, setEditingDriverScheduleId] = useState<string | null>(null);
  const [blockingBookingCode, setBlockingBookingCode] = useState<string | null>(null);

  // Filter & Pencarian Tabel Antrean
  const [filterChip, setFilterChip] = useState<'Semua' | 'Menunggu verifikasi' | 'Terkonfirmasi'>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusDropdown, setStatusDropdown] = useState('Semua status');

  // Slide-Over Drawer Verifikasi Pembayaran (Frame 06)
  const [drawerBooking, setDrawerBooking] = useState<any | null>(null);
  const [zoomImage, setZoomImage] = useState(false);

  // State Form Input Pesanan Manual
  const [manualChannel, setManualChannel] = useState('WhatsApp');
  const [manualScheduleId, setManualScheduleId] = useState('');
  const [manualPassengerCount, setManualPassengerCount] = useState(1);
  const [manualSelectedSeats, setManualSelectedSeats] = useState<number[]>([]);
  const [manualOccupiedSeats, setManualOccupiedSeats] = useState<number[]>([]);
  const [manualSeatLoading, setManualSeatLoading] = useState(false);
  const [manualSeatError, setManualSeatError] = useState<string | null>(null);
  const manualSeatRequestId = useRef(0);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualPickup, setManualPickup] = useState('');
  const [manualDropoff, setManualDropoff] = useState('');
  const [manualPaid, setManualPaid] = useState(true);
  const [savingManual, setSavingManual] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem('asri_user');
    if (!raw || JSON.parse(raw).role !== 'admin') {
      router.replace('/login');
      return;
    }
    setUser(JSON.parse(raw));
    fetchAllData();
  }, [router]);

  async function fetchAllData(showLoading = true) {
    if (showLoading) setLoading(true);
    const { data: bkg } = await supabase
      .from('bookings')
      .select('*, schedules(*), trip_history(*)')
      .order('created_at', { ascending: false });
    if (bkg) setBookings(bkg);

    const { data: sch } = await supabase
      .from('schedules')
      .select('*')
      .order('waktu_berangkat', { ascending: true });
    if (sch) setSchedules(sch);

    const { data: drv } = await supabase
      .from('users')
      .select('id, nama, no_hp')
      .eq('role', 'driver');
    if (drv) setDrivers(drv);

    const { data: bl } = await supabase
      .from('blacklists')
      .select('*')
      .order('created_at', { ascending: false });
    if (bl) setBlacklists(bl);

    if (showLoading) setLoading(false);
  }

  useEffect(() => {
    if (activeMenu !== 'penugasan' && activeMenu !== 'manifes') return;
    const refreshTimer = window.setInterval(() => {
      void fetchAllData(false);
    }, 15000);
    return () => window.clearInterval(refreshTimer);
  }, [activeMenu]);

  // Aksi Setujui / Tolak Bukti di Drawer (Frame 06)
  async function handleVerifyPayment(booking: any, approve: boolean) {
    const statusBaru = approve ? 'Terkonfirmasi' : 'Menunggu Pembayaran';
    await supabase
      .from('bookings')
      .update({
        status: statusBaru,
        payment_proof_url: approve ? booking.payment_proof_url : null,
      })
      .eq('id', booking.id);

    alert(
      approve
        ? `Pembayaran ${booking.booking_code} disetujui! Kursi terkunci & E-Tiket terbit.`
        : `Bukti pembayaran ${booking.booking_code} ditolak.`
    );
    setDrawerBooking(null);
    setZoomImage(false);
    fetchAllData();
  }

  // Aksi Ubah Status Cepat dari Tabel
  async function handleUpdateBookingStatus(id: string, statusBaru: string) {
    await supabase.from('bookings').update({ status: statusBaru }).eq('id', id);
    fetchAllData();
  }

  async function handleBlockBookingCustomer(booking: {
    booking_code: string;
    customer_name: string;
    customer_phone: string;
  }) {
    if (blockingBookingCode) return;
    if (!window.confirm(`Blokir ${booking.customer_name} (${booking.customer_phone}) agar tidak dapat membuat pesanan baru?`)) {
      return;
    }

    setBlockingBookingCode(booking.booking_code);
    const result = await blockBookingCustomer(booking.booking_code);
    setBlockingBookingCode(null);

    if (result.error) {
      alert(`Gagal memblokir pelanggan: ${result.error}`);
      return;
    }

    alert(`${booking.customer_name} berhasil dimasukkan ke daftar hitam.`);
    await fetchAllData();
  }

  // Aksi Tugaskan Driver ke Jadwal
  async function handleAssignDriver(scheduleId: string, driverId: string) {
    const result = await assignDriverToSchedule(scheduleId, driverId);
    if (result.error) {
      alert(`Gagal memperbarui driver: ${result.error}`);
      return;
    }

    setEditingDriverScheduleId(null);
    alert('Driver armada berhasil diperbarui.');
    fetchAllData();
  }

  // Aksi Terbitkan Surat Jalan / Manifes Digital
  async function handleToggleSuratJalan(sch: any) {
    const nextState = !sch.surat_jalan_terbit;
    await supabase
      .from('schedules')
      .update({ surat_jalan_terbit: nextState })
      .eq('id', sch.id);
    alert(
      nextState
        ? 'Surat Jalan & Manifes Digital diterbitkan ke aplikasi Driver!'
        : 'Status Surat Jalan dibatalkan.'
    );
    fetchAllData();
  }

  // Aksi Input Pesanan Manual
  async function handleCreateManualOrder(e: React.FormEvent) {
    e.preventDefault();
    const sch = schedules.find((s) => s.id === manualScheduleId);
    if (!sch) return alert('Silakan pilih jadwal keberangkatan terlebih dahulu.');
    if (manualSelectedSeats.length === 0) return alert('Pilih minimal satu kursi pada denah.');

    setSavingManual(true);
    const { data: latestBookings, error: seatCheckError } = await supabase
      .from('bookings')
      .select('seat_numbers')
      .eq('schedule_id', sch.id)
      .is('trip_history_id', null)
      .not('status', 'in', '("Dibatalkan","Kedaluwarsa")');

    if (seatCheckError) {
      setSavingManual(false);
      alert(`Gagal memeriksa ketersediaan kursi: ${seatCheckError.message}`);
      return;
    }

    const latestOccupiedSeats = (latestBookings ?? []).flatMap(
      (booking) => booking.seat_numbers || [],
    );
    const conflictedSeats = manualSelectedSeats.filter((seat) =>
      latestOccupiedSeats.includes(seat),
    );

    if (conflictedSeats.length > 0) {
      setManualOccupiedSeats(latestOccupiedSeats);
      setManualSelectedSeats((seats) =>
        seats.filter((seat) => !conflictedSeats.includes(seat)),
      );
      setSavingManual(false);
      alert(`Kursi ${conflictedSeats.join(', ')} baru saja dipesan. Silakan pilih kursi lain.`);
      return;
    }

    const code = `ASRI-${Math.floor(100000 + Math.random() * 900000)}`;

    const { error } = await supabase.from('bookings').insert({
      booking_code: code,
      schedule_id: sch.id,
      customer_name: manualName,
      customer_phone: manualPhone,
      seat_numbers: manualSelectedSeats,
      pickup_point: manualPickup,
      dropoff_point: manualDropoff,
      channel: manualChannel,
      status: manualPaid ? 'Terkonfirmasi' : 'Menunggu Pembayaran',
      payment_method: manualPaid ? `Manual (${manualChannel})` : null,
      total_price: manualSelectedSeats.length * Number(sch.tarif),
    });

    setSavingManual(false);
    if (error) {
      alert('Gagal menyimpan pesanan: ' + error.message);
    } else {
      alert(`Pesanan manual ${code} berhasil masuk ke antrean operasional!`);
      setManualName('');
      setManualPhone('');
      setManualPickup('');
      setManualDropoff('');
      setManualSelectedSeats([]);
      setManualPassengerCount(1);
      setManualScheduleId('');
      setActiveMenu('dashboard');
      fetchAllData();
    }
  }

  async function handleManualScheduleChange(scheduleId: string) {
    const requestId = ++manualSeatRequestId.current;
    setManualScheduleId(scheduleId);
    setManualSelectedSeats([]);
    setManualOccupiedSeats([]);
    setManualPassengerCount(1);
    setManualSeatError(null);
    setManualSeatLoading(Boolean(scheduleId));
    if (!scheduleId) return;

    const { data, error } = await supabase
      .from('bookings')
      .select('seat_numbers')
      .eq('schedule_id', scheduleId)
      .is('trip_history_id', null)
      .not('status', 'in', '("Dibatalkan","Kedaluwarsa")');

    if (requestId !== manualSeatRequestId.current) return;
    if (error) {
      setManualSeatError(`Gagal memuat kursi terisi: ${error.message}`);
      setManualSeatLoading(false);
      return;
    }

    setManualOccupiedSeats((data ?? []).flatMap((booking) => booking.seat_numbers || []));
    setManualSeatLoading(false);
  }

  const logout = async () => {
    await clearAdminSession();
    localStorage.removeItem('asri_user');
    router.push('/login');
  };

  if (!user) return null;

  // Hitungan Metrik KPI (Sesuai Frame 05)
  const totalAntrean = bookings.length;
  const perluVerifikasiCount = bookings.filter(
    (b) => b.status === 'Menunggu Verifikasi Admin'
  ).length;
  const terkonfirmasiCount = bookings.filter((b) =>
    ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(b.status)
  ).length;

  const totalKapasitasSemua = schedules.reduce((acc, s) => acc + Number(s.kuota || 0), 0);
  const totalKursiTerisi = bookings
    .filter((b) => !['Dibatalkan', 'Kedaluwarsa'].includes(b.status))
    .reduce((acc, b) => acc + (b.seat_numbers?.length || 0), 0);
  const sisaKursiArmada = Math.max(0, totalKapasitasSemua - totalKursiTerisi);

  // Filter Data Tabel Antrean
  const filteredBookings = bookings.filter((b) => {
    if (activeMenu === 'verifikasi' && b.status !== 'Menunggu Verifikasi Admin') return false;

    if (filterChip === 'Menunggu verifikasi' && b.status !== 'Menunggu Verifikasi Admin')
      return false;
    if (filterChip === 'Terkonfirmasi' && b.status !== 'Terkonfirmasi') return false;
    if (statusDropdown !== 'Semua status' && b.status !== statusDropdown) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = b.customer_name?.toLowerCase().includes(q);
      const matchCode = b.booking_code?.toLowerCase().includes(q);
      const matchPhone = b.customer_phone?.toLowerCase().includes(q);
      return matchName || matchCode || matchPhone;
    }
    return true;
  });

  const manualSchedule = schedules.find((schedule) => schedule.id === manualScheduleId);
  const manualMaxPassengers = manualSchedule
    ? Math.min(5, Number(manualSchedule.kuota))
    : 5;

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#182032] font-sans">
      {/* 1. LEFT SIDEBAR WORKSPACE (Sesuai Frame 05) */}
      <aside className="w-64 bg-white border-r border-slate-200/80 hidden lg:flex flex-col justify-between shrink-0">
        <div>
          {/* Brand Logo */}
          <div className="px-6 py-5 border-b border-slate-100">
            <span className="block text-[#CE322B] font-extrabold text-xl tracking-tight leading-none">
              asri travel
            </span>
            <span className="block text-[9px] font-bold tracking-[0.18em] text-slate-400 uppercase mt-1">
              OPERASIONAL PALEMBANG
            </span>
          </div>

          {/* Workspace Menu */}
          <div className="px-4 py-5 space-y-1">
            <p className="px-3 text-[10px] font-bold tracking-[0.15em] uppercase text-slate-400 mb-2">
              WORKSPACE
            </p>

            <button
              onClick={() => setActiveMenu('dashboard')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'dashboard'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutDashboard className="w-4 h-4" /> Dashboard
              </span>
            </button>

            <button
              onClick={() => setActiveMenu('antrean')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'antrean'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="w-4 h-4" /> Antrean Pesanan
              </span>
              <span className="bg-slate-100 text-slate-600 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                {totalAntrean}
              </span>
            </button>

            <button
              onClick={() => setActiveMenu('manual')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'manual'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Plus className="w-4 h-4" /> Input Manual
            </button>

            <button
              onClick={() => setActiveMenu('verifikasi')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'verifikasi'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CreditCard className="w-4 h-4" /> Verifikasi Pembayaran
              </span>
              {perluVerifikasiCount > 0 && (
                <span className="bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  {perluVerifikasiCount}
                </span>
              )}
            </button>

            {/* Link langsung ke Halaman Kelola Armada & Jadwal (UC10) */}
            <Link
              href="/admin/jadwal-armada"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              <Bus className="w-4 h-4" /> Jadwal & Armada
            </Link>

            <Link
              href="/admin/arsip-perjalanan"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              <Archive className="w-4 h-4" /> Arsip Perjalanan
            </Link>

            <button
              onClick={() => setActiveMenu('penugasan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'penugasan'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-4 h-4" /> Penugasan Driver
            </button>

            <button
              onClick={() => setActiveMenu('manifes')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'manifes'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-4 h-4" /> Manifes Digital
            </button>

            <button
              onClick={() => setActiveMenu('blacklist')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'blacklist'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ShieldBan className="w-4 h-4" /> Daftar Hitam
            </button>

            <button
              onClick={() => setActiveMenu('laporan')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                activeMenu === 'laporan'
                  ? 'bg-red-50 text-[#CE322B]'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BarChart3 className="w-4 h-4" /> Laporan
            </button>
          </div>
        </div>

        {/* Bottom Status Box & Logout */}
        <div className="p-4 space-y-3 border-t border-slate-100">
          <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#182032]">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Sistem online
            </div>
            <p className="text-[11px] text-slate-500">Shift pagi • 07.00–15.00</p>
            <p className="text-[10px] text-slate-400">Semua data tersinkron</p>
          </div>

          <div className="flex items-center justify-between px-2 text-xs text-slate-500">
            <Link href="/admin/jadwal-armada" className="hover:text-[#182032]">
              Pengaturan
            </Link>
            <span>•</span>
            <button onClick={logout} className="text-[#CE322B] font-bold hover:underline">
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MAIN WORKSPACE AREA */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200/80 px-6 h-16 flex items-center justify-between">
          <div className="text-xs text-slate-400 font-medium">
            Workspace / <span className="text-[#182032] font-bold capitalize">{activeMenu}</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold px-3 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Operasional aktif
            </span>
            <div className="text-right">
              <p className="text-xs font-bold text-[#182032]">{user.nama}</p>
              <p className="text-[11px] text-slate-400">Cabang Palembang</p>
            </div>
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* Header Judul + Tombol Input Manual */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#182032] tracking-tight">
                {activeMenu === 'dashboard' && 'Dashboard operasional'}
                {activeMenu === 'antrean' && 'Antrean pesanan terpusat'}
                {activeMenu === 'verifikasi' && 'Verifikasi bukti pembayaran'}
                {activeMenu === 'manual' && 'Input pesanan manual'}
                {activeMenu === 'penugasan' && 'Penugasan driver armada'}
                {activeMenu === 'manifes' && 'Manifes digital & surat jalan'}
                {activeMenu === 'blacklist' && 'Daftar hitam nomor fiktif'}
                {activeMenu === 'laporan' && 'Ringkasan laporan operasional'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pantau pesanan, kursi, dan keberangkatan hari ini.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/admin/jadwal-armada"
                className="bg-white border border-slate-200 hover:bg-slate-50 text-[#182032] text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5"
              >
                <Bus className="w-3.5 h-3.5 text-[#CE322B]" /> + Tambah Armada / Jadwal
              </Link>
              <button
                onClick={() => setActiveMenu('manual')}
                className="bg-[#CE322B] hover:bg-[#B52822] text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" /> Input manual
              </button>
            </div>
          </div>

          {/* 4 KARTU METRIK KPI (Tampil di Dashboard) */}
          {(activeMenu === 'dashboard' || activeMenu === 'antrean' || activeMenu === 'verifikasi') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Total Antrean Hari Ini</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-extrabold text-[#182032]">{totalAntrean}</span>
                    <span className="bg-slate-100 text-slate-600 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                      Semua kanal pemesanan
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Web, WhatsApp, Telepon & Loket</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Perlu Verifikasi Bukti Bayar</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-extrabold text-[#182032]">
                      {perluVerifikasiCount}
                    </span>
                    <span className="bg-amber-50 text-amber-700 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                      Perlu ditinjau
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Menunggu pengecekan mutasi</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Terkonfirmasi</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-extrabold text-[#182032]">
                      {terkonfirmasiCount}
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                      Siap masuk manifes
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">E-tiket telah diterbitkan</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Sisa Kursi Armada</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-extrabold text-[#182032]">{sisaKursiArmada}</span>
                    <span className="bg-red-50 text-[#CE322B] text-[11px] font-bold px-2.5 py-1 rounded-lg">
                      {schedules.length} jadwal keberangkatan
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Kapasitas tersedia hari ini</p>
                </div>
              </div>

              {/* TABEL KELOLA ANTREAN PESANAN (Sesuai Frame 05) */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-extrabold text-[#182032]">
                        Kelola Antrean Pesanan
                      </h2>
                      <p className="text-xs text-slate-400">
                        {totalAntrean} pesanan tercatat • Semua kanal pemesanan
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama atau kode booking..."
                          className="border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs w-56 focus:outline-none focus:border-[#CE322B]"
                        />
                      </div>

                      <select
                        value={statusDropdown}
                        onChange={(e) => setStatusDropdown(e.target.value)}
                        className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
                      >
                        <option>Semua status</option>
                        <option>Menunggu Pembayaran</option>
                        <option>Menunggu Verifikasi Admin</option>
                        <option>Terkonfirmasi</option>
                        <option>Dibatalkan</option>
                      </select>
                    </div>
                  </div>

                  {/* Chip Tab Status */}
                  <div className="flex flex-wrap gap-2">
                    {(['Semua', 'Menunggu verifikasi', 'Terkonfirmasi'] as const).map((tabName) => (
                      <button
                        key={tabName}
                        onClick={() => setFilterChip(tabName)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                          filterChip === tabName
                            ? 'bg-red-50 text-[#CE322B]'
                            : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {tabName}{' '}
                        {tabName === 'Semua' && `(${totalAntrean})`}
                        {tabName === 'Menunggu verifikasi' && `(${perluVerifikasiCount})`}
                        {tabName === 'Terkonfirmasi' && `(${terkonfirmasiCount})`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tabel */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                      <tr>
                        <th className="py-3.5 px-5">KODE BOOKING</th>
                        <th className="py-3.5 px-4">NAMA PENUMPANG & NO. WA</th>
                        <th className="py-3.5 px-4">RUTE</th>
                        <th className="py-3.5 px-4">TITIK JEMPUT</th>
                        <th className="py-3.5 px-4">KANAL</th>
                        <th className="py-3.5 px-4">STATUS PESANAN</th>
                        <th className="py-3.5 px-5 text-right">TINDAKAN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-slate-400">
                            Memuat antrean pesanan...
                          </td>
                        </tr>
                      ) : filteredBookings.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-slate-400">
                            Tidak ada pesanan yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        filteredBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50/60 transition">
                            <td className="py-4 px-5">
                              <span className="block text-[11px] text-slate-400">
                                {b.booking_code}
                              </span>
                              <span className="font-extrabold text-sm text-[#182032]">
                                Kursi {b.seat_numbers?.join(', ')}
                              </span>
                            </td>

                            <td className="py-4 px-4">
                              <span className="font-bold text-[#182032] block">
                                {b.customer_name}
                              </span>
                              <span className="text-slate-500 block">{b.customer_phone}</span>
                              <span className="text-[10px] font-bold text-emerald-600">
                                ✓ OTP terverifikasi
                              </span>
                            </td>

                            <td className="py-4 px-4">
                              <span className="font-bold text-[#182032] block">
                                {b.trip_history?.asal || b.schedules?.asal || 'Palembang'}
                              </span>
                              <span className="text-slate-500">
                                → {b.trip_history?.tujuan || b.schedules?.tujuan || '-'}
                              </span>
                            </td>

                            <td className="py-4 px-4 max-w-[200px]">
                              <span className="block text-slate-700 truncate">{b.pickup_point}</span>
                              {b.pickup_coords && (
                                <a
                                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                    b.pickup_coords
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-bold text-[#CE322B] inline-flex items-center gap-0.5 mt-0.5 hover:underline"
                                >
                                  • Lihat pin <ArrowUpRight className="w-3 h-3" />
                                </a>
                              )}
                            </td>

                            <td className="py-4 px-4">
                              <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2.5 py-1 rounded-md">
                                {b.channel}
                              </span>
                            </td>

                            <td className="py-4 px-4">
                              <span
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-full inline-block ${
                                  b.status === 'Terkonfirmasi'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : b.status === 'Menunggu Verifikasi Admin'
                                    ? 'bg-amber-50 text-amber-700'
                                    : b.status === 'Dibatalkan'
                                    ? 'bg-red-50 text-[#CE322B]'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {b.status}
                              </span>
                            </td>

                            <td className="py-4 px-5 text-right space-y-1.5">
                              {b.status === 'Menunggu Verifikasi Admin' ? (
                                <button
                                  onClick={() => setDrawerBooking(b)}
                                  className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-sm"
                                >
                                  Cek Bukti Bayar
                                </button>
                              ) : b.payment_proof_url ? (
                                <button
                                  onClick={() => setDrawerBooking(b)}
                                  className="w-full border border-slate-200 hover:bg-slate-50 text-[#182032] text-[11px] font-bold px-3 py-1.5 rounded-lg"
                                >
                                  Lihat Bukti Bayar
                                </button>
                              ) : (
                                <button
                                  onClick={() => setActiveMenu('penugasan')}
                                  className="w-full border border-slate-200 hover:bg-slate-50 text-[#182032] text-[11px] font-bold px-3 py-1.5 rounded-lg"
                                >
                                  Tugaskan Driver
                                </button>
                              )}

                              {blacklists.some(
                                (blacklist) =>
                                  blacklist.phone === b.customer_phone && blacklist.is_active,
                              ) ? (
                                <span className="block w-full text-center border border-red-100 bg-red-50 text-[#CE322B] text-[11px] font-bold px-3 py-1.5 rounded-lg">
                                  Pelanggan Diblokir
                                </span>
                              ) : (
                                <button
                                  onClick={() => handleBlockBookingCustomer(b)}
                                  disabled={blockingBookingCode !== null}
                                  className="w-full border border-red-200 hover:bg-red-50 text-[#CE322B] text-[11px] font-bold px-3 py-1.5 rounded-lg disabled:opacity-50"
                                >
                                  {blockingBookingCode === b.booking_code ? 'Memblokir...' : 'Blokir Pelanggan'}
                                </button>
                              )}

                              <div className="flex items-center justify-end gap-1.5">
                                {b.status !== 'Selesai' && b.status !== 'Dibatalkan' && (
                                  <button
                                    onClick={() => handleUpdateBookingStatus(b.id, 'Selesai')}
                                    className="border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 text-[10px] font-bold px-2.5 py-1 rounded-md"
                                  >
                                    Selesaikan
                                  </button>
                                )}
                                {b.status !== 'Dibatalkan' && (
                                  <button
                                    onClick={() => handleUpdateBookingStatus(b.id, 'Dibatalkan')}
                                    className="border border-slate-200 hover:bg-red-50 hover:text-[#CE322B] text-slate-600 text-[10px] font-bold px-2.5 py-1 rounded-md"
                                  >
                                    Batal
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2 KARTU BAWAH: Keberangkatan Hari Ini & Tindakan Prioritas (Sesuai Frame 05) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#182032]">
                      Keberangkatan hari ini
                    </h3>
                    <Link
                      href="/admin/jadwal-armada"
                      className="text-xs font-bold text-[#CE322B] hover:underline"
                    >
                      Lihat semua ↗
                    </Link>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {schedules.map((sch) => {
                      const jam = new Date(sch.waktu_berangkat)
                        .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                        .replace(':', '.');
                      const terisi = bookings
                        .filter(
                          (b) =>
                            b.schedule_id === sch.id &&
                            !['Dibatalkan', 'Kedaluwarsa'].includes(b.status)
                        )
                        .reduce((acc, b) => acc + (b.seat_numbers?.length || 0), 0);

                      return (
                        <div key={sch.id} className="py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-4">
                            <span className="text-sm font-extrabold text-[#182032]">{jam}</span>
                            <div>
                              <p className="text-xs font-bold text-[#182032]">{sch.armada}</p>
                              <p className="text-[11px] text-slate-400">
                                {sch.asal} → {sch.tujuan} • {sch.plat_nomor}
                              </p>
                            </div>
                          </div>

                          <span className="text-xs text-slate-500 font-medium">
                            {terisi} / {sch.kuota} kursi terisi
                          </span>

                          <span
                            className={`text-[11px] font-bold px-3 py-1 rounded-lg ${
                              sch.surat_jalan_terbit
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {sch.surat_jalan_terbit ? 'Siap berangkat' : 'Terjadwal'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Kartu Tindakan Prioritas */}
                <div className="lg:col-span-5 bg-[#FFF5F5] border border-red-100 rounded-2xl p-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-sm font-extrabold text-[#182032]">Tindakan prioritas</h3>
                    <p className="text-sm font-bold text-[#CE322B]">
                      {perluVerifikasiCount} bukti bayar menunggu verifikasi
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Tinjau bukti transfer untuk mengunci kursi dan mengirim konfirmasi e-tiket ke pelanggan.
                    </p>
                  </div>

                  <div>
                    <button
                      onClick={() => setActiveMenu('verifikasi')}
                      className="text-xs font-extrabold text-[#CE322B] inline-flex items-center gap-1 hover:underline"
                    >
                      Buka verifikasi pembayaran <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* VIEW: INPUT PESANAN MANUAL */}
          {activeMenu === 'manual' && (
            <form
              onSubmit={handleCreateManualOrder}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 max-w-2xl shadow-sm space-y-4"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Kanal Pemesanan</label>
                  <select
                    value={manualChannel}
                    onChange={(e) => setManualChannel(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-white"
                  >
                    <option>WhatsApp</option>
                    <option>Telepon</option>
                    <option>Loket</option>
                    <option>DM Instagram</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Jumlah Penumpang</label>
                  <select
                    value={manualPassengerCount}
                    disabled={!manualSchedule}
                    onChange={(event) => {
                      const count = Number(event.target.value);
                      setManualPassengerCount(count);
                      setManualSelectedSeats((seats) => seats.slice(0, count));
                    }}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs disabled:bg-slate-100"
                  >
                    {Array.from({ length: Math.max(0, manualMaxPassengers) }, (_, index) => index + 1).map((count) => (
                      <option key={count} value={count}>{count} orang</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Jadwal Keberangkatan</label>
                <select
                  required
                  value={manualScheduleId}
                  onChange={(event) => void handleManualScheduleChange(event.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs bg-white"
                >
                  <option value="">-- Pilih Jadwal & Armada --</option>
                  {schedules
                    .filter((schedule) =>
                      !schedule.is_archived &&
                      !['Dalam Perjalanan', 'Selesai', 'Menunggu Penjadwalan'].includes(schedule.status),
                    )
                    .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.asal} → {s.tujuan} | {new Date(s.waktu_berangkat).toLocaleString('id-ID')} | {s.armada} ({s.plat_nomor})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                {manualSeatLoading ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    Memuat ketersediaan kursi...
                  </p>
                ) : manualSeatError ? (
                  <p role="alert" className="rounded-xl bg-red-50 p-4 text-xs text-red-700">
                    {manualSeatError}
                  </p>
                ) : manualSchedule ? (
                  <>
                    <SeatPicker
                      capacity={Number(manualSchedule.kuota)}
                      selectedSeats={manualSelectedSeats}
                      onSelectedSeatsChange={setManualSelectedSeats}
                      occupiedSeats={manualOccupiedSeats}
                      maxSeats={manualPassengerCount}
                    />
                    <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 text-xs font-bold">
                      <span>
                        Dipilih: {manualSelectedSeats.length} kursi
                        {manualSelectedSeats.length > 0
                          ? ` (#${manualSelectedSeats.join(', #')})`
                          : ''}
                      </span>
                      <span className="text-[#CE322B]">
                        Rp {(manualSelectedSeats.length * Number(manualSchedule.tarif)).toLocaleString('id-ID')}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                    Pilih jadwal keberangkatan untuk melihat denah dan kursi yang tersedia.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Nama Penumpang</label>
                  <input
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Nomor WhatsApp</label>
                  <input
                    required
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Alamat Titik Jemput</label>
                <input
                  required
                  value={manualPickup}
                  onChange={(e) => setManualPickup(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Alamat Tujuan Antar</label>
                <input
                  required
                  value={manualDropoff}
                  onChange={(e) => setManualDropoff(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={manualPaid}
                  onChange={(e) => setManualPaid(e.target.checked)}
                />
                Tandai pembayaran sudah lunas / terkonfirmasi
              </label>

              <button
                type="submit"
                disabled={savingManual || manualSeatLoading || manualSelectedSeats.length === 0}
                className="w-full bg-[#CE322B] hover:bg-[#B52822] disabled:bg-slate-300 text-white font-bold py-3 rounded-xl text-xs"
              >
                {savingManual ? 'Menyimpan...' : 'Simpan ke Antrean Terpusat'}
              </button>
            </form>
          )}

          {/* VIEW: PENUGASAN DRIVER & MANIFES DIGITAL */}
          {(activeMenu === 'penugasan' || activeMenu === 'manifes') && (
            <div className="space-y-4">
              {schedules.filter((schedule) => !schedule.is_archived && schedule.status !== 'Selesai').length === 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                  Tidak ada jadwal aktif. Buat jadwal baru untuk armada yang tersedia, lalu tugaskan driver.
                </div>
              )}
              {schedules.filter((schedule) => !schedule.is_archived && schedule.status !== 'Selesai').map((sch) => {
                const penumpang = bookings.filter(
                  (b) =>
                    b.schedule_id === sch.id &&
                    !b.trip_history_id &&
                    b.status !== 'Dibatalkan'
                );
                const assignedDriver = drivers.find(
                  (driver) => String(driver.id) === String(sch.driver_id)
                );
                const isEditingDriver =
                  !sch.driver_id || editingDriverScheduleId === sch.id;
                return (
                  <div
                    key={sch.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-base font-extrabold text-[#182032]">
                          {sch.asal} → {sch.tujuan} • {sch.armada} ({sch.plat_nomor})
                        </h3>
                        {sch.status === 'Menunggu Penjadwalan' && (
                          <p className="mt-1 text-xs font-semibold text-amber-700">
                            Perjalanan sebelumnya sudah diarsipkan.{' '}
                            <Link href="/admin/arsip-perjalanan" className="underline">
                              Atur waktu baru dan tugaskan driver pengganti dari arsip
                            </Link>
                            {' '}tanpa mengisi ulang detail jadwal.
                          </p>
                        )}
                        <p className="text-xs text-slate-500 mt-0.5">
                          Penumpang aktif: <strong>{penumpang.length}</strong> • Surat Jalan:{' '}
                          <strong
                            className={
                              sch.surat_jalan_terbit ? 'text-emerald-600' : 'text-amber-600'
                            }
                          >
                            {sch.surat_jalan_terbit
                              ? 'TERBIT (Potongan Batal 15% Aktif)'
                              : 'Belum Terbit'}
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {isEditingDriver ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={sch.driver_id || ''}
                              onChange={(e) => handleAssignDriver(sch.id, e.target.value)}
                              className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold bg-slate-50"
                            >
                              <option value="" disabled>-- Pilih Driver Bertugas --</option>
                              {drivers.map((driver) => (
                                <option key={driver.id} value={driver.id}>
                                  {driver.nama} ({driver.no_hp})
                                </option>
                              ))}
                            </select>
                            {sch.driver_id && (
                              <button
                                type="button"
                                onClick={() => setEditingDriverScheduleId(null)}
                                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-3 border border-slate-200 rounded-xl bg-slate-50 px-3 py-2">
                            <span className="text-xs font-bold text-[#182032]">
                              {assignedDriver?.nama ?? 'Driver tidak ditemukan'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingDriverScheduleId(sch.id)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#CE322B] hover:bg-red-50"
                            >
                              Ganti Driver
                            </button>
                          </div>
                        )}

                        {sch.status !== 'Menunggu Penjadwalan' && (
                          <button
                            onClick={() => handleToggleSuratJalan(sch)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold ${
                              sch.surat_jalan_terbit
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {sch.surat_jalan_terbit
                              ? 'Batalkan Surat Jalan'
                              : 'Terbitkan Surat Jalan'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                      {penumpang.map((p) => (
                        <div
                          key={p.id}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex justify-between items-center"
                        >
                          <div>
                            <p className="font-bold">
                              Kursi {p.seat_numbers?.join(', ')} — {p.customer_name}
                            </p>
                            <p className="text-slate-500 text-[11px]">{p.pickup_point}</p>
                          </div>
                          <span className="font-bold text-[#CE322B]">{p.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW: DAFTAR HITAM */}
          {activeMenu === 'blacklist' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 max-w-2xl space-y-4">
              <h2 className="text-base font-extrabold">Daftar Hitam Nomor Pelanggan Fiktif</h2>
              {blacklists.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada nomor dalam daftar hitam.</p>
              ) : (
                blacklists.map((bl) => (
                  <div
                    key={bl.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-red-50/60 border border-red-100 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#182032]">{bl.phone}</p>
                      <p className="text-slate-500">{bl.reason}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await supabase.from('blacklists').delete().eq('id', bl.id);
                        fetchAllData();
                      }}
                      className="text-[#CE322B] font-bold hover:underline"
                    >
                      Hapus Blokir
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* VIEW: LAPORAN RINGKAS */}
          {activeMenu === 'laporan' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
              <h2 className="text-base font-extrabold">Rekapitulasi Pendapatan Harian</h2>
              <p className="text-xs text-slate-500">
                Total Transaksi Terkonfirmasi: <strong>{terkonfirmasiCount}</strong> • Total Nilai:{' '}
                <strong className="text-emerald-700">
                  Rp{' '}
                  {bookings
                    .filter((b) =>
                      ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(
                        b.status
                      )
                    )
                    .reduce((acc, b) => acc + Number(b.total_price), 0)
                    .toLocaleString('id-ID')}
                </strong>
              </p>
            </div>
          )}
        </main>
      </div>

      {/* 3. DRAWER SLIDE-OVER KANAN: "Periksa bukti transfer" (Sesuai Frame 06) */}
      {drawerBooking && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-50 flex justify-end"
          onClick={() => setDrawerBooking(null)}
        >
          <div
            className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Drawer */}
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="block text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#CE322B]">
                    VERIFIKASI PEMBAYARAN
                  </span>
                  <h2 className="text-xl font-extrabold text-[#182032] mt-0.5">
                    Periksa bukti transfer
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {drawerBooking.booking_code} • {drawerBooking.customer_name}
                  </p>
                </div>
                <button
                  onClick={() => setDrawerBooking(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#182032]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Kotak Total Tagihan */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <span className="block text-[11px] text-slate-400 font-semibold">
                    Total tagihan
                  </span>
                  <span className="text-xl font-extrabold text-[#182032]">
                    Rp {Number(drawerBooking.total_price).toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="block text-xs font-bold text-amber-600">
                    {drawerBooking.status === 'Terkonfirmasi'
                      ? 'Sudah terverifikasi'
                      : 'Menunggu verifikasi'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {drawerBooking.payment_method || 'Transfer Bank'} •{' '}
                    {drawerBooking.seat_numbers?.length || 1} penumpang
                  </span>
                </div>
              </div>

              {/* Pratinjau Bukti Pembayaran Pelanggan */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#182032]">Bukti pembayaran pelanggan</span>
                  <span className="text-[11px] text-slate-400">Struk transfer</span>
                </div>

                <div className="bg-[#EEF2F6] border border-slate-200/80 rounded-2xl p-4 flex items-center justify-center min-h-[260px]">
                  {drawerBooking.payment_proof_url ? (
                    <img
                      src={drawerBooking.payment_proof_url}
                      alt="Bukti Transfer Pelanggan"
                      className={`rounded-xl shadow-sm object-contain transition-all ${
                        zoomImage ? 'max-h-[500px] w-full' : 'max-h-60'
                      }`}
                    />
                  ) : (
                    <div className="text-center text-xs text-slate-400">
                      Belum ada file foto yang diunggah pelanggan.
                    </div>
                  )}
                </div>

                {drawerBooking.payment_proof_url && (
                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() => setZoomImage(!zoomImage)}
                      className="text-xs font-bold text-[#CE322B] hover:underline"
                    >
                      ↗ {zoomImage ? 'Perkecil bukti' : 'Perbesar bukti'}
                    </button>
                  </div>
                )}
              </div>

              {/* Checklist Sebelum Menyetujui */}
              <div className="bg-slate-50 rounded-2xl p-4 space-y-2 text-xs">
                <p className="font-bold text-[#182032]">Sebelum menyetujui</p>
                <p className="text-slate-600 flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Nominal sesuai tagihan: Rp{' '}
                  {Number(drawerBooking.total_price).toLocaleString('id-ID')}
                </p>
                <p className="text-slate-600 flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Cocokkan penerima ASRI TRAVEL dan mutasi rekening
                </p>
              </div>
            </div>

            {/* Footer Action Buttons (Sesuai Frame 06) */}
            <div className="p-6 border-t border-slate-100 space-y-3 bg-white">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Persetujuan akan mengunci kursi dan mengirim e-tiket ke WhatsApp pelanggan yang telah terverifikasi.
              </p>

              <button
                onClick={() => handleVerifyPayment(drawerBooking, true)}
                className="w-full bg-[#198754] hover:bg-[#157347] text-white font-bold py-3.5 rounded-xl text-xs sm:text-sm shadow-sm transition"
              >
                Setujui & Terbitkan E-Tiket
              </button>

              <button
                onClick={() => handleVerifyPayment(drawerBooking, false)}
                className="w-full bg-white hover:bg-red-50 text-[#CE322B] border border-red-200 font-bold py-3 rounded-xl text-xs sm:text-sm transition"
              >
                Tolak Bukti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}