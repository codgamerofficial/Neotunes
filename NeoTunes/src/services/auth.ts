import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { API_BASE_URL } from '@/services/api';
import type { UserProfile } from '@/types/music';

WebBrowser.maybeCompleteAuthSession();

const SUPABASE_CONFIG_CACHE_KEY = 'neotunes_supabase_cfg_v1';

interface SupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

interface SupabaseUserPayload {
  id?: string;
  email?: string;
  identities?: unknown[];
  user_metadata?: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

interface SupabaseAuthResponse {
  access_token?: string;
  refresh_token?: string;
  user?: SupabaseUserPayload;
  id?: string;
  email?: string;
  identities?: unknown[];
  user_metadata?: SupabaseUserPayload['user_metadata'];
  error?: string;
  error_description?: string;
  error_code?: string;
  msg?: string;
  message?: string;
}

export interface AuthActionResult {
  ok: boolean;
  profile?: UserProfile;
  requiresEmailConfirmation?: boolean;
  emailNotConfirmed?: boolean;
  message?: string;
  error?: string;
}

let cachedConfig: { value: SupabaseConfig; fetchedAt: number } | null = null;

function isValidSupabaseConfig(cfg: Partial<SupabaseConfig> | null | undefined): cfg is SupabaseConfig {
  if (!cfg?.supabaseUrl || !cfg?.supabaseAnonKey) return false;
  return (
    cfg.supabaseUrl.startsWith('https://') &&
    !cfg.supabaseUrl.includes('placeholder') &&
    !cfg.supabaseAnonKey.includes('placeholder')
  );
}

export async function getSupabaseConfig(): Promise<SupabaseConfig | null> {
  if (cachedConfig && Date.now() - cachedConfig.fetchedAt < 5 * 60_000) {
    return cachedConfig.value;
  }

  const envUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim();
  const envKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (isValidSupabaseConfig({ supabaseUrl: envUrl, supabaseAnonKey: envKey })) {
    cachedConfig = { value: { supabaseUrl: envUrl, supabaseAnonKey: envKey }, fetchedAt: Date.now() };
    return cachedConfig.value;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(`${API_BASE_URL}/api/auth/config`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        configured?: boolean;
        supabaseUrl?: string;
        supabaseAnonKey?: string;
      };
      if (isValidSupabaseConfig(json)) {
        const value = { supabaseUrl: json.supabaseUrl, supabaseAnonKey: json.supabaseAnonKey };
        cachedConfig = { value, fetchedAt: Date.now() };
        AsyncStorage.setItem(SUPABASE_CONFIG_CACHE_KEY, JSON.stringify(value)).catch(() => {});
        return value;
      }
    }
  } catch {
    // Fallback to cached local config if offline
  }

  try {
    const raw = await AsyncStorage.getItem(SUPABASE_CONFIG_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      if (isValidSupabaseConfig(parsed)) {
        cachedConfig = { value: parsed, fetchedAt: Date.now() };
        return parsed;
      }
    }
  } catch {
    // Ignore cache read error
  }

  return null;
}

function buildProfileFromSupabase(
  user: SupabaseUserPayload | undefined,
  tokens: { accessToken?: string; refreshToken?: string; provider: 'email' | 'google' }
): UserProfile {
  const email = (user?.email || '').trim();
  const rawName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    (email ? email.split('@')[0] : 'Neo Member');
  const name = rawName.trim() || 'Neo Member';
  const handle =
    name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 20) || 'neolistener';

  return {
    id: user?.id,
    name,
    handle,
    email,
    bio: '24-Bit / 96kHz Spatial Listener',
    avatarUrl: user?.user_metadata?.avatar_url || user?.user_metadata?.picture || undefined,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    provider: tokens.provider,
    signedIn: true,
  };
}

function formatGoTrueError(payload: SupabaseAuthResponse | null, fallback: string): string {
  const raw =
    payload?.error_description ||
    payload?.msg ||
    payload?.message ||
    payload?.error ||
    fallback;
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address first. Check your inbox or tap Resend below.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute and try again.';
  }
  return raw;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable. Check your connection.' };
  }

  try {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = (await res.json().catch(() => null)) as SupabaseAuthResponse | null;
    if (!res.ok || !data?.access_token) {
      const errCode = (data?.error_code || data?.msg || '').toLowerCase();
      return {
        ok: false,
        emailNotConfirmed: errCode.includes('email_not_confirmed') || errCode.includes('email not confirmed'),
        error: formatGoTrueError(data, 'Unable to sign in.'),
      };
    }

    const profile = buildProfileFromSupabase(data.user, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      provider: 'email',
    });
    return { ok: true, profile };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during sign-in.',
    };
  }
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable. Check your connection.' };
  }

  try {
    const emailRedirectTo = `${API_BASE_URL}/auth/callback?next=/auth`;
    const res = await fetch(
      `${cfg.supabaseUrl}/auth/v1/signup?redirect_to=${encodeURIComponent(emailRedirectTo)}`,
      {
        method: 'POST',
        headers: {
          apikey: cfg.supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          data: { full_name: name.trim() },
        }),
      }
    );
    const data = (await res.json().catch(() => null)) as SupabaseAuthResponse | null;
    if (!res.ok) {
      return { ok: false, error: formatGoTrueError(data, 'Unable to create account.') };
    }

    const returnedUser: SupabaseUserPayload | undefined =
      data?.user || (data?.id ? { id: data.id, email: data.email, identities: data.identities, user_metadata: data.user_metadata } : undefined);

    if (returnedUser && Array.isArray(returnedUser.identities) && returnedUser.identities.length === 0) {
      return {
        ok: false,
        error: 'An account already exists with this email. Sign in instead.',
      };
    }

    if (data?.access_token && returnedUser) {
      const profile = buildProfileFromSupabase(
        {
          ...returnedUser,
          user_metadata: {
            ...returnedUser.user_metadata,
            full_name: returnedUser.user_metadata?.full_name || name.trim(),
          },
        },
        {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          provider: 'email',
        }
      );
      return { ok: true, profile };
    }

    return {
      ok: true,
      requiresEmailConfirmation: true,
      message: `Account created! Check ${email.trim()} to verify your email, then sign in.`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during sign-up.',
    };
  }
}

