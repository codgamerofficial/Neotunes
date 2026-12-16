import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import {
  completeGoogleOAuthUrl,
  resendSignupVerification,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '@/services/auth';
import { usePlayerStore } from '@/store/playerStore';

type AuthMode = 'signin' | 'signup' | 'forgot';

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export default function AuthScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; oauthCallback?: string }>();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const updateProfile = usePlayerStore((s) => s.updateProfile);
  const showToast = usePlayerStore((s) => s.showToast);

  const initialMode: AuthMode =
    params.mode === 'signup'
      ? 'signup'
      : params.mode === 'forgot'
        ? 'forgot'
        : 'signin';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const accent = ACCENT_PRESETS[accentKey];

  useEffect(() => {
    if (params.mode === 'signup' || params.mode === 'signin' || params.mode === 'forgot') {
      setMode(params.mode);
    }
  }, [params.mode]);

  useEffect(() => {
    const rawCallback = typeof params.oauthCallback === 'string' ? params.oauthCallback : '';
    if (!rawCallback) return;
    let alive = true;
    setGoogleLoading(true);
    completeGoogleOAuthUrl(rawCallback)
      .then((res) => {
        if (!alive) return;
        if (res.ok && res.profile) {
          updateProfile(res.profile);
          showToast(`Signed in as ${res.profile.name}`);
          router.replace('/(tabs)');
        } else {
          setErrorMsg(res.error || 'Could not verify Google sign-in.');
        }
      })
      .finally(() => {
        if (alive) setGoogleLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [params.oauthCallback, router, showToast, updateProfile]);

  const switchMode = (nextMode: AuthMode) => {
    Haptics.selectionAsync().catch(() => {});
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingVerifyEmail(null);
  };

  const handleGoogleAuth = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setErrorMsg(null);
    setSuccessMsg(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok || !res.profile) {
        setErrorMsg(res.error || 'Could not sign in with Google.');
        return;
      }
      updateProfile(res.profile);
      showToast(`Signed in as ${res.profile.name}`);
      router.replace('/(tabs)');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleResend = async () => {
    const target = (pendingVerifyEmail || email).trim();
    if (!isValidEmail(target)) {
      setErrorMsg('Enter a valid email address first.');
      return;
    }
    setResending(true);
    setErrorMsg(null);
    try {
      const res = await resendSignupVerification(target);
      if (!res.ok) {
        setErrorMsg(res.error || 'Failed to resend confirmation email.');
      } else {
        setSuccessMsg(res.message || `Verification link sent to ${target}.`);
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode !== 'forgot') {
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters long.');
        return;
      }
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setErrorMsg('Please enter your display name.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords don't match.");
        return;
      }
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSubmitting(true);

    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(trimmedEmail, password);
        if (!res.ok || !res.profile) {
          if (res.emailNotConfirmed) {
            setPendingVerifyEmail(trimmedEmail);
          }
          setErrorMsg(res.error || 'Unable to sign in.');
          return;
        }
        updateProfile(res.profile);
        showToast(`Welcome back, ${res.profile.name}`);
        router.replace('/(tabs)');
      } else if (mode === 'signup') {
        const res = await signUpWithEmail(name, trimmedEmail, password);
        if (!res.ok) {
          setErrorMsg(res.error || 'Unable to create account.');
          return;
        }
        if (res.profile) {
          updateProfile(res.profile);
          showToast(`Account created — welcome ${res.profile.name}`);
          router.replace('/(tabs)');
          return;
        }
        setPendingVerifyEmail(trimmedEmail);
        setSuccessMsg(
          res.message ||
            `Verification link sent to ${trimmedEmail}. Confirm your email, then sign in.`
        );
        setMode('signin');
        setPassword('');
        setConfirmPassword('');
      } else if (mode === 'forgot') {
        const res = await sendPasswordReset(trimmedEmail);
        if (!res.ok) {
          setErrorMsg(res.error || 'Could not send reset email.');
        } else {
          setSuccessMsg(res.message || `Reset link sent to ${trimmedEmail}.`);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const titleText =
    mode === 'signin'
      ? 'Welcome back'
      : mode === 'signup'
        ? 'Create your Studio ID'
        : 'Reset password';

  const subtitleText =
    mode === 'signin'
      ? 'Sign in with the same NeoTunes account you use on Windows, iOS & Web.'
      : mode === 'signup'
        ? 'Register a real NeoTunes account to unlock cloud sync across all your devices.'
        : 'Enter your registered email and we will send you a password recovery link.';

  const busy = submitting || googleLoading;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <LinearGradient
        colors={['#120B18', COLORS.bg, '#07131A']}
        locations={[0, 0.48, 1]}
        style={StyleSheet.absoluteFill}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Top Navigation */}
          <View style={styles.topRow}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
            <View style={styles.brandCenter}>
              <BrandMark size={28} />
              <Text style={styles.brandWordmark}>NEOTUNES</Text>
            </View>
            <View style={styles.backSpacer} />
          </View>

          {/* Hero Copy */}
          <View style={styles.heroBlock}>
            <View style={styles.syncPill}>
              <Ionicons name="cloud-done-outline" size={13} color="#00E5FF" />
              <Text style={styles.syncPillText}>CROSS-PLATFORM SUPABASE ID</Text>
            </View>
            <Text style={styles.title}>{titleText}</Text>
            <Text style={styles.subtitle}>{subtitleText}</Text>
          </View>

          {/* Segmented Mode Tabs */}
          {mode !== 'forgot' && (
            <View style={styles.modeTabs}>
              <TouchableOpacity
                onPress={() => switchMode('signin')}
                style={[styles.modeTab, mode === 'signin' && styles.modeTabActive]}
              >
                <Text
                  style={[styles.modeTabText, mode === 'signin' && styles.modeTabTextActive]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => switchMode('signup')}
                style={[styles.modeTab, mode === 'signup' && styles.modeTabActive]}
              >
                <Text
                  style={[styles.modeTabText, mode === 'signup' && styles.modeTabTextActive]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Feedback Banners */}
          {errorMsg && (
            <View style={styles.errorBanner}>
              <View style={styles.bannerRow}>
                <Ionicons name="alert-circle" size={17} color="#FF7A72" />
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
              {pendingVerifyEmail && (
                <TouchableOpacity
                  onPress={handleResend}
                  disabled={resending}
                  style={styles.resendChip}
                >
                  <Ionicons name="mail-open-outline" size={14} color="#FFD2CF" />
                  <Text style={styles.resendChipText}>
                    {resending ? 'Sending verification…' : 'Resend verification email'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {successMsg && (
            <View style={styles.successBanner}>
              <View style={styles.bannerRow}>
                <Ionicons name="checkmark-circle" size={17} color="#58E877" />
                <Text style={styles.successBannerText}>{successMsg}</Text>
              </View>
              {pendingVerifyEmail && !errorMsg && (
                <TouchableOpacity
                  onPress={handleResend}
                  disabled={resending}
                  style={[styles.resendChip, styles.resendChipSuccess]}
                >
                  <Ionicons name="refresh" size={14} color="#C9FFD5" />
                  <Text style={[styles.resendChipText, { color: '#C9FFD5' }]}>
                    {resending ? 'Resending…' : 'Resend verification email'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Google OAuth CTA */}
          {mode !== 'forgot' && (
            <>
              <TouchableOpacity
                activeOpacity={0.86}
                disabled={busy}
                onPress={handleGoogleAuth}
                style={[styles.googleBtn, busy && { opacity: 0.6 }]}
              >
                {googleLoading ? (
                  <ActivityIndicator size="small" color="#00E5FF" />
                ) : (
                  <Ionicons name="logo-google" size={18} color="#FFFFFF" />
                )}
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerLabel}>OR WITH EMAIL</Text>
                <View style={styles.dividerLine} />
              </View>
            </>
          )}

          {/* Form Fields */}
          <View style={styles.form}>
            {mode === 'signup' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Display Name</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="person-outline" size={17} color={COLORS.textMuted} />
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="e.g. Saswata"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="words"
                    autoComplete="name"
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email Address</Text>
              <View style={styles.inputRow}>
                <Ionicons name="mail-outline" size={17} color={COLORS.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  style={styles.input}
                />
              </View>
            </View>

            {mode !== 'forgot' && (
              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Password</Text>
                  {mode === 'signin' && (
                    <TouchableOpacity onPress={() => switchMode('forgot')}>
                      <Text style={styles.forgotLink}>Forgot password?</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={styles.inputRow}>
                  <Ionicons name="lock-closed-outline" size={17} color={COLORS.textMuted} />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.textMuted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete={mode === 'signin' ? 'password' : 'new-password'}
                    style={styles.input}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((prev) => !prev)}
                    style={styles.eyeBtn}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={COLORS.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {mode === 'signup' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Confirm Password</Text>
                <View style={styles.inputRow}>
                  <Ionicons name="shield-checkmark-outline" size={17} color={COLORS.textMuted} />
                  <TextInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="••••••••"
                    placeholderTextColor={COLORS.textMuted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    style={styles.input}
                  />
                </View>
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.9}
              disabled={busy}
              onPress={handleSubmit}
              style={[
                styles.submitBtn,
                { backgroundColor: accent.primary },
                busy && { opacity: 0.65 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={accent.onPrimary} />
              ) : (
                <>
                  <Text style={[styles.submitText, { color: accent.onPrimary }]}>
                    {mode === 'signin'
                      ? 'SIGN IN TO NEOTUNES'
                      : mode === 'signup'
                        ? 'CREATE FREE ACCOUNT'
                        : 'SEND RESET LINK'}
                  </Text>
                  <Ionicons name="arrow-forward" size={17} color={accent.onPrimary} />
                </>
              )}
            </TouchableOpacity>
          </View>

          {mode === 'forgot' && (
            <TouchableOpacity onPress={() => switchMode('signin')} style={styles.switchBtn}>
              <Text style={styles.switchText}>
                Remembered your password?{' '}
                <Text style={{ color: '#00E5FF', fontWeight: '800' }}>Back to Sign In</Text>
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.replace('/(tabs)')}
            style={styles.guestBtn}
          >
            <Text style={styles.guestText}>Continue listening as Guest →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 32,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpacer: {
    width: 40,
  },
  brandCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandWordmark: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  heroBlock: {
    marginBottom: 20,
    gap: 8,
  },
  syncPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.25)',
  },
  syncPillText: {
    color: '#8FF4FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  modeTabs: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
  },
  modeTabText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  modeTabTextActive: {
    color: '#05070B',
    fontWeight: '900',
  },
  errorBanner: {
    padding: 13,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.34)',
    marginBottom: 14,
    gap: 10,
  },
  successBanner: {
    padding: 13,
    borderRadius: 16,
    backgroundColor: 'rgba(50, 215, 75, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(50, 215, 75, 0.34)',
    marginBottom: 14,
    gap: 10,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  errorBannerText: {
    flex: 1,
    color: '#FFD2CF',
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  successBannerText: {
    flex: 1,
    color: '#C9FFD5',
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
  },
  resendChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 69, 58, 0.22)',
  },
  resendChipSuccess: {
    backgroundColor: 'rgba(50, 215, 75, 0.22)',
  },
  resendChipText: {
    color: '#FFD2CF',
    fontSize: 12,
    fontWeight: '700',
  },
  googleBtn: {
    height: 50,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  googleBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.borderStrong,
  },
  dividerLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  form: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  forgotLink: {
    color: '#00E5FF',
    fontSize: 12,
    fontWeight: '700',
  },
  inputRow: {
    height: 50,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14.5,
    height: '100%',
  },
  eyeBtn: {
    paddingLeft: 8,
    height: '100%',
    justifyContent: 'center',
  },
  submitBtn: {
    height: 52,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
  },
  submitText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  switchBtn: {
    alignItems: 'center',
    marginTop: 18,
  },
  switchText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
  },
  guestBtn: {
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 10,
  },
  guestText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
});
