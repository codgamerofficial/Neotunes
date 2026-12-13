import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { normalizeYtmItem, searchMusic } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { YtmShelf, YtmShelfItem } from '@/types/music';

interface ShelfSectionProps {
  shelf: YtmShelf;
}

export function ShelfSection({ shelf }: ShelfSectionProps) {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const openTrackActions = usePlayerStore((s) => s.openTrackActions);
  const showToast = usePlayerStore((s) => s.showToast);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const accent = ACCENT_PRESETS[accentKey];
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  const items = shelf.items || [];
  if (items.length === 0) return null;

  const handleItemPress = async (item: YtmShelfItem, key: string) => {
    Haptics.selectionAsync().catch(() => {});
    if (item.kind === 'song' || item.kind === 'video') {
      const queueTracks = items
        .filter((x) => x.kind === 'song' || x.kind === 'video')
        .map(normalizeYtmItem);
      const selected = normalizeYtmItem(item);
      await playTrack(selected, queueTracks.length > 0 ? queueTracks : [selected]);
      return;
    }

    // Albums, playlists, artists resolve playable tracks seamlessly via search API
    setLoadingKey(key);
    try {
      const q = `${item.title} ${item.subtitle || ''}`.trim();
      const res = await searchMusic(q);
      if (res.songs.length > 0) {
        await playTrack(res.songs[0], res.songs);
      } else {
        showToast(`No playable tracks found for "${item.title}"`);
      }
    } catch {
      showToast('Failed to load collection');
    } finally {
      setLoadingKey(null);
    }
  };

  if (shelf.layout === 'tracks') {
    const tracks = items.slice(0, 8).map(normalizeYtmItem);
    return (
      <View style={styles.section}>
        {!!shelf.strapline && <Text style={styles.strapline}>{shelf.strapline}</Text>}
        <Text style={styles.heading}>{shelf.title}</Text>
        <View style={styles.trackList}>
          {items.slice(0, 8).map((item, idx) => {
            const trk = tracks[idx];
            const active = currentTrack?.id === trk.id;
            return (
              <TouchableOpacity
                key={`${item.id}_${idx}`}
                activeOpacity={0.8}
                onPress={() => playTrack(trk, tracks)}
                onLongPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  openTrackActions(trk);
                }}
                style={[styles.compactRow, active && { backgroundColor: accent.soft }]}
              >
                <Image source={{ uri: trk.coverUrl }} style={styles.compactThumb} contentFit="cover" />
                <View style={styles.compactMeta}>
                  <Text style={[styles.compactTitle, active && { color: accent.primary }]} numberOfLines={1}>
                    {trk.title}
                  </Text>
                  <Text style={styles.compactSub} numberOfLines={1}>
                    {trk.artist}
                  </Text>
                </View>
                <Ionicons name={active ? 'volume-high' : 'play-circle-outline'} size={20} color={active ? accent.primary : COLORS.textMuted} />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  const isCircle = shelf.layout === 'circle';
  const isWide = shelf.layout === 'video';

  return (
    <View style={styles.section}>
      {!!shelf.strapline && <Text style={styles.strapline}>{shelf.strapline}</Text>}
      <Text style={styles.heading}>{shelf.title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {items.slice(0, 14).map((item, idx) => {
          const itemKey = `${item.id}_${idx}`;
          const fallbackImg =
            item.thumbnail || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&q=80';
          return (
            <TouchableOpacity
              key={itemKey}
              activeOpacity={0.85}
              onPress={() => handleItemPress(item, itemKey)}
              style={[
                styles.card,
                isWide ? styles.cardWide : isCircle ? styles.cardCircleWrap : styles.cardSquareWrap,
              ]}
            >
              <View
                style={[
                  styles.artWrap,
                  isWide ? styles.artWide : isCircle ? styles.artCircle : styles.artSquare,
                ]}
              >
                <Image source={{ uri: fallbackImg }} style={styles.artImg} contentFit="cover" transition={200} />
                {loadingKey === itemKey && (
                  <View style={styles.loadingCardOverlay}>
                    <ActivityIndicator size="small" color={accent.primary} />
                  </View>
                )}
              </View>
              <Text
                style={[styles.cardTitle, isCircle && { textAlign: 'center' }]}
                numberOfLines={1}
              >
                {item.title}
              </Text>
              <Text
                style={[styles.cardSub, isCircle && { textAlign: 'center' }]}
                numberOfLines={1}
              >
                {item.subtitle || item.artists?.map((a) => a.name).join(', ') || 'NeoTunes'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 24,
  },
  strapline: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  heading: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  rail: {
    gap: 12,
    paddingRight: 16,
  },
  card: {
    gap: 6,
  },
  cardSquareWrap: {
    width: 146,
  },
  cardWide: {
    width: 224,
  },
  cardCircleWrap: {
    width: 122,
  },
  artWrap: {
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artSquare: {
    width: 146,
    height: 146,
    borderRadius: 16,
  },
  artWide: {
    width: 224,
    height: 126,
    borderRadius: 16,
  },
  artCircle: {
    width: 122,
    height: 122,
    borderRadius: 61,
  },
  artImg: {
    width: '100%',
    height: '100%',
  },
  loadingCardOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(5, 7, 11, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  trackList: {
    gap: 6,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  compactThumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceElevated,
  },
  compactMeta: {
    flex: 1,
    minWidth: 0,
  },
  compactTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  compactSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
});
