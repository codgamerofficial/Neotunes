import React, { useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';
import type { AccentThemeKey } from '@/types/music';

type PlatformKey = 'android' | 'ios' | 'web';

const PLATFORM_CARDS: Record<
  PlatformKey,
  {
    key: PlatformKey;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    badge: string;
    headline: string;
    detail: string;
    cover: string;
  }
> = {
  android: {
    key: 'android',
    label: 'Android',
    icon: 'logo-android',
    badge: 'BACKGROUND DAC SERVICE',
    headline: 'Hi-Res Lockscreen Audio',
    detail: 'Foreground service playback, kinetic word stage & zero-gap queue',
    cover: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=700&q=85',
  },
  ios: {
    key: 'ios',
    label: 'iOS',
    icon: 'logo-apple',
    badge: 'AVAUDIO • AIRPLAY READY',
    headline: 'Spatial iOS Immersion',
    detail: 'Dynamic lockscreen controls, frosted Liquid Glass & haptic sync',
    cover: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=700&q=85',
  },
  web: {
    key: 'web',
    label: 'Web',
    icon: 'globe-outline',
    badge: 'DUAL-DECK STUDIO',
    headline: 'Desktop & 2nd-Screen Stage',
    detail: 'WebAudio 7-band EQ, AutoMix DJ blends & Jam room clock sync',
    cover: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=700&q=85',
  },
};

const LYRIC_PREVIEWS = [
  'Feel every syllable in motion',
  'One queue across all your screens',
  '24-bit clarity with zero ads',
];

const QUICK_ACCENTS: AccentThemeKey[] = ['crimson', 'cyan', 'violet', 'emerald', 'lime'];

function EqWaveBar({ index, color, delay }: { index: number; color: string; delay: number }) {
  const scaleY = useSharedValue(0.35 + (index % 3) * 0.2);

  useEffect(() => {
    scaleY.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420 + index * 70, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.28, { duration: 420 + index * 70, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      )
    );
  }, [delay, index, scaleY]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.value }],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 3,
          height: 16,
          borderRadius: 2,
          backgroundColor: color,
        },
        barStyle,
      ]}
    />
  );
}

