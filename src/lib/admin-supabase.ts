import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/supabase';

const sessionCookie = 'asri-user-session';
const sessionLifetimeSeconds = 60 * 60 * 12;

type UserSession = {
  userId: string;
  expiresAt: number;
};

function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isSupabaseConfigured || !url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

function createSessionToken(userId: string, signingKey: string): string {
  const payload = Buffer.from(JSON.stringify({
    userId,
    expiresAt: Date.now() + sessionLifetimeSeconds * 1000,
  })).toString('base64url');
  const signature = createHmac('sha256', signingKey).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifySessionToken(token: string, signingKey: string): UserSession | null {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = createHmac('sha256', signingKey).update(payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as UserSession;
    if (
      typeof session.userId !== 'string' ||
      !session.userId ||
      typeof session.expiresAt !== 'number' ||
      session.expiresAt <= Date.now()
    ) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

async function createRoleSession(
  identity: string,
  password: string,
  role: 'admin' | 'driver',
): Promise<{ error: string | null }> {
  const client = getServiceClient();
  const signingKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!client || !signingKey) {
    return { error: 'Atur SUPABASE_SERVICE_ROLE_KEY di .env.local untuk mengaktifkan sesi admin.' };
  }

  const cleanIdentity = identity.trim();
  const cleanUsername = cleanIdentity.toLowerCase();
  const { data: usernameUser, error: usernameError } = await client
    .from('users')
    .select('id, password, role')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (usernameError) return { error: `Gagal memeriksa akun: ${usernameError.message}` };

  let user = usernameUser;
  if (!user) {
    const { data: phoneUser, error: phoneError } = await client
      .from('users')
      .select('id, password, role')
      .eq('no_hp', cleanIdentity)
      .maybeSingle();

    if (phoneError) return { error: `Gagal memeriksa akun: ${phoneError.message}` };
    user = phoneUser;
  }

  if (!user || String(user.password).trim() !== password.trim()) {
    return { error: 'Identitas akun atau kata sandi tidak sesuai.' };
  }
  if (user.role !== role) {
    return {
      error: role === 'admin'
        ? 'Hanya role admin yang dapat mengelola armada dan jadwal.'
        : 'Hanya role driver yang dapat mengakses portal driver.',
    };
  }

  const store = await cookies();
  store.set(sessionCookie, createSessionToken(String(user.id), signingKey), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionLifetimeSeconds,
  });
  return { error: null };
}

export async function createAdminSession(
  identity: string,
  password: string,
): Promise<{ error: string | null }> {
  return createRoleSession(identity, password, 'admin');
}

export async function createDriverSession(
  identity: string,
  password: string,
): Promise<{ error: string | null }> {
  return createRoleSession(identity, password, 'driver');
}

export async function getAdminSupabaseClient(): Promise<
  { client: SupabaseClient; error: null } | { client: null; error: string }
> {
  const signingKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const client = getServiceClient();
  if (!client || !signingKey) {
    return {
      client: null,
      error: 'Atur SUPABASE_SERVICE_ROLE_KEY di .env.local untuk mengelola armada dan jadwal.',
    };
  }

  const token = (await cookies()).get(sessionCookie)?.value;
  const session = token ? verifySessionToken(token, signingKey) : null;
  if (!session) {
    return { client: null, error: 'Silakan masuk dengan akun admin terlebih dahulu.' };
  }

  const { data: user, error } = await client
    .from('users')
    .select('role')
    .eq('id', session.userId)
    .maybeSingle();

  if (error) return { client: null, error: `Gagal memverifikasi role akun: ${error.message}` };
  if (user?.role !== 'admin') {
    return { client: null, error: 'Akun ini tidak memiliki akses admin.' };
  }

  return { client, error: null };
}

export async function getDriverSupabaseClient(): Promise<
  { client: SupabaseClient; userId: string; error: null } |
  { client: null; userId: null; error: string }
> {
  const signingKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const client = getServiceClient();
  if (!client || !signingKey) {
    return {
      client: null,
      userId: null,
      error: 'Atur SUPABASE_SERVICE_ROLE_KEY di .env.local untuk mengelola status perjalanan.',
    };
  }

  const token = (await cookies()).get(sessionCookie)?.value;
  const session = token ? verifySessionToken(token, signingKey) : null;
  if (!session) {
    return { client: null, userId: null, error: 'Silakan masuk dengan akun driver terlebih dahulu.' };
  }

  const { data: user, error } = await client
    .from('users')
    .select('role')
    .eq('id', session.userId)
    .maybeSingle();

  if (error) {
    return { client: null, userId: null, error: `Gagal memverifikasi role akun: ${error.message}` };
  }
  if (user?.role !== 'driver') {
    return { client: null, userId: null, error: 'Akun ini tidak memiliki akses driver.' };
  }

  return { client, userId: session.userId, error: null };
}
