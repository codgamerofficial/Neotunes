import React, { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type PlatformKey = 'android' | 'windows' | 'ios' | 'web';

const PLATFORM_MODES: Array<{
  id: PlatformKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  trackTitle: string;
  trackArtist: string;
  lyricPrev: string;
  lyricActive: string;
  lyricNext: string;
  badge: string;
  capability: string;
}> = [
  {
    id: 'android',
    label: 'Android',
    icon: 'logo-android',
    accent: '#FA586A',
    trackTitle: 'Midnight Mirage',
    trackArtist: 'NeoTunes Spatial Audio',
    lyricPrev: 'Neon silhouettes across the sky',
    lyricActive: 'Feel every syllable in motion',
    lyricNext: 'Lost inside the crystal frequency',
    badge: 'HI-RES • 24-BIT',
    capability: 'Background DAC service & lockscreen controls',
  },
  {
    id: 'windows',
    label: 'Windows',
    icon: 'desktop-outline',
    accent: '#00E5FF',
    trackTitle: 'Glass Horizon',
    trackArtist: 'Desktop Studio Mode',
    lyricPrev: 'Synchronized with your second display',
    lyricActive: 'Cinema-scale lyrics stage live',
    lyricNext: 'Instant media keys across every window',
    badge: 'DESKTOP • STAGE',
    capability: '2nd-Screen Lyrics Stage & tray controls',
  },
  {
    id: 'ios',
    label: 'iOS',
    icon: 'logo-apple',
    accent: '#C77DFF',
    trackTitle: 'Silk Reverie',
    trackArtist: 'Lossless CoreEngine',
    lyricPrev: 'Handcrafted for tactile fluid glass',
    lyricActive: 'Breathless depth on every beat',
    lyricNext: 'Continuity that follows your flow',
    badge: 'SPATIAL • DOLBY-READY',
    capability: 'Native AVAudioSession & AirPlay clarity',
  },
  {
    id: 'web',
    label: 'Web',
    icon: 'globe-outline',
    accent: '#10B981',
    trackTitle: 'Aurora Pulse',
    trackArtist: 'Cloud AutoMix',
    lyricPrev: 'Seven-band studio DSP in browser',
    lyricActive: 'Listen live in shared Jam rooms',
    lyricNext: 'Zero downloads, instant cloud queue',
    badge: 'CLOUD • 7-BAND DSP',
    capability: 'AutoMix DJ, Live Jam rooms & cloud sync',
  },
];

const EQ_MULTIPLIERS = [0.42, 0.78, 1.0, 0.64, 0.88, 0.54, 0.92, 0.48];

export default function WelcomeScreen() {
  const router = useRouter();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const profile = usePlayerStore((s) => s.profile);
  const accent = ACCENT_PRESETS[accentKey];

  const [activeIdx, setActiveIdx] = useState(0);
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(
      withTiming(360, { duration: 16000, easing: Easing.linear }),
      -1,
      false
    );
    pulse.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [pulse, spin]);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % PLATFORM_MODES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const vinylStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.25,
    transform: [{ scale: 0.96 + pulse.value * 0.08 }],
  }));

  const currentMode = PLATFORM_MODES[activeIdx];
  const stageWidth = useMemo(() => Math.min(SCREEN_WIDTH - 40, 380), []);

  const goGuest = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.replace('/(tabs)');
  };

  const goAuth = (mode: 'signin' | 'signup') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push(`/auth?mode=${mode}`);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      {/* Ambient Liquid Mesh */}
      <LinearGradient
        colors={['#190814', '#05070B', '#05131B']}
        locations={[0, 0.52, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View pointerEvents="none" style={[styles.auroraWashTop, glowStyle]}>
        <LinearGradient
          colors={[`${currentMode.accent}2E`, `${currentMode.accent}0A`, 'transparent']}
          locations={[0, 0.48, 1]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <LinearGradient
        pointerEvents="none"
        colors={['transparent', 'rgba(0, 229, 255, 0.10)']}
        locations={[0.45, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.auroraWashBottom}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Minimal Brand Header */}
        <Animated.View entering={FadeInDown.duration(450)} style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={34} />
            <View>
              <Text style={styles.brandName}>NEOTUNES</Text>
              <Text style={styles.brandTag}>ANDROID • WINDOWS • iOS • WEB</Text>
            </View>
          </View>

          <TouchableOpacity onPress={goGuest} style={styles.skipPill}>
            <Text style={styles.skipText}>
              {profile.signedIn ? 'Studio →' : 'Guest →'}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Centerpiece: Floating Spatial Vinyl + Kinetic Lyric Stage */}
        <Animated.View
          entering={FadeInUp.delay(80).duration(550)}
          style={[styles.stageCard, { width: stageWidth }]}
        >
          {/* Specular Top Edge */}
          <LinearGradient
            colors={['rgba(255,255,255,0.11)', 'rgba(255,255,255,0.02)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.stageInner}
          >
            {/* Stage Status Row */}
            <View style={styles.stageStatusRow}>
              <View style={styles.liveDotWrap}>
                <View style={[styles.liveDot, { backgroundColor: currentMode.accent }]} />
                <Text style={styles.stageBadgeText}>{currentMode.badge}</Text>
              </View>
              <Text style={styles.stageModeTag}>{currentMode.label.toUpperCase()}</Text>
            </View>

            {/* Rotating Spatial Vinyl + Side Eq */}
            <View style={styles.vinylArena}>
              <View
                style={[
                  styles.outerHalo,
                  { borderColor: `${currentMode.accent}35` },
                ]}
              >
                <Animated.View style={[styles.vinylDisc, vinylStyle]}>
                  <LinearGradient
                    colors={[currentMode.accent, '#1B1E2B', '#090B12', '#00E5FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.vinylSheen}
                  />
                  <View style={styles.vinylGrooves} />
                  <View style={styles.vinylCenterHub}>
                    <BrandMark size={38} />
                  </View>
                </Animated.View>
              </View>

              {/* Micro Waveform Bars */}
              <View style={styles.eqRow}>
                {EQ_MULTIPLIERS.map((mult, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.eqBar,
                      {
                        height: 8 + Math.round(mult * 16),
                        backgroundColor:
                          idx % 2 === 0 ? currentMode.accent : 'rgba(255,255,255,0.45)',
                      },
                    ]}
                  />
                ))}
              </View>
            </View>

            {/* Kinetic Lyric Lines (Zero Truncation) */}
            <View style={styles.lyricStage}>
              <Text style={styles.lyricDim}>{currentMode.lyricPrev}</Text>
              <Text style={styles.lyricFocus}>{currentMode.lyricActive}</Text>
              <Text style={styles.lyricDim}>{currentMode.lyricNext}</Text>
            </View>

            {/* Now Playing Caption */}
            <View style={styles.stageFooter}>
              <View style={{ flex: 1 }}>
                <Text style={styles.trackMeta} numberOfLines={1}>
                  {currentMode.trackTitle} • {currentMode.trackArtist}
                </Text>
                <Text style={styles.capabilityText} numberOfLines={1}>
                  {currentMode.capability}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </Animated.View>

        {/* Platform Continuity Selector */}
        <Animated.View entering={FadeInUp.delay(140).duration(550)} style={styles.platformStrip}>
          {PLATFORM_MODES.map((item, idx) => {
            const active = idx === activeIdx;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActiveIdx(idx);
                }}
                style={[
                  styles.platformChip,
                  active && {
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    borderColor: `${item.accent}88`,
                  },
                ]}
              >
                <Ionicons
                  name={item.icon}
                  size={13}
                  color={active ? item.accent : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.platformLabel,
                    active && { color: COLORS.textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>

        {/* Editorial Headline */}
        <Animated.View entering={FadeInUp.delay(200).duration(550)} style={styles.copyBlock}>
          <Text style={styles.heroTitle}>
            Sound, Sculpted{'\n'}
            <Text style={{ color: accent.primary }}>For Every Screen.</Text>
          </Text>
          <Text style={styles.heroSub}>
            Stream ad-free audio with syllable-synced lyrics, shared Jam rooms, and one
            real account synced across Android, Windows, iOS and Web.
          </Text>
        </Animated.View>

        {/* Auth & Launch Actions */}
        <Animated.View entering={FadeInUp.delay(260).duration(550)} style={styles.actionsWrap}>
          {profile.signedIn && profile.email ? (
            <>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={goGuest}
                style={[styles.primaryCta, { backgroundColor: accent.primary }]}
              >
                <Text style={[styles.primaryCtaText, { color: accent.onPrimary }]}>
                  Continue as {profile.name}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={accent.onPrimary} />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => goAuth('signin')}
                style={styles.secondaryCta}
              >
                <Ionicons name="swap-horizontal-outline" size={16} color={COLORS.textPrimary} />
                <Text style={styles.secondaryCtaText}>Switch or Manage Account</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => goAuth('signup')}
                style={[styles.primaryCta, { backgroundColor: accent.primary }]}
              >
                <Ionicons name="sparkles" size={17} color={accent.onPrimary} />
                <Text style={[styles.primaryCtaText, { color: accent.onPrimary }]}>
                  Create Free Account
                </Text>
                <Ionicons name="arrow-forward" size={18} color={accent.onPrimary} />
              </TouchableOpacity>

              <View style={styles.splitRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => goAuth('signin')}
                  style={styles.splitBtn}
                >
                  <Ionicons name="log-in-outline" size={16} color={COLORS.textPrimary} />
                  <Text style={styles.splitBtnText}>Sign In</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={goGuest}
                  style={styles.splitBtnGhost}
                >
                  <Text style={styles.splitBtnGhostText}>Guest Mode</Text>
                  <Ionicons name="arrow-forward" size={14} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
            </>
          )}
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  auroraWashTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '48%',
  },
  auroraWashBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '42%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 22,
    gap: 16,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  brandTag: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginTop: 1,
  },
  skipPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  skipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  stageCard: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(13,16,26,0.78)',
  },
  stageInner: {
    padding: 18,
    gap: 14,
  },
  stageStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveDotWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  stageBadgeText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  stageModeTag: {
    color: '#00E5FF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  vinylArena: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  outerHalo: {
    width: 142,
    height: 142,
    borderRadius: 71,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  vinylDisc: {
    width: 120,
    height: 120,
    borderRadius: 60,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  vinylSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.9,
  },
  vinylGrooves: {
    width: 94,
    height: 94,
    borderRadius: 47,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    position: 'absolute',
  },
  vinylCenterHub: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#05070B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 5,
    height: 26,
  },
  eqBar: {
    width: 3.5,
    borderRadius: 2,
  },
  lyricStage: {
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  lyricDim: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  lyricFocus: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  stageFooter: {
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  trackMeta: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  capabilityText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
    textAlign: 'center',
  },
  platformStrip: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  platformChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  platformLabel: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  copyBlock: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 31,
    lineHeight: 35,
    fontWeight: '900',
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  heroSub: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: 'center',
    maxWidth: 340,
  },
  actionsWrap: {
    width: '100%',
    gap: 10,
  },
  primaryCta: {
    height: 54,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  secondaryCta: {
    height: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  secondaryCtaText: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  splitBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  splitBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  splitBtnGhost: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  splitBtnGhostText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
});
