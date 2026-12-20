'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { clearDriverSession } from '@/app/actions/auth';
import { recordDriverCashPayment, transitionDriverTrip } from '@/app/actions/driver-trip';
import {
  ArrowLeft, ArrowRight, ArrowUpRight,
  LogOut, MessageCircle, ShieldCheck
} from 'lucide-react';

export default function DriverPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<any | null>(null);
  const [passengers, setPassengers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [awaitingAssignment, setAwaitingAssignment] = useState(false);
  const [updatingTrip, setUpdatingTrip] = useState(false);

  // Mode Layar: 'manifes' (Frame 07) atau 'selesaikan' (Frame 08)
  const [viewMode, setViewMode] = useState<'manifes' | 'selesaikan'>('manifes');

  // State Form "Catat bayar tunai" di Frame 08
  const [selectedCashPassenger, setSelectedCashPassenger] = useState<any | null>(null);
  const [cashAmount, setCashAmount] = useState<string>('');
  const [cashNote, setCashNote] = useState<string>('Diterima tunai saat turun di tujuan.');
  const [cashConfirmedCheck, setCashConfirmedCheck] = useState<boolean>(false);
  const [savingCash, setSavingCash] = useState<boolean>(false);

  useEffect(() => {
    const raw = localStorage.getItem('asri_user');
    if (!raw || JSON.parse(raw).role !== 'driver') {
      router.replace('/login');
      return;
    }
    const parsed = JSON.parse(raw);
    setUser(parsed);
    fetchDriverSchedules(parsed.id);
  }, [router]);

  async function fetchDriverSchedules(driverId: string, showLoading = true) {
    if (showLoading) setLoading(true);
    const { data: sch } = await supabase
      .from('schedules')
      .select('*')
      .eq('driver_id', driverId)
      .eq('is_archived', false)
      .neq('status', 'Selesai')
      .order('waktu_berangkat', { ascending: true });

    const assignedSchedules = sch || [];
    setSchedules(assignedSchedules);
    if (assignedSchedules.length > 0) {
      setAwaitingAssignment(false);
      const activeSch = assignedSchedules[0];
      setSelectedSchedule(activeSch);
      await fetchPassengers(activeSch.id);
    } else {
      setAwaitingAssignment(true);
      setSelectedSchedule(null);
      setPassengers([]);
    }
    if (showLoading) setLoading(false);
  }

  useEffect(() => {
    if (!user || !awaitingAssignment) return;
    const refreshTimer = window.setInterval(() => {
      void fetchDriverSchedules(user.id, false);
    }, 15000);
    return () => window.clearInterval(refreshTimer);
  }, [awaitingAssignment, user]);

  async function fetchPassengers(scheduleId: string) {
    const { data } = await supabase
      .from('bookings')
      .select('*')
      .eq('schedule_id', scheduleId)
      .is('trip_history_id', null)
      .not('status', 'in', '("Dibatalkan","Kedaluwarsa")')
      .order('created_at', { ascending: true });

    const list = data || [];
    setPassengers(list);

    // Otomatis pilih penumpang pertama yang belum lunas untuk form Catat Bayar Tunai
    const unpaid = list.find(
      (p) => !p.is_cash_paid && !['Terkonfirmasi', 'Selesai'].includes(p.status)
    );
    if (unpaid) {
      setSelectedCashPassenger(unpaid);
      setCashAmount(String(unpaid.total_price || 0));
    } else {
      setSelectedCashPassenger(null);
    }
  }

  // Update Status Penumpang (Dijemput / Tidak Ditemukan)
  async function handleUpdatePassengerStatus(bookingId: string, statusBaru: string) {
    await supabase.from('bookings').update({ status: statusBaru }).eq('id', bookingId);
    if (selectedSchedule) await fetchPassengers(selectedSchedule.id);
  }

  // Tombol Merah "Berangkat ->"
  async function handleStartTrip() {
    if (!selectedSchedule || updatingTrip) return;
    const dijemputIds = passengers
      .filter((p) => p.status === 'Dijemput' || p.status === 'Terkonfirmasi')
      .map((p) => p.id);

    if (dijemputIds.length === 0) {
      alert('Tandai minimal 1 penumpang sebagai "Dijemput" sebelum berangkat.');
      return;
    }

    setUpdatingTrip(true);
    let error: string | null;
    try {
      ({ error } = await transitionDriverTrip(selectedSchedule.id, 'depart'));
    } catch (actionError) {
      error = actionError instanceof Error ? actionError.message : 'Terjadi kesalahan jaringan.';
    } finally {
      setUpdatingTrip(false);
    }
    if (error) {
      alert(`Gagal memulai perjalanan: ${error}`);
      return;
    }

    alert('Status perjalanan diperbarui: Armada sedang dalam perjalanan!');
    const updatedSchedule = {
      ...selectedSchedule,
      status: 'Dalam Perjalanan',
      surat_jalan_terbit: true,
    };
    setSelectedSchedule(updatedSchedule);
    setSchedules((current) => current.map((schedule) =>
      schedule.id === updatedSchedule.id ? updatedSchedule : schedule
    ));
    await fetchPassengers(selectedSchedule.id);
  }

  // Konfirmasi Pembayaran Tunai (Frame 08)
  async function handleConfirmCashPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCashPassenger) return;
    if (!cashConfirmedCheck) {
      alert('Centang kotak konfirmasi penerimaan uang tunai terlebih dahulu.');
      return;
    }

    setSavingCash(true);
    let result: { error: string | null };
    try {
      result = await recordDriverCashPayment(selectedCashPassenger.id, cashNote);
    } catch (actionError) {
      alert(
        `Gagal mencatat pembayaran: ${
          actionError instanceof Error ? actionError.message : 'Terjadi kesalahan jaringan.'
        }`,
      );
      return;
    } finally {
      setSavingCash(false);
    }

    if (result.error) {
      alert(`Gagal mencatat pembayaran: ${result.error}`);
      return;
    }

    setCashConfirmedCheck(false);
    alert(`Pembayaran tunai dari ${selectedCashPassenger.customer_name} berhasil dicatat!`);
    if (selectedSchedule) await fetchPassengers(selectedSchedule.id);
  }

  // Tutup Perjalanan & Kirim Laporan ke Admin & Owner (Frame 08)
  async function handleFinishTrip() {
    if (!selectedSchedule || updatingTrip) return;

    setUpdatingTrip(true);
    let error: string | null;
    try {
      ({ error } = await transitionDriverTrip(selectedSchedule.id, 'complete'));
    } catch (actionError) {
      error = actionError instanceof Error ? actionError.message : 'Terjadi kesalahan jaringan.';
    } finally {
      setUpdatingTrip(false);
    }
    if (error) {
      alert(`Gagal menyelesaikan perjalanan: ${error}`);
      return;
    }

    alert('Perjalanan selesai! Seluruh manifes dan catatan tunai telah dikirim ke laporan sistem.');
    setViewMode('manifes');
    setAwaitingAssignment(true);
    if (user) await fetchDriverSchedules(user.id);
  }

  const formatWaLink = (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    const waNum = clean.startsWith('0') ? '62' + clean.slice(1) : clean;
    return `https://wa.me/${waNum}`;
  };

  const logout = async () => {
    await clearDriverSession();
    localStorage.removeItem('asri_user');
    router.push('/login');
  };

  if (!user) return null;

  const dijemputCount = passengers.filter((p) =>
    ['Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(p.status)
  ).length;
  const menungguCount = Math.max(0, passengers.length - dijemputCount);
  const totalTagihanPerjalanan = passengers.reduce(
    (acc, p) => acc + Number(p.total_price || 0),
    0
  );
  const unpaidList = passengers.filter(
    (p) => !p.is_cash_paid && p.status === 'Menunggu Pembayaran'
  );

  return (
    <div className="min-h-screen bg-[#EEF2F6] flex justify-center font-sans text-[#182032]">
      {/* Mobile-First Container (Mirip bingkai HP di Figma) */}
      <div className="w-full max-w-md bg-[#F8FAFC] min-h-screen flex flex-col justify-between shadow-xl border-x border-slate-200/80">
        {/* =========================================================
            LAYAR 07: DRIVER — MANIFES PENJEMPUTAN
           ========================================================= */}
        {viewMode === 'manifes' && (
          <>
            <div className="p-5 space-y-5">
              {/* Top Header */}
              <header className="flex items-center justify-between pt-1">
                <div>
                  <h1 className="text-lg font-extrabold text-[#182032] tracking-tight">
                    asri travel driver
                  </h1>
                  <p className="text-[11px] text-slate-400">{user.nama}</p>
                </div>
                <button
                  onClick={logout}
                  className="text-xs font-bold text-slate-500 hover:text-[#CE322B] inline-flex items-center gap-1 bg-white border border-slate-200 px-3 py-1.5 rounded-xl"
                >
                  <LogOut className="w-3.5 h-3.5" /> Keluar
                </button>
              </header>

              {/* Pemilih Jadwal jika Driver punya lebih dari 1 jadwal */}
              {schedules.length > 1 && (
                <select
                  value={selectedSchedule?.id || ''}
                  onChange={(e) => {
                    const found = schedules.find((s) => s.id === e.target.value);
                    if (found) {
                      setSelectedSchedule(found);
                      fetchPassengers(found.id);
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.asal} → {s.tujuan} ({s.plat_nomor})
                    </option>
                  ))}
                </select>
              )}

              {/* Kartu Navy Gelap: ARMADA DITUGASKAN (Sesuai Frame 07) */}
              {selectedSchedule ? (
                <div className="bg-[#182032] text-white rounded-3xl p-5 shadow-md space-y-2.5">
                  <span className="block text-[10px] font-bold tracking-[0.15em] uppercase text-slate-400">
                    ARMADA DITUGASKAN
                  </span>
                  <h2 className="text-lg font-extrabold tracking-tight">
                    {selectedSchedule.armada} - {selectedSchedule.plat_nomor}
                  </h2>
                  <p className="text-xs font-semibold text-slate-200">
                    {selectedSchedule.asal} - {selectedSchedule.tujuan}
                  </p>
                  <div className="pt-2 flex items-center justify-between text-[11px] text-slate-300">
                    <span>
                      {new Date(selectedSchedule.waktu_berangkat).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      •{' '}
                      {new Date(selectedSchedule.waktu_berangkat)
                        .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                        .replace(':', '.')}{' '}
                      WIB
                    </span>
                    <span className="bg-[#28324B] text-white font-bold px-3 py-1 rounded-lg">
                      {passengers.length} penumpang
                    </span>
                  </div>
                </div>
              ) : (
                <div className="bg-white p-6 rounded-2xl border text-center text-xs text-slate-400">
                  {awaitingAssignment
                    ? 'Perjalanan selesai. Menunggu penugasan baru dari admin.'
                    : 'Belum ada jadwal keberangkatan yang ditugaskan.'}
                </div>
              )}

              {/* Judul Seksi: Urutan penjemputan */}
              <div className="space-y-3">
                <div>
                  <h3 className="text-base font-extrabold text-[#182032]">
                    Urutan penjemputan
                  </h3>
                  <p className="text-xs text-slate-400">
                    {dijemputCount} dijemput • {menungguCount} menunggu • Urut sesuai rute
                  </p>
                </div>

                {loading ? (
                  <div className="bg-white p-6 rounded-2xl border text-center text-xs text-slate-400">
                    Memuat manifes penumpang...
                  </div>
                ) : passengers.length === 0 ? (
                  <div className="bg-white p-6 rounded-2xl border text-center text-xs text-slate-400">
                    Belum ada penumpang pada jadwal ini.
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {passengers.map((p, idx) => {
                      const isLunas =
                        p.is_cash_paid ||
                        ['Terkonfirmasi', 'Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(
                          p.status
                        );
                      const isPickedUp = ['Dijemput', 'Dalam Perjalanan', 'Selesai'].includes(
                        p.status
                      );

                      return (
                        <div
                          key={p.id}
                          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3"
                        >
                          {/* Baris Nama, Urutan & Nomor Kursi */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <span className="w-6 h-6 rounded-lg bg-red-50 text-[#CE322B] text-xs font-extrabold flex items-center justify-center">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-sm font-extrabold text-[#182032]">
                                {p.customer_name}
                              </span>
                            </div>
                            <span className="bg-slate-100 text-slate-600 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                              Kursi {p.seat_numbers?.join(', ')}
                            </span>
                          </div>

                          {/* Alamat Jemput */}
                          <p className="text-xs text-slate-500 leading-relaxed">
                            {p.pickup_point}
                          </p>

                          {/* 2 Tombol Navigasi & Komunikasi: Buka Maps & WhatsApp */}
                          <div className="grid grid-cols-2 gap-2.5">
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                p.pickup_coords || p.pickup_point
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="border border-slate-200 hover:bg-slate-50 text-[#182032] text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1 transition"
                            >
                              Buka Maps <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={formatWaLink(p.customer_phone)}
                              target="_blank"
                              rel="noreferrer"
                              className="border border-slate-200 hover:bg-slate-50 text-[#182032] text-xs font-bold py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
                            </a>
                          </div>

                          {/* Status Pembayaran & Penjemputan */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {isPickedUp && (
                              <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                                ✓ Sudah dijemput
                              </span>
                            )}

                            {isLunas ? (
                              <span className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-lg">
                                {p.is_cash_paid ? 'Lunas • Tunai ke Driver' : 'Lunas'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCashPassenger(p);
                                  setCashAmount(String(p.total_price || 0));
                                  setViewMode('selesaikan');
                                }}
                                className="w-full text-left bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold px-3 py-1.5 rounded-lg transition"
                              >
                                Bayar Tunai Rp {Number(p.total_price).toLocaleString('id-ID')} • Ketuk untuk catat
                              </button>
                            )}
                          </div>

                          {/* Tombol Aksi: Dijemput & Tidak Ditemukan */}
                          <div className="grid grid-cols-2 gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleUpdatePassengerStatus(p.id, 'Dijemput')}
                              className="bg-[#CE322B] hover:bg-[#B52822] text-white text-xs font-bold py-2.5 rounded-xl shadow-sm transition"
                            >
                              Dijemput
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdatePassengerStatus(p.id, 'Tidak Ditemukan')}
                              className="bg-white hover:bg-red-50 text-[#CE322B] border border-red-200 text-xs font-bold py-2.5 rounded-xl transition"
                            >
                              Tidak Ditemukan
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Sticky Bar: Berangkat -> & Selesai (Sesuai Frame 07) */}
            <footer className="bg-white border-t border-slate-200/80 p-4 space-y-2 sticky bottom-0">
              <div className="grid grid-cols-12 gap-2.5">
                <button
                  type="button"
                  onClick={handleStartTrip}
                  disabled={
                    updatingTrip ||
                    selectedSchedule?.status === 'Dalam Perjalanan' ||
                    selectedSchedule?.status === 'Selesai'
                  }
                  className="col-span-8 bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3 rounded-xl text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {updatingTrip ? 'Memproses...' : 'Berangkat'} <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('selesaikan')}
                  disabled={updatingTrip || selectedSchedule?.status !== 'Dalam Perjalanan'}
                  className="col-span-4 bg-[#7C8798] hover:bg-[#647082] text-white font-bold py-3 rounded-xl text-xs sm:text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Selesai
                </button>
              </div>
              <p className="text-[10px] text-center text-slate-400">
                Operasikan aplikasi hanya saat kendaraan berhenti.
              </p>
            </footer>
          </>
        )}

        {/* =========================================================
            LAYAR 08: DRIVER — SELESAIKAN PERJALANAN & CATAT BAYAR TUNAI
           ========================================================= */}
        {viewMode === 'selesaikan' && (
          <>
            <div className="p-5 space-y-5">
              {/* Header Kembali */}
              <header className="flex items-center gap-3 pt-1">
                <button
                  onClick={() => setViewMode('manifes')}
                  className="p-1.5 rounded-xl hover:bg-slate-200/60 text-[#182032]"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h1 className="text-base font-extrabold text-[#182032]">
                  Selesaikan perjalanan
                </h1>
              </header>

              {/* Kartu Ringkasan Armada & Total Tagihan Perjalanan (Sesuai Frame 08) */}
              {selectedSchedule && (
                <div className="bg-[#182032] text-white rounded-3xl p-5 shadow-md space-y-3">
                  <span className="block text-[10px] font-bold tracking-[0.15em] uppercase text-slate-400">
                    {selectedSchedule.asal} → {selectedSchedule.tujuan}
                  </span>
                  <h2 className="text-xl font-extrabold tracking-tight">
                    {passengers.length} penumpang telah tiba
                  </h2>
                  <p className="text-xs text-slate-300">
                    {selectedSchedule.armada} - {selectedSchedule.plat_nomor}
                  </p>
                  <div className="pt-3 border-t border-slate-700/80 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Total tagihan perjalanan</span>
                    <span className="text-base font-extrabold text-white">
                      Rp {totalTagihanPerjalanan.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              )}

              {/* Kartu Form: Catat bayar tunai (Sesuai Frame 08) */}
              <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto" />

                <div>
                  <h3 className="text-lg font-extrabold text-[#182032]">Catat bayar tunai</h3>
                  <p className="text-xs text-slate-400">
                    Pastikan uang diterima sebelum menyimpan.
                  </p>
                </div>

                {unpaidList.length === 0 ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-800 font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    Semua tagihan penumpang pada perjalanan ini sudah lunas!
                  </div>
                ) : (
                  <form onSubmit={handleConfirmCashPayment} className="space-y-4">
                    {/* Pilih Penumpang yang Bayar Tunai */}
                    {unpaidList.length > 1 && (
                      <select
                        value={selectedCashPassenger?.id || ''}
                        onChange={(e) => {
                          const found = unpaidList.find((u) => u.id === e.target.value);
                          if (found) {
                            setSelectedCashPassenger(found);
                            setCashAmount(String(found.total_price));
                          }
                        }}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                      >
                        {unpaidList.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.customer_name} (Kursi {u.seat_numbers?.join(', ')})
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Box Info Penumpang Terpilih */}
                    {selectedCashPassenger && (
                      <div className="bg-slate-50 rounded-2xl p-3.5">
                        <p className="text-sm font-extrabold text-[#182032]">
                          {selectedCashPassenger.customer_name}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Kursi {selectedCashPassenger.seat_numbers?.join(', ')} •{' '}
                          {selectedCashPassenger.booking_code}
                        </p>
                      </div>
                    )}

                    {/* Input Nominal Diterima */}
                    <div>
                      <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400 mb-1.5">
                        NOMINAL DITERIMA
                      </label>
                      <div className="flex items-center border border-slate-200 rounded-2xl px-4 py-3 bg-white">
                        <span className="text-sm font-bold text-slate-400 mr-2">Rp</span>
                        <input
                          type="number"
                          required
                          value={cashAmount}
                          onChange={(e) => setCashAmount(e.target.value)}
                          className="w-full text-xl font-extrabold text-[#182032] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="bg-amber-50 text-amber-800 text-[11px] font-bold px-3 py-1.5 rounded-lg inline-block">
                      Bayar tunai • Belum dicatat
                    </div>

                    {/* Catatan Opsional */}
                    <div>
                      <label className="block text-[10px] font-bold tracking-wider uppercase text-slate-400 mb-1.5">
                        CATATAN (OPSIONAL)
                      </label>
                      <input
                        type="text"
                        value={cashNote}
                        maxLength={36}
                        onChange={(e) => setCashNote(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-600"
                      />
                    </div>

                    {/* Checkbox Konfirmasi Terima Uang */}
                    <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cashConfirmedCheck}
                        onChange={(e) => setCashConfirmedCheck(e.target.checked)}
                        className="mt-0.5 rounded text-emerald-600"
                      />
                      <span>
                        Saya sudah menerima{' '}
                        <strong>Rp {Number(cashAmount || 0).toLocaleString('id-ID')}</strong> dari
                        penumpang
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={savingCash}
                      className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3.5 rounded-xl text-xs sm:text-sm shadow-sm transition"
                    >
                      {savingCash ? 'Menyimpan...' : 'Konfirmasi Pembayaran'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Footer Tutup Perjalanan & Kirim Laporan (Sesuai Frame 08) */}
            <footer className="p-5 pt-0 space-y-2">
              <button
                type="button"
                onClick={handleFinishTrip}
                disabled={updatingTrip || selectedSchedule?.status !== 'Dalam Perjalanan'}
                className="w-full bg-[#64748B] hover:bg-[#475569] text-white font-bold py-3.5 rounded-xl text-xs sm:text-sm shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {updatingTrip ? 'Menyimpan...' : 'Tutup Perjalanan & Kirim Laporan'}
              </button>
              <p className="text-[10px] text-center text-slate-400">
                Selesaikan pencatatan tunai untuk menutup perjalanan.
              </p>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}