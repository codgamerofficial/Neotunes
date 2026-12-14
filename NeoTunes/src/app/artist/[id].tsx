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
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { fetchArtistDetails } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import { pushAlbumScreen } from '@/utils/navigation';
import type { SearchAlbumItem, SearchArtistItem, Track } from '@/types/music';

export default function ArtistDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; name?: string }>();
  const rawId = decodeURIComponent(String(params.id || ''));
  const fallbackName = params.name ? decodeURIComponent(String(params.name)) : undefined;

  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const startTrackRadio = usePlayerStore((s) => s.startTrackRadio);
  const accent = ACCENT_PRESETS[accentKey];

  const [loading, setLoading] = useState(true);
  const [artist, setArtist] = useState<SearchArtistItem | null>(null);
  const [topSongs, setTopSongs] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<SearchAlbumItem[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchArtistDetails(rawId, fallbackName)
      .then((res) => {
        if (!active || !res) return;
        setArtist(res.artist);
        setTopSongs(res.topSongs);
        setAlbums(res.albums);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rawId, fallbackName]);

  const handleShuffle = () => {
    if (topSongs.length === 0) return;
    Haptics.selectionAsync().catch(() => {});
    const shuffled = [...topSongs].sort(() => Math.random() - 0.5);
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
          <Text style={styles.loadingText}>Loading {fallbackName || 'Artist'}...</Text>
        </View>
      ) : !artist ? (
        <View style={styles.loadingWrap}>
          <Ionicons name="person-outline" size={38} color={accent.primary} />
          <Text style={styles.emptyTitle}>Artist unavailable</Text>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.pillBtn, { backgroundColor: accent.primary }]}
          >
            <Text style={[styles.pillText, { color: accent.onPrimary }]}>Go Back</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]} showsVerticalScrollIndicator={false}>
          <View style={styles.heroBox}>
            <Image source={{ uri: artist.coverUrl }} style={styles.heroImg} contentFit="cover" />
            <LinearGradient
              colors={['rgba(5,7,11,0.18)', 'rgba(5,7,11,0.72)', COLORS.bg]}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroInfo}>
              <Text style={[styles.kicker, { color: accent.primary }]}>ARTIST</Text>
              <Text style={styles.title} numberOfLines={2}>
                {artist.name}
              </Text>
              {!!artist.followers && (
                <Text style={styles.metaText}>
                  {artist.followers >= 1_000_000
                    ? `${(artist.followers / 1_000_000).toFixed(1)}M followers`
                    : `${Math.max(1, Math.round(artist.followers / 1000))}K listeners`}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.86}
              disabled={topSongs.length === 0}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                if (topSongs[0]) playTrack(topSongs[0], topSongs);
              }}
              style={[styles.primaryBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="play" size={16} color={accent.onPrimary} />
              <Text style={[styles.primaryBtnText, { color: accent.onPrimary }]}>Play Top</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.86}
              disabled={topSongs.length === 0}
              onPress={handleShuffle}
              style={styles.secondaryBtn}
            >
              <Ionicons name="shuffle" size={16} color={COLORS.textPrimary} />
              <Text style={styles.secondaryBtnText}>Shuffle</Text>
            </TouchableOpacity>

            {topSongs[0] && (
              <TouchableOpacity
                activeOpacity={0.86}
                onPress={() => startTrackRadio(topSongs[0]!)}
                style={styles.secondaryBtn}
              >
                <Ionicons name="radio" size={16} color={accent.primary} />
                <Text style={styles.secondaryBtnText}>Radio</Text>
              </TouchableOpacity>
            )}
          </View>

          {topSongs.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.kicker, { color: accent.primary, marginBottom: 8 }]}>TOP SONGS</Text>
              {topSongs.map((trk, idx) => (
                <TrackRow
                  key={`art_${trk.id}_${idx}`}
                  track={trk}
                  index={idx}
                  showIndex
                  contextQueue={topSongs}
                />
              ))}
            </View>
          )}

          {albums.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.kicker, { color: accent.primary, marginBottom: 10 }]}>ALBUMS & SINGLES</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.albumRail}>
                {albums.map((alb, idx) => (
                  <TouchableOpacity
                    key={`art_alb_${alb.id}_${idx}`}
                    activeOpacity={0.85}
                    onPress={() => pushAlbumScreen(router, alb.id, alb.name, alb.artist || artist.name)}
                    style={styles.albumCard}
                  >
                    <Image source={{ uri: alb.coverUrl }} style={styles.albumImg} contentFit="cover" />
                    <Text style={styles.albumTitle} numberOfLines={1}>
                      {alb.name}
                    </Text>
                    {!!alb.releaseDate && (
                      <Text style={styles.albumMeta} numberOfLines={1}>
                        {alb.releaseDate}
                      </Text>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}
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
  heroBox: {
    height: 230,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
    justifyContent: 'flex-end',
    marginBottom: 16,
  },
  heroImg: { ...StyleSheet.absoluteFill },
  heroInfo: { padding: 18, gap: 4 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.4 },
  metaText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '600' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 22 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800' },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  secondaryBtnText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  section: { marginBottom: 24 },
  albumRail: { gap: 12, paddingRight: 16 },
  albumCard: { width: 132, gap: 5 },
  albumImg: {
    width: 132,
    height: 132,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  albumTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  albumMeta: { color: COLORS.textSecondary, fontSize: 11.5 },
});
