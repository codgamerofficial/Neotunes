'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Disc3,
} from 'lucide-react';
import { createClientBrowser } from '@/lib/supabase-browser';
import { useSettingsStore } from '@/store/settings-store';
import NeoTuneLogo from '@/components/navigation/NeoTuneLogo';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset';

const isValidEmail = (str: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str.trim());

function syncWebUserProfile(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, any>;
}) {
  const email = user.email || '';
  const displayName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (email ? email.split('@')[0] : 'Neo Member');
  const avatarUrl =
    user.user_metadata?.avatar_url || user.user_metadata?.picture || '';
  const username = displayName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20) || 'listener';

  try {
    localStorage.setItem(
      'neotunes_user',
      JSON.stringify({
        id: user.id,
        email,
        name: displayName,
        avatar_url: avatarUrl,
      })
    );
  } catch {
    // Ignore storage quota errors
  }

  try {
    useSettingsStore.getState().updateProfile({
      displayName,
      username,
      avatarUrl,
    });
  } catch {
    // Non-critical store sync
  }
}

function formatSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not verified yet. Check your inbox or resend the verification email below.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  return message;
}

function AuthContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const resolveInitialMode = (): AuthMode => {
    const paramMode = searchParams.get('mode');
    if (
      paramMode === 'signup' ||
      paramMode === 'signin' ||
      paramMode === 'forgot' ||
      paramMode === 'reset'
    ) {
      return paramMode;
    }
    if (pathname?.endsWith('/signup')) return 'signup';
    return 'signin';
  };

  const [mode, setMode] = useState<AuthMode>(resolveInitialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [awaitingVerificationEmail, setAwaitingVerificationEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (
      paramMode === 'signup' ||
      paramMode === 'signin' ||
      paramMode === 'forgot' ||
      paramMode === 'reset'
    ) {
      setMode(paramMode);
    } else if (pathname?.endsWith('/signup')) {
      setMode('signup');
    } else if (pathname?.endsWith('/login')) {
      setMode('signin');
    }

    const urlError = searchParams.get('error');
    if (urlError) {
      setErrorMessage(
        urlError === 'auth_callback_failed'
          ? 'Sign-in callback could not be verified. Please try signing in again.'
          : decodeURIComponent(urlError)
      );
    }
  }, [pathname, searchParams]);

  // Listen for recovery / OAuth hash session arrivals
  useEffect(() => {
    const supabase = createClientBrowser();

    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      if (hash.includes('type=recovery')) {
        setMode('reset');
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setSuccessMessage('Identity verified. Choose your new password below.');
        return;
      }
      if (event === 'SIGNED_IN' && session?.user) {
        syncWebUserProfile(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
    setAwaitingVerificationEmail(null);
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setOauthLoading(true);
    try {
      const supabase = createClientBrowser();
      const redirectTo = `${window.location.origin}/auth/callback?next=/`;
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (error) {
        setErrorMessage(formatSupabaseAuthError(error.message));
        setOauthLoading(false);
        return;
      }
      if (data?.url) {
        window.location.assign(data.url);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to start Google Sign-In.'
      );
      setOauthLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (awaitingVerificationEmail || email).trim();
    if (!isValidEmail(targetEmail)) {
      setErrorMessage('Enter a valid email address to resend verification.');
      return;
    }
    setResendLoading(true);
    setErrorMessage(null);
    try {
      const supabase = createClientBrowser();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/auth/preferences`,
        },
      });
      if (error) {
        setErrorMessage(formatSupabaseAuthError(error.message));
      } else {
        setSuccessMessage(`Verification email resent to ${targetEmail}.`);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not resend verification email.'
      );
    } finally {
      setResendLoading(false);
    }
  };

  const handleAuth = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();

    if (mode !== 'reset') {
      if (!trimmedEmail) {
        setErrorMessage('Enter your email address.');
        return;
      }
      if (!isValidEmail(trimmedEmail)) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
    }

    if (mode !== 'forgot' && !password) {
      setErrorMessage('Enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setErrorMessage('Enter your display name.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords don't match.");
        return;
      }
    }

    if (mode === 'reset') {
      if (password.length < 6) {
        setErrorMessage('New password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage("Passwords don't match.");
        return;
      }
    }

    setLoading(true);
    const supabase = createClientBrowser();

    try {
      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setAwaitingVerificationEmail(trimmedEmail);
          }
          setErrorMessage(formatSupabaseAuthError(error.message));
          setLoading(false);
          return;
        }

        if (data?.user) {
          syncWebUserProfile(data.user);
          router.push('/');
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: name.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/auth/preferences`,
          },
        });

        if (error) {
          setErrorMessage(formatSupabaseAuthError(error.message));
          setLoading(false);
          return;
        }

        if (
          data?.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setErrorMessage(
            'An account already exists with this email. Sign in or reset your password.'
          );
          setLoading(false);
          return;
        }

        if (data?.session && data.user) {
          syncWebUserProfile(data.user);
          setSuccessMessage('Account created! Personalizing your soundstage…');
          setTimeout(() => router.push('/auth/preferences'), 600);
          return;
        }

        if (data?.user) {
          setAwaitingVerificationEmail(trimmedEmail);
          setSuccessMessage(
            `Account created! We sent a verification link to ${trimmedEmail}. Confirm your email, then sign in.`
          );
          setMode('signin');
          setPassword('');
          setConfirmPassword('');
        }
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/auth?mode=reset')}`,
        });

        if (error) {
          setErrorMessage(formatSupabaseAuthError(error.message));
        } else {
          setSuccessMessage(`Password reset link sent to ${trimmedEmail}. Check your inbox.`);
        }
      } else if (mode === 'reset') {
        const { data, error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMessage(formatSupabaseAuthError(error.message));
        } else {
          if (data?.user) syncWebUserProfile(data.user);
          setSuccessMessage('Password updated! Redirecting to your NeoTunes library…');
          setTimeout(() => router.push('/'), 800);
        }
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Network error while connecting to authentication service.'
      );
    } finally {
      setLoading(false);
    }
  };

  const titleCopy =
    mode === 'signin'
      ? 'Welcome back'
      : mode === 'signup'
        ? 'Create your Studio ID'
        : mode === 'reset'
          ? 'Set a new password'
          : 'Reset your password';

  const subtitleCopy =
    mode === 'signin'
      ? 'Sign in to sync your liked songs, playlists & listening history across Android, Windows, iOS & Web.'
      : mode === 'signup'
        ? 'One free NeoTunes account unlocks cloud library sync and 24-bit spatial audio across all devices.'
        : mode === 'reset'
          ? 'Choose a strong password for your NeoTunes account.'
          : 'Enter your registered email and we will send you a secure recovery link.';

  return (
    <div className="relative flex flex-col justify-between min-h-screen w-full bg-[#05070B] text-[#F5F5F7] overflow-hidden font-sans select-none px-5 py-6 sm:p-8 pr-[max(20px,var(--desktop-caption-right,20px))]">
      {/* Ambient Liquid Glass Studio Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <div className="absolute -top-32 left-1/4 h-[420px] w-[420px] rounded-full bg-[var(--keyColor)]/18 blur-[130px]" />
        <div className="absolute -bottom-36 right-1/5 h-[420px] w-[420px] rounded-full bg-[#00E5FF]/14 blur-[140px]" />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      {/* Top Bar */}
      <header className="flex items-center justify-between w-full max-w-5xl mx-auto z-10 pt-[max(4px,var(--desktop-caption-top,4px))]">
        <NeoTuneLogo size="md" showText onClick={() => router.push('/welcome')} />
        <Link
          href="/welcome"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-white/75 hover:text-white hover:bg-white/10 transition-all"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Welcome
        </Link>
      </header>

      {/* Center Card */}
      <main className="w-full max-w-md mx-auto my-auto py-8 z-10">
        <div className="rounded-[28px] bg-[#0D1018]/85 border border-white/[0.12] backdrop-blur-2xl p-6 sm:p-8 shadow-[0_30px_80px_rgba(0,0,0,0.65)] space-y-6">
          {/* Header & Mode Pill */}
          <div className="space-y-2.5 text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
              <Disc3 className="h-3 w-3 animate-spin [animation-duration:8s]" />
              Cross-Platform Cloud ID
            </div>
            <h1 className="text-2xl sm:text-[28px] font-black tracking-tight text-white">
              {titleCopy}
            </h1>
            <p className="text-xs leading-relaxed text-white/60 max-w-sm mx-auto">
              {subtitleCopy}
            </p>
          </div>

          {/* Mode Tabs (Sign In / Sign Up) */}
          {(mode === 'signin' || mode === 'signup') && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-[#05070B] shadow-md'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-[#05070B] shadow-md'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Feedback Banners */}
          {errorMessage && (
            <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-red-500/12 border border-red-500/30 text-red-200 text-xs leading-relaxed">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              {awaitingVerificationEmail && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resendLoading}
                  className="self-start inline-flex items-center gap-1.5 ml-6 px-3 py-1 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-100 font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${resendLoading ? 'animate-spin' : ''}`} />
                  {resendLoading ? 'Sending…' : 'Resend verification email'}
                </button>
              )}
            </div>
          )}

          {successMessage && (
            <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-200 text-xs leading-relaxed">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMessage}</span>
              </div>
              {awaitingVerificationEmail && !errorMessage && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={resendLoading}
                  className="self-start inline-flex items-center gap-1.5 ml-6 px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${resendLoading ? 'animate-spin' : ''}`} />
                  {resendLoading ? 'Resending…' : 'Resend verification link'}
                </button>
              )}
            </div>
          )}

          {/* Google OAuth CTA */}
          {(mode === 'signin' || mode === 'signup') && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={oauthLoading || loading}
                className="w-full h-12 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] text-white font-bold text-sm flex items-center justify-center gap-3 transition-all active:scale-[0.985] disabled:opacity-50 cursor-pointer"
              >
                {oauthLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
                ) : (
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-2H12z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <span className="shrink-0 whitespace-nowrap text-[10px] font-mono uppercase tracking-[0.2em] text-white/45">
                  or email
                </span>
                <div className="h-px flex-1 bg-white/10" />
              </div>
            </>
          )}

          {/* Main Credentials Form */}
          <form onSubmit={handleAuth} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-display-name"
                  className="text-[11px] font-mono font-bold text-white/60 uppercase tracking-wider ml-1"
                >
                  Display Name
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                  <input
                    id="auth-display-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Saswata"
                    autoComplete="name"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-2xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00E5FF] transition-all"
                  />
                </div>
              </div>
            )}

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-[11px] font-mono font-bold text-white/60 uppercase tracking-wider ml-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-2xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00E5FF] transition-all"
                  />
                </div>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between ml-1">
                  <label
                    htmlFor="auth-password"
                    className="text-[11px] font-mono font-bold text-white/60 uppercase tracking-wider"
                  >
                    {mode === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-2xl py-3 pl-10 pr-11 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00E5FF] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-white transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'signup' || mode === 'reset') && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="text-[11px] font-mono font-bold text-white/60 uppercase tracking-wider ml-1"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full bg-white/[0.04] border border-white/[0.12] rounded-2xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00E5FF] transition-all"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || oauthLoading}
              className="w-full h-12 mt-2 rounded-2xl bg-[var(--keyColor)] hover:brightness-110 text-white font-black text-sm tracking-wide flex items-center justify-center gap-2 transition-all active:scale-[0.985] disabled:opacity-50 cursor-pointer shadow-[0_12px_32px_rgba(250,88,106,0.32)]"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>
                    {mode === 'signin'
                      ? 'Sign In'
                      : mode === 'signup'
                        ? 'Create Account'
                        : mode === 'reset'
                          ? 'Update Password'
                          : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Footer Switches */}
          <div className="text-center space-y-2.5 pt-1">
            {(mode === 'forgot' || mode === 'reset') && (
              <p className="text-xs text-white/60">
                Remembered your password?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-white font-bold hover:text-[#00E5FF] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </p>
            )}

            <button
              type="button"
              onClick={() => router.push('/')}
              className="text-xs font-semibold text-white/45 hover:text-white/85 transition-colors cursor-pointer"
            >
              Continue listening as Guest →
            </button>
          </div>
        </div>
      </main>

      {/* Footer Info */}
      <footer className="text-center text-[11px] font-mono text-white/35 max-w-md mx-auto">
        Secured with Supabase Auth •{' '}
        <Link href="/privacy" className="hover:text-white/70 underline underline-offset-4">
          Privacy
        </Link>{' '}
        •{' '}
        <Link href="/terms" className="hover:text-white/70 underline underline-offset-4">
          Terms
        </Link>
      </footer>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#05070B] flex items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-[var(--keyColor)]" />
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
