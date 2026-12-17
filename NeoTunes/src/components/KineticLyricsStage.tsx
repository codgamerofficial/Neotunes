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
  getWordAccentGlyph,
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
  onRetryLyrics?: () => void;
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
  const op = useSharedValue(0.2);

  useEffect(() => {
    if (!active) {
      ty.value = withTiming(0, { duration: 400 });
      op.value = withTiming(0.16, { duration: 400 });
      return;
    }
    ty.value = withRepeat(
      withSequence(
        withTiming(-24, { duration: dur, easing: Easing.inOut(Easing.sin) }),
        withTiming(14, { duration: dur, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    op.value = withRepeat(
      withSequence(
        withTiming(0.58, { duration: dur * 0.6 }),
        withTiming(0.14, { duration: dur * 0.6 })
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

  useEffect(() => {
    anchorRef.current = { sec: progressSec, atMs: Date.now() };
    if (!isPlaying) setSmoothSec(progressSec);
  }, [progressSec, isPlaying]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const tick = () => {
      const elapsed = (Date.now() - anchorRef.current.atMs) / 1000;
      setSmoothSec(anchorRef.current.sec + Math.max(0, Math.min(1.1, elapsed)));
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

  const artScale = useSharedValue(1.06);
  const wordScale = useSharedValue(1);
  const wordTranslateY = useSharedValue(0);
  const wordOpacity = useSharedValue(1);

  useEffect(() => {
    if (isPlaying) {
      artScale.value = withRepeat(
        withSequence(
          withTiming(1.13, { duration: 4000, easing: Easing.inOut(Easing.sin) }),
          withTiming(1.05, { duration: 4000, easing: Easing.inOut(Easing.sin) })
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
    wordTranslateY.value = 14;
    wordScale.value = 0.88;
    wordOpacity.value = withTiming(1, { duration: 170 });
    wordTranslateY.value = withSpring(0, { damping: 16, stiffness: 300, mass: 0.68 });
    wordScale.value = withSpring(1, { damping: 14, stiffness: 270, mass: 0.68 });
  }, [frame.activeLineIndex, frame.activeWordIndex, wordOpacity, wordScale, wordTranslateY]);

  const artAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artScale.value }],
  }));

  const heroWordAnimStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateY: wordTranslateY.value }, { scale: wordScale.value }],
  }));

  useEffect(() => {
    if (styleMode !== 'sing' || frame.activeLineIndex < 0) return;
    if (Date.now() < userScrollUntilRef.current) return;
    const y = lineOffsetsRef.current[frame.activeLineIndex];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, y - height * 0.24),
        animated: true,
      });
    }
  }, [frame.activeLineIndex, styleMode, height]);

  const { dateStr, timeStr } = formatClock(clockDate);
  const pct = durationSec > 0 ? Math.min(100, Math.max(0, (smoothSec / durationSec) * 100)) : 0;

  // Responsive hero typography scaled smoothly by screen width and word length
  const heroLen = frame.heroWord?.text?.length || 0;
  const baseHeroSize = Math.min(54, Math.max(38, Math.round(width * 0.12)));
  const heroFontSize =
    heroLen >= 13
      ? Math.round(baseHeroSize * 0.66)
      : heroLen >= 9
        ? Math.round(baseHeroSize * 0.8)
        : baseHeroSize;
  const posterCoverSize = Math.min(182, Math.max(132, Math.round(width * 0.42)));

  return (
    <View style={styles.container}>
      {/* Full-Bleed Dynamic Artwork Atmosphere */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, artAnimStyle]}>
        <Image
          source={{ uri: track.coverUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={styleMode === 'poster' ? 24 : styleMode === 'spotlight' ? 32 : 48}
        />
      </Animated.View>

      <LinearGradient
        colors={[
          'rgba(5, 7, 11, 0.34)',
          'rgba(5, 7, 11, 0.56)',
          'rgba(5, 7, 11, 0.90)',
        ]}
        locations={[0, 0.46, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Poster Subtle Giant Editorial Title Watermark */}
      {styleMode === 'poster' && (
        <View style={styles.posterWatermarkWrap} pointerEvents="none">
          <Text style={styles.posterWatermarkText} numberOfLines={1}>
            {track.title.toUpperCase()}
          </Text>
        </View>
      )}

      {/* Floating Bokeh Ambient Particles */}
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

      {/* Subtle Fullscreen Edge Luminance */}
      {fullStage && (
        <View
          pointerEvents="none"
          style={[styles.rimGlow, { borderColor: 'rgba(255,255,255,0.22)' }]}
        />
      )}

      {/* Compact Liquid Glass Toolbar */}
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
                size={16}
                color={showClock ? '#FFFFFF' : 'rgba(255,255,255,0.6)'}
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
                size={15}
                color={showEmojis ? '#FFFFFF' : 'rgba(255,255,255,0.6)'}
              />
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
                size={15}
                color="#FFFFFF"
              />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Subtle Ambient Lockscreen Clock (Spotlight & optionally compact on Poster) */}
      {showClock && styleMode === 'spotlight' && (
        <View style={styles.clockWrap} pointerEvents="none">
          <Text style={styles.clockDate}>{dateStr}</Text>
          <Text style={styles.clockTime}>{timeStr}</Text>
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
            <Image source={{ uri: track.coverUrl }} style={styles.gapArtwork} contentFit="cover" />
            <Text style={styles.emptyTitle} numberOfLines={2}>
              {track.title}
            </Text>
            <Text style={styles.mutedText} numberOfLines={2}>
              {track.artist}
            </Text>
            <Text style={[styles.mutedText, { marginTop: 6, opacity: 0.72 }]}>
              Synced lyrics unavailable for this track.
            </Text>
            {onRetryLyrics && (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  onRetryLyrics();
                }}
                style={[styles.retryLyricsPill, { borderColor: accentColor + '66', backgroundColor: accentColor + '1F' }]}
              >
                <Ionicons name="refresh" size={14} color={accentColor} />
                <Text style={[styles.retryLyricsText, { color: accentColor }]}>Retry Lyrics Sync</Text>
              </TouchableOpacity>
            )}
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
                                  : 'rgba(255,255,255,0.44)',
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
        ) : styleMode === 'poster' ? (
          /* POSTER SPLIT VIEW: Hero Album Art + Song Identity + Cohesive Stanza Karaoke */
          <View style={styles.posterContainer}>
            <View style={[styles.posterArtShadow, { shadowColor: accentColor }]}>
              <Image
                source={{ uri: track.coverUrl }}
                style={[styles.posterArt, { width: posterCoverSize, height: posterCoverSize }]}
                contentFit="cover"
              />
            </View>

            <View style={styles.posterSongMeta}>
              <Text style={styles.posterTitle} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.posterArtist} numberOfLines={1}>
                {track.artist}
              </Text>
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
              <View style={styles.posterStanzaWrap}>
                {!!frame.prevLineText && (
                  <Text style={styles.posterPrevLine} numberOfLines={1}>
                    {frame.prevLineText}
                  </Text>
                )}

                {frame.activeLine && (
                  <Text style={styles.posterActiveLine}>
                    {frame.activeLine.words.length > 0
                      ? frame.activeLine.words.map((w, wi) => {
                          const isSpoken = wi <= frame.activeWordIndex;
                          const isCurrent = wi === frame.activeWordIndex;
                          const glyph = showEmojis && isCurrent ? getWordAccentGlyph(w.text) : null;
                          return (
                            <Text
                              key={`${frame.activeLineIndex}_pw_${wi}`}
                              style={{
                                color: isSpoken ? '#FFFFFF' : 'rgba(255,255,255,0.44)',
                                textShadowColor: isCurrent ? 'rgba(255,255,255,0.55)' : 'transparent',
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
          /* SPOTLIGHT INTRO / INSTRUMENTAL GAP: Rich Artwork + Equalizer Pulse + Upcoming Cue Card */
          <View style={styles.centerState}>
            <View style={[styles.posterArtShadow, { shadowColor: accentColor }]}>
              <Image source={{ uri: track.coverUrl }} style={styles.gapArtwork} contentFit="cover" />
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
                <Text style={[styles.upNextKicker, { color: accentColor }]}>COMING UP</Text>
                {frame.upcomingLines.map((line, i) => (
                  <Text
                    key={i}
                    style={[styles.upNextLine, i === 1 && { opacity: 0.48, fontSize: 13 }]}
                    numberOfLines={2}
                  >
                    {line}
                  </Text>
                ))}
              </View>
            )}
          </View>
        ) : (
          /* SPOTLIGHT KINETIC WORD CASCADE (Matches Reference Videos 1 & 2!) */
          <View style={styles.spotlightWrap}>
            {/* Cascading Prior Words Trailing Tightly Above Hero Word */}
            <View style={styles.prevCascade}>
              {frame.prevWords.map((pw, idx) => {
                const depth = frame.prevWords.length - 1 - idx;
                return (
                  <Text
                    key={`eprev_${frame.activeLineIndex}_${pw.index}`}
                    style={[
                      styles.prevCascadeWord,
                      {
                        opacity: pw.opacity,
                        fontSize: depth === 0 ? 25 : depth === 1 ? 20 : 16,
                        transform: [{ translateX: pw.offsetX * 0.65 }],
                      },
                    ]}
                  >
                    {pw.text}
                    {pw.glyph ? ` ${pw.glyph}` : ''}
                  </Text>
                );
              })}
            </View>

            {/* HERO ACTIVE WORD */}
            {frame.heroWord && (
              <Animated.View style={[styles.heroRow, heroWordAnimStyle]}>
                <Text style={[styles.heroWordText, { fontSize: heroFontSize }]}>
                  {frame.heroWord.text}
                  {frame.heroWord.glyph ? ` ${frame.heroWord.glyph}` : ''}
                </Text>
              </Animated.View>
            )}

            {/* Full Line Glass Pill Context + Subtle Next Line */}
            {frame.activeLine && (
              <View style={styles.fullLineChip}>
                <Text style={styles.fullLineChipText} numberOfLines={2}>
                  {frame.activeLine.words.length > 0
                    ? frame.activeLine.words.map((w, wi) => (
                        <Text
                          key={wi}
                          style={{
                            color:
                              wi <= frame.activeWordIndex
                                ? 'rgba(255,255,255,0.92)'
                                : 'rgba(255,255,255,0.42)',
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
                    {lyricsOffsetMs === 0
                      ? 'Sync'
                      : `${lyricsOffsetMs > 0 ? '+' : ''}${(lyricsOffsetMs / 1000).toFixed(2)}s`}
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
    backgroundColor: '#05070B',
  },
  rimGlow: {
    ...StyleSheet.absoluteFill,
    borderWidth: 1.5,
  },
  posterWatermarkWrap: {
    position: 'absolute',
    top: 52,
    left: -16,
    right: -16,
    alignItems: 'center',
    opacity: 0.14,
  },
  posterWatermarkText: {
    color: '#FFFFFF',
    fontSize: 64,
    fontWeight: '900',
    letterSpacing: -2,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    zIndex: 20,
  },
  modePills: {
    flexDirection: 'row',
    backgroundColor: 'rgba(12, 14, 20, 0.56)',
    borderRadius: 999,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    gap: 2,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 999,
  },
  modePillActive: {
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  modeText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11.5,
    fontWeight: '700',
  },
  modeTextActive: {
    color: '#05070B',
    fontWeight: '800',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  miniBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(12, 14, 20, 0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockWrap: {
    alignItems: 'center',
    marginTop: 6,
    zIndex: 10,
  },
  clockDate: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  clockTime: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 36,
    fontWeight: '700',
    lineHeight: 42,
    paddingHorizontal: 8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 12,
  },
  stageBody: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  centerState: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  gapArtwork: {
    width: 96,
    height: 96,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    marginBottom: 4,
  },
  gapTrackTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  gapTrackArtist: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12.5,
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
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    gap: 4,
    maxWidth: '94%',
  },
  upNextKicker: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  retryLyricsText: {
    fontSize: 12.5,
    fontWeight: '700',
    includeFontPadding: false,
  },
  singScroll: {
    paddingVertical: 28,
    paddingHorizontal: 8,
    gap: 18,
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
    lineHeight: 35,
  },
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
    width: 140,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  gapFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  spotlightWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  prevCascade: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 1,
    marginBottom: -4,
    minHeight: 54,
  },
  prevCascadeWord: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 8,
  },
  heroRow: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  heroWordText: {
    color: '#FFFFFF',
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.6,
    textShadowColor: 'rgba(255, 255, 255, 0.5)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 20,
  },
  fullLineChip: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    maxWidth: '94%',
  },
  fullLineChipText: {
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
  upcomingLine: {
    marginTop: 6,
    color: 'rgba(255,255,255,0.42)',
    fontSize: 12.5,
    fontWeight: '500',
    maxWidth: '88%',
    textAlign: 'center',
  },
  posterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  posterArtShadow: {
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
  },
  posterArt: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  posterSongMeta: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 16,
  },
  posterTitle: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '800',
    maxWidth: 280,
    textAlign: 'center',
  },
  posterArtist: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12.5,
    fontWeight: '600',
    maxWidth: 250,
  },
  posterStanzaWrap: {
    marginTop: 4,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  posterPrevLine: {
    color: 'rgba(255,255,255,0.34)',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  posterActiveLine: {
    fontSize: 23,
    fontWeight: '900',
    lineHeight: 32,
    textAlign: 'center',
  },
  posterNextLine: {
    color: 'rgba(255,255,255,0.38)',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  posterGapCard: {
    marginTop: 8,
    alignItems: 'center',
    gap: 8,
  },
  posterUpcomingHero: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: 270,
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
    backgroundColor: 'rgba(8, 10, 16, 0.62)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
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
  miniFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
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
    minWidth: 44,
    textAlign: 'center',
    includeFontPadding: false,
  },
  providerTag: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 10,
    fontWeight: '700',
    maxWidth: 64,
  },
});
