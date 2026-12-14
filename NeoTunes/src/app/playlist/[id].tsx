import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { fetchPlaylistDetails } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { SearchPlaylistItem, Track } from '@/types/music';

export default function PlaylistDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; title?: string }>();
  const rawId = decodeURIComponent(String(params.id || ''));
  const fallbackTitle = params.title ? decodeURIComponent(String(params.title)) : undefined;

  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const localPlaylists = usePlayerStore((s) => s.playlists);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const accent = ACCENT_PRESETS[accentKey];

  const [loading, setLoading] = useState(true);
  const [playlist, setPlaylist] = useState<SearchPlaylistItem | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);

  useEffect(() => {
    let active = true;
    const localMatch = localPlaylists.find((p) => p.id === rawId);
    if (localMatch) {
      setPlaylist({
        id: localMatch.id,
        name: localMatch.name,
        coverUrl: localMatch.tracks[0]?.coverUrl || '',
        owner: 'You',
        trackCount: localMatch.tracks.length,
      });
      setTracks(localMatch.tracks);
      setLoading(false);
      return;
    }

    setLoading(true);
    fetchPlaylistDetails(rawId, fallbackTitle)
      .then((res) => {
        if (!active || !res) return;
        setPlaylist(res.playlist);
        setTracks(res.tracks);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rawId, fallbackTitle, localPlaylists]);

  const handleShuffle = () => {
    if (tracks.length === 0) return;
    Haptics.selectionAsync().catch(() => {});
    const shuffled = [...tracks].sort(() => Math.random() - 0.5);
    playTrack(shuffled[0]!, shuffled);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={COLORS.textPrimary} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={accent.primary} />
          <Text style={styles.loadingText}>Loading {fallbackTitle || 'Playlist'}...</Text>
        </View>
      ) : !playlist ? (
        <View style={styles.loadingWrap}>
          <Ionicons name="list-outline" size={38} color={accent.primary} />
          <Text style={styles.emptyTitle}>Playlist unavailable</Text>
          <TouchableOpacity onPress={() => router.back()} style={[styles.pillBtn, { backgroundColor: accent.primary }]}>
            <Text style={[styles.pillText, { color: accent.onPrimary }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]} showsVerticalScrollIndicator={false}>
          <View style={styles.headerBlock}>
            {playlist.coverUrl ? (
              <Image source={{ uri: playlist.coverUrl }} style={styles.cover} contentFit="cover" />
            ) : (
              <View style={[styles.cover, styles.coverFallback]}>
                <Ionicons name="musical-notes" size={48} color={accent.primary} />
              </View>
            )}
            <Text style={[styles.kicker, { color: accent.primary }]}>PLAYLIST</Text>
            <Text style={styles.title} numberOfLines={2}>
              {playlist.name}
            </Text>
            <Text style={styles.metaText}>
              {[playlist.owner ? `By ${playlist.owner}` : null, `${tracks.length} tracks`].filter(Boolean).join(' • ')}
            </Text>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.86}
              disabled={tracks.length === 0}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                if (tracks[0]) playTrack(tracks[0], tracks);
              }}
              style={[styles.primaryBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="play" size={16} color={accent.onPrimary} />
              <Text style={[styles.primaryBtnText, { color: accent.onPrimary }]}>Play All</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.86}
              disabled={tracks.length === 0}
              onPress={handleShuffle}
              style={styles.secondaryBtn}
            >
              <Ionicons name="shuffle" size={16} color={COLORS.textPrimary} />
              <Text style={styles.secondaryBtnText}>Shuffle</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.section}>
            {tracks.map((trk, idx) => (
              <TrackRow
                key={`pl_${trk.id}_${idx}`}
                track={trk}
                index={idx}
                showIndex
                contextQueue={tracks}
              />
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingRight: 12 },
  backText: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  loadingText: { color: COLORS.textSecondary, fontSize: 13.5 },
  emptyTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  pillBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999 },
  pillText: { fontSize: 13, fontWeight: '800' },
  scrollContent: { paddingHorizontal: 16 },
  headerBlock: { alignItems: 'center', gap: 6, paddingTop: 6, marginBottom: 18 },
  cover: {
    width: 196,
    height: 196,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 8,
  },
  coverFallback: { alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  metaText: { color: COLORS.textSecondary, fontSize: 12.5 },
  actionRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, marginBottom: 20 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  secondaryBtnText: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  section: { marginBottom: 24 },
});
