import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShelfSection } from '@/components/ShelfSection';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { fetchExploreData, searchMusic } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { Track, YtmCategoryGroup, YtmShelf } from '@/types/music';

const MOOD_TILES = [
  { title: 'Bollywood', subtitle: 'Hindi Cinema', color: '#FA586A', bg: '#7F1D1D', query: 'Arijit Singh Pritam Hits' },
  { title: 'Bengali', subtitle: 'Classic & Acoustic', color: '#A855F7', bg: '#4C1D95', query: 'Anupam Roy Bengali Melodies' },
  { title: 'Punjabi', subtitle: 'Desi Bass Wave', color: '#F43F5E', bg: '#881337', query: 'Karan Aujla Diljit Dosanjh Hits' },
  { title: 'Lo-Fi Chill', subtitle: 'Focus & Study', color: '#10B981', bg: '#064E3B', query: 'Lofi Study Chill Beats' },
  { title: 'Global 2027', subtitle: 'International Hits', color: '#F5C451', bg: '#451A03', query: 'Global Top Hits 2027' },
  { title: 'Workout', subtitle: 'High BPM Drive', color: '#00E5FF', bg: '#164E63', query: 'Workout High Energy Pump Mix' },
];

export default function BrowseScreen() {
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);
  const accent = ACCENT_PRESETS[accentKey];

  const [shelves, setShelves] = useState<YtmShelf[]>([]);
  const [categories, setCategories] = useState<YtmCategoryGroup[]>([]);
  const [activeMoodTitle, setActiveMoodTitle] = useState<string | null>(null);
  const [moodTracks, setMoodTracks] = useState<Track[]>([]);
  const [loadingMood, setLoadingMood] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);

  const loadExplore = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setExploreError(null);
    try {
      const res = await fetchExploreData(isRefresh);
      setShelves(res.shelves);
      setCategories(res.categories);
      if (res.shelves.length === 0 && res.categories.length === 0) {
        setExploreError('Unable to load Explore charts right now.');
      }
    } catch {
      setExploreError('Network issue while loading charts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadExplore(false);
  }, [loadExplore]);

  const handleMoodPress = async (title: string, query: string) => {
    Haptics.selectionAsync().catch(() => {});
    setActiveMoodTitle(title);
    setLoadingMood(true);
    try {
      const res = await searchMusic(query);
      setMoodTracks(res.songs.slice(0, 8));
      if (res.songs.length === 0) showToast(`No tracks found for ${title}`);
    } catch {
      showToast('Could not load mood station');
    } finally {
      setLoadingMood(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0, 229, 255, 0.14)', 'rgba(157, 78, 221, 0.08)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }}
      />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadExplore(true)}
            tintColor={accent.primary}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Explore</Text>
          <Text style={styles.subtitle}>Curated Moods, Global Charts &amp; Live Discovery</Text>
        </View>

        {/* Mood Tiles 2-Col Grid */}
        <Text style={[styles.sectionKicker, { color: accent.primary }]}>MOODS &amp; GENRES</Text>
        <View style={styles.grid}>
          {MOOD_TILES.map((tile) => {
            const active = activeMoodTitle === tile.title;
            return (
              <TouchableOpacity
                key={tile.title}
                activeOpacity={0.86}
                onPress={() => handleMoodPress(tile.title, tile.query)}
                style={[styles.tile, active && { borderColor: tile.color }]}
              >
                <LinearGradient
                  colors={[tile.bg, '#0B0D14']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[styles.colorBand, { backgroundColor: tile.color }]} />
                <View style={styles.tileInner}>
                  <Text style={styles.tileTitle}>{tile.title}</Text>
                  <Text style={styles.tileSub}>{tile.subtitle}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Expanded Mood Results */}
        {activeMoodTitle && (
          <View style={styles.moodBox}>
            <View style={styles.moodHeader}>
              <View>
                <Text style={[styles.sectionKicker, { color: accent.primary, marginBottom: 2 }]}>
                  CURATED STATION
                </Text>
                <Text style={styles.moodHeading}>{activeMoodTitle}</Text>
              </View>
              {moodTracks.length > 0 && (
                <TouchableOpacity
                  onPress={() => playTrack(moodTracks[0], moodTracks)}
                  style={[styles.playAllBtn, { backgroundColor: accent.primary }]}
                >
                  <Ionicons name="play" size={14} color={accent.onPrimary} />
                  <Text style={[styles.playAllText, { color: accent.onPrimary }]}>Play All</Text>
                </TouchableOpacity>
              )}
            </View>

            {loadingMood ? (
              <ActivityIndicator size="small" color={accent.primary} style={{ marginVertical: 18 }} />
            ) : (
              moodTracks.map((trk, idx) => (
                <TrackRow
                  key={`mood_${trk.id}_${idx}`}
                  track={trk}
                  index={idx}
                  showIndex
                  contextQueue={moodTracks}
                />
              ))
            )}
          </View>
        )}

        {/* Live Explore Shelves */}
        {loading && shelves.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={accent.primary} />
            <Text style={styles.loadingText}>Fetching global charts...</Text>
          </View>
        ) : exploreError && shelves.length === 0 ? (
          <View style={styles.errorBox}>
            <Ionicons name="cloud-offline-outline" size={32} color={accent.primary} />
            <Text style={styles.loadingText}>{exploreError}</Text>
            <TouchableOpacity
              onPress={() => loadExplore(false)}
              style={[styles.playAllBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="refresh" size={14} color={accent.onPrimary} />
              <Text style={[styles.playAllText, { color: accent.onPrimary }]}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          shelves.map((shelf, idx) => (
            <ShelfSection key={`${shelf.title}_${idx}`} shelf={shelf} />
          ))
        )}

        {/* Category Pills */}
        {categories.map((group) => (
          <View key={group.title} style={styles.catGroup}>
            <Text style={styles.catGroupTitle}>{group.title}</Text>
            <View style={styles.catWrap}>
              {group.categories.slice(0, 12).map((c) => (
                <TouchableOpacity
                  key={`${c.title}_${c.params || ''}`}
                  activeOpacity={0.82}
                  onPress={() => handleMoodPress(c.title, `${c.title} music`)}
                  style={styles.catChip}
                >
                  <View style={[styles.catDot, { backgroundColor: c.color || accent.primary }]} />
                  <Text style={styles.catChipText} numberOfLines={1}>
                    {c.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 22,
  },
  tile: {
    width: '48.5%',
    height: 88,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  colorBand: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 10,
  },
  tileInner: {
    flex: 1,
    paddingLeft: 20,
    paddingRight: 12,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  tileTitle: {
    color: '#FFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  tileSub: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  moodBox: {
    padding: 14,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 24,
  },
  moodHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  moodHeading: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '800',
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  playAllText: {
    fontSize: 12,
    fontWeight: '800',
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  catGroup: {
    marginBottom: 22,
  },
  catGroupTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 10,
  },
  catWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  catChipText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  errorBox: {
    paddingVertical: 28,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
});
