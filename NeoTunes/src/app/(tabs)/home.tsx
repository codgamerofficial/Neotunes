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
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShelfSection } from '@/components/ShelfSection';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { fetchHomeShelves } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { Track, YtmShelf } from '@/types/music';

const FILTERS = ['For You', 'Made For You', 'Trending', 'Recents'] as const;

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 22) return 'Good Evening';
  return 'Good Night';
}

export default function HomeScreen() {
  const router = useRouter();
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const profile = usePlayerStore((s) => s.profile);
  const history = usePlayerStore((s) => s.history);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const accent = ACCENT_PRESETS[accentKey];

  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('For You');
  const [featured, setFeatured] = useState<Track[]>([]);
  const [madeForYou, setMadeForYou] = useState<Track[]>([]);
  const [trending, setTrending] = useState<Track[]>([]);
  const [shelves, setShelves] = useState<YtmShelf[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchHomeShelves(isRefresh);
      setFeatured(res.featured);
      setMadeForYou(res.madeForYou);
      setTrending(res.trending);
      setShelves(res.shelves);
      if (
        res.featured.length === 0 &&
        res.madeForYou.length === 0 &&
        res.trending.length === 0 &&
        res.shelves.length === 0
      ) {
        setLoadError('Unable to reach NeoTunes catalog right now.');
      }
    } catch {
      setLoadError('Check your internet connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const recents = history.length > 0 ? history.slice(0, 8) : madeForYou.slice(0, 6);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={accent.primary}
          />
        }
      >
        {/* Header Bar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.greeting}>{getGreeting()}</Text>
            <Text style={styles.title} numberOfLines={1}>
              {profile.name}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/radio')}
              style={[styles.pillBtn, { backgroundColor: accent.soft, borderColor: accent.primary + '55' }]}
            >
              <View style={[styles.liveDot, { backgroundColor: accent.primary }]} />
              <Text style={[styles.pillText, { color: accent.primary }]}>RADIO</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/profile')}
              style={styles.avatarBtn}
              accessibilityLabel="Open Profile & Settings"
            >
              <Ionicons name="person-outline" size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Horizontal Quick Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRail}
        >
          {FILTERS.map((item) => {
            const active = activeFilter === item;
            return (
              <TouchableOpacity
                key={item}
                activeOpacity={0.84}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActiveFilter(item);
                }}
                style={[
                  styles.filterPill,
                  active && { backgroundColor: accent.primary, borderColor: accent.primary },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    active && { color: accent.onPrimary, fontWeight: '800' },
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading && featured.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={accent.primary} />
            <Text style={styles.loadingText}>Loading NeoTunes Universe...</Text>
          </View>
        ) : loadError && featured.length === 0 && shelves.length === 0 ? (
          <View style={styles.errorCard}>
            <Ionicons name="cloud-offline-outline" size={38} color={accent.primary} />
            <Text style={styles.errorTitle}>Connection Issue</Text>
            <Text style={styles.errorSub}>{loadError}</Text>
            <TouchableOpacity
              onPress={() => loadData(false)}
              style={[styles.retryBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="refresh" size={16} color={accent.onPrimary} />
              <Text style={[styles.retryText, { color: accent.onPrimary }]}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Quick Resume 2-Col Tile Grid */}
            {activeFilter === 'For You' && recents.length >= 2 && (
              <View style={styles.quickGrid}>
                {recents.slice(0, 4).map((trk, idx) => (
                  <TouchableOpacity
                    key={`qtile_${trk.id}_${idx}`}
                    activeOpacity={0.84}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      playTrack(trk, recents);
                    }}
                    style={styles.quickTile}
                  >
                    <Image
                      source={{ uri: trk.coverUrl }}
                      style={styles.quickTileImg}
                      contentFit="cover"
                      transition={150}
                    />
                    <Text style={styles.quickTileText} numberOfLines={2}>
                      {trk.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Top Picks Hero Snap Rail */}
            {(activeFilter === 'For You' || activeFilter === 'Trending') && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Top Picks for You</Text>
                  <TouchableOpacity onPress={() => router.push('/browse')}>
                    <Text style={[styles.seeAll, { color: accent.primary }]}>Explore →</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={262}
                  decelerationRate="fast"
                  contentContainerStyle={styles.heroRail}
                >
                  {/* Discovery Station Card */}
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => {
                      const pool = madeForYou.length > 0 ? madeForYou : trending;
                      if (pool[0]) playTrack(pool[0], pool);
                    }}
                    style={styles.heroCard}
                  >
                    <LinearGradient
                      colors={[accent.primary, '#312E81', '#070913']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.discoveryTop}>
                      <View style={[styles.discoveryBadge, { borderWidth: 1, borderColor: 'rgba(245, 196, 81, 0.4)' }]}>
                        <Text style={[styles.discoveryBadgeText, { color: '#FFE28A' }]}>NEW YEAR &apos;27</Text>
                      </View>
                      <Ionicons name="sparkles" size={24} color="#F5C451" />
                    </View>
                    <View style={styles.heroMeta}>
                      <Text style={[styles.heroKicker, { color: '#FFE28A' }]}>Lossless • Zero Ads</Text>
                      <Text style={styles.heroTitle}>Discovery Station</Text>
                      <Text style={styles.heroSub} numberOfLines={2}>
                        2027 lossless soundscapes &amp; nonstop tailored queues
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Dynamic Featured Track Cards */}
                  {featured.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.88}
                      onPress={() => playTrack(item, trending)}
                      style={styles.heroCard}
                    >
                      <Image
                        source={{ uri: item.coverUrl }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        transition={200}
                      />
                      <LinearGradient
                        colors={['transparent', 'rgba(5, 7, 11, 0.92)']}
                        style={StyleSheet.absoluteFill}
                      />
                      <View style={styles.playBadgeCorner}>
                        <Ionicons name="play" size={16} color="#FFF" />
                      </View>
                      <View style={styles.heroMeta}>
                        <Text style={styles.heroKicker}>Featured Track</Text>
                        <Text style={styles.heroTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.heroSub} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Recently Played / Quick Mix Rows */}
            {(activeFilter === 'For You' || activeFilter === 'Recents') && recents.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>
                    {history.length > 0 ? 'Recently Played' : 'Quick Picks'}
                  </Text>
                  <TouchableOpacity onPress={() => router.push('/library')}>
                    <Text style={[styles.seeAll, { color: accent.primary }]}>Library</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.listGap}>
                  {recents.map((trk, idx) => (
                    <TrackRow
                      key={`${trk.id}_${idx}`}
                      track={trk}
                      contextQueue={recents}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* Made For You */}
            {(activeFilter === 'For You' || activeFilter === 'Made For You') && madeForYou.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Curated Mix for You</Text>
                <View style={styles.listGap}>
                  {madeForYou.slice(0, 6).map((trk, idx) => (
                    <TrackRow
                      key={`mfy_${trk.id}_${idx}`}
                      track={trk}
                      index={idx}
                      showIndex
                      contextQueue={madeForYou}
                    />
                  ))}
                </View>
              </View>
            )}

            {/* Live YouTube Music Shelves */}
            {(activeFilter === 'For You' || activeFilter === 'Trending') &&
              shelves.map((shelf, idx) => (
                <ShelfSection key={`${shelf.title}_${idx}`} shelf={shelf} />
              ))}
          </>
        )}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
  },
  greeting: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.5,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  avatarBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRail: {
    gap: 8,
    paddingBottom: 18,
    paddingRight: 16,
  },
  filterPill: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  loadingWrap: {
    paddingVertical: 80,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  seeAll: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 10,
  },
  heroRail: {
    gap: 12,
    paddingRight: 16,
  },
  heroCard: {
    width: 250,
    height: 274,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 16,
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  discoveryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  discoveryBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  discoveryBadgeText: {
    color: '#FFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  playBadgeCorner: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(5, 7, 11, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMeta: {
    gap: 2,
  },
  heroKicker: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '700',
  },
  heroTitle: {
    color: '#FFF',
    fontSize: 19,
    fontWeight: '900',
  },
  heroSub: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 12,
  },
  listGap: {
    gap: 4,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 20,
  },
  quickTile: {
    width: '48.7%',
    height: 54,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingRight: 8,
  },
  quickTileImg: {
    width: 54,
    height: 54,
    backgroundColor: COLORS.surfaceElevated,
  },
  quickTileText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 15,
  },
  errorCard: {
    marginTop: 28,
    padding: 24,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 10,
  },
  errorTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  errorSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    marginTop: 4,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