export default function WelcomeScreen() {
  const router = useRouter();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const setAccentKey = usePlayerStore((s) => s.setAccentKey);
  const accent = ACCENT_PRESETS[accentKey];

  const defaultPlat: PlatformKey =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'web' ? 'web' : 'android';
  const [activePlatform, setActivePlatform] = useState<PlatformKey>(defaultPlat);
  const [lyricIdx, setLyricIdx] = useState(0);
  const [manualPinned, setManualPinned] = useState(false);

  // Ambient animations
  const discSpin = useSharedValue(0);
  const orbFloat = useSharedValue(0);
  const cardScale = useSharedValue(0.95);
  const heroEnterOpacity = useSharedValue(0);

  useEffect(() => {
    discSpin.value = withRepeat(
      withTiming(360, { duration: 16000, easing: Easing.linear }),
      -1,
      false
    );
    orbFloat.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        withTiming(8, { duration: 2800, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    heroEnterOpacity.value = withTiming(1, { duration: 480 });
    cardScale.value = withSpring(1, { damping: 16, stiffness: 180 });
  }, [cardScale, discSpin, heroEnterOpacity, orbFloat]);

  // Cycle synced lyric teaser every 2.8s & gently cycle platform tabs unless user tapped one
  useEffect(() => {
    const id = setInterval(() => {
      setLyricIdx((i) => (i + 1) % LYRIC_PREVIEWS.length);
      if (!manualPinned) {
        setActivePlatform((prev) =>
          prev === 'android' ? 'ios' : prev === 'ios' ? 'web' : 'android'
        );
      }
    }, 3000);
    return () => clearInterval(id);
  }, [manualPinned]);

  const discStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${discSpin.value}deg` }],
  }));

  const floatPrimary = useAnimatedStyle(() => ({
    transform: [{ translateY: orbFloat.value }],
  }));

  const floatInverse = useAnimatedStyle(() => ({
    transform: [{ translateY: -orbFloat.value * 0.7 }],
  }));

  const heroContainerStyle = useAnimatedStyle(() => ({
    opacity: heroEnterOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const plat = PLATFORM_CARDS[activePlatform];

  return (
    <View style={styles.root}>
      {/* Dynamic Multi-Aura Atmospheric Mesh */}
      <LinearGradient
        colors={[accent.soft, 'rgba(0, 229, 255, 0.11)', 'rgba(124, 58, 237, 0.10)', COLORS.bg]}
        locations={[0, 0.3, 0.58, 0.92]}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[styles.glowOrbTop, { backgroundColor: accent.glow }]}
      />
      <View pointerEvents="none" style={styles.glowOrbSide} />

      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces
        >
          {/* 1. Unified Brand Bar */}
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={[styles.brandIconWrap, { borderColor: accent.primary + '66' }]}>
                <Image
                  source={require('@/assets/images/icon.png')}
                  style={styles.brandIcon}
                  contentFit="cover"
                />
              </View>
              <View>
                <Text style={styles.brandTitle}>
                  NEO<Text style={{ color: accent.primary }}>TUNES</Text>
                </Text>
                <Text style={styles.brandSub}>ANDROID • iOS • WEB</Text>
              </View>
            </View>

            <View
              style={[
                styles.badgePill,
                { borderColor: accent.primary + '55', backgroundColor: accent.soft },
              ]}
            >
              <View style={styles.miniEqInline}>
                {[0, 1, 2].map((b) => (
                  <EqWaveBar key={b} index={b} color={accent.primary} delay={b * 110} />
                ))}
              </View>
              <Text style={[styles.badgeText, { color: accent.primary }]}>ALL-PLATFORM</Text>
            </View>
          </View>

          {/* 2. Signature Tri-Platform Orbital Hero Stage */}
          <Animated.View style={[styles.stageCard, heroContainerStyle]}>
            <LinearGradient
              colors={['rgba(255,255,255,0.06)', 'rgba(16, 19, 28, 0.88)', 'rgba(7, 9, 14, 0.96)']}
              style={StyleSheet.absoluteFill}
            />

            {/* Interactive Platform Switcher inside Hero */}
            <View style={styles.platSegment}>
              {(['android', 'ios', 'web'] as PlatformKey[]).map((key) => {
                const item = PLATFORM_CARDS[key];
                const active = activePlatform === key;
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.85}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setManualPinned(true);
                      setActivePlatform(key);
                    }}
                    style={[
                      styles.platPill,
                      active && {
                        backgroundColor: accent.primary,
                        borderColor: accent.primary,
                      },
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={13}
                      color={active ? accent.onPrimary : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        styles.platPillText,
                        active && { color: accent.onPrimary, fontWeight: '900' },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Orbital Vinyl + Layered Device Showcase */}
            <View style={styles.orbitalArena}>
              {/* Spinning Vinyl / Disc Arc */}
              <Animated.View style={[styles.vinylRing, { borderColor: accent.primary + '44' }, discStyle]}>
                <View style={[styles.vinylNotch, { backgroundColor: accent.primary }]} />
                <View style={styles.vinylInnerRing} />
              </Animated.View>

              {/* Floating Left Glass Card: Live Synced Lyric Teaser */}
              <Animated.View style={[styles.floatLeftCard, floatInverse]}>
                <View style={styles.floatHeader}>
                  <Ionicons name="sparkles" size={11} color={accent.primary} />
                  <Text style={styles.floatKicker}>KINETIC LYRICS</Text>
                </View>
                <Text style={styles.floatLyric} numberOfLines={2}>
                  “{LYRIC_PREVIEWS[lyricIdx]}”
                </Text>
              </Animated.View>

              {/* Central Glass Cover Hub */}
              <View style={[styles.centerArtWrap, { borderColor: accent.primary + '70' }]}>
                <Image
                  source={{ uri: plat.cover }}
                  style={styles.centerArtImg}
                  contentFit="cover"
                  transition={300}
                />
                <LinearGradient
                  colors={['transparent', 'rgba(5, 7, 11, 0.72)']}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[styles.centerPlatIcon, { backgroundColor: accent.primary }]}>
                  <Ionicons name={plat.icon} size={15} color={accent.onPrimary} />
                </View>
              </View>

              {/* Floating Right Glass Card: Spatial Audio Graph */}
              <Animated.View style={[styles.floatRightCard, floatPrimary]}>
                <View style={styles.floatBarsRow}>
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <EqWaveBar key={idx} index={idx} color={accent.primary} delay={idx * 90} />
                  ))}
                </View>
                <Text style={styles.floatMetric}>24-BIT / 96KHZ</Text>
              </Animated.View>
            </View>

            {/* Dynamic Platform Caption Footer */}
            <View style={styles.stageFooter}>
              <View style={styles.stageFooterMeta}>
                <Text style={[styles.stageBadge, { color: accent.primary }]}>{plat.badge}</Text>
                <Text style={styles.stageHeadline} numberOfLines={1}>
                  {plat.headline}
                </Text>
                <Text style={styles.stageDetail} numberOfLines={2}>
                  {plat.detail}
                </Text>
              </View>

              {/* Quick Live Theme Swatch Dots */}
              <View style={styles.swatchCol}>
                {QUICK_ACCENTS.map((k) => {
                  const preset = ACCENT_PRESETS[k];
                  const selected = accentKey === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setAccentKey(k);
                      }}
                      hitSlop={6}
                      style={[
                        styles.swatchDot,
                        { backgroundColor: preset.primary },
                        selected && styles.swatchDotActive,
                      ]}
                      accessibilityLabel={`Theme ${preset.name}`}
                    />
                  );
                })}
              </View>
            </View>
          </Animated.View>

          {/* 3. Cross-Platform Headline & Copy */}
          <View style={styles.copySection}>
            <Text style={styles.headline}>
              One Sound Universe.{'\n'}
              <Text style={{ color: accent.primary }}>Android, iOS &amp; Web.</Text>
            </Text>
            <Text style={styles.subtitle}>
              Stream YouTube Music, JioSaavn &amp; Hi-Res tracks everywhere with word-synced kinetic lyrics, shared Jam rooms, and zero ads.
            </Text>
          </View>

          {/* 4. Cross-Platform Capability Chips */}
          <View style={styles.featureRow}>
            {[
              { icon: 'phone-portrait-outline', label: 'Mobile Background Audio' },
              { icon: 'laptop-outline', label: 'Web AutoMix & 2nd Screen' },
              { icon: 'people-outline', label: 'Live Jam Sync' },
              { icon: 'chatbox-ellipses-outline', label: 'Kinetic Lyrics' },
            ].map((f) => (
              <View key={f.label} style={styles.featureChip}>
                <Ionicons name={f.icon as any} size={13} color={accent.primary} />
                <Text style={styles.featureText}>{f.label}</Text>
              </View>
            ))}
          </View>

          {/* 5. Elevated CTAs */}
          <View style={styles.ctaWrap}>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                router.replace('/home');
              }}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: accent.primary,
                  shadowColor: accent.primary,
                },
              ]}
            >
              <Text style={[styles.primaryBtnText, { color: accent.onPrimary }]}>
                LAUNCH NEOTUNES
              </Text>
              <View
                style={[
                  styles.ctaArrowCircle,
                  { backgroundColor: accent.onPrimary === '#FFFFFF' ? 'rgba(255,255,255,0.2)' : 'rgba(5,7,11,0.14)' },
                ]}
              >
                <Ionicons name="arrow-forward" size={16} color={accent.onPrimary} />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                router.push('/auth');
              }}
              style={styles.secondaryBtn}
            >
              <Ionicons name="person-circle-outline" size={18} color={COLORS.textPrimary} />
              <Text style={styles.secondaryBtnText}>Sign In or Sync Cross-Device Profile</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  glowOrbTop: {
    position: 'absolute',
    top: -80,
    left: -50,
    width: 240,
    height: 240,
    borderRadius: 120,
    opacity: 0.25,
  },
  glowOrbSide: {
    position: 'absolute',
    top: '32%',
    right: -70,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(0, 229, 255, 0.14)',
  },
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 24,
    justifyContent: 'space-between',
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
  },
  brandIcon: {
    width: '100%',
    height: '100%',
  },
  brandTitle: {
    color: COLORS.textPrimary,
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  brandSub: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniEqInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 14,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  stageCard: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 14,
    gap: 12,
    backgroundColor: COLORS.surface,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  platSegment: {
    flexDirection: 'row',
    backgroundColor: 'rgba(5, 7, 11, 0.68)',
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  platPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  platPillText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  orbitalArena: {
    height: 172,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  vinylRing: {
    position: 'absolute',
    width: 158,
    height: 158,
    borderRadius: 79,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylNotch: {
    position: 'absolute',
    top: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  vinylInnerRing: {
    width: 126,
    height: 126,
    borderRadius: 63,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  centerArtWrap: {
    width: 108,
    height: 108,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    backgroundColor: COLORS.surfaceElevated,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  centerArtImg: {
    width: '100%',
    height: '100%',
  },
  centerPlatIcon: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatLeftCard: {
    position: 'absolute',
    left: 0,
    top: 16,
    width: 116,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(13, 16, 24, 0.90)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 3,
    zIndex: 5,
  },
  floatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  floatKicker: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  floatLyric: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '700',
    lineHeight: 14,
  },
  floatRightCard: {
    position: 'absolute',
    right: 0,
    bottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(13, 16, 24, 0.90)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    gap: 4,
    zIndex: 5,
  },
  floatBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 18,
  },
  floatMetric: {
    color: COLORS.textSecondary,
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  stageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  stageFooterMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  stageBadge: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  stageHeadline: {
    color: COLORS.textPrimary,
    fontSize: 16.5,
    fontWeight: '900',
  },
  stageDetail: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    lineHeight: 16,
  },
  swatchCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    opacity: 0.72,
  },
  swatchDotActive: {
    opacity: 1,
    transform: [{ scale: 1.25 }],
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  copySection: {
    gap: 6,
  },
  headline: {
    color: COLORS.textPrimary,
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 32,
    letterSpacing: -0.6,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  featureText: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  ctaWrap: {
    gap: 10,
  },
  primaryBtn: {
    height: 54,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  ctaArrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    height: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
