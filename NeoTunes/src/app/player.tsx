import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  PanResponder,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KineticLyricsStage } from '@/components/KineticLyricsStage';
import { formatDuration, TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { isLockScreenSupported } from '@/services/audioEngine';
import { usePlayerStore } from '@/store/playerStore';
import { pushArtistScreen } from '@/utils/navigation';
import type { SoundPresetKey } from '@/types/music';

const SLEEP_OPTIONS = [
  { label: 'Off', minutes: null },
  { label: 'End of Current Track', minutes: -1 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '45 min', minutes: 45 },
  { label: '60 min', minutes: 60 },
];

const SOUND_PRESETS: Array<{ id: SoundPresetKey; label: string; desc: string }> = [
  { id: 'studio', label: 'Studio Reference', desc: 'Flat 24-bit neutral monitoring' },
  { id: 'bass', label: 'Deep Sub Bass', desc: 'Warm low-end punch & sub extension' },
  { id: 'vocal', label: 'Crystal Vocal', desc: 'Forward midrange & clear lyric presence' },
  { id: 'treble', label: 'Airy Hi-Fi', desc: 'Crisp acoustic sparkle & cymbals' },
  { id: 'club', label: 'Club Space', desc: 'Wide stereo energy & rhythmic kick' },
];

export default function PlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState<'player' | 'lyrics' | 'queue'>(
    params.tab === 'lyrics' ? 'lyrics' : params.tab === 'queue' ? 'queue' : 'player'
  );

  useEffect(() => {
    if (params.tab === 'lyrics' || params.tab === 'queue' || params.tab === 'player') {
      setTab(params.tab);
    }
  }, [params.tab]);
  const [fullLyricsStage, setFullLyricsStage] = useState(false);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [soundModalOpen, setSoundModalOpen] = useState(false);
  const [dragSec, setDragSec] = useState<number | null>(null);
  const [sleepRemainingMin, setSleepRemainingMin] = useState<number | null>(null);
  const scrubWidth = useRef(1);
  const volumeWidth = useRef(1);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLoadingStream = usePlayerStore((s) => s.isLoadingStream);
  const isBuffering = usePlayerStore((s) => s.isBuffering);
  const progressSec = usePlayerStore((s) => s.progressSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const volume = usePlayerStore((s) => s.volume);
  const streamError = usePlayerStore((s) => s.streamError);
  const streamQualityLabel = usePlayerStore((s) => s.streamQualityLabel);
  const lyrics = usePlayerStore((s) => s.lyrics);
  const lyricsSynced = usePlayerStore((s) => s.lyricsSynced);
  const lyricsTimingKind = usePlayerStore((s) => s.lyricsTimingKind);
  const lyricsLoading = usePlayerStore((s) => s.lyricsLoading);
  const lyricsProvider = usePlayerStore((s) => s.lyricsProvider);
  const sleepTimerEndAt = usePlayerStore((s) => s.sleepTimerEndAt);
  const sleepEndOfTrack = usePlayerStore((s) => s.sleepEndOfTrack);
  const soundPreset = usePlayerStore((s) => s.soundPreset);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const isLiked = usePlayerStore((s) =>
    currentTrack ? s.likedTracks.some((t) => t.id === currentTrack.id) : false
  );

  const playTrack = usePlayerStore((s) => s.playTrack);
  const startTrackRadio = usePlayerStore((s) => s.startTrackRadio);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const retryLyrics = usePlayerStore((s) => s.retryLyrics);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleLike = usePlayerStore((s) => s.toggleLike);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueueItem = usePlayerStore((s) => s.reorderQueueItem);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const setSoundPreset = usePlayerStore((s) => s.setSoundPreset);
  const openTrackActions = usePlayerStore((s) => s.openTrackActions);

  const accent = ACCENT_PRESETS[accentKey];

  // Artwork playing/paused spring scale (Apple Music / Spotify polish)
  const artScale = useSharedValue(isPlaying ? 1 : 0.9);
  useEffect(() => {
    artScale.value = withSpring(isPlaying ? 1 : 0.9, { damping: 16, stiffness: 180, mass: 0.9 });
  }, [isPlaying, artScale]);

  const artAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artScale.value }],
  }));

  useEffect(() => {
    if (!sleepTimerEndAt) {
      setSleepRemainingMin(null);
      return;
    }
    const update = () => {
      const mins = Math.max(1, Math.ceil((sleepTimerEndAt - Date.now()) / 60_000));
      setSleepRemainingMin(mins);
    };
    update();
    const id = setInterval(update, 15_000);
    return () => clearInterval(id);
  }, [sleepTimerEndAt]);

  // Android hardware back exits Fullscreen Lyrics Stage before closing Player
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (soundModalOpen) {
        setSoundModalOpen(false);
        return true;
      }
      if (sleepModalOpen) {
        setSleepModalOpen(false);
        return true;
      }
      if (tab === 'lyrics' && fullLyricsStage) {
        setFullLyricsStage(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [tab, fullLyricsStage, sleepModalOpen, soundModalOpen]);

  const durationRef = useRef(durationSec || 180);
  durationRef.current = durationSec || 180;

  const seekPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const x = evt.nativeEvent.locationX;
          const frac = Math.max(0, Math.min(1, x / scrubWidth.current));
          setDragSec(frac * durationRef.current);
          Haptics.selectionAsync().catch(() => { });
        },
        onPanResponderMove: (evt) => {
          const x = evt.nativeEvent.locationX;
          const frac = Math.max(0, Math.min(1, x / scrubWidth.current));
          setDragSec(frac * durationRef.current);
        },
        onPanResponderRelease: (evt) => {
          const x = evt.nativeEvent.locationX;
          const frac = Math.max(0, Math.min(1, x / scrubWidth.current));
          const target = frac * durationRef.current;
          setDragSec(null);
          seekTo(target);
        },
        onPanResponderTerminate: () => {
          setDragSec(null);
        },
      }),
    [seekTo]
  );

  const volumePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const frac = Math.max(0, Math.min(1, evt.nativeEvent.locationX / volumeWidth.current));
          setVolume(frac);
        },
        onPanResponderMove: (evt) => {
          const frac = Math.max(0, Math.min(1, evt.nativeEvent.locationX / volumeWidth.current));
          setVolume(frac);
        },
      }),
    [setVolume]
  );

  if (!currentTrack) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={['top', 'bottom']}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeOnly}>
          <Ionicons name="chevron-down" size={26} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Ionicons name="musical-notes" size={44} color={accent.primary} />
        <Text style={styles.emptyTitle}>Nothing Playing Yet</Text>
        <Text style={styles.emptySub}>Pick any song from Home, Explore, or Search to listen.</Text>
      </SafeAreaView>
    );
  }

  const displayedSec = dragSec !== null ? dragSec : progressSec;
  const artSize = Math.min(width - 56, height * 0.35, 326);
  const pct = durationSec > 0 ? Math.min(100, Math.max(0, (displayedSec / durationSec) * 100)) : 0;

  const handleShareTrack = async () => {
    Haptics.selectionAsync().catch(() => { });
    const shareUrl = currentTrack.youtubeId
      ? `https://neotunes.vercel.app/track/${currentTrack.id}`
      : 'https://neotunes.vercel.app';
    try {
      await Share.share({
        message: `Listening to "${currentTrack.title}" by ${currentTrack.artist} on NeoTunes — ${shareUrl}`,
        title: currentTrack.title,
      });
    } catch {
      // Ignore user cancel
    }
  };

  return (
    <View style={styles.root}>
      {/* Dynamic Atmospheric Glow Backdrop (Player & Queue tabs; Lyrics owns full edge-to-edge art) */}
      {tab !== 'lyrics' && (
        <>
          <Image
            source={{ uri: currentTrack.coverUrl }}
            style={[StyleSheet.absoluteFill, { opacity: 0.44 }]}
            contentFit="cover"
            blurRadius={18}
          />
          <LinearGradient
            colors={['rgba(6, 7, 12, 0.36)', 'rgba(6, 7, 12, 0.72)', 'rgba(6, 7, 12, 0.96)']}
            locations={[0, 0.52, 1]}
            style={StyleSheet.absoluteFill}
          />
        </>
      )}

      {/* Full Edge-to-Edge Lyrics Stage (behind status bar, header & gesture bar just like Desktop!) */}
      {tab === 'lyrics' && (
        <View style={StyleSheet.absoluteFill}>
          <KineticLyricsStage
            track={currentTrack}
            lyrics={lyrics}
            lyricsSynced={lyricsSynced}
            lyricsTimingKind={lyricsTimingKind}
            lyricsLoading={lyricsLoading}
            lyricsProvider={lyricsProvider}
            progressSec={progressSec}
            durationSec={durationSec}
            playbackRate={playbackRate}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            accentColor={accent.primary}
            fullStage={fullLyricsStage}
            topPadding={fullLyricsStage ? insets.top + 10 : insets.top + 60}
            bottomPadding={insets.bottom + 12}
            onToggleFullStage={() => setFullLyricsStage((v) => !v)}
            onSeek={(sec) => seekTo(sec)}
            onTogglePlayPause={togglePlayPause}
            onNext={nextTrack}
            onPrev={prevTrack}
            onRetryLyrics={retryLyrics}
          />
        </View>
      )}

      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']} pointerEvents="box-none">
        {/* Top Bar with View Switcher */}
        {!(tab === 'lyrics' && fullLyricsStage) && (
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.circleBtn, tab === 'lyrics' && styles.glassTopControl]}
            >
              <Ionicons name="chevron-down" size={22} color={COLORS.textPrimary} />
            </TouchableOpacity>

            <View style={[styles.segmentWrap, tab === 'lyrics' && styles.glassTopControl]}>
              {(['player', 'lyrics', 'queue'] as const).map((item) => {
                const active = tab === item;
                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => { });
                      setTab(item);
                      if (item !== 'lyrics') setFullLyricsStage(false);
                    }}
                    style={[styles.segmentPill, active && { backgroundColor: '#FFF' }]}
                  >
                    <Text style={[styles.segmentText, active && { color: '#05070B' }]}>
                      {item === 'player' ? 'Player' : item === 'lyrics' ? 'Lyrics' : `Queue (${queue.length})`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              onPress={() => {
                const speeds = [1, 1.25, 1.5, 0.75];
                const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
                setPlaybackRate(next);
              }}
              style={[styles.speedPill, tab === 'lyrics' && styles.glassTopControl]}
            >
              <Text style={styles.speedText}>{playbackRate}×</Text>
            </TouchableOpacity>
          </View>
        )}

        {tab === 'player' && (
          <ScrollView
            contentContainerStyle={styles.playerScroll}
            showsVerticalScrollIndicator={false}
          >
            {/* Status Pill */}
            <View style={styles.streamBadge}>
              <Ionicons
                name={streamError ? 'warning-outline' : 'pulse'}
                size={13}
                color={streamError ? '#FF9F9A' : accent.primary}
              />
              <Text style={styles.streamBadgeText} numberOfLines={1}>
                {isLoadingStream
                  ? 'Connecting Direct Audio Stream...'
                  : streamQualityLabel
                    ? `${isLockScreenSupported ? 'Background & Lockscreen' : 'Expo Audio'} • ${streamQualityLabel}`
                    : `${isLockScreenSupported ? 'Background & Lockscreen Active' : 'Expo Go Audio'} • ${
                        currentTrack.isLossless ? 'Hi-Res AAC' : 'Direct Audio'
                      }`}
              </Text>
            </View>

            {/* Animated Artwork */}
            <Animated.View style={[styles.artFrame, { width: artSize, height: artSize }, artAnimStyle]}>
              {currentTrack.coverUrl ? (
                <Image
                  source={{ uri: currentTrack.coverUrl }}
                  style={styles.artImg}
                  contentFit="cover"
                  transition={220}
                />
              ) : (
                <View style={styles.artFallback}>
                  <Ionicons name="musical-notes" size={56} color={accent.primary} />
                </View>
              )}
            </Animated.View>

            {/* Title + Artist + Like */}
            <View style={styles.metaRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.trackTitle} numberOfLines={1}>
                  {currentTrack.title}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    const primary = currentTrack.artist.split(/,|&|\bfeat\.?/i)[0]?.trim() || currentTrack.artist;
                    pushArtistScreen(router, primary, primary);
                  }}
                >
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {currentTrack.artist}
                    {currentTrack.album && currentTrack.album !== 'Single' ? ` — ${currentTrack.album}` : ''}
                  </Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
                  toggleLike(currentTrack);
                }}
                style={[styles.circleBtn, isLiked && { backgroundColor: accent.soft }]}
              >
                <Ionicons
                  name={isLiked ? 'heart' : 'heart-outline'}
                  size={20}
                  color={isLiked ? accent.primary : COLORS.textPrimary}
                />
              </TouchableOpacity>
            </View>

            {!!streamError && (
              <TouchableOpacity
                onPress={() => playTrack(currentTrack, queue)}
                style={styles.errorBanner}
              >
                <Ionicons name="refresh" size={14} color="#FF9F9A" />
                <Text style={styles.errorText}>{streamError} Tap to retry.</Text>
              </TouchableOpacity>
            )}

            {/* Drag-to-Seek Scrubber */}
            <View style={styles.scrubWrap}>
              <View
                onLayout={(e) => {
                  scrubWidth.current = Math.max(1, e.nativeEvent.layout.width);
                }}
                {...seekPanResponder.panHandlers}
                style={styles.scrubHitArea}
              >
                <View
                  pointerEvents="none"
                  style={[styles.scrubTrack, dragSec !== null && { height: 8, borderRadius: 4 }]}
                >
                  <View style={[styles.scrubFill, { width: `${pct}%`, backgroundColor: '#FFF' }]} />
                </View>
                <View
                  pointerEvents="none"
                  style={[
                    styles.scrubKnob,
                    {
                      left: `${pct}%`,
                      transform: [{ translateX: -6 }, { scale: dragSec !== null ? 1.25 : 1 }],
                    },
                  ]}
                />
              </View>
              <View style={styles.timeRow}>
                <Text style={[styles.timeText, dragSec !== null && { color: accent.primary, fontWeight: '800' }]}>
                  {formatDuration(displayedSec)}
                </Text>
                <Text style={[styles.timeText, styles.timeTextRight]}>
                  -{formatDuration(Math.max(0, durationSec - displayedSec))}
                </Text>
              </View>
            </View>

            {/* Transport */}
            <View style={styles.transportRow}>
              <TouchableOpacity onPress={toggleShuffle} style={styles.subTransportBtn}>
                <Ionicons
                  name="shuffle"
                  size={22}
                  color={shuffle ? accent.primary : COLORS.textSecondary}
                />
              </TouchableOpacity>

              <TouchableOpacity onPress={prevTrack} style={styles.skipBtn}>
                <Ionicons name="play-skip-back" size={30} color="#FFF" />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
                  togglePlayPause();
                }}
                style={styles.playMainBtn}
              >
                {isLoadingStream || isBuffering ? (
                  <ActivityIndicator size="small" color="#05070B" />
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={30}
                    color="#05070B"
                    style={!isPlaying ? { marginLeft: 3 } : undefined}
                  />
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={nextTrack} style={styles.skipBtn}>
                <Ionicons name="play-skip-forward" size={30} color="#FFF" />
              </TouchableOpacity>

              <TouchableOpacity onPress={cycleRepeatMode} style={styles.subTransportBtn}>
                <Ionicons
                  name="repeat"
                  size={22}
                  color={repeatMode !== 'off' ? accent.primary : COLORS.textSecondary}
                />
                {repeatMode === 'one' && (
                  <Text style={[styles.repeatOne, { color: accent.primary }]}>1</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Draggable Volume Bar */}
            <View style={styles.volumeRow}>
              <TouchableOpacity onPress={() => setVolume(volume > 0 ? 0 : 1)}>
                <Ionicons
                  name={volume === 0 ? 'volume-mute' : 'volume-low'}
                  size={18}
                  color={COLORS.textSecondary}
                />
              </TouchableOpacity>
              <View
                onLayout={(e) => {
                  volumeWidth.current = Math.max(1, e.nativeEvent.layout.width);
                }}
                {...volumePanResponder.panHandlers}
                style={styles.volTouch}
              >
                <View style={styles.volTrack} pointerEvents="none">
                  <View style={[styles.volFill, { width: `${volume * 100}%` }]} />
                </View>
              </View>
              <TouchableOpacity onPress={() => setVolume(1)}>
                <Ionicons name="volume-high" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Quick Utility Actions (Playlist, Radio, Sound Profile, Sleep Timer, Share) */}
            <View style={styles.utilityRow}>
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => { });
                  openTrackActions(currentTrack);
                }}
                style={styles.utilityPill}
              >
                <Ionicons name="folder-open-outline" size={14} color={COLORS.textPrimary} />
                <Text style={styles.utilityText}>Save</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => { });
                  startTrackRadio(currentTrack);
                }}
                style={styles.utilityPill}
              >
                <Ionicons name="radio-outline" size={14} color={accent.primary} />
                <Text style={styles.utilityText}>Radio</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => { });
                  setSoundModalOpen(true);
                }}
                style={styles.utilityPill}
              >
                <Ionicons name="options-outline" size={14} color={COLORS.textPrimary} />
                <Text style={styles.utilityText}>{soundPreset.toUpperCase()}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync().catch(() => { });
                  setSleepModalOpen(true);
                }}
                style={[
                  styles.utilityPill,
                  Boolean(sleepTimerEndAt || sleepEndOfTrack) && {
                    backgroundColor: accent.soft,
                    borderColor: accent.primary + '55',
                  },
                ]}
              >
                <Ionicons
                  name="moon-outline"
                  size={14}
                  color={sleepTimerEndAt || sleepEndOfTrack ? accent.primary : COLORS.textPrimary}
                />
                <Text
                  style={[
                    styles.utilityText,
                    Boolean(sleepTimerEndAt || sleepEndOfTrack) && { color: accent.primary },
                  ]}
                >
                  {sleepEndOfTrack ? '1T' : sleepRemainingMin ? `${sleepRemainingMin}m` : 'Sleep'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={handleShareTrack} style={styles.utilityPill}>
                <Ionicons name="share-outline" size={14} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {tab === 'queue' && (
          <ScrollView contentContainerStyle={styles.sheetScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.queueHeader}>
              <Text style={styles.queueCountText}>Up Next ({queue.length})</Text>
              {queue.length > 1 && (
                <TouchableOpacity onPress={clearQueue} style={styles.clearQBtn}>
                  <Ionicons name="trash-outline" size={14} color="#FF9F9A" />
                  <Text style={styles.clearQText}>Clear Up Next</Text>
                </TouchableOpacity>
              )}
            </View>

            {queue.map((trk, idx) => (
              <View key={`q_${trk.id}_${idx}`} style={styles.queueItemWrap}>
                <View style={{ flex: 1 }}>
                  <TrackRow track={trk} index={idx} showIndex contextQueue={queue} />
                </View>
                <View style={styles.queueControls}>
                  {idx > 0 && (
                    <TouchableOpacity
                      onPress={() => reorderQueueItem(idx, idx - 1)}
                      style={styles.qCtrlBtn}
                      accessibilityLabel="Move track up"
                    >
                      <Ionicons name="chevron-up" size={15} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  )}
                  {idx < queue.length - 1 && (
                    <TouchableOpacity
                      onPress={() => reorderQueueItem(idx, idx + 1)}
                      style={styles.qCtrlBtn}
                      accessibilityLabel="Move track down"
                    >
                      <Ionicons name="chevron-down" size={15} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  )}
                  {trk.id !== currentTrack.id && (
                    <TouchableOpacity
                      onPress={() => removeFromQueue(idx)}
                      style={styles.qCtrlBtn}
                      accessibilityLabel="Remove from queue"
                    >
                      <Ionicons name="close" size={15} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </SafeAreaView>

      {/* Sound Profile Modal */}
      <Modal
        transparent
        visible={soundModalOpen}
        animationType="fade"
        onRequestClose={() => setSoundModalOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setSoundModalOpen(false)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.sleepCard}>
                <Text style={styles.sleepTitle}>Sound Profile</Text>
                <Text style={styles.sleepSub}>Customize tonal curve and spatial staging</Text>
                <View style={styles.sleepList}>
                  {SOUND_PRESETS.map((p) => {
                    const active = soundPreset === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => { });
                          setSoundPreset(p.id);
                          setSoundModalOpen(false);
                        }}
                        style={[
                          styles.sleepOption,
                          active && { borderColor: accent.primary, backgroundColor: accent.soft },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.sleepOptText}>{p.label}</Text>
                          <Text style={{ color: COLORS.textSecondary, fontSize: 11 }}>{p.desc}</Text>
                        </View>
                        {active && <Ionicons name="checkmark-circle" size={18} color={accent.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Sleep Timer Modal */}
      <Modal
        transparent
        visible={sleepModalOpen}
        animationType="fade"
        onRequestClose={() => setSleepModalOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setSleepModalOpen(false)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.sleepCard}>
                <Text style={styles.sleepTitle}>Sleep Timer</Text>
                <Text style={styles.sleepSub}>Automatically pause playback after a duration</Text>
                <View style={styles.sleepList}>
                  {SLEEP_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.label}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => { });
                        setSleepTimer(opt.minutes);
                        setSleepModalOpen(false);
                      }}
                      style={styles.sleepOption}
                    >
                      <Text style={styles.sleepOptText}>{opt.label}</Text>
                      <Ionicons name="moon-outline" size={16} color={accent.primary} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  safe: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  closeOnly: {
    position: 'absolute',
    top: 56,
    left: 20,
    padding: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  emptySub: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    width: '100%',
    maxWidth: 320,
    paddingHorizontal: 12,
    includeFontPadding: false,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassTopControl: {
    backgroundColor: 'rgba(8, 10, 16, 0.54)',
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 2,
  },
  segmentPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  speedPill: {
    minWidth: 42,
    height: 34,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  playerScroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 28,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    gap: 14,
  },
  streamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '94%',
    paddingHorizontal: 13,
    paddingVertical: 5.5,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 12, 20, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  streamBadgeText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
    includeFontPadding: false,
  },
  artFrame: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 18,
  },
  artImg: {
    width: '100%',
    height: '100%',
  },
  artFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  metaRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  trackTitle: {
    color: '#FFF',
    fontSize: 22,
    fontWeight: '900',
    includeFontPadding: false,
  },
  trackArtist: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    marginTop: 2,
    includeFontPadding: false,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
  },
  errorText: {
    color: '#FF9F9A',
    fontSize: 12,
    fontWeight: '600',
  },
  scrubWrap: {
    width: '100%',
    gap: 4,
  },
  scrubHitArea: {
    paddingVertical: 12,
    justifyContent: 'center',
    position: 'relative',
  },
  scrubTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
    overflow: 'hidden',
  },
  scrubFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrubKnob: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    minWidth: 58,
    paddingHorizontal: 2,
    includeFontPadding: false,
  },
  timeTextRight: {
    textAlign: 'right',
  },
  transportRow: {
    width: '100%',
    maxWidth: 340,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subTransportBtn: {
    padding: 8,
    position: 'relative',
  },
  repeatOne: {
    position: 'absolute',
    right: 4,
    top: 3,
    fontSize: 9,
    fontWeight: '900',
  },
  skipBtn: {
    padding: 8,
  },
  playMainBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  volumeRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  volTouch: {
    flex: 1,
    paddingVertical: 10,
  },
  volTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  volFill: {
    height: '100%',
    backgroundColor: '#FFF',
  },
  sheetScroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 34,
  },
  centerState: {
    paddingVertical: 80,
    alignItems: 'center',
    gap: 10,
  },
  lyricRow: {
    paddingVertical: 9,
  },
  lyricText: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 26,
  },
  queueItemWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  utilityRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  utilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: 999,
    backgroundColor: 'rgba(10, 12, 20, 0.46)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  utilityText: {
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  queueCountText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  clearQBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
  },
  clearQText: {
    color: '#FF9F9A',
    fontSize: 11.5,
    fontWeight: '700',
  },
  queueControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  qCtrlBtn: {
    padding: 5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 24,
  },
  sleepCard: {
    borderRadius: 24,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 20,
    gap: 10,
  },
  sleepTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  sleepSub: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginBottom: 4,
  },
  sleepList: {
    gap: 6,
  },
  sleepOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sleepOptText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
});
