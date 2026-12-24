import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '@/constants/design';
import {
  computeExpoKineticFrame,
  getWordAccentGlyph,
  prepareExpoLyricLines,
} from '@/services/kineticLyrics';
import { usePlayerStore } from '@/store/playerStore';
import type { LyricLine, Track } from '@/types/music';

export type ExpoLyricsVisualStyle = 'spotlight' | 'sing' | 'poster' | 'glass';

interface KineticLyricsStageProps {
  track: Track;
  lyrics: LyricLine[];
  lyricsSynced: boolean;
  lyricsTimingKind?: 'syllable' | 'line' | 'plain';
  lyricsLoading: boolean;
  lyricsProvider: string | null;
  progressSec: number;
  durationSec: number;
  playbackRate?: number;
  isPlaying: boolean;
  isBuffering?: boolean;
  accentColor: string;
  fullStage: boolean;
  topPadding?: number;
  bottomPadding?: number;
  onToggleFullStage: () => void;
  onSeek: (seconds: number) => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onRetryLyrics?: () => void;
}

const STYLE_LABELS: { id: ExpoLyricsVisualStyle; label: string }[] = [
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'sing', label: 'Sing' },
  { id: 'poster', label: 'Poster' },
  { id: 'glass', label: 'Glass' },
];

const BOKEH_SEEDS = [
  { left: '8%', top: '14%', size: 2.5, dur: 5400, baseOp: 0.45 },
  { left: '16%', top: '31%', size: 3.5, dur: 6100, baseOp: 0.35 },
  { left: '24%', top: '66%', size: 2.5, dur: 5900, baseOp: 0.5 },
  { left: '34%', top: '20%', size: 2, dur: 4800, baseOp: 0.4 },
  { left: '44%', top: '10%', size: 2.5, dur: 6300, baseOp: 0.38 },
  { left: '54%', top: '26%', size: 3, dur: 5200, baseOp: 0.42 },
  { left: '63%', top: '16%', size: 2.5, dur: 6800, baseOp: 0.46 },
  { left: '72%', top: '36%', size: 3, dur: 5600, baseOp: 0.35 },
  { left: '82%', top: '22%', size: 2.5, dur: 6000, baseOp: 0.5 },
  { left: '91%', top: '42%', size: 3.5, dur: 5100, baseOp: 0.36 },
  { left: '12%', top: '52%', size: 3, dur: 6700, baseOp: 0.4 },
  { left: '22%', top: '80%', size: 2.5, dur: 5300, baseOp: 0.38 },
  { left: '41%', top: '76%', size: 3.5, dur: 6200, baseOp: 0.42 },
  { left: '59%', top: '72%', size: 2.5, dur: 4900, baseOp: 0.48 },
  { left: '76%', top: '62%', size: 4, dur: 5700, baseOp: 0.44 },
  { left: '86%', top: '76%', size: 2.5, dur: 6400, baseOp: 0.4 },
  { left: '68%', top: '50%', size: 3, dur: 5500, baseOp: 0.52 },
  { left: '31%', top: '48%', size: 2, dur: 6600, baseOp: 0.34 },
];

function getHighResArtwork(url?: string | null): string {
  if (!url) return '';
  return url
    .trim()
    .replace(/-\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, '-500x500.$1')
    .replace(/_\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, '_500x500.$1')
    .replace(/\b(100|200|300|400|500|600)x\1bb\b/gi, '1200x1200bb')
    .replace(/=w\d+-h\d+/gi, '=w1200-h1200')
    .replace(/ab67616d0000(4851|1e02)/gi, 'ab67616d0000b273');
}

function formatClock(date: Date): { dateStr: string; timeStr: string } {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dateStr = `${days[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]}`;
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  return { dateStr, timeStr: `${hh}:${mm}` };
}

function FloatingBokehDot({
  left,
  top,
  size,
  dur,
  baseOp,
  active,
}: {
  left: string;
  top: string;
  size: number;
  dur: number;
  baseOp: number;
  active: boolean;
}) {
  const ty = useSharedValue(0);
  const op = useSharedValue(baseOp * 0.55);

  useEffect(() => {
    if (!active) {
      ty.value = withTiming(0, { duration: 400 });
      op.value = withTiming(baseOp * 0.45, { duration: 400 });
      return;
    }
    ty.value = withRepeat(
      withSequence(
        withTiming(-22, { duration: dur, easing: Easing.inOut(Easing.sin) }),
        withTiming(14, { duration: dur, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    op.value = withRepeat(
      withSequence(
        withTiming(Math.min(0.9, baseOp + 0.36), { duration: dur * 0.65 }),
        withTiming(Math.max(0.14, baseOp * 0.35), { duration: dur * 0.65 })
      ),
      -1,
      true
    );
  }, [active, baseOp, dur, op, ty]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ty.value }],
    opacity: op.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: left as any,
          top: top as any,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#FFFFFF',
          shadowColor: '#FFFFFF',
          shadowOpacity: 0.9,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 0 },
        },
        animStyle,
      ]}
    />
  );
}

export function KineticLyricsStage({
  track,
  lyrics,
  lyricsSynced,
  lyricsTimingKind = 'line',
  lyricsLoading,
  lyricsProvider,
  progressSec,
  durationSec,
  playbackRate = 1,
  isPlaying,
  isBuffering = false,
  accentColor,
  fullStage,
  topPadding = 8,
  bottomPadding = 12,
  onToggleFullStage,
  onSeek,
  onTogglePlayPause,
  onNext,
  onPrev,
  onRetryLyrics,
}: KineticLyricsStageProps) {
  const { width, height } = useWindowDimensions();
  const [styleMode, setStyleMode] = useState<ExpoLyricsVisualStyle>('spotlight');
  const [showClock, setShowClock] = useState(true);
  const [showEmojis, setShowEmojis] = useState(true);
  const [showChrome, setShowChrome] = useState(true);
  const [clockDate, setClockDate] = useState(() => new Date());
  const [smoothSec, setSmoothSec] = useState(progressSec);
  const lyricsOffsetMs = usePlayerStore((s) => s.lyricsOffsetMs);
  const adjustLyricsOffset = usePlayerStore((s) => s.adjustLyricsOffset);
  const resetLyricsOffset = usePlayerStore((s) => s.resetLyricsOffset);
  const miniTrackWidthRef = useRef(1);

  const scrollRef = useRef<ScrollView | null>(null);
  const lineOffsetsRef = useRef<Record<number, number>>({});
  const userScrollUntilRef = useRef(0);
  const anchorRef = useRef({ sec: progressSec, atMs: Date.now() });

  useEffect(() => {
    const id = setInterval(() => setClockDate(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    lineOffsetsRef.current = {};
  }, [track.id]);

  // Snap clock anchor cleanly whenever real audio time, playback rate, or buffering changes
  useEffect(() => {
    anchorRef.current = { sec: progressSec, atMs: Date.now() };
    if (!isPlaying || isBuffering) {
      setSmoothSec(progressSec);
    }
  }, [progressSec, isPlaying, isBuffering, playbackRate]);

  // Frame-accurate interpolation locked to playbackRate and frozen while buffering
  useEffect(() => {
    if (!isPlaying || isBuffering) return;
    let raf = 0;
    const tick = () => {
      const elapsed = ((Date.now() - anchorRef.current.atMs) / 1000) * Math.max(0.5, Math.min(2, playbackRate));
      setSmoothSec(anchorRef.current.sec + Math.max(0, Math.min(0.24, elapsed)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isBuffering, playbackRate]);

  const preparedLines = useMemo(
    () => prepareExpoLyricLines(lyrics, lyricsSynced),
    [lyrics, lyricsSynced]
  );

  const syncedTimeSec = Math.max(0, smoothSec + lyricsOffsetMs / 1000);

  const frame = useMemo(
    () =>
      computeExpoKineticFrame(preparedLines, syncedTimeSec, {
        synced: lyricsSynced,
        showEmojis,
        timingKind: lyricsTimingKind,
        durationSec,
      }),
    [preparedLines, syncedTimeSec, lyricsSynced, showEmojis, lyricsTimingKind, durationSec]
  );

  const artScale = useSharedValue(1.03);
  const wordScale = useSharedValue(1);
  const wordTranslateY = useSharedValue(0);
  const wordOpacity = useSharedValue(1);
  const beatGlow = useSharedValue(0.18);
  const vinylSpin = useSharedValue(0);

  useEffect(() => {
    if (isPlaying && !isBuffering) {
      artScale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 5200, easing: Easing.inOut(Easing.sin) }),
          withTiming(1.02, { duration: 5200, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
      vinylSpin.value = withRepeat(
        withTiming(360, { duration: 14000, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      artScale.value = withTiming(1.02, { duration: 480 });
      cancelAnimation(vinylSpin);
    }
  }, [isPlaying, isBuffering, artScale, vinylSpin]);

  useEffect(() => {
    wordOpacity.value = 0.28;
    wordTranslateY.value = 11;
    wordScale.value = 0.87;
    beatGlow.value = 0.52;
    wordOpacity.value = withTiming(1, { duration: 140 });
    wordTranslateY.value = withSpring(0, { damping: 16, stiffness: 340, mass: 0.56 });
    wordScale.value = withSpring(1, { damping: 14, stiffness: 310, mass: 0.56 });
    beatGlow.value = withTiming(fullStage ? 0.24 : 0.10, { duration: 360, easing: Easing.out(Easing.quad) });
  }, [frame.activeLineIndex, frame.activeWordIndex, wordOpacity, wordScale, wordTranslateY, beatGlow, fullStage]);

  const artAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artScale.value }],
  }));

  const heroWordAnimStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateY: wordTranslateY.value }, { scale: wordScale.value }],
  }));

  const rimBeatStyle = useAnimatedStyle(() => ({
    borderColor: `rgba(255,255,255,${beatGlow.value.toFixed(3)})`,
  }));

  const vinylSpinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${vinylSpin.value}deg` }],
  }));

  useEffect(() => {
    if (styleMode !== 'sing' || frame.activeLineIndex < 0) return;
    if (Date.now() < userScrollUntilRef.current) return;
    const y = lineOffsetsRef.current[frame.activeLineIndex];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, y - height * 0.26),
        animated: true,
      });
    }
  }, [frame.activeLineIndex, styleMode, height]);

  const { dateStr, timeStr } = formatClock(clockDate);
  const pct = durationSec > 0 ? Math.min(100, Math.max(0, (smoothSec / durationSec) * 100)) : 0;
  const hiResArtwork = useMemo(() => getHighResArtwork(track.coverUrl), [track.coverUrl]);

  // Cinema-scale responsive hero typography
  const heroLen = frame.heroWord?.text?.length || 0;
  const heroFontSize =
    heroLen >= 13
      ? Math.round(Math.min(40, Math.max(28, width * 0.095)))
      : heroLen >= 9
        ? Math.round(Math.min(54, Math.max(38, width * 0.132)))
        : heroLen >= 6
          ? Math.round(Math.min(68, Math.max(48, width * 0.165)))
          : Math.round(Math.min(78, Math.max(58, width * 0.19)));

  const posterCoverSize = Math.min(176, Math.max(132, Math.round(width * 0.41)));

  // Distinct, intentional blur balance for each mode
  const stageBlur =
    styleMode === 'spotlight'
      ? 1
      : styleMode === 'poster'
        ? 1
        : styleMode === 'sing'
          ? 12
          : 16; // glass minimal dreamy backdrop

  const stageScrimColors: [string, string, string, string] =
    styleMode === 'spotlight'
      ? [
          'rgba(4, 6, 12, 0.40)',
          'rgba(4, 6, 12, 0.14)',
          'rgba(4, 6, 12, 0.30)',
          'rgba(4, 6, 12, 0.85)',
        ]
      : styleMode === 'poster'
        ? [
            'rgba(4, 6, 12, 0.46)',
            'rgba(4, 6, 12, 0.38)',
            'rgba(4, 6, 12, 0.56)',
            'rgba(4, 6, 12, 0.90)',
          ]
        : styleMode === 'glass'
          ? [
              'rgba(5, 7, 14, 0.46)',
              'rgba(5, 7, 14, 0.30)',
              'rgba(5, 7, 14, 0.42)',
              'rgba(5, 7, 14, 0.84)',
            ]
          : [
              'rgba(5, 7, 12, 0.56)',
              'rgba(5, 7, 12, 0.42)',
              'rgba(5, 7, 12, 0.58)',
              'rgba(5, 7, 12, 0.88)',
            ];

  const sourceLabel = !lyricsSynced
    ? 'Unsynced'
    : lyricsTimingKind === 'syllable'
      ? 'Word Sync'
      : lyricsProvider?.split(' ')[0] || 'Synced';

  const isOffsetActive = lyricsOffsetMs !== 0;

  const shareLyricQuote = async (lineText?: string) => {
    const text = (lineText || frame.activeLine?.text || '').trim();
    if (!text) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await Share.share({
        message: `“${text}”\n— ${track.title} • ${track.artist}\nListen ad-free on NeoTunes: https://neotunes.vercel.app/get`,
        title: track.title,
      });
    } catch {
      // Dismissed
    }
  };

  return (
    <View style={styles.container}>
      {/* Full-Bleed Dynamic Artwork Atmosphere */}
      {!!hiResArtwork && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, artAnimStyle]}>
          <Image
            source={{ uri: hiResArtwork }}
            style={[
              StyleSheet.absoluteFill,
              {
                opacity:
                  styleMode === 'sing' ? 0.72 : styleMode === 'glass' ? 0.84 : 0.96,
              },
            ]}
            contentFit="cover"
            blurRadius={stageBlur}
            transition={260}
          />
        </Animated.View>
      )}

      {/* Subtle Translucent Glass Glaze for Poster mode */}
      {styleMode === 'poster' && (
        <BlurView
          pointerEvents="none"
          intensity={Platform.OS === 'ios' ? 28 : 22}
          tint="dark"
          style={StyleSheet.absoluteFill}
        />
      )}

      <LinearGradient
        colors={stageScrimColors}
        locations={[0, 0.28, 0.66, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Poster Subtle Giant Editorial Title Watermark */}
      {styleMode === 'poster' && (
        <View style={[styles.posterWatermarkWrap, { top: topPadding + 42 }]} pointerEvents="none">
          <Text
            style={styles.posterWatermarkText}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
          >
            {track.title.toUpperCase()}
          </Text>
        </View>
      )}

      {/* Floating Starlight Bokeh Ambient Particles */}
      {styleMode !== 'glass' &&
        BOKEH_SEEDS.map((b, i) => (
          <FloatingBokehDot
            key={i}
            left={b.left}
            top={b.top}
            size={b.size}
            dur={b.dur}
            baseOp={b.baseOp}
            active={isPlaying && !isBuffering}
          />
        ))}

      {/* Beat-Synced Edge Luminance Rim */}
      <Animated.View
        pointerEvents="none"
        style={[styles.rimGlow, rimBeatStyle]}
      />

      {/* Frosted Liquid-Glass Toolbar (Spotlight | Sing | Poster | Glass) */}
      {showChrome && (
        <View style={[styles.toolbar, { paddingTop: topPadding }]}>
          <View style={styles.modePillsOuter}>
            <BlurView
              intensity={Platform.OS === 'ios' ? 48 : 56}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.modePillsTint} />
            {STYLE_LABELS.map((item) => {
              const active = styleMode === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setStyleMode(item.id);
                  }}
                  style={[styles.modePill, active && styles.modePillActive]}
                >
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.iconActions}>
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setShowClock((v) => !v);
              }}
              style={[
                styles.miniBtn,
                showClock && {
                  backgroundColor: accentColor + '38',
                  borderColor: accentColor + '90',
                },
              ]}
              accessibilityLabel="Toggle Clock"
            >
              <Ionicons
                name="time-outline"
                size={15}
                color={showClock ? '#FFFFFF' : 'rgba(255,255,255,0.65)'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setShowEmojis((v) => !v);
              }}
              style={[
                styles.miniBtn,
                showEmojis && {
                  backgroundColor: accentColor + '38',
                  borderColor: accentColor + '90',
                },
              ]}
              accessibilityLabel="Toggle Lyric Accents"
            >
              <Ionicons
                name="sparkles-outline"
                size={14}
                color={showEmojis ? '#FFFFFF' : 'rgba(255,255,255,0.65)'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => shareLyricQuote()}
              style={styles.miniBtn}
              accessibilityLabel="Share Current Lyric"
            >
              <Ionicons name="share-outline" size={14} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onToggleFullStage();
              }}
              style={[
                styles.miniBtn,
                fullStage && {
                  backgroundColor: accentColor + '50',
                  borderColor: accentColor,
                },
              ]}
              accessibilityLabel="Toggle Full Stage"
            >
              <Ionicons
                name={fullStage ? 'contract-outline' : 'expand-outline'}
                size={14}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Subtle Ambient Lockscreen Clock (Spotlight & optionally Glass) */}
      {showClock && (styleMode === 'spotlight' || styleMode === 'glass') && (
        <View style={[styles.clockWrap, styleMode === 'glass' && { marginTop: 10 }]} pointerEvents="none">
          <Text style={styles.clockDate}>{dateStr}</Text>
          <Text style={[styles.clockTime, styleMode === 'glass' && { fontSize: 34, lineHeight: 40 }]}>
            {timeStr}
          </Text>
        </View>
      )}

      {/* Main Stage Content */}
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => {
          if (fullStage) setShowChrome((v) => !v);
        }}
        style={styles.stageBody}
      >
        {lyricsLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={accentColor} />
            <Text style={styles.mutedText}>Syncing kinetic lyrics…</Text>
          </View>
        ) : preparedLines.length === 0 ? (
          <View style={styles.centerState}>
            <Image source={{ uri: hiResArtwork || track.coverUrl }} style={styles.gapArtwork} contentFit="cover" />
            <Text style={styles.emptyTitle} numberOfLines={2}>
              {track.title}
            </Text>
            <Text style={styles.mutedText} numberOfLines={2}>
              {track.artist}
            </Text>
            <Text style={[styles.mutedText, { marginTop: 6, opacity: 0.78 }]}>
              Synced lyrics unavailable for this track.
            </Text>
            {onRetryLyrics && (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onRetryLyrics();
                }}
                style={[
                  styles.retryLyricsPill,
                  { borderColor: accentColor + '66', backgroundColor: accentColor + '22' },
                ]}
              >
                <Ionicons name="refresh" size={14} color={accentColor} />
                <Text style={[styles.retryLyricsText, { color: accentColor }]}>Retry Lyrics Sync</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : styleMode === 'sing' ? (
          /* MODE 2: APPLE SING (Smooth Word-by-Word Scrolling Karaoke with Edge Fade) */
          <View style={styles.singWrap}>
            <ScrollView
              ref={scrollRef}
              onScrollBeginDrag={() => {
                userScrollUntilRef.current = Date.now() + 3600;
              }}
              contentContainerStyle={styles.singScroll}
              showsVerticalScrollIndicator={false}
            >
              {preparedLines.map((line, idx) => {
                const isActive = idx === frame.activeLineIndex;
                const isPast = idx < frame.activeLineIndex;
                const dist = Math.abs(idx - frame.activeLineIndex);
                const inactiveOpacity = isPast ? 0.30 : dist === 1 ? 0.66 : dist === 2 ? 0.44 : 0.28;
                return (
                  <TouchableOpacity
                    key={`${idx}_${line.timeSec}`}
                    activeOpacity={0.75}
                    onLayout={(e) => {
                      lineOffsetsRef.current[idx] = e.nativeEvent.layout.y;
                    }}
                    onPress={() => {
                      if (lyricsSynced) {
                        Haptics.selectionAsync().catch(() => {});
                        onSeek(line.timeSec);
                      }
                    }}
                    onLongPress={() => shareLyricQuote(line.text)}
                    style={styles.singLineBtn}
                  >
                    {isActive && line.words.length > 0 ? (
                      <Text style={styles.singActiveLine}>
                        {line.words.map((w, wi) => {
                          const isCurWord = wi === frame.activeWordIndex;
                          const isDone = wi < frame.activeWordIndex;
                          return (
                            <Text
                              key={wi}
                              style={{
                                color: isCurWord
                                  ? '#FFFFFF'
                                  : isDone
                                    ? 'rgba(255,255,255,0.94)'
                                    : 'rgba(255,255,255,0.42)',
                                textShadowColor: isCurWord
                                  ? 'rgba(220,242,255,0.85)'
                                  : isDone
                                    ? 'rgba(255,255,255,0.22)'
                                    : 'transparent',
                                textShadowOffset: { width: 0, height: 0 },
                                textShadowRadius: isCurWord ? 18 : isDone ? 6 : 0,
                              }}
                            >
                              {w.text}
                              {wi < line.words.length - 1 ? ' ' : ''}
                            </Text>
                          );
                        })}
                      </Text>
                    ) : (
                      <Text
                        style={[
                          styles.singLineText,
                          {
                            color: `rgba(255,255,255,${isActive ? 1 : inactiveOpacity})`,
                            fontSize: isActive ? 26 : dist === 1 ? 22 : 20,
                            fontWeight: isActive ? '900' : '700',
                          },
                        ]}
                      >
                        {line.text}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {/* Top & bottom dreamy fade edge masks */}
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(5,7,12,0.72)', 'transparent']}
              style={styles.singTopFade}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['transparent', 'rgba(5,7,12,0.78)']}
              style={styles.singBottomFade}
            />
          </View>
        ) : styleMode === 'glass' ? (
          /* MODE 4: GLASS MINIMAL (VisionOS Frosted Obsidian Stage Card) */
          <View style={styles.glassStageOuter}>
            <View style={styles.glassCard}>
              <BlurView
                intensity={Platform.OS === 'ios' ? 58 : 66}
                tint="dark"
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient
                colors={[
                  'rgba(255, 255, 255, 0.14)',
                  'rgba(255, 255, 255, 0.03)',
                  'rgba(8, 10, 18, 0.44)',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              {/* Compact Song Identity Header Inside Glass Card */}
              <View style={styles.glassHeader}>
                <Image
                  source={{ uri: hiResArtwork || track.coverUrl }}
                  style={styles.glassMiniArt}
                  contentFit="cover"
                />
                <View style={styles.glassHeaderMeta}>
                  <Text style={styles.glassTrackTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.glassTrackArtist} numberOfLines={1}>
                    {track.artist}
                  </Text>
                </View>
                <View
                  style={[
                    styles.glassLiveBadge,
                    { borderColor: accentColor + '66', backgroundColor: accentColor + '22' },
                  ]}
                >
                  <View style={[styles.glassLiveDot, { backgroundColor: accentColor }]} />
                  <Text style={[styles.glassLiveText, { color: '#FFFFFF' }]}>
                    {lyricsSynced ? 'LIVE' : 'TEXT'}
                  </Text>
                </View>
              </View>

              <View style={styles.glassDivider} />

              {frame.isInstrumentalGap ? (
                <View style={styles.glassGapWrap}>
                  <View style={styles.gapDots}>
                    <View style={[styles.gapDot, { backgroundColor: accentColor }]} />
                    <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.72 }]} />
                    <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.44 }]} />
                  </View>
                  <Text style={styles.glassGapHint}>Instrumental interlude</Text>
                  {frame.upcomingLines[0] && (
                    <Text style={styles.glassNextLine} numberOfLines={2}>
                      “{frame.upcomingLines[0]}”
                    </Text>
                  )}
                </View>
              ) : (
                <View style={styles.glassLyricBody}>
                  {!!frame.prevLineText && (
                    <Text style={styles.glassPrevLine} numberOfLines={1}>
                      {frame.prevLineText}
                    </Text>
                  )}

                  {frame.activeLine && (
                    <Text style={styles.glassActiveLine} textBreakStrategy="balanced">
                      {frame.activeLine.words.length > 0
                        ? frame.activeLine.words.map((w, wi) => {
                            const isCur = wi === frame.activeWordIndex;
                            const isDone = wi < frame.activeWordIndex;
                            return (
                              <Text
                                key={`${frame.activeLineIndex}_gw_${wi}`}
                                style={{
                                  color: isCur
                                    ? '#FFFFFF'
                                    : isDone
                                      ? 'rgba(255,255,255,0.88)'
                                      : 'rgba(255,255,255,0.34)',
                                  textShadowColor: isCur ? 'rgba(220,242,255,0.85)' : 'transparent',
                                  textShadowOffset: { width: 0, height: 0 },
                                  textShadowRadius: isCur ? 18 : 0,
                                }}
                              >
                                {w.text}
                                {wi < frame.activeLine!.words.length - 1 ? ' ' : ''}
                              </Text>
                            );
                          })
                        : frame.activeLine.text}
                    </Text>
                  )}

                  {!!frame.upcomingLineText && (
                    <Text style={styles.glassNextLine} numberOfLines={2}>
                      {frame.upcomingLineText}
                    </Text>
                  )}
                </View>
              )}

              {/* Subtle Glass Progress Hairline */}
              <View style={styles.glassProgressTrack}>
                <View
                  style={[
                    styles.glassProgressFill,
                    { width: `${pct}%`, backgroundColor: accentColor },
                  ]}
                />
              </View>
            </View>
          </View>
        ) : styleMode === 'poster' ? (
          /* MODE 3: EDITORIAL VINYL POSTER SHOWCASE */
          <View style={styles.posterContainer}>
            <View style={[styles.posterVinylStage, { width: posterCoverSize + 44, height: posterCoverSize }]}>
              {/* Realistic Peeking Spinning Vinyl Disc */}
              <Animated.View
                style={[
                  styles.vinylDisc,
                  {
                    width: posterCoverSize - 10,
                    height: posterCoverSize - 10,
                    borderRadius: (posterCoverSize - 10) / 2,
                  },
                  vinylSpinStyle,
                ]}
              >
                <LinearGradient
                  colors={['#11131A', '#2B3042', '#0E1016', '#252A3A', '#090A0F']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.vinylGrooveOuter} />
                <View style={styles.vinylGrooveMid} />
                <View style={[styles.vinylLabel, { backgroundColor: accentColor }]}>
                  <View style={styles.vinylSpindle} />
                </View>
              </Animated.View>

              {/* Framed High-Res Album Sleeve */}
              <View style={[styles.posterArtShadow, { shadowColor: accentColor }]}>
                <Image
                  source={{ uri: hiResArtwork || track.coverUrl }}
                  style={[styles.posterArt, { width: posterCoverSize, height: posterCoverSize }]}
                  contentFit="cover"
                />
              </View>
            </View>

            <View style={styles.posterSongMeta}>
              <Text style={styles.posterTitle} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.posterArtist} numberOfLines={1}>
                {track.artist}
              </Text>
              <View style={styles.posterBadgeRow}>
                <View style={styles.posterMicroPill}>
                  <Text style={styles.posterMicroText}>{sourceLabel.toUpperCase()}</Text>
                </View>
                {!!track.album && track.album !== 'Single' && (
                  <Text style={styles.posterAlbumText} numberOfLines={1}>
                    {track.album}
                  </Text>
                )}
              </View>
            </View>

            {frame.isInstrumentalGap ? (
              <View style={styles.posterGapCard}>
                <View style={styles.gapDots}>
                  <View style={[styles.gapDot, { backgroundColor: accentColor }]} />
                  <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.7 }]} />
                  <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.4 }]} />
                </View>
                <View style={styles.gapTrack}>
                  <View
                    style={[
                      styles.gapFill,
                      { width: `${Math.round(frame.gapProgress * 100)}%`, backgroundColor: accentColor },
                    ]}
                  />
                </View>
                {frame.upcomingLines[0] && (
                  <Text style={styles.posterUpcomingHero} numberOfLines={2}>
                    “{frame.upcomingLines[0]}”
                  </Text>
                )}
              </View>
            ) : (
              <View style={styles.posterStanzaCard}>
                <BlurView
                  intensity={Platform.OS === 'ios' ? 32 : 38}
                  tint="dark"
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.posterStanzaTint} />
                {!!frame.prevLineText && (
                  <Text style={styles.posterPrevLine} numberOfLines={1}>
                    {frame.prevLineText}
                  </Text>
                )}

                {frame.activeLine && (
                  <Text style={styles.posterActiveLine} textBreakStrategy="balanced">
                    {frame.activeLine.words.length > 0
                      ? frame.activeLine.words.map((w, wi) => {
                          const isSpoken = wi <= frame.activeWordIndex;
                          const isCurrent = wi === frame.activeWordIndex;
                          const glyph = showEmojis && isCurrent ? getWordAccentGlyph(w.text) : null;
                          return (
                            <Text
                              key={`${frame.activeLineIndex}_pw_${wi}`}
                              style={{
                                color: isSpoken ? '#FFFFFF' : 'rgba(255,255,255,0.40)',
                                textShadowColor: isCurrent ? 'rgba(220,242,255,0.75)' : 'transparent',
                                textShadowOffset: { width: 0, height: 0 },
                                textShadowRadius: isCurrent ? 14 : 0,
                              }}
                            >
                              {w.text}
                              {glyph ? ` ${glyph}` : ''}
                              {wi < frame.activeLine!.words.length - 1 ? ' ' : ''}
                            </Text>
                          );
                        })
                      : frame.activeLine.text}
                  </Text>
                )}

                {!!frame.upcomingLineText && (
                  <Text style={styles.posterNextLine} numberOfLines={2}>
                    {frame.upcomingLineText}
                  </Text>
                )}
              </View>
            )}
          </View>
        ) : frame.isInstrumentalGap ? (
          /* SPOTLIGHT INTRO / INSTRUMENTAL GAP */
          <View style={styles.centerState}>
            <View style={[styles.posterArtShadow, { shadowColor: accentColor }]}>
              <Image source={{ uri: hiResArtwork || track.coverUrl }} style={styles.gapArtwork} contentFit="cover" />
            </View>
            <Text style={styles.gapTrackTitle} numberOfLines={1}>
              {track.title}
            </Text>
            <Text style={styles.gapTrackArtist} numberOfLines={1}>
              {track.artist}
            </Text>

            <View style={[styles.gapDots, { marginTop: 10 }]}>
              <View style={[styles.gapDot, { backgroundColor: accentColor, opacity: 0.95 }]} />
              <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.72 }]} />
              <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.44 }]} />
            </View>
            <View style={styles.gapTrack}>
              <View
                style={[
                  styles.gapFill,
                  { width: `${Math.round(frame.gapProgress * 100)}%`, backgroundColor: accentColor },
                ]}
              />
            </View>

            {frame.upcomingLines.length > 0 && (
              <View style={styles.upNextBox}>
                <BlurView
                  intensity={Platform.OS === 'ios' ? 40 : 48}
                  tint="dark"
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.upNextTint} />
                <Text style={[styles.upNextKicker, { color: accentColor }]}>COMING UP</Text>
                {frame.upcomingLines.map((line, i) => (
                  <Text
                    key={i}
                    style={[styles.upNextLine, i === 1 && { opacity: 0.56, fontSize: 13 }]}
                    numberOfLines={2}
                  >
                    {line}
                  </Text>
                ))}
              </View>
            )}
          </View>
        ) : (
          /* MODE 1: SPOTLIGHT KINETIC WORD STAGE (Sharp Portrait + Luminous Glow + Frosted Pill) */
          <View style={styles.spotlightWrap}>
            {/* Horizontal Preceding Phrase Words */}
            <View style={styles.prevCascade}>
              {frame.prevWords.map((pw, idx) => {
                const depth = frame.prevWords.length - 1 - idx;
                return (
                  <Text
                    key={`eprev_${frame.activeLineIndex}_${pw.index}`}
                    style={[
                      styles.prevCascadeWord,
                      {
                        opacity: depth === 0 ? 0.95 : depth === 1 ? 0.78 : 0.54,
                        fontSize: depth === 0 ? 22 : depth === 1 ? 19 : 16.5,
                        fontWeight: depth === 0 ? '800' : depth === 1 ? '700' : '600',
                      },
                    ]}
                  >
                    {pw.text}
                    {pw.glyph ? ` ${pw.glyph}` : ''}
                  </Text>
                );
              })}
            </View>

            {/* HERO ACTIVE WORD with Unclipped Luminous Dual-Layer Glow */}
            {frame.heroWord && (
              <Animated.View style={[styles.heroRow, heroWordAnimStyle]}>
                <Text
                  pointerEvents="none"
                  accessible={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.68}
                  style={[styles.heroWordGlowLayer, { fontSize: heroFontSize }]}
                >
                  {frame.heroWord.text}
                  {frame.heroWord.glyph ? ` ${frame.heroWord.glyph}` : ''}
                </Text>

                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.68}
                  style={[styles.heroWordText, { fontSize: heroFontSize }]}
                >
                  {frame.heroWord.text}
                  {frame.heroWord.glyph ? ` ${frame.heroWord.glyph}` : ''}
                </Text>
              </Animated.View>
            )}

            {/* Real Frosted Glass Context Pill */}
            {frame.activeLine && (
              <View
                style={[
                  styles.fullLineChip,
                  frame.activeLine.text.length > 42 && styles.fullLineChipMulti,
                ]}
              >
                <BlurView
                  intensity={Platform.OS === 'ios' ? 42 : 48}
                  tint="dark"
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.fullLineChipTint} />
                <Text
                  style={styles.fullLineChipText}
                  numberOfLines={2}
                  textBreakStrategy="balanced"
                >
                  {frame.activeLine.words.length > 0
                    ? frame.activeLine.words.map((w, wi) => (
                        <Text
                          key={wi}
                          style={{
                            color:
                              wi <= frame.activeWordIndex
                                ? '#FFFFFF'
                                : 'rgba(255,255,255,0.58)',
                            fontWeight: wi === frame.activeWordIndex ? '800' : '700',
                          }}
                        >
                          {w.text}
                          {wi < frame.activeLine!.words.length - 1 ? ' ' : ''}
                        </Text>
                      ))
                    : frame.activeLine.text}
                </Text>
              </View>
            )}

            {frame.upcomingLineText && (
              <Text style={styles.upcomingLine} numberOfLines={1}>
                {frame.upcomingLineText}
              </Text>
            )}
          </View>
        )}
      </TouchableOpacity>

      {/* Bottom Frosted Liquid-Glass Transport Capsule */}
      {showChrome && (
        <View style={[styles.bottomCapsuleWrap, { paddingBottom: bottomPadding }]}>
          <View style={styles.bottomCapsule}>
            <BlurView
              intensity={Platform.OS === 'ios' ? 52 : 62}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.bottomCapsuleTint} />

            <TouchableOpacity onPress={onPrev} style={styles.ctrlIcon}>
              <Ionicons name="play-skip-back" size={18} color="#FFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onTogglePlayPause} style={styles.playMiniBtn}>
              {isBuffering ? (
                <ActivityIndicator size="small" color="#05070B" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={17}
                  color="#05070B"
                  style={!isPlaying ? { marginLeft: 2 } : undefined}
                />
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={onNext} style={styles.ctrlIcon}>
              <Ionicons name="play-skip-forward" size={18} color="#FFF" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.9}
              onLayout={(e) => {
                miniTrackWidthRef.current = Math.max(1, e.nativeEvent.layout.width);
              }}
              onPress={(e) => {
                const frac = Math.max(0, Math.min(1, e.nativeEvent.locationX / miniTrackWidthRef.current));
                onSeek(frac * (durationSec || 180));
              }}
              style={styles.miniTrackHit}
            >
              <View style={styles.miniTrack} pointerEvents="none">
                <View style={[styles.miniFill, { width: `${pct}%`, backgroundColor: accentColor }]} />
              </View>
            </TouchableOpacity>

            {lyricsSynced && (
              <View
                style={[
                  styles.syncCtrl,
                  isOffsetActive && {
                    backgroundColor: accentColor + '2A',
                    borderColor: accentColor + '70',
                  },
                ]}
              >
                <TouchableOpacity
                  hitSlop={8}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    adjustLyricsOffset(-200);
                  }}
                >
                  <Text style={styles.syncSign}>−</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={resetLyricsOffset}>
                  <Text style={[styles.syncVal, isOffsetActive && { color: '#FFFFFF' }]}>
                    {lyricsOffsetMs === 0
                      ? 'Sync'
                      : `${lyricsOffsetMs > 0 ? '+' : ''}${(lyricsOffsetMs / 1000).toFixed(1)}s`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  hitSlop={8}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    adjustLyricsOffset(200);
                  }}
                >
                  <Text style={styles.syncSign}>+</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.providerBadge}>
              <View
                style={[
                  styles.providerDot,
                  { backgroundColor: lyricsSynced ? '#32D74B' : '#F5C451' },
                ]}
              />
              <Text style={styles.providerTag} numberOfLines={1}>
                {sourceLabel}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#05070B',
  },
  rimGlow: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1,
  },
  posterWatermarkWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    opacity: 0.11,
  },
  posterWatermarkText: {
    color: '#FFFFFF',
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: -1.8,
    textAlign: 'center',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
    zIndex: 20,
  },
  modePillsOuter: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
    gap: 1,
  },
  modePillsTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 12, 20, 0.44)',
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 999,
  },
  modePillActive: {
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  modeText: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 11,
    fontWeight: '700',
  },
  modeTextActive: {
    color: '#06070C',
    fontWeight: '800',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(10, 12, 20, 0.50)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockWrap: {
    alignItems: 'center',
    marginTop: 14,
    zIndex: 10,
  },
  clockDate: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.4,
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  clockTime: {
    color: '#FFFFFF',
    fontSize: 44,
    fontWeight: '800',
    lineHeight: 50,
    letterSpacing: -0.8,
    paddingHorizontal: 10,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.58)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 16,
  },
  stageBody: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  centerState: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  gapArtwork: {
    width: 102,
    height: 102,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    marginBottom: 4,
  },
  gapTrackTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowRadius: 10,
  },
  gapTrackArtist: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  upNextBox: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    gap: 4,
    maxWidth: '94%',
  },
  upNextTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 12, 20, 0.42)',
  },
  upNextKicker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  upNextLine: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  mutedText: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  retryLyricsPill: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 8.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  retryLyricsText: {
    fontSize: 12.5,
    fontWeight: '700',
    includeFontPadding: false,
  },
  /* --- SING MODE --- */
  singWrap: {
    flex: 1,
    position: 'relative',
  },
  singScroll: {
    paddingVertical: 72,
    paddingHorizontal: 10,
    gap: 20,
  },
  singLineBtn: {
    paddingVertical: 3,
  },
  singLineText: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 30,
    letterSpacing: -0.2,
  },
  singActiveLine: {
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  singTopFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 46,
  },
  singBottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 52,
  },
  /* --- GAP HELPERS --- */
  gapDots: {
    flexDirection: 'row',
    gap: 8,
  },
  gapDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gapTrack: {
    width: 148,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.20)',
    overflow: 'hidden',
  },
  gapFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  /* --- SPOTLIGHT MODE --- */
  spotlightWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingTop: 10,
  },
  prevCascade: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'center',
    columnGap: 10,
    rowGap: 2,
    marginBottom: 4,
    minHeight: 34,
    maxWidth: '96%',
    paddingHorizontal: 12,
  },
  prevCascadeWord: {
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  heroRow: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  heroWordGlowLayer: {
    position: 'absolute',
    left: 24,
    right: 24,
    color: 'rgba(218, 240, 255, 0.46)',
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -1.1,
    paddingHorizontal: 24,
    paddingVertical: 12,
    includeFontPadding: false,
    textShadowColor: 'rgba(190, 232, 255, 0.92)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 24,
  },
  heroWordText: {
    width: '100%',
    color: '#FFFFFF',
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -1.1,
    paddingHorizontal: 24,
    paddingVertical: 12,
    includeFontPadding: false,
    textShadowColor: 'rgba(255, 255, 255, 0.62)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  },
  fullLineChip: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 7.5,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.30)',
    maxWidth: '94%',
  },
  fullLineChipMulti: {
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 18,
  },
  fullLineChipTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 10, 18, 0.42)',
  },
  fullLineChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 17,
    letterSpacing: -0.1,
  },
  upcomingLine: {
    marginTop: 10,
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 13.5,
    fontWeight: '700',
    maxWidth: '90%',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
  /* --- GLASS MINIMAL MODE --- */
  glassStageOuter: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  glassCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: 'rgba(10, 12, 20, 0.34)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 26,
  },
  glassHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  glassMiniArt: {
    width: 42,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  glassHeaderMeta: {
    flex: 1,
    minWidth: 0,
  },
  glassTrackTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    includeFontPadding: false,
  },
  glassTrackArtist: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    includeFontPadding: false,
  },
  glassLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  glassLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  glassLiveText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  glassDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginVertical: 18,
  },
  glassLyricBody: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 170,
    gap: 14,
  },
  glassPrevLine: {
    color: 'rgba(255,255,255,0.40)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  glassActiveLine: {
    fontSize: 26,
    fontWeight: '900',
    lineHeight: 36,
    letterSpacing: -0.4,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  glassNextLine: {
    color: 'rgba(255,255,255,0.52)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  glassGapWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 170,
    gap: 12,
  },
  glassGapHint: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  glassProgressTrack: {
    position: 'absolute',
    left: 22,
    right: 22,
    bottom: 0,
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  glassProgressFill: {
    height: '100%',
  },
  /* --- POSTER VINYL MODE --- */
  posterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    width: '100%',
  },
  posterVinylStage: {
    position: 'relative',
    justifyContent: 'center',
  },
  vinylDisc: {
    position: 'absolute',
    right: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  vinylGrooveOuter: {
    position: 'absolute',
    width: '78%',
    height: '78%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  vinylGrooveMid: {
    position: 'absolute',
    width: '56%',
    height: '56%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  vinylLabel: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vinylSpindle: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#05070B',
  },
  posterArtShadow: {
    shadowOpacity: 0.48,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  posterArt: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.30)',
  },
  posterSongMeta: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 16,
    maxWidth: '94%',
  },
  posterTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  posterArtist: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '600',
  },
  posterBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 2,
  },
  posterMicroPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  posterMicroText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  posterAlbumText: {
    color: 'rgba(255,255,255,0.56)',
    fontSize: 11,
    fontWeight: '600',
    maxWidth: 190,
  },
  posterStanzaCard: {
    width: '96%',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 18,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 8,
  },
  posterStanzaTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 10, 18, 0.36)',
  },
  posterPrevLine: {
    color: 'rgba(255,255,255,0.38)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  posterActiveLine: {
    fontSize: 22.5,
    fontWeight: '900',
    lineHeight: 31,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  posterNextLine: {
    color: 'rgba(255,255,255,0.46)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  posterGapCard: {
    marginTop: 6,
    alignItems: 'center',
    gap: 8,
  },
  posterUpcomingHero: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: 270,
  },
  /* --- BOTTOM LIQUID-GLASS CAPSULE --- */
  bottomCapsuleWrap: {
    paddingHorizontal: 12,
    zIndex: 20,
  },
  bottomCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  bottomCapsuleTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(8, 10, 18, 0.48)',
  },
  ctrlIcon: {
    padding: 4,
  },
  playMiniBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniTrackHit: {
    flex: 1,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  miniTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  miniFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  syncCtrl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  syncSign: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  syncVal: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 10,
    fontWeight: '700',
    minWidth: 32,
    textAlign: 'center',
    includeFontPadding: false,
  },
  providerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 68,
  },
  providerDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
  },
  providerTag: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 10,
    fontWeight: '700',
  },
});