export async function resendSignupVerification(email: string): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable.' };
  }

  try {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/resend`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'signup',
        email: email.trim(),
      }),
    });
    const data = (await res.json().catch(() => null)) as SupabaseAuthResponse | null;
    if (!res.ok) {
      return { ok: false, error: formatGoTrueError(data, 'Could not resend verification email.') };
    }
    return { ok: true, message: `Verification email resent to ${email.trim()}.` };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not resend verification email.',
    };
  }
}

export async function sendPasswordReset(email: string): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable.' };
  }

  try {
    const redirectTo = `${API_BASE_URL}/auth/callback?next=${encodeURIComponent('/auth?mode=reset')}`;
    const res = await fetch(
      `${cfg.supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
      {
        method: 'POST',
        headers: {
          apikey: cfg.supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: email.trim() }),
      }
    );
    const data = (await res.json().catch(() => null)) as SupabaseAuthResponse | null;
    if (!res.ok) {
      return { ok: false, error: formatGoTrueError(data, 'Could not send reset email.') };
    }
    return {
      ok: true,
      message: `Password reset link sent to ${email.trim()}.`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error sending password reset.',
    };
  }
}

function parseOAuthParamsFromUrl(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const [, afterQuestion] = url.split('?');
  const queryPart = afterQuestion ? afterQuestion.split('#')[0] : '';
  const hashPart = url.includes('#') ? url.split('#')[1] : '';

  for (const chunk of [queryPart, hashPart]) {
    if (!chunk) continue;
    for (const pair of chunk.split('&')) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx <= 0) continue;
      const k = decodeURIComponent(pair.slice(0, eqIdx));
      const v = decodeURIComponent(pair.slice(eqIdx + 1).replace(/\+/g, ' '));
      params[k] = v;
    }
  }
  return params;
}

export async function completeGoogleOAuthUrl(url: string): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable. Check your connection.' };
  }

  try {
    const params = parseOAuthParamsFromUrl(url);
    if (params.error || params.error_description) {
      return { ok: false, error: params.error_description || params.error };
    }

    const accessToken = params.access_token;
    const refreshToken = params.refresh_token;
    if (!accessToken) {
      return { ok: false, error: 'Missing session token from Google sign-in response.' };
    }

    const userRes = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const userPayload = (await userRes.json().catch(() => null)) as SupabaseUserPayload | null;
    if (!userRes.ok || !userPayload) {
      return { ok: false, error: 'Could not verify Google account profile with Supabase.' };
    }

    const profile = buildProfileFromSupabase(userPayload, {
      accessToken,
      refreshToken,
      provider: 'google',
    });
    return { ok: true, profile };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google sign-in verification failed.',
    };
  }
}

export async function signInWithGoogle(): Promise<AuthActionResult> {
  const cfg = await getSupabaseConfig();
  if (!cfg) {
    return { ok: false, error: 'Authentication server is unreachable. Check your connection.' };
  }

  let capturedCallbackUrl: string | null = null;
  const sub = Linking.addEventListener('url', (event) => {
    if (event?.url && (event.url.includes('access_token=') || event.url.includes('error='))) {
      capturedCallbackUrl = event.url;
    }
  });

  try {
    const appReturnUrl = Linking.createURL('auth/callback');
    const bridgeRedirectTo = `${API_BASE_URL}/auth/callback?mobile=1&app_redirect=${encodeURIComponent(appReturnUrl)}`;
    const authUrl =
      `${cfg.supabaseUrl}/auth/v1/authorize?provider=google` +
      `&redirect_to=${encodeURIComponent(bridgeRedirectTo)}` +
      `&prompt=select_account`;

    const result = await WebBrowser.openAuthSessionAsync(authUrl, appReturnUrl);

    let resolvedUrl: string | null =
      result.type === 'success' && result.url ? result.url : capturedCallbackUrl;

    // On some Android OEM browsers, Custom Tabs emits dismiss slightly before Linking delivers the intent URL
    if (!resolvedUrl && result.type === 'dismiss') {
      await new Promise((r) => setTimeout(r, 350));
      resolvedUrl = capturedCallbackUrl;
    }

    if (!resolvedUrl) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        return { ok: false, error: 'Google sign-in was cancelled.' };
      }
      return { ok: false, error: 'Google sign-in did not complete.' };
    }

    return completeGoogleOAuthUrl(resolvedUrl);
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Google sign-in failed.',
    };
  } finally {
    sub.remove();
  }
}

export async function refreshSupabaseSession(
  refreshToken: string,
  provider: 'email' | 'google' = 'email'
): Promise<UserProfile | null> {
  const cfg = await getSupabaseConfig();
  if (!cfg || !refreshToken) return null;

  try {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as SupabaseAuthResponse | null;
    if (!data?.access_token || !data.user) return null;
    return buildProfileFromSupabase(data.user, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      provider,
    });
  } catch {
    return null;
  }
}

export async function signOutSupabase(accessToken?: string): Promise<void> {
  if (!accessToken) return;
  const cfg = await getSupabaseConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.supabaseUrl}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Ignore logout errors on unreachable networks
  }
}
