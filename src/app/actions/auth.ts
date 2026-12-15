'use server';

import { cookies } from 'next/headers';
import { createAdminSession, createDriverSession } from '@/lib/admin-supabase';

export async function persistAdminSession(
  identity: string,
  password: string,
): Promise<{ error: string | null }> {
  return createAdminSession(identity, password);
}

export async function persistDriverSession(
  identity: string,
  password: string,
): Promise<{ error: string | null }> {
  return createDriverSession(identity, password);
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete('asri-user-session');
}

export async function clearDriverSession(): Promise<void> {
  const store = await cookies();
  store.delete('asri-user-session');
}
