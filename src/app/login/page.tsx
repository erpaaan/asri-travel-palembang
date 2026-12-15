'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { persistAdminSession, persistDriverSession } from '@/app/actions/auth';
import { ArrowLeft, ArrowUpRight, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);

  // State Input Form
  const [identity, setIdentity] = useState(''); // Email, username, atau nomor HP
  const [password, setPassword] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    if (mode === 'register') {
      // Registrasi Akun Pelanggan Baru
      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('no_hp', identity.trim())
        .maybeSingle();

      if (existing) {
        setErrorMsg('Nomor HP / identitas ini sudah terdaftar. Silakan masuk.');
        setLoading(false);
        return;
      }

      const { data: newUser, error } = await supabase
        .from('users')
        .insert({
          nama: namaLengkap.trim(),
          no_hp: identity.trim(),
          password,
          role: 'pelanggan',
        })
        .select('id, username, nama, no_hp, role')
        .single();

      if (error || !newUser) {
        setErrorMsg('Gagal membuat akun: ' + (error?.message || 'Terjadi kesalahan'));
        setLoading(false);
        return;
      }

      localStorage.setItem('asri_user', JSON.stringify({ ...newUser, password: undefined }));
      router.push('/pelanggan');
      return;
    }

    // Login checks the existing users table; admin write access is also verified server-side.
    const cleanId = identity.trim().toLowerCase();
    const { data: user, error } = await supabase
      .from('users')
      .select('id, username, nama, no_hp, role')
      .or(`username.ilike.${cleanId},no_hp.eq.${identity.trim()}`)
      .eq('password', password.trim())
      .maybeSingle();

    if (error) {
      setErrorMsg('Kendala database: ' + error.message);
      setLoading(false);
      return;
    }

    if (!user) {
      setErrorMsg('Identitas akun atau kata sandi tidak sesuai.');
      setLoading(false);
      return;
    }
    if (user.role === 'admin') {
      const sessionResult = await persistAdminSession(identity, password);
      if (sessionResult.error) {
        setErrorMsg(sessionResult.error);
        setLoading(false);
        return;
      }
    }
    if (user.role === 'driver') {
      const sessionResult = await persistDriverSession(identity, password);
      if (sessionResult.error) {
        setErrorMsg(sessionResult.error);
        setLoading(false);
        return;
      }
    }
    localStorage.setItem('asri_user', JSON.stringify({ ...user, password: undefined }));

    // Arahkan otomatis sesuai role pengguna
    if (user.role === 'admin') router.push('/admin');
    else if (user.role === 'driver') router.push('/driver');
    else if (user.role === 'owner') router.push('/owner');
    else router.push('/pelanggan');
  }
  
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#182032] font-sans">
      {/* TOP NAVBAR */}
      <header className="bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <Link href="/pelanggan" className="leading-none">
            <span className="block text-[#CE322B] font-extrabold text-xl tracking-tight">
              asri travel
            </span>
            <span className="block text-[9px] font-bold tracking-[0.22em] text-[#182032] uppercase mt-0.5">
              PALEMBANG
            </span>
          </Link>

          {/* Right Navigation Links */}
          <div className="flex items-center gap-6 text-xs font-medium">
            <Link
              href="/pelanggan"
              className="hidden sm:inline-flex items-center gap-1.5 text-slate-500 hover:text-[#182032] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke pemesanan
            </Link>
            <a
              href="https://wa.me/6281200000000"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[#CE322B] font-semibold hover:underline"
            >
              Bantuan <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          
          {/* BANNER MOBILE COMPACT (Hanya tampil di layar HP sesuai frame 12) */}
          <div className="lg:hidden bg-[#182032] text-white rounded-2xl p-5 shadow-sm">
            <span className="inline-block text-[9px] font-bold tracking-widest uppercase text-rose-300 mb-1">
              PORTAL PELANGGAN
            </span>
            <h1 className="text-lg font-bold tracking-tight">
              Perjalananmu, dalam satu akun.
            </h1>
          </div>

          {/* KARTU INFO GELAP KIRI (Tampil penuh di layar Web/Desktop sesuai frame 10) */}
          <div className="hidden lg:flex lg:col-span-6 bg-[#182032] text-white rounded-3xl p-10 flex-col justify-between min-h-[470px] shadow-lg">
            <div className="space-y-5">
              <span className="inline-block bg-[#2C2433] text-[#F28B82] text-[10px] font-bold tracking-[0.15em] uppercase px-3 py-1.5 rounded-full">
                PORTAL PELANGGAN
              </span>

              <h1 className="text-4xl font-extrabold leading-[1.15] tracking-tight">
                Perjalananmu,
                <br />
                dalam satu akun.
              </h1>

              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                Simpan e-tiket, cek status pesanan, dan pantau penjemputan dari satu tempat.
              </p>

              {/* Kotak Rute dari Palembang */}
              <div className="bg-[#20293D] border border-slate-700/60 rounded-2xl p-5 mt-6 space-y-3.5">
                <p className="text-[10px] font-bold tracking-[0.14em] uppercase text-slate-400">
                  RUTE DARI PALEMBANG
                </p>

                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>Palembang</span>
                  <div className="flex-1 mx-4 border-t border-slate-600/80 relative flex items-center justify-end">
                    <ArrowRight className="w-3.5 h-3.5 text-[#F28B82] -mr-1" />
                  </div>
                  <span>Lampung</span>
                </div>

                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>Palembang</span>
                  <div className="flex-1 mx-4 border-t border-slate-600/80 relative flex items-center justify-end">
                    <ArrowRight className="w-3.5 h-3.5 text-[#F28B82] -mr-1" />
                  </div>
                  <span>Jakarta</span>
                </div>
              </div>
            </div>

            {/* Footer Note dalam Kartu Gelap */}
            <div className="flex items-center gap-2.5 text-xs text-slate-300 pt-8">
              <span className="w-2 h-2 rounded-full bg-[#CE322B]" />
              <span>Jemput dan antar sampai alamat tujuan</span>
            </div>
          </div>

          {/* KARTU FORM MASUK / DAFTAR KANAN */}
          <div className="lg:col-span-6 flex justify-center">
            <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 p-7 sm:p-10 shadow-sm">
              <div className="mb-6">
                <h2 className="text-2xl font-extrabold text-[#182032] tracking-tight">
                  {mode === 'login' ? 'Masuk ke akun' : 'Daftar akun baru'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Masuk untuk melihat pesanan dan e-tiketmu.'
                    : 'Buat akun untuk memesan tiket travel lebih cepat.'}
                </p>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#CE322B] font-medium">
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-bold text-[#182032] mb-1.5">
                      Nama lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={namaLengkap}
                      onChange={(e) => setNamaLengkap(e.target.value)}
                      placeholder="Masukkan nama lengkap"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm text-[#182032] placeholder:text-slate-400 focus:outline-none focus:border-[#CE322B] focus:ring-2 focus:ring-red-100 transition"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#182032] mb-1.5">
                    Email, username, atau nomor HP
                  </label>
                  <input
                    type="text"
                    required
                    value={identity}
                    onChange={(e) => setIdentity(e.target.value)}
                    placeholder="Masukkan identitas akun"
                    className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm text-[#182032] placeholder:text-slate-400 focus:outline-none focus:border-[#CE322B] focus:ring-2 focus:ring-red-100 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#182032] mb-1.5">
                    Kata sandi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 pr-20 text-sm text-[#182032] placeholder:text-slate-400 focus:outline-none focus:border-[#CE322B] focus:ring-2 focus:ring-red-100 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#CE322B] hover:opacity-80"
                    >
                      {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#CE322B] hover:bg-[#B52822] text-white font-bold py-3.5 rounded-xl text-sm shadow-sm transition mt-2 disabled:opacity-60"
                >
                  {loading
                    ? 'Memproses...'
                    : mode === 'login'
                    ? 'Masuk'
                    : 'Daftar sekarang'}
                </button>
              </form>

              <div className="border-t border-slate-100 mt-6 pt-5 text-center text-xs text-slate-500">
                {mode === 'login' ? (
                  <>
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg('');
                      }}
                      className="text-[#CE322B] font-bold hover:underline"
                    >
                      Daftar sekarang
                    </button>
                  </>
                ) : (
                  <>
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                      }}
                      className="text-[#CE322B] font-bold hover:underline"
                    >
                      Masuk ke akun
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

        </div>
      </main>

      {/* FOOTER WEB */}
      <footer className="hidden sm:block bg-white border-t border-slate-100 py-4 px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-400">
          <span>© 2026 Asri Travel Palembang</span>
          <div className="flex items-center gap-6">
            <a href="#syarat" className="hover:text-slate-600">Syarat & Ketentuan</a>
            <a href="#privasi" className="hover:text-slate-600">Kebijakan Privasi</a>
          </div>
        </div>
      </footer>

      {/* FOOTER MOBILE (Sesuai Frame 12) */}
      <footer className="sm:hidden bg-white border-t border-slate-100 py-5 px-4 text-center space-y-1.5 text-xs">
        <p className="text-slate-500">Butuh bantuan untuk masuk?</p>
        <div className="flex items-center justify-center gap-4">
          <a
            href="https://wa.me/6281200000000"
            target="_blank"
            rel="noreferrer"
            className="text-[#CE322B] font-bold inline-flex items-center gap-0.5"
          >
            Hubungi Asri Travel <ArrowUpRight className="w-3 h-3" />
          </a>
          <a href="#privasi" className="text-slate-400">Privasi</a>
        </div>
      </footer>
    </div>
  );
}