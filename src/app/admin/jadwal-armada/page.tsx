import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { AdminArmadaScheduleForms } from '@/components/AdminArmadaScheduleForms';
import { AdminFleetScheduleRecords } from '@/components/AdminFleetScheduleRecords';

export const instant = false;

export default async function JadwalArmadaPage() {
  if (!isSupabaseConfigured) {
    return <main className="p-8 text-center">Konfigurasi Supabase belum diisi.</main>;
  }

  const [{ data: armadas, error: armadaError }, { data: schedules, error: scheduleError }] = await Promise.all([
    supabase.from('armadas').select('*').order('name'),
    supabase
      .from('schedules')
      .select('*')
      .eq('is_archived', false)
      .neq('status', 'Selesai')
      .order('waktu_berangkat'),
  ]);

  return (
    <main className="min-h-screen bg-[#f7f8f6] px-5 py-10">
      <div className="mx-auto max-w-5xl">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ef5a2f]">Admin</p>
        <h1 className="mt-2 text-3xl font-black">Jadwal & armada</h1>
        {armadaError?.code === 'PGRST205' && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Tabel <strong>armadas</strong> belum dibuat. Jalankan migration
            <code className="mx-1 rounded bg-white px-1 py-0.5">
              supabase/migrations/202612140001_create_armadas.sql
            </code>
            di SQL Editor Supabase, lalu muat ulang halaman.
          </div>
        )}
        <AdminArmadaScheduleForms armadas={armadas ?? []} />
        {armadaError && <p className="mt-3 text-sm text-red-600">{armadaError.message}</p>}
        {scheduleError && <p className="mt-3 text-sm text-red-600">{scheduleError.message}</p>}
        <AdminFleetScheduleRecords armadas={armadas ?? []} schedules={schedules ?? []} />
      </div>
    </main>
  );
}
