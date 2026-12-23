import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  StatusBar,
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
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { usePlayerStore } from '@/store/playerStore';

const SLIDES = [
  {
    id: 'studio',
    image: require('../../assets/images/welcome-headphones.jpg'),
    eyebrow: 'HI-RES • ZERO ADS',
    title: 'Sound,\nwithout limits.',
    subtitle:
      'Stream studio-grade audio ad-free, synced seamlessly across Android, Windows & Web.',
  },
  {
    id: 'stage',
    image: require('../../assets/images/welcome-concert.jpg'),
    eyebrow: 'SYNCED LYRICS STAGE',
    title: 'Feel every\nsingle word.',
    subtitle:
      'Word-synced kinetic lyrics, instant Spotify playlist import, and background playback.',
  },
] as const;

const SLIDE_DURATION_MS = 5600;

export default function WelcomeScreen() {
  const router = useRouter();
  const profile = usePlayerStore((s) => s.profile);

  const [activeIdx, setActiveIdx] = useState(0);
  const progress = useSharedValue(0);
  const zoom = useSharedValue(1);

  const startSlideAnimation = useCallback(() => {
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: SLIDE_DURATION_MS,
      easing: Easing.linear,
    });
  }, [progress]);

  useEffect(() => {
    zoom.value = withRepeat(
      withTiming(1.06, { duration: 9000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true
    );
  }, [zoom]);

  useEffect(() => {
    startSlideAnimation();
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [activeIdx, startSlideAnimation]);

  const imageZoomStyle = useAnimatedStyle(() => ({
    transform: [{ scale: zoom.value }],
  }));

  const activeProgressStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 100)}%`,
  }));

  const selectSlide = (idx: number) => {
    if (idx === activeIdx) return;
    Haptics.selectionAsync().catch(() => {});
    setActiveIdx(idx);
  };

  const current = SLIDES[activeIdx]!;

  const goStudio = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.replace('/home');
  };

  const goAuth = (mode: 'signin' | 'signup') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push(`/auth?mode=${mode}`);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Full-Bleed Editorial Background Photography */}
      <Animated.View style={[StyleSheet.absoluteFill, imageZoomStyle]}>
        {SLIDES.map((slide, idx) =>
          idx === activeIdx ? (
            <Animated.View
              key={slide.id}
              entering={FadeIn.duration(700)}
              exiting={FadeOut.duration(700)}
              style={StyleSheet.absoluteFill}
            >
              <Image
                source={slide.image}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                contentPosition="top center"
                priority="high"
              />
            </Animated.View>
          ) : null
        )}
      </Animated.View>

      {/* Top Subtle Legibility Vignette */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(6, 7, 12, 0.58)', 'rgba(6, 7, 12, 0.16)', 'transparent']}
        locations={[0, 0.45, 1]}
        style={styles.topScrim}
      />

      {/* Bottom Cinematic Obsidian Fade */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          'transparent',
          'rgba(6, 7, 12, 0.48)',
          'rgba(6, 7, 12, 0.88)',
          '#06070C',
        ]}
        locations={[0, 0.34, 0.68, 1]}
        style={styles.bottomScrim}
      />

      {/* Tap-to-Switch Zones Across Center Photo */}
      <View style={styles.tapZones}>
        <Pressable
          style={styles.tapHalf}
          onPress={() => selectSlide((activeIdx - 1 + SLIDES.length) % SLIDES.length)}
          accessibilityLabel="Previous story"
        />
        <Pressable
          style={styles.tapHalf}
          onPress={() => selectSlide((activeIdx + 1) % SLIDES.length)}
          accessibilityLabel="Next story"
        />
      </View>

      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']} pointerEvents="box-none">
        {/* Minimal Luxury Header */}
        <Animated.View entering={FadeInDown.duration(480)} style={styles.header}>
          <View style={styles.brandRow}>
            <BrandMark size={28} />
            <Text style={styles.brandWordmark}>NeoTunes</Text>
          </View>

          <TouchableOpacity activeOpacity={0.8} onPress={goStudio} style={styles.skipPill}>
            <Text style={styles.skipText}>{profile.signedIn ? 'Open' : 'Skip'}</Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Bottom Editorial Copy & Glass Actions */}
        <View style={styles.bottomBlock}>
          {/* Story Progress Bars */}
          <View style={styles.progressRow}>
            {SLIDES.map((slide, idx) => (
              <TouchableOpacity
                key={slide.id}
                activeOpacity={0.8}
                onPress={() => selectSlide(idx)}
                style={styles.progressTrack}
              >
                {idx < activeIdx ? (
                  <View style={[styles.progressFill, { width: '100%' }]} />
                ) : idx === activeIdx ? (
                  <Animated.View style={[styles.progressFill, activeProgressStyle]} />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>

          <Animated.View
            key={current.id}
            entering={FadeIn.duration(420)}
            style={styles.copyBlock}
          >
            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>{current.eyebrow}</Text>
            </View>

            <Text style={styles.headline}>{current.title}</Text>
            <Text style={styles.subtitle}>{current.subtitle}</Text>
          </Animated.View>

          {/* Refined Monochrome + Frosted Glass CTAs */}
          <View style={styles.ctaStack}>
            {profile.signedIn && profile.email ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={goStudio}
                  style={styles.primaryCta}
                >
                  <Text style={styles.primaryCtaText} numberOfLines={1}>
                    Continue as {profile.name}
                  </Text>
                  <Ionicons name="arrow-forward" size={18} color="#06070C" />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.84}
                  onPress={() => goAuth('signin')}
                  style={styles.secondaryCta}
                >
                  <Text style={styles.secondaryCtaText}>Switch or Manage Account</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => goAuth('signup')}
                  style={styles.primaryCta}
                >
                  <Text style={styles.primaryCtaText}>Get Started Free</Text>
                  <Ionicons name="arrow-forward" size={18} color="#06070C" />
                </TouchableOpacity>

                <View style={styles.secondaryRow}>
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => goAuth('signin')}
                    style={[styles.secondaryCta, { flex: 1 }]}
                  >
                    <Text style={styles.secondaryCtaText}>Sign In</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={goStudio}
                    style={[styles.ghostCta, { flex: 1 }]}
                  >
                    <Text style={styles.ghostCtaText}>Guest Mode</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>

          <Text style={styles.footerNote}>Android  •  Windows  •  Web</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#06070C',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 150,
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '62%',
  },
  tapZones: {
    position: 'absolute',
    top: 90,
    bottom: 320,
    left: 0,
    right: 0,
    flexDirection: 'row',
    zIndex: 2,
  },
  tapHalf: {
    flex: 1,
  },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 14,
    zIndex: 3,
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
  brandWordmark: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  skipPill: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 12, 18, 0.44)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  skipText: {
    color: 'rgba(255, 255, 255, 0.90)',
    fontSize: 12.5,
    fontWeight: '700',
  },
  bottomBlock: {
    width: '100%',
    gap: 18,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 6,
    width: 96,
  },
  progressTrack: {
    flex: 1,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  copyBlock: {
    gap: 10,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FA586A',
  },
  eyebrowText: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 40,
    lineHeight: 43,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.74)',
    fontSize: 14.5,
    lineHeight: 21,
    maxWidth: 330,
  },
  ctaStack: {
    gap: 10,
    marginTop: 2,
  },
  primaryCta: {
    height: 54,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  primaryCtaText: {
    color: '#06070C',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryCta: {
    height: 50,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  ghostCta: {
    height: 50,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostCtaText: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 14,
    fontWeight: '700',
  },
  footerNote: {
    color: 'rgba(255, 255, 255, 0.42)',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
});
