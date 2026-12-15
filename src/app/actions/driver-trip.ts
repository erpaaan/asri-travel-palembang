'use server';

import { revalidatePath } from 'next/cache';
import { getDriverSupabaseClient } from '@/lib/admin-supabase';

type TripTransition = 'depart' | 'complete';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function transitionDriverTrip(
  scheduleId: string,
  transition: TripTransition,
): Promise<{ error: string | null }> {
  const driver = await getDriverSupabaseClient();
  if (!driver.client) return { error: driver.error };
  if (!uuidPattern.test(scheduleId)) return { error: 'ID jadwal tidak valid.' };
  if (transition !== 'depart' && transition !== 'complete') {
    return { error: 'Perintah perjalanan tidak valid.' };
  }

  const { data: schedule, error: scheduleError } = await driver.client
    .from('schedules')
    .select('id')
    .eq('id', scheduleId)
    .eq('driver_id', driver.userId)
    .maybeSingle();

  if (scheduleError) return { error: scheduleError.message };
  if (!schedule) return { error: 'Jadwal ini tidak ditugaskan kepada akun driver Anda.' };

  const { error } = await driver.client.rpc('transition_driver_trip', {
    p_schedule_id: scheduleId,
    p_driver_id: driver.userId,
    p_transition: transition,
  });

  if (error) return { error: error.message };

  revalidatePath('/driver');
  revalidatePath('/pelanggan');
  revalidatePath('/admin');
  revalidatePath('/admin/jadwal-armada');
  revalidatePath('/owner');
  return { error: null };
}
