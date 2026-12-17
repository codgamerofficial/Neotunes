import React, { memo } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';
import type { Track } from '@/types/music';

interface TrackRowProps {
  track: Track;
  index?: number;
  showIndex?: boolean;
  contextQueue?: Track[];
  onPress?: () => void;
  onMorePress?: (track: Track) => void;
}

export function formatDuration(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const TrackRow = memo(function TrackRow({
  track,
  index,
  showIndex = false,
  contextQueue,
  onPress,
  onMorePress,
}: TrackRowProps) {
  const isActive = usePlayerStore((s) => s.currentTrack?.id === track.id);
  const isPlaying = usePlayerStore((s) => (s.currentTrack?.id === track.id ? s.isPlaying : false));
  const isLoadingRow = usePlayerStore((s) => (s.currentTrack?.id === track.id ? s.isLoadingStream : false));
  const accentKey = usePlayerStore((s) => s.accentKey);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const toggleLike = usePlayerStore((s) => s.toggleLike);
  const isLiked = usePlayerStore((s) => s.likedTracks.some((t) => t.id === track.id));
  const openTrackActions = usePlayerStore((s) => s.openTrackActions);

  const accent = ACCENT_PRESETS[accentKey];

  const handlePress = () => {
    Haptics.selectionAsync().catch(() => {});
    if (onPress) {
      onPress();
      return;
    }
    playTrack(track, contextQueue);
  };

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={handlePress}
      onLongPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        openTrackActions(track);
      }}
      style={[
        styles.row,
        isActive && { backgroundColor: accent.soft, borderColor: accent.primary + '55' },
      ]}
    >
      {showIndex && typeof index === 'number' && (
        <Text style={[styles.indexText, isActive && { color: accent.primary }]}>
          {(index + 1).toString().padStart(2, '0')}
        </Text>
      )}

      <View style={styles.coverWrap}>
        {track.coverUrl ? (
          <Image source={{ uri: track.coverUrl }} style={styles.cover} contentFit="cover" transition={120} />
        ) : (
          <View style={styles.coverFallback}>
            <Ionicons name="musical-note" size={18} color={COLORS.textMuted} />
          </View>
        )}
        {isActive && (
          <View style={styles.playingOverlay}>
            {isLoadingRow ? (
              <ActivityIndicator size="small" color={accent.primary} />
            ) : (
              <Ionicons name={isPlaying ? 'musical-notes' : 'play'} size={16} color={accent.primary} />
            )}
          </View>
        )}
      </View>

      <View style={styles.meta}>
        <Text style={[styles.title, isActive && { color: accent.primary }]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {track.artist}
          {track.album && track.album !== 'Single' ? ` • ${track.album}` : ''}
        </Text>
      </View>

      <View style={styles.actions}>
        {track.durationSec > 0 && (
          <Text style={styles.duration}>{formatDuration(track.durationSec)}</Text>
        )}
        <TouchableOpacity
          hitSlop={10}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            toggleLike(track);
          }}
          style={styles.iconBtn}
        >
          <Ionicons
            name={isLiked ? 'heart' : 'heart-outline'}
            size={18}
            color={isLiked ? accent.primary : COLORS.textMuted}
          />
        </TouchableOpacity>
        <TouchableOpacity
          hitSlop={10}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            if (onMorePress) onMorePress(track);
            else openTrackActions(track);
          }}
          style={styles.iconBtn}
          accessibilityLabel={`Options for ${track.title}`}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 11,
  },
  indexText: {
    width: 22,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  coverWrap: {
    width: 48,
    height: 48,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  coverFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  playingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 7, 11, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    includeFontPadding: false,
    paddingRight: 4,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    includeFontPadding: false,
    paddingRight: 4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  duration: {
    color: COLORS.textMuted,
    fontSize: 11,
    minWidth: 42,
    textAlign: 'right',
    paddingRight: 2,
    includeFontPadding: false,
    marginRight: 2,
  },
  iconBtn: {
    padding: 4,
  },
});
