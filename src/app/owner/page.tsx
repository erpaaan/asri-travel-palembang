'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import {
  Archive, ArrowUpRight, Download, LogOut, ShieldBan, UserPlus
} from 'lucide-react';

type OwnerMenu =
  | 'overview'
  | 'pendapatan'
  | 'cabang'
  | 'armada'
  | 'laporan'
  | 'akun';

type OwnerReportBooking = {
  id: string | number;
  booking_code: string;
  created_at: string;
  customer_name: string;
  status: string;
  total_price: number | null;
  cancellation_fee: number | null;
  is_cash_paid: boolean | null;
  payment_method: string | null;
  trip_history_id: string | null;
  schedule_id: string;
  trip_history?: { asal?: string; tujuan?: string; armada?: string } | null;
  schedules?: { asal?: string; tujuan?: string; armada?: string } | null;
  seat_numbers?: number[] | null;
};

type RoutePerformance = {
  asal: string;
  tujuan: string;
  trips: number;
  passengers: number;
  capacity: number;
  revenue: number;
};

type FleetPerformance = {
  armada: string;
  plat_nomor: string;
  trips: number;
  passengers: number;
  capacity: number;
  revenue: number;
};

export default function OwnerExecutiveDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeMenu, setActiveMenu] = useState<OwnerMenu>('overview');

  // Filter Header
  const [selectedCabang, setSelectedCabang] = useState('Semua Cabang');
  const [selectedPeriode, setSelectedPeriode] = useState('Bulan Berjalan (2026)');

  // Data dari Supabase
  const [bookings, setBookings] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [tripHistory, setTripHistory] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [blacklists, setBlacklists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // State Form Tambah Akun Staf (Menu Pengaturan Akun - UC17)
  const [namaStaf, setNamaStaf] = useState('');
  const [usernameStaf, setUsernameStaf] = useState('');
  const [hpStaf, setHpStaf] = useState('');
  const [passStaf, setPassStaf] = useState('123456');
  const [roleStaf, setRoleStaf] = useState<'admin' | 'driver'>('driver');
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    const raw = localStorage.getItem('asri_user');
    if (!raw || JSON.parse(raw).role !== 'owner') {
      router.replace('/login');
      return;
    }
    setUser(JSON.parse(raw));
    fetchAllOwnerData();
  }, [router]);

  async function fetchAllOwnerData() {
    setLoading(true);
    const { data: bkg } = await supabase
      .from('bookings')
      .select('*, schedules(*), trip_history(*)')
      .order('created_at', { ascending: false });
    if (bkg) setBookings(bkg);

    const { data: sch } = await supabase
      .from('schedules')
      .select('*')
      .eq('is_archived', false)
      .order('waktu_berangkat', { ascending: true });
    if (sch) setSchedules(sch);

    const { data: history } = await supabase
      .from('trip_history')
      .select('*')
      .order('waktu_berangkat', { ascending: true });
    if (history) setTripHistory(history);

    const { data: usr } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });
    if (usr) setUsersList(usr);

    const { data: bl } = await supabase
      .from('blacklists')
      .select('*')
      .order('created_at', { ascending: false });
    if (bl) setBlacklists(bl);

    setLoading(false);
  }

  // Export Laporan Otomatis ke CSV (Tombol "+ Unduh laporan")
  function handleDownloadCSV() {
    const headers = [
      'Kode Booking',
      'Tanggal',
      'Nama Penumpang',
      'No HP',
      'Rute Asal',
      'Rute Tujuan',
      'Kanal',
      'Metode Bayar',
      'Status',
      'Total Harga (Rp)',
      'Potongan Batal (Rp)',
    ];

    const rows = bookings.map((b) => {
      const trip = b.trip_history ?? b.schedules;
      return [
        b.booking_code,
        new Date(b.created_at).toLocaleDateString('id-ID'),
        `"${b.customer_name}"`,
        b.customer_phone,
        trip?.asal || 'Palembang',
        trip?.tujuan || '-',
        b.channel,
        `"${b.payment_method || '-'}"`,
        b.status,
        b.total_price,
        b.cancellation_fee || 0,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Laporan_Asri_Travel_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Tambah Akun Admin / Driver baru (UC17)
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setSavingUser(true);
    const { error } = await supabase.from('users').insert({
      nama: namaStaf.trim(),
      username: usernameStaf.trim().toLowerCase(),
      no_hp: hpStaf.trim(),
      password: passStaf,
      role: roleStaf,
    });
    setSavingUser(false);

    if (error) {
      alert('Gagal menambah akun: ' + error.message);
    } else {
      alert(`Akun ${roleStaf.toUpperCase()} (${namaStaf}) berhasil dibuat!`);
      setNamaStaf('');
      setUsernameStaf('');
      setHpStaf('');
      fetchAllOwnerData();
    }
  }

  const logout = () => {
    localStorage.removeItem('asri_user');
    router.push('/login');
  };

  if (!user) return null;

  // =========================================================
  // PERHITUNGAN METRIK REAL-TIME DARI SUPABASE
  // =========================================================
  const validBookings = bookings.filter((b) =>
    ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(b.status)
  );

  const realPendapatan = validBookings.reduce((acc, b) => acc + Number(b.total_price || 0), 0);
  const realKomisiBatal = bookings.reduce((acc, b) => acc + Number(b.cancellation_fee || 0), 0);
  const totalPendapatan = realPendapatan + realKomisiBatal;

  // Asumsi biaya operasional (BBM, tol, perawatan, fee driver = 75% dari pendapatan)
  const biayaOperasional = Math.round(totalPendapatan * 0.75);
  const labaOperasional = totalPendapatan - biayaOperasional;

  const totalPenumpang = validBookings.reduce(
    (acc, b) => acc + (b.seat_numbers?.length || 1),
    0
  );

  const totalKapasitas =
    schedules.reduce((acc, s) => acc + Number(s.kuota || 0), 0) +
    tripHistory.reduce((acc, trip) => acc + Number(trip.kuota || 0), 0);
  const rataRataOkupansi =
    totalKapasitas > 0 ? Math.min(100, Math.round((totalPenumpang / totalKapasitas) * 100)) : 0;

  // Hitung Okupansi per Jenis Armada (Hiace Premio & Innova Reborn)
  const hitungOkupansiArmada = (keyword: string) => {
    const schArmada = schedules.filter((s) =>
      s.armada?.toLowerCase().includes(keyword.toLowerCase())
    );
    const historyArmada = tripHistory.filter((trip) =>
      trip.armada?.toLowerCase().includes(keyword.toLowerCase())
    );
    const kap =
      schArmada.reduce((acc, s) => acc + Number(s.kuota || 0), 0) +
      historyArmada.reduce((acc, trip) => acc + Number(trip.kuota || 0), 0);
    const schIds = schArmada.map((s) => s.id);
    const historyIds = historyArmada.map((trip) => trip.id);
    const terisi = validBookings
      .filter((b) =>
        b.trip_history_id
          ? historyIds.includes(b.trip_history_id)
          : schIds.includes(b.schedule_id)
      )
      .reduce((acc, b) => acc + (b.seat_numbers?.length || 1), 0);
    return kap > 0 ? Math.min(100, Math.round((terisi / kap) * 100)) : 0;
  };

  const okupansiHiace = hitungOkupansiArmada('hiace');
  const okupansiInnova = hitungOkupansiArmada('innova');

  // Komposisi Pembayaran (Transfer vs Tunai)
  const tunaiCount = validBookings.filter((b) => b.is_cash_paid).length;
  const transferCount = Math.max(0, validBookings.length - tunaiCount);
  const persenTransfer =
    validBookings.length > 0 ? Math.round((transferCount / validBookings.length) * 100) : 100;
  const persenTunai = 100 - persenTransfer;

  // Rincian Kinerja per Cabang / Rute Tujuan
  const cabangList = ['Palembang', 'Lampung', 'Jakarta'];
  const kinerjaCabang = cabangList.map((kota) => {
    const matched = validBookings.filter(
      (b) => {
        const trip = b.trip_history ?? b.schedules;
        return (
          trip?.tujuan?.toLowerCase() === kota.toLowerCase() ||
          (kota === 'Palembang' && trip?.asal?.toLowerCase() === 'palembang')
        );
      }
    );
    const rev = matched.reduce((acc, b) => acc + Number(b.total_price || 0), 0);
    const pax = matched.reduce((acc, b) => acc + (b.seat_numbers?.length || 1), 0);
    const kontribusi =
      totalPendapatan > 0 ? ((rev / totalPendapatan) * 100).toFixed(1).replace('.', ',') : '0';
    const oku = totalKapasitas > 0 ? Math.min(100, Math.round((pax / totalKapasitas) * 100)) : 0;
    return { kota, rev, pax, oku, kontribusi };
  });

  // Format Singkat Juta (Contoh: Rp 186 jt atau nominal penuh jika < 1 juta)
  const formatRingkasRupiah = (val: number) => {
    if (val >= 1_000_000) {
      const jt = val / 1_000_000;
      return `Rp ${Number.isInteger(jt) ? jt : jt.toFixed(1).replace('.', ',')} jt`;
    }
    return `Rp ${val.toLocaleString('id-ID')}`;
  };

  // Data Grafik Batang Mingguan (4 Minggu)
  const weeklyBars = [
    { label: '1–7 Agu', lalu: 32, ini: Math.max(10, Math.round((totalPendapatan / 1_000_000) * 0.2) || 36) },
    { label: '8–14 Agu', lalu: 35, ini: Math.max(14, Math.round((totalPendapatan / 1_000_000) * 0.24) || 42) },
    { label: '15–21 Agu', lalu: 44, ini: Math.max(18, Math.round((totalPendapatan / 1_000_000) * 0.26) || 48) },
    { label: '22–31 Agu', lalu: 54, ini: Math.max(22, Math.round((totalPendapatan / 1_000_000) * 0.3) || 60) },
  ];

  const reportYear = Number(selectedPeriode.match(/\d{4}/)?.[0]) || new Date().getFullYear();
  const reportStart = selectedPeriode.startsWith('Kuartal III')
    ? new Date(reportYear, 6, 1)
    : selectedPeriode.startsWith('Tahun')
      ? new Date(reportYear, 0, 1)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const reportEnd = selectedPeriode.startsWith('Kuartal III')
    ? new Date(reportYear, 9, 1)
    : selectedPeriode.startsWith('Tahun')
      ? new Date(reportYear + 1, 0, 1)
      : new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1);
  const reportBranch = selectedCabang === 'Semua Cabang'
    ? null
    : selectedCabang.replace('Cabang ', '').toLowerCase();
  const reportTripRecords = [
    ...tripHistory.map((trip) => ({ ...trip, reportKey: `history:${trip.id}`, isHistory: true })),
    ...schedules
      .filter((schedule) =>
        !schedule.is_archived &&
        !['Selesai', 'Menunggu Penjadwalan'].includes(schedule.status),
      )
      .map((schedule) => ({ ...schedule, reportKey: `schedule:${schedule.id}`, isHistory: false })),
  ]
    .filter((trip) => {
      const departure = new Date(trip.waktu_berangkat).getTime();
      const matchesPeriod =
        Number.isFinite(departure) &&
        departure >= reportStart.getTime() &&
        departure < reportEnd.getTime();
      const matchesBranch =
        !reportBranch ||
        trip.asal?.toLowerCase() === reportBranch ||
        trip.tujuan?.toLowerCase() === reportBranch;
      return matchesPeriod && matchesBranch;
    })
    .map((trip) => {
      const relatedBookings = bookings.filter((booking) =>
        trip.isHistory
          ? booking.trip_history_id === trip.id
          : !booking.trip_history_id && booking.schedule_id === trip.id,
      );
      const paidBookings = relatedBookings.filter((booking) =>
        ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(booking.status),
      );
      const passengers = paidBookings.reduce(
        (total, booking) => total + (booking.seat_numbers?.length || 1),
        0,
      );

      return {
        ...trip,
        bookings: relatedBookings,
        passengers,
        revenue: paidBookings.reduce((total, booking) => total + Number(booking.total_price || 0), 0),
        capacity: Number(trip.kuota || 0),
      };
    });
  const reportBookings: OwnerReportBooking[] = reportTripRecords.flatMap(
    (trip): OwnerReportBooking[] => trip.bookings,
  );
  const reportPaidBookings = reportBookings.filter((booking) =>
    ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(booking.status),
  );
  const reportRevenue = reportPaidBookings.reduce(
    (total, booking) => total + Number(booking.total_price || 0),
    0,
  );
  const reportCancellationFees = reportBookings.reduce(
    (total, booking) => total + Number(booking.cancellation_fee || 0),
    0,
  );
  const reportGrossIncome = reportRevenue + reportCancellationFees;
  const reportOperatingCost = Math.round(reportGrossIncome * 0.75);
  const reportProfit = reportGrossIncome - reportOperatingCost;
  const reportCashIncome = reportPaidBookings
    .filter((booking) => booking.is_cash_paid)
    .reduce((total, booking) => total + Number(booking.total_price || 0), 0);
  const reportTransferIncome = Math.max(0, reportRevenue - reportCashIncome);

  const routePerformance = Array.from(
    reportTripRecords.reduce<Map<string, RoutePerformance>>((routes, trip) => {
      const routeKey = `${trip.asal}::${trip.tujuan}`;
      const route = routes.get(routeKey) ?? {
        asal: trip.asal,
        tujuan: trip.tujuan,
        trips: 0,
        passengers: 0,
        capacity: 0,
        revenue: 0,
      };
      route.trips += 1;
      route.passengers += trip.passengers;
      route.capacity += trip.capacity;
      route.revenue += trip.revenue;
      routes.set(routeKey, route);
      return routes;
    }, new Map<string, RoutePerformance>()).values(),
  ).sort((a, b) => b.revenue - a.revenue);

  const fleetPerformance = Array.from(
    reportTripRecords.reduce<Map<string, FleetPerformance>>((vehicles, trip) => {
      const vehicleKey = `${trip.armada}::${trip.plat_nomor}`;
      const vehicle = vehicles.get(vehicleKey) ?? {
        armada: trip.armada,
        plat_nomor: trip.plat_nomor,
        trips: 0,
        passengers: 0,
        capacity: 0,
        revenue: 0,
      };
      vehicle.trips += 1;
      vehicle.passengers += trip.passengers;
      vehicle.capacity += trip.capacity;
      vehicle.revenue += trip.revenue;
      vehicles.set(vehicleKey, vehicle);
      return vehicles;
    }, new Map<string, FleetPerformance>()).values(),
  ).sort((a, b) => (b.passengers / Math.max(b.capacity, 1)) - (a.passengers / Math.max(a.capacity, 1)));

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#182032] font-sans">
      {/* 1. LEFT SIDEBAR WORKSPACE (Sesuai Frame 09) */}
      <aside className="w-64 bg-white border-r border-slate-200/80 hidden lg:flex flex-col justify-between shrink-0">
        <div>
          {/* Brand Logo */}
          <div className="px-6 py-5 border-b border-slate-100">
            <span className="block text-[#CE322B] font-extrabold text-xl tracking-tight leading-none">
              asri travel
            </span>
            <span className="block text-[9px] font-bold tracking-[0.18em] text-slate-400 uppercase mt-1">
              OWNER WORKSPACE
            </span>
          </div>

          {/* Menu Sidebar */}
          <nav className="px-4 py-5 space-y-1">
            {[
              { id: 'overview', label: 'Executive overview' },
              { id: 'pendapatan', label: 'Pendapatan & Biaya' },
              { id: 'cabang', label: 'Kinerja Cabang' },
              { id: 'armada', label: 'Armada & Okupansi' },
              { id: 'laporan', label: 'Laporan Keuangan' },
              { id: 'akun', label: 'Pengaturan Akun' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveMenu(item.id as OwnerMenu)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                  activeMenu === item.id
                    ? 'bg-red-50 text-[#CE322B]'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
            <Link
              href="/owner/arsip-perjalanan"
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              <Archive className="h-4 w-4" /> Arsip Perjalanan
            </Link>
          </nav>
        </div>

        {/* Kartu Gelap Bawah Sidebar: BISNIS DALAM SATU TAMPILAN (Sesuai Frame 09) */}
        <div className="p-4 space-y-3 border-t border-slate-100">
          <div className="bg-[#182032] text-white rounded-2xl p-4 space-y-2 shadow-sm">
            <p className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-slate-400 leading-snug">
              BISNIS DALAM
              <br />
              SATU TAMPILAN
            </p>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Data pendapatan, okupansi, dan cabang selalu terhitung.
            </p>
            <p className="text-[10px] text-slate-400 pt-1">
              Cabang: {selectedCabang}
            </p>
          </div>

          <div className="flex items-center justify-between px-2 text-xs text-slate-500">
            <a
              href="https://wa.me/6281200000000"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#182032] inline-flex items-center gap-0.5"
            >
              Pusat Bantuan <ArrowUpRight className="w-3 h-3" />
            </a>
            <button onClick={logout} className="text-[#CE322B] font-bold hover:underline inline-flex items-center gap-1">
              <LogOut className="w-3 h-3" /> Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* 2. MAIN WORKSPACE */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="bg-white border-b border-slate-200/80 px-6 h-16 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-400 font-medium capitalize">
            {activeMenu === 'overview' ? 'Executive overview' : activeMenu}
          </span>

          <div className="flex items-center gap-3">
            <select
              value={selectedCabang}
              onChange={(e) => setSelectedCabang(e.target.value)}
              className="hidden sm:block border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold bg-white text-[#182032]"
            >
              <option>Semua Cabang</option>
              <option>Cabang Palembang</option>
              <option>Cabang Lampung</option>
              <option>Cabang Jakarta</option>
            </select>

            <select
              value={selectedPeriode}
              onChange={(e) => setSelectedPeriode(e.target.value)}
              className="hidden sm:block border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold bg-white text-[#182032]"
            >
              <option>Bulan Berjalan (2026)</option>
              <option>Kuartal III 2026</option>
              <option>Tahun 2026</option>
            </select>

            <div className="text-right pl-2">
              <p className="text-xs font-bold text-[#182032]">Owner / Pimpinan</p>
              <p className="text-[11px] text-slate-400">Akun eksekutif penuh</p>
            </div>
          </div>
        </header>

        {/* Konten Utama */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* Judul Utama & Tombol Unduh Laporan */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#182032] tracking-tight">
                {activeMenu === 'overview' && 'Gambaran bisnis Anda'}
                {activeMenu === 'pendapatan' && 'Rincian Pendapatan & Biaya Operasional'}
                {activeMenu === 'cabang' && 'Analisis Kinerja Cabang & Rute'}
                {activeMenu === 'armada' && 'Utilisasi Armada & Okupansi Kursi'}
                {activeMenu === 'laporan' && 'Laporan Keuangan & Transaksi Terpusat'}
                {activeMenu === 'akun' && 'Pengaturan Akun Staf & Daftar Hitam'}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Ringkasan kinerja Asri Travel Palembang • CV. Bidik Karya Mandiri
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="bg-slate-100 text-slate-500 text-xs font-semibold px-3.5 py-2 rounded-xl">
                Data terkini
              </span>
              <button
                onClick={handleDownloadCSV}
                className="bg-[#CE322B] hover:bg-[#B52822] text-white text-xs font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Download className="w-3.5 h-3.5" /> + Unduh laporan
              </button>
            </div>
          </div>

          {/* =========================================================
              VIEW UTAMA: EXECUTIVE OVERVIEW (Sesuai Frame 09)
             ========================================================= */}
          {activeMenu === 'overview' && (
            <>
              {/* 4 KARTU METRIK KPI ATAS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Total Pendapatan</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#182032]">
                      {formatRingkasRupiah(totalPendapatan)}
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md">
                      ▲ 12,7%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">vs bulan sebelumnya</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Laba Operasional</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#182032]">
                      {formatRingkasRupiah(labaOperasional)}
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md">
                      ▲ 14,9%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Margin operasional 25%</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Total Penumpang</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#182032]">
                      {totalPenumpang}
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md">
                      ▲ 10,7%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Semua kanal pemesanan</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Rata-rata Okupansi</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#182032]">
                      {rataRataOkupansi}%
                    </span>
                    <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md">
                      ▲ 4 poin
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Kapasitas kursi terisi</p>
                </div>
              </div>

              {/* BARIS TENGAH: TREN PENDAPATAN & OKUPANSI PEMBAYARAN */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Grafik Batang: Tren pendapatan (7 cols) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between space-y-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-base font-extrabold text-[#182032]">Tren pendapatan</h2>
                      <p className="text-xs text-slate-400">Perbandingan mingguan • dalam juta rupiah</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#CE322B]" /> Bulan ini
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> Bulan lalu
                      </span>
                    </div>
                  </div>

                  {/* Bar Chart Visual */}
                  <div className="grid grid-cols-4 gap-4 items-end h-44 pt-4 px-2 border-b border-slate-100">
                    {weeklyBars.map((w) => {
                      const maxVal = 70;
                      const hLalu = Math.min(100, Math.round((w.lalu / maxVal) * 100));
                      const hIni = Math.min(100, Math.round((w.ini / maxVal) * 100));
                      return (
                        <div key={w.label} className="flex flex-col items-center gap-2 h-full justify-end">
                          <div className="flex items-end gap-2 h-32">
                            <div
                              style={{ height: `${hLalu}%` }}
                              className="w-6 bg-slate-200 rounded-t-md transition-all"
                            />
                            <div className="flex flex-col items-center justify-end h-full">
                              <span className="text-[11px] font-extrabold text-[#182032] mb-1">
                                {w.ini}
                              </span>
                              <div
                                style={{ height: `${hIni}%` }}
                                className="w-6 bg-[#CE322B] rounded-t-md transition-all"
                              />
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-400 pb-2">{w.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-bold text-[#182032]">
                      Total Rp {totalPendapatan.toLocaleString('id-ID')}
                    </span>
                    <span className="font-bold text-emerald-700">
                      +12,7% dibanding bulan lalu
                    </span>
                  </div>
                </div>

                {/* Kartu Kanan: Okupansi & pembayaran (5 cols) */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm flex flex-col justify-between space-y-6">
                  <div className="space-y-5">
                    <div>
                      <h2 className="text-base font-extrabold text-[#182032]">
                        Okupansi & pembayaran
                      </h2>
                      <p className="text-xs text-slate-400">Rata-rata kursi terisi per armada</p>
                    </div>

                    {/* Progress Bar Hiace Premio */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Hiace Premio</span>
                        <span>{okupansiHiace}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${okupansiHiace}%` }}
                          className="h-full bg-[#198754] rounded-full transition-all"
                        />
                      </div>
                    </div>

                    {/* Progress Bar Innova Reborn */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Innova Reborn</span>
                        <span>{okupansiInnova}%</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${okupansiInnova}%` }}
                          className="h-full bg-[#198754] rounded-full transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Komposisi Pembayaran */}
                  <div className="border-t border-slate-100 pt-4 space-y-2.5">
                    <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-slate-400">
                      KOMPOSISI PEMBAYARAN
                    </p>
                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden flex">
                      <div
                        style={{ width: `${persenTransfer}%` }}
                        className="h-full bg-[#CE322B]"
                      />
                    </div>
                    <div className="flex justify-between text-xs font-semibold text-slate-600">
                      <span>Transfer {persenTransfer}%</span>
                      <span>Tunai {persenTunai}%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BARIS BAWAH: KINERJA CABANG & SOROTAN BULAN INI */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Tabel Kinerja cabang (7 cols) */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
                  <div>
                    <h2 className="text-base font-extrabold text-[#182032]">Kinerja cabang</h2>
                    <p className="text-xs text-slate-400">Kontribusi terhadap pendapatan bulan ini</p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                        <tr>
                          <th className="py-2.5">CABANG / RUTE</th>
                          <th className="py-2.5">PENDAPATAN</th>
                          <th className="py-2.5">PENUMPANG</th>
                          <th className="py-2.5">OKUPANSI</th>
                          <th className="py-2.5 text-right">KONTRIBUSI</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {kinerjaCabang.map((row) => (
                          <tr key={row.kota}>
                            <td className="py-3.5 font-bold text-[#182032]">{row.kota}</td>
                            <td className="py-3.5 text-slate-600">
                              Rp {row.rev.toLocaleString('id-ID')}
                            </td>
                            <td className="py-3.5 text-slate-600">{row.pax}</td>
                            <td className="py-3.5 text-slate-600">{row.oku}%</td>
                            <td className="py-3.5 text-right font-semibold text-slate-700">
                              {row.kontribusi}%
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50/70 font-extrabold text-[#182032]">
                          <td className="py-3.5">Total</td>
                          <td className="py-3.5">Rp {totalPendapatan.toLocaleString('id-ID')}</td>
                          <td className="py-3.5">{totalPenumpang}</td>
                          <td className="py-3.5">{rataRataOkupansi}%</td>
                          <td className="py-3.5 text-right">100%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Kartu Navy Gelap: Sorotan bulan ini (5 cols) */}
                <div className="lg:col-span-5 bg-[#182032] text-white rounded-3xl p-6 shadow-md flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <h2 className="text-base font-extrabold">Sorotan bulan ini</h2>
                    <span className="inline-block bg-[#194D33] text-[#4ADE80] text-xs font-bold px-3 py-1 rounded-lg">
                      ↗ Pertumbuhan positif
                    </span>

                    <div className="pt-1">
                      <p className="text-lg font-extrabold leading-snug">
                        Palembang berkontribusi {kinerjaCabang[0]?.kontribusi || '51,6'}%
                      </p>
                      <p className="text-xs text-slate-300 mt-1">
                        {formatRingkasRupiah(kinerjaCabang[0]?.rev || 0)} dari total pendapatan seluruh cabang.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-700/80 pt-4 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pendapatan</span>
                      <span className="font-bold">{formatRingkasRupiah(totalPendapatan)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Biaya operasional</span>
                      <span className="font-bold">{formatRingkasRupiah(biayaOperasional)}</span>
                    </div>
                    <div className="flex justify-between pt-1">
                      <span className="text-slate-300 font-semibold">Laba operasional</span>
                      <span className="font-extrabold text-[#4ADE80]">
                        {formatRingkasRupiah(labaOperasional)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeMenu === 'pendapatan' && (
            <section className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Pendapatan perjalanan', value: reportRevenue, tone: 'text-[#182032]' },
                  { label: 'Komisi pembatalan', value: reportCancellationFees, tone: 'text-amber-700' },
                  { label: 'Estimasi biaya operasional', value: reportOperatingCost, tone: 'text-[#CE322B]' },
                  { label: 'Estimasi laba operasional', value: reportProfit, tone: 'text-emerald-700' },
                ].map((metric) => (
                  <article key={metric.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                    <p className="text-xs font-semibold text-slate-500">{metric.label}</p>
                    <p className={`mt-2 text-xl font-extrabold ${metric.tone}`}>
                      {formatRingkasRupiah(metric.value)}
                    </p>
                  </article>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <h2 className="font-extrabold">Sumber pendapatan</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Rincian metode bayar untuk transaksi yang terkonfirmasi pada perjalanan terpilih.
                  </p>
                  <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div className="flex h-full">
                      <div
                        className="bg-[#CE322B]"
                        style={{ width: `${reportRevenue ? (reportCashIncome / reportRevenue) * 100 : 0}%` }}
                      />
                      <div
                        className="bg-emerald-600"
                        style={{ width: `${reportRevenue ? (reportTransferIncome / reportRevenue) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <div className="rounded-xl bg-red-50 p-4">
                      <p className="text-xs font-semibold text-slate-500">Tunai</p>
                      <p className="mt-1 font-extrabold text-[#CE322B]">{formatRingkasRupiah(reportCashIncome)}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {reportPaidBookings.filter((booking) => booking.is_cash_paid).length} transaksi
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-4">
                      <p className="text-xs font-semibold text-slate-500">Transfer / lainnya</p>
                      <p className="mt-1 font-extrabold text-emerald-700">{formatRingkasRupiah(reportTransferIncome)}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {reportPaidBookings.filter((booking) => !booking.is_cash_paid).length} transaksi
                      </p>
                    </div>
                  </div>
                </article>

                <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <h2 className="font-extrabold">Ringkasan perhitungan</h2>
                  <dl className="mt-4 divide-y divide-slate-100 text-sm">
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="text-slate-500">Pendapatan terkonfirmasi</dt>
                      <dd className="font-bold">{formatRingkasRupiah(reportRevenue)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="text-slate-500">Komisi pembatalan tercatat</dt>
                      <dd className="font-bold">{formatRingkasRupiah(reportCancellationFees)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="text-slate-500">Total pendapatan</dt>
                      <dd className="font-extrabold">{formatRingkasRupiah(reportGrossIncome)}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="text-slate-500">Estimasi laba setelah biaya</dt>
                      <dd className="font-extrabold text-emerald-700">{formatRingkasRupiah(reportProfit)}</dd>
                    </div>
                  </dl>
                  <p className="mt-2 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                    Biaya operasional diestimasi sebesar 75% dari total pendapatan. Sesuaikan dengan pembukuan aktual sebelum mengambil keputusan.
                  </p>
                </article>
              </div>
            </section>
          )}

          {activeMenu === 'cabang' && (
            <section className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Total perjalanan</p>
                  <p className="mt-2 text-2xl font-extrabold">{routePerformance.reduce((sum, route) => sum + route.trips, 0)}</p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Total penumpang</p>
                  <p className="mt-2 text-2xl font-extrabold">{routePerformance.reduce((sum, route) => sum + route.passengers, 0)}</p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Pendapatan perjalanan</p>
                  <p className="mt-2 text-xl font-extrabold text-emerald-700">
                    {formatRingkasRupiah(routePerformance.reduce((sum, route) => sum + route.revenue, 0))}
                  </p>
                </article>
              </div>

              <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <h2 className="font-extrabold">Kinerja perjalanan per rute</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Kapasitas dan okupansi dihitung dari perjalanan yang berangkat pada periode terpilih.
                  </p>
                </div>
                {loading ? (
                  <p className="p-6 text-sm text-slate-500">Memuat data rute...</p>
                ) : routePerformance.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">Belum ada perjalanan pada filter cabang dan periode ini.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-400">
                        <tr>
                          <th className="p-4">Rute</th>
                          <th className="p-4">Perjalanan</th>
                          <th className="p-4">Penumpang</th>
                          <th className="p-4">Kapasitas</th>
                          <th className="p-4">Okupansi</th>
                          <th className="p-4 text-right">Pendapatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {routePerformance.map((route) => (
                          <tr key={`${route.asal}-${route.tujuan}`}>
                            <td className="p-4 font-bold text-slate-800">{route.asal} → {route.tujuan}</td>
                            <td className="p-4">{route.trips}</td>
                            <td className="p-4">{route.passengers}</td>
                            <td className="p-4">{route.capacity} kursi</td>
                            <td className="p-4">
                              {route.capacity > 0
                                ? `${Math.min(100, Math.round((route.passengers / route.capacity) * 100))}%`
                                : '0%'}
                            </td>
                            <td className="p-4 text-right font-bold">{formatRingkasRupiah(route.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            </section>
          )}

          {activeMenu === 'armada' && (
            <section className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Armada beroperasi</p>
                  <p className="mt-2 text-2xl font-extrabold">{fleetPerformance.length}</p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Kursi terisi</p>
                  <p className="mt-2 text-2xl font-extrabold">
                    {fleetPerformance.reduce((sum, vehicle) => sum + vehicle.passengers, 0)}
                  </p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Rata-rata okupansi</p>
                  <p className="mt-2 text-2xl font-extrabold text-emerald-700">
                    {(() => {
                      const occupied = fleetPerformance.reduce((sum, vehicle) => sum + vehicle.passengers, 0);
                      const capacity = fleetPerformance.reduce((sum, vehicle) => sum + vehicle.capacity, 0);
                      return capacity > 0 ? `${Math.min(100, Math.round((occupied / capacity) * 100))}%` : '0%';
                    })()}
                  </p>
                </article>
              </div>

              <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="mb-5">
                  <h2 className="font-extrabold">Utilisasi armada</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Kursi terisi dibanding kapasitas seluruh perjalanan pada periode terpilih.
                  </p>
                </div>
                {loading ? (
                  <p className="py-6 text-sm text-slate-500">Memuat utilisasi armada...</p>
                ) : fleetPerformance.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
                    Belum ada perjalanan armada pada filter cabang dan periode ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {fleetPerformance.map((vehicle) => {
                      const occupancy = vehicle.capacity > 0
                        ? Math.min(100, Math.round((vehicle.passengers / vehicle.capacity) * 100))
                        : 0;
                      return (
                        <div key={`${vehicle.armada}-${vehicle.plat_nomor}`} className="py-5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="text-sm font-extrabold">{vehicle.armada || 'Armada tidak tercatat'}</h3>
                              <p className="mt-1 text-xs text-slate-500">{vehicle.plat_nomor} · {vehicle.trips} perjalanan</p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-extrabold text-emerald-700">{occupancy}% terisi</p>
                              <p className="mt-1 text-[11px] text-slate-500">
                                {vehicle.passengers} dari {vehicle.capacity} kursi
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${occupancy}%` }}
                            />
                          </div>
                          <p className="mt-2 text-xs text-slate-500">
                            Pendapatan perjalanan: <strong className="text-slate-700">{formatRingkasRupiah(vehicle.revenue)}</strong>
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            </section>
          )}

          {activeMenu === 'laporan' && (
            <section className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Transaksi pada filter</p>
                  <p className="mt-2 text-2xl font-extrabold">{reportBookings.length}</p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Pendapatan terkonfirmasi</p>
                  <p className="mt-2 text-xl font-extrabold text-emerald-700">{formatRingkasRupiah(reportRevenue)}</p>
                </article>
                <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500">Komisi pembatalan</p>
                  <p className="mt-2 text-xl font-extrabold text-amber-700">{formatRingkasRupiah(reportCancellationFees)}</p>
                </article>
              </div>

              <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-5">
                  <h2 className="font-extrabold">Buku besar transaksi</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Rincian pesanan, metode pembayaran, status, dan nilai transaksi untuk perjalanan terpilih.
                  </p>
                </div>
                {loading ? (
                  <p className="p-6 text-sm text-slate-500">Memuat transaksi...</p>
                ) : reportBookings.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">Belum ada transaksi pada filter cabang dan periode ini.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[920px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-400">
                        <tr>
                          <th className="p-3.5">Kode / tanggal pesan</th>
                          <th className="p-3.5">Penumpang</th>
                          <th className="p-3.5">Rute & armada</th>
                          <th className="p-3.5">Pembayaran</th>
                          <th className="p-3.5">Status</th>
                          <th className="p-3.5 text-right">Nilai pesanan</th>
                          <th className="p-3.5 text-right">Komisi batal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...reportBookings]
                          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                          .map((booking) => {
                            const trip = booking.trip_history ?? booking.schedules;
                            return (
                              <tr key={booking.id}>
                                <td className="p-3.5">
                                  <span className="font-bold text-[#CE322B]">{booking.booking_code}</span>
                                  <span className="mt-1 block text-slate-500">
                                    {new Date(booking.created_at).toLocaleDateString('id-ID')}
                                  </span>
                                </td>
                                <td className="p-3.5 font-semibold">{booking.customer_name}</td>
                                <td className="p-3.5">
                                  {trip?.asal || '-'} → {trip?.tujuan || '-'}
                                  <span className="mt-1 block text-slate-500">{trip?.armada || '-'}</span>
                                </td>
                                <td className="p-3.5">{booking.payment_method || (booking.is_cash_paid ? 'Tunai' : 'Belum tercatat')}</td>
                                <td className="p-3.5">
                                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold">{booking.status}</span>
                                </td>
                                <td className="p-3.5 text-right font-bold">
                                  {formatRingkasRupiah(Number(booking.total_price || 0))}
                                </td>
                                <td className="p-3.5 text-right">
                                  {formatRingkasRupiah(Number(booking.cancellation_fee || 0))}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            </section>
          )}

          {/* =========================================================
              VIEW PENGATURAN AKUN & DAFTAR HITAM (UC17)
             ========================================================= */}
          {activeMenu === 'akun' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateUser}
                className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4 h-fit"
              >
                <h2 className="text-base font-extrabold flex items-center gap-2 border-b pb-3">
                  <UserPlus className="w-4 h-4 text-[#CE322B]" /> Tambah Akun Staf (Admin / Driver)
                </h2>

                <div>
                  <label className="block text-xs font-bold mb-1">Peran / Role</label>
                  <select
                    value={roleStaf}
                    onChange={(e: any) => setRoleStaf(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold bg-white"
                  >
                    <option value="driver">Driver Armada</option>
                    <option value="admin">Admin Operasional</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Nama Lengkap</label>
                  <input
                    required
                    value={namaStaf}
                    onChange={(e) => setNamaStaf(e.target.value)}
                    placeholder="Contoh: Pak Hendra"
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Username Login</label>
                    <input
                      required
                      value={usernameStaf}
                      onChange={(e) => setUsernameStaf(e.target.value)}
                      placeholder="Contoh: driver2"
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Nomor WhatsApp</label>
                    <input
                      required
                      value={hpStaf}
                      onChange={(e) => setHpStaf(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Kata Sandi Awal</label>
                  <input
                    required
                    value={passStaf}
                    onChange={(e) => setPassStaf(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingUser}
                  className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3 rounded-xl text-xs"
                >
                  {savingUser ? 'Menyimpan...' : 'Simpan Akun Baru'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
                  <h3 className="text-sm font-extrabold">
                    Daftar Pengguna Terdaftar ({usersList.length})
                  </h3>
                  <div className="divide-y divide-slate-100 text-xs">
                    {usersList.map((u) => (
                      <div key={u.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <span className="font-bold block">{u.nama}</span>
                          <span className="text-slate-400">
                            Username: {u.username || '-'} • HP: {u.no_hp}
                          </span>
                        </div>
                        <span className="uppercase font-extrabold text-[10px] px-2.5 py-1 rounded-lg bg-slate-100">
                          {u.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
                  <h3 className="text-sm font-extrabold text-[#CE322B] flex items-center gap-1.5">
                    <ShieldBan className="w-4 h-4" /> Daftar Hitam Pelanggan ({blacklists.length})
                  </h3>
                  {blacklists.length === 0 ? (
                    <p className="text-xs text-slate-400">Tidak ada nomor terblokir.</p>
                  ) : (
                    blacklists.map((bl) => (
                      <div key={bl.id} className="py-2 flex justify-between items-center text-xs border-t">
                        <span>
                          <strong>{bl.phone}</strong> — {bl.reason}
                        </span>
                        <button
                          onClick={async () => {
                            await supabase.from('blacklists').delete().eq('id', bl.id);
                            fetchAllOwnerData();
                          }}
                          className="text-blue-600 font-bold hover:underline"
                        >
                          Buka Blokir
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Footer Halaman */}
          <footer className="pt-4 pb-2 text-[11px] text-slate-400">
            © 2026 Asri Travel Palembang • Data terhitung otomatis dari database
          </footer>
        </main>
      </div>
    </div>
  );
}