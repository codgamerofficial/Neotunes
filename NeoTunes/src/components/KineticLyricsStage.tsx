import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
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
  prepareExpoLyricLines,
} from '@/services/kineticLyrics';
import { usePlayerStore } from '@/store/playerStore';
import type { LyricLine, Track } from '@/types/music';

export type ExpoLyricsVisualStyle = 'spotlight' | 'sing' | 'poster';

interface KineticLyricsStageProps {
  track: Track;
  lyrics: LyricLine[];
  lyricsSynced: boolean;
  lyricsLoading: boolean;
  lyricsProvider: string | null;
  progressSec: number;
  durationSec: number;
  isPlaying: boolean;
  accentColor: string;
  fullStage: boolean;
  onToggleFullStage: () => void;
  onSeek: (seconds: number) => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
}

const STYLE_LABELS: { id: ExpoLyricsVisualStyle; label: string }[] = [
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'sing', label: 'Sing' },
  { id: 'poster', label: 'Poster' },
];

const BOKEH_SEEDS = [
  { left: '12%', top: '20%', size: 5, dur: 5200 },
  { left: '28%', top: '68%', size: 4, dur: 6400 },
  { left: '46%', top: '28%', size: 6, dur: 5800 },
  { left: '66%', top: '74%', size: 5, dur: 4900 },
  { left: '82%', top: '24%', size: 4, dur: 6100 },
  { left: '74%', top: '52%', size: 7, dur: 5500 },
  { left: '18%', top: '46%', size: 6, dur: 6700 },
];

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
  active,
}: {
  left: string;
  top: string;
  size: number;
  dur: number;
  active: boolean;
}) {
  const ty = useSharedValue(0);
  const op = useSharedValue(0.25);

  useEffect(() => {
    if (!active) {
      ty.value = withTiming(0, { duration: 400 });
      op.value = withTiming(0.2, { duration: 400 });
      return;
    }
    ty.value = withRepeat(
      withSequence(
        withTiming(-22, { duration: dur, easing: Easing.inOut(Easing.sin) }),
        withTiming(12, { duration: dur, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    op.value = withRepeat(
      withSequence(
        withTiming(0.65, { duration: dur * 0.6 }),
        withTiming(0.18, { duration: dur * 0.6 })
      ),
      -1,
      true
    );
  }, [active, dur, op, ty]);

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
  lyricsLoading,
  lyricsProvider,
  progressSec,
  durationSec,
  isPlaying,
  accentColor,
  fullStage,
  onToggleFullStage,
  onSeek,
  onTogglePlayPause,
  onNext,
  onPrev,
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

  // Keep clock updated
  useEffect(() => {
    const id = setInterval(() => setClockDate(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  // Anchor progress readings for smooth 60fps word transitions
  useEffect(() => {
    anchorRef.current = { sec: progressSec, atMs: Date.now() };
    if (!isPlaying) setSmoothSec(progressSec);
  }, [progressSec, isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const tick = () => {
      const elapsed = (Date.now() - anchorRef.current.atMs) / 1000;
      setSmoothSec(anchorRef.current.sec + Math.max(0, Math.min(0.6, elapsed)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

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
      }),
    [preparedLines, syncedTimeSec, lyricsSynced, showEmojis]
  );

  // Subtle breathing artwork scale & smooth hero word entrance physics
  const artScale = useSharedValue(1.06);
  const wordScale = useSharedValue(1);
  const wordTranslateY = useSharedValue(0);
  const wordOpacity = useSharedValue(1);

  useEffect(() => {
    if (isPlaying) {
      artScale.value = withRepeat(
        withSequence(
          withTiming(1.11, { duration: 3600, easing: Easing.inOut(Easing.sin) }),
          withTiming(1.04, { duration: 3600, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      );
    } else {
      artScale.value = withTiming(1.04, { duration: 500 });
    }
  }, [isPlaying, artScale]);

  useEffect(() => {
    wordOpacity.value = 0.28;
    wordTranslateY.value = 12;
    wordScale.value = 0.86;
    wordOpacity.value = withTiming(1, { duration: 180 });
    wordTranslateY.value = withSpring(0, { damping: 16, stiffness: 280, mass: 0.7 });
    wordScale.value = withSpring(1, { damping: 14, stiffness: 260, mass: 0.7 });
  }, [frame.activeLineIndex, frame.activeWordIndex, wordOpacity, wordScale, wordTranslateY]);

  const artAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artScale.value }],
  }));

  const heroWordAnimStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateY: wordTranslateY.value }, { scale: wordScale.value }],
  }));

  // Auto-scroll Sing mode
  useEffect(() => {
    if (styleMode !== 'sing' || frame.activeLineIndex < 0) return;
    if (Date.now() < userScrollUntilRef.current) return;
    const y = lineOffsetsRef.current[frame.activeLineIndex];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, y - height * 0.22),
        animated: true,
      });
    }
  }, [frame.activeLineIndex, styleMode, height]);

  const { dateStr, timeStr } = formatClock(clockDate);
  const pct = durationSec > 0 ? Math.min(100, Math.max(0, (smoothSec / durationSec) * 100)) : 0;
  const heroFontSize = Math.min(54, Math.max(36, Math.round(width * 0.115)));

  return (
    <View style={styles.container}>
      {/* Breathing Full-Bleed Artwork Atmosphere */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, artAnimStyle]}>
        <Image
          source={{ uri: track.coverUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={styleMode === 'poster' ? 14 : styleMode === 'spotlight' ? 24 : 50}
        />
      </Animated.View>

      <LinearGradient
        colors={[
          'rgba(5, 7, 11, 0.45)',
          'rgba(5, 7, 11, 0.62)',
          'rgba(5, 7, 11, 0.88)',
        ]}
        locations={[0, 0.48, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Floating Bokeh Particles */}
      {BOKEH_SEEDS.map((b, i) => (
        <FloatingBokehDot
          key={i}
          left={b.left}
          top={b.top}
          size={b.size}
          dur={b.dur}
          active={isPlaying}
        />
      ))}

      {/* Subtle Liquid Rim Glow Frame */}
      <View
        pointerEvents="none"
        style={[
          styles.rimGlow,
          { borderColor: fullStage ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)' },
        ]}
      />

      {/* Compact Stage Toolbar */}
      {showChrome && (
        <View style={styles.toolbar}>
          <View style={styles.modePills}>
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
              onPress={() => setShowClock((v) => !v)}
              style={[styles.miniBtn, showClock && styles.miniBtnActive]}
              accessibilityLabel="Toggle Clock"
            >
              <Ionicons name="time-outline" size={16} color={showClock ? '#05070B' : '#FFF'} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowEmojis((v) => !v)}
              style={[styles.miniBtn, showEmojis && styles.miniBtnActive]}
              accessibilityLabel="Toggle Lyric Emojis"
            >
              <Ionicons name="happy-outline" size={16} color={showEmojis ? '#05070B' : '#FFF'} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                onToggleFullStage();
              }}
              style={[styles.miniBtn, fullStage && { backgroundColor: accentColor }]}
              accessibilityLabel="Toggle Full Stage"
            >
              <Ionicons
                name={fullStage ? 'contract-outline' : 'expand-outline'}
                size={16}
                color="#FFF"
              />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Lock-Screen Style Date & Clock */}
      {showClock && styleMode !== 'sing' && (
        <View style={styles.clockWrap} pointerEvents="none">
          <Text style={styles.clockDate}>{dateStr}</Text>
          <Text style={styles.clockTime}>{timeStr}</Text>
        </View>
      )}

      {/* Main Stage Body */}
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
            <Ionicons name="musical-notes-outline" size={40} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>{track.title}</Text>
            <Text style={styles.mutedText}>Lyrics unavailable for this track.</Text>
          </View>
        ) : styleMode === 'sing' ? (
          <ScrollView
            ref={scrollRef}
            onScrollBeginDrag={() => {
              userScrollUntilRef.current = Date.now() + 3500;
            }}
            contentContainerStyle={styles.singScroll}
            showsVerticalScrollIndicator={false}
          >
            {preparedLines.map((line, idx) => {
              const isActive = lyricsSynced && idx === frame.activeLineIndex;
              const isPast = lyricsSynced && idx < frame.activeLineIndex;
              return (
                <TouchableOpacity
                  key={`${idx}_${line.timeSec}`}
                  onLayout={(e) => {
                    lineOffsetsRef.current[idx] = e.nativeEvent.layout.y;
                  }}
                  onPress={() => {
                    if (lyricsSynced) onSeek(line.timeSec);
                  }}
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
                                  ? 'rgba(255,255,255,0.92)'
                                  : 'rgba(255,255,255,0.45)',
                              textShadowColor: isCurWord ? 'rgba(255,255,255,0.65)' : 'transparent',
                              textShadowRadius: isCurWord ? 14 : 0,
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
                        isActive && { color: '#FFFFFF', fontSize: 25, fontWeight: '900' },
                        isPast && { color: 'rgba(255,255,255,0.34)' },
                      ]}
                    >
                      {line.text}
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : frame.isInstrumentalGap ? (
          <View style={styles.centerState}>
            <View style={styles.gapDots}>
              <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.9 }]} />
              <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.65 }]} />
              <View style={[styles.gapDot, { backgroundColor: '#FFF', opacity: 0.4 }]} />
            </View>
            <View style={styles.gapTrack}>
              <View
                style={[styles.gapFill, { width: `${Math.round(frame.gapProgress * 100)}%` }]}
              />
            </View>
            {frame.upcomingLineText && (
              <Text style={styles.nextCueText} numberOfLines={2}>
                Next: “{frame.upcomingLineText}”
              </Text>
            )}
          </View>
        ) : (
          <View style={styles.spotlightWrap}>
            {styleMode === 'poster' && (
              <View style={styles.posterArtWrap}>
                <Image
                  source={{ uri: track.coverUrl }}
                  style={styles.posterArt}
                  contentFit="cover"
                />
                <Text style={styles.posterTitle} numberOfLines={1}>
                  {track.title}
                </Text>
              </View>
            )}

            {/* Preceding Context Words */}
            <View style={styles.prevRow}>
              {frame.prevWords.map((pw) => (
                <Text
                  key={`eprev_${frame.activeLineIndex}_${pw.index}`}
                  style={[
                    styles.prevWord,
                    {
                      opacity: pw.opacity,
                      fontSize: Math.round(22 * pw.scale),
                    },
                  ]}
                >
                  {pw.text}
                  {pw.glyph ? ` ${pw.glyph}` : ''}
                </Text>
              ))}
            </View>

            {/* HERO WORD */}
            {frame.heroWord && (
              <Animated.View style={[styles.heroRow, heroWordAnimStyle]}>
                <Text style={[styles.heroWordText, { fontSize: heroFontSize }]}>
                  {frame.heroWord.text}
                  {frame.heroWord.glyph ? ` ${frame.heroWord.glyph}` : ''}
                </Text>
              </Animated.View>
            )}

            {/* Upcoming Words */}
            <View style={styles.nextRow}>
              {frame.nextWords.map((nw) => (
                <Text
                  key={`enext_${frame.activeLineIndex}_${nw.index}`}
                  style={[styles.nextWord, { opacity: nw.opacity }]}
                >
                  {nw.text}
                </Text>
              ))}
            </View>

            {frame.upcomingLineText && (
              <Text style={styles.upcomingLine} numberOfLines={1}>
                {frame.upcomingLineText}
              </Text>
            )}
          </View>
        )}
      </TouchableOpacity>

      {/* Bottom Floating Mini Stage Transport */}
      {showChrome && (
        <View style={styles.bottomCapsuleWrap}>
          <View style={styles.bottomCapsule}>
            <TouchableOpacity onPress={onPrev} style={styles.ctrlIcon}>
              <Ionicons name="play-skip-back" size={18} color="#FFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onTogglePlayPause} style={styles.playMiniBtn}>
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={18}
                color="#05070B"
                style={!isPlaying ? { marginLeft: 2 } : undefined}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onNext}
              style={styles.ctrlIcon}
            >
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
              <View style={styles.miniTrack}>
                <View style={[styles.miniFill, { width: `${pct}%` }]} />
              </View>
            </TouchableOpacity>
            {lyricsSynced && (
              <View style={styles.syncCtrl}>
                <TouchableOpacity
                  hitSlop={6}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    adjustLyricsOffset(-250);
                  }}
                >
                  <Text style={styles.syncSign}>−</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={resetLyricsOffset}>
                  <Text style={styles.syncVal}>
                    {lyricsOffsetMs === 0 ? 'Sync' : `${lyricsOffsetMs > 0 ? '+' : ''}${(lyricsOffsetMs / 1000).toFixed(2)}s`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  hitSlop={6}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    adjustLyricsOffset(250);
                  }}
                >
                  <Text style={styles.syncSign}>+</Text>
                </TouchableOpacity>
              </View>
            )}
            {lyricsProvider && (
              <Text style={styles.providerTag} numberOfLines={1}>
                {lyricsProvider.split(' ')[0]}
              </Text>
            )}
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
    borderRadius: 24,
    marginHorizontal: 10,
    marginBottom: 10,
    backgroundColor: '#05070B',
  },
  rimGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    zIndex: 20,
  },
  modePills: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    gap: 2,
  },
  modePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  modePillActive: {
    backgroundColor: '#FFFFFF',
  },
  modeText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '700',
  },
  modeTextActive: {
    color: '#05070B',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  clockWrap: {
    alignItems: 'center',
    marginTop: 8,
    zIndex: 10,
  },
  clockDate: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontWeight: '600',
  },
  clockTime: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 44,
    fontWeight: '800',
    lineHeight: 48,
    fontVariant: ['tabular-nums'],
  },
  stageBody: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  mutedText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  singScroll: {
    paddingVertical: 32,
    paddingHorizontal: 8,
    gap: 16,
  },
  singLineBtn: {
    paddingVertical: 4,
  },
  singLineText: {
    color: 'rgba(255,255,255,0.52)',
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 30,
  },
  singActiveLine: {
    fontSize: 26,
    fontWeight: '900',
    lineHeight: 34,
  },
  gapDots: {
    flexDirection: 'row',
    gap: 10,
  },
  gapDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  gapTrack: {
    width: 130,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  gapFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  nextCueText: {
    color: 'rgba(255,255,255,0.58)',
    fontSize: 13,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  spotlightWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  posterArtWrap: {
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  posterArt: {
    width: 112,
    height: 112,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  posterTitle: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 220,
  },
  prevRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 8,
    minHeight: 32,
  },
  prevWord: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  heroRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  heroWordText: {
    color: '#FFFFFF',
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -1,
    textShadowColor: 'rgba(255, 255, 255, 0.45)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 18,
  },
  nextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    minHeight: 24,
  },
  nextWord: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  upcomingLine: {
    marginTop: 12,
    color: 'rgba(255,255,255,0.38)',
    fontSize: 12.5,
    fontWeight: '500',
    maxWidth: '90%',
  },
  bottomCapsuleWrap: {
    paddingHorizontal: 14,
    paddingBottom: 12,
    zIndex: 20,
  },
  bottomCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.52)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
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
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  syncCtrl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  syncSign: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  syncVal: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  miniFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  providerTag: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 10,
    fontWeight: '700',
    maxWidth: 64,
  },
});
