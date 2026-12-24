import React, { useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ACCENT_PRESETS, COLORS, LAYOUT } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';

interface FloatingMiniPlayerProps {
  bottomOffset: number;
}

function formatMiniTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function FloatingMiniPlayer({ bottomOffset }: FloatingMiniPlayerProps) {
  const router = useRouter();
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const progressSec = usePlayerStore((s) => s.progressSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);

  const pressScale = useSharedValue(1);
  const swipeX = useSharedValue(0);
  const artPulse = useSharedValue(1);
  const togglePlayPauseRef = useRef(togglePlayPause);
  const nextTrackRef = useRef(nextTrack);
  const prevTrackRef = useRef(prevTrack);
  togglePlayPauseRef.current = togglePlayPause;
  nextTrackRef.current = nextTrack;
  prevTrackRef.current = prevTrack;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderMove: (_evt, g) => {
          swipeX.value = Math.max(-72, Math.min(72, g.dx * 0.65));
        },
        onPanResponderRelease: (_evt, g) => {
          if (g.dx < -56) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            nextTrackRef.current();
          } else if (g.dx > 56) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            prevTrackRef.current();
          }
          swipeX.value = withSpring(0, { damping: 18, stiffness: 280 });
        },
        onPanResponderTerminate: () => {
          swipeX.value = withSpring(0, { damping: 18, stiffness: 280 });
        },
      }),
    [swipeX]
  );

  useEffect(() => {
    artPulse.value = withSpring(isPlaying ? 1.05 : 0.96, { damping: 14, stiffness: 180 });
  }, [isPlaying, artPulse]);

  const capsuleAnim = useAnimatedStyle(() => ({
    transform: [{ translateX: swipeX.value }, { scale: pressScale.value }],
  }));

  const artAnim = useAnimatedStyle(() => ({
    transform: [{ scale: artPulse.value }],
  }));

  if (!currentTrack) return null;

  const accent = ACCENT_PRESETS[accentKey];
  const pct = durationSec > 0 ? Math.min(100, Math.max(0, (progressSec / durationSec) * 100)) : 0;

  return (
    <Animated.View
      style={[styles.wrapper, { bottom: bottomOffset }, capsuleAnim]}
      pointerEvents="box-none"
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        activeOpacity={0.94}
        onPressIn={() => {
          pressScale.value = withTiming(0.975, { duration: 110 });
        }}
        onPressOut={() => {
          pressScale.value = withSpring(1, { damping: 14, stiffness: 260 });
        }}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          router.push('/player');
        }}
        style={styles.capsule}
      >
        <BlurView
          intensity={Platform.OS === 'ios' ? 58 : 75}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.innerTint} />

        <Animated.View style={[styles.artFrame, artAnim]}>
          {currentTrack.coverUrl ? (
            <Image
              source={{ uri: currentTrack.coverUrl }}
              style={styles.artwork}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={[styles.artwork, styles.artFallback]}>
              <Ionicons name="musical-notes" size={18} color={accent.primary} />
            </View>
          )}
        </Animated.View>

        <View style={styles.meta}>
          <Text style={styles.title} numberOfLines={1}>
            {currentTrack.title}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {currentTrack.artist}
            {durationSec > 0 ? ` • ${formatMiniTime(progressSec)}/${formatMiniTime(durationSec)}` : ''}
          </Text>
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            hitSlop={10}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              togglePlayPause();
            }}
            style={styles.ctrlBtn}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            {isLoadingStream ? (
              <ActivityIndicator size="small" color={accent.primary} />
            ) : (
              <Ionicons name={isPlaying ? 'pause' : 'play'} size={22} color={COLORS.textPrimary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            hitSlop={10}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              nextTrack();
            }}
            style={styles.ctrlBtn}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-forward" size={20} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: accent.primary }]} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 50,
  },
  capsule: {
    height: LAYOUT.miniPlayerHeight,
    borderRadius: 26,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    backgroundColor: 'rgba(12, 14, 24, 0.72)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  innerTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(12, 14, 24, 0.52)',
  },
  artFrame: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
  },
  artwork: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surfaceElevated,
  },
  artFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  artist: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 1,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 4,
  },
  ctrlBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 0,
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
});
