import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { BrandMark } from '@/components/BrandMark';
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
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Good night';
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
  const spotlight = featured[0] || trending[0] || madeForYou[0] || null;

  const uniqueTopPicks = useMemo(() => {
    const pool = [...featured, ...trending, ...madeForYou];
    const seenIds = new Set<string>();
    const seenCovers = new Set<string>();
    if (spotlight) {
      seenIds.add(spotlight.id);
      if (spotlight.coverUrl) seenCovers.add(spotlight.coverUrl);
    }
    const out: Track[] = [];
    for (const trk of pool) {
      if (out.length >= 6) break;
      if (seenIds.has(trk.id)) continue;
      if (trk.coverUrl && seenCovers.has(trk.coverUrl)) continue;
      seenIds.add(trk.id);
      if (trk.coverUrl) seenCovers.add(trk.coverUrl);
      out.push(trk);
    }
    return out;
  }, [featured, trending, madeForYou, spotlight]);

  const handleStartDiscovery = () => {
    Haptics.selectionAsync().catch(() => {});
    const pool = madeForYou.length > 0 ? madeForYou : trending;
    if (pool[0]) playTrack(pool[0], pool);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Ambient Obsidian Prism '27 Aurora Wash */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250, 88, 106, 0.16)', 'rgba(0, 229, 255, 0.08)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={styles.topAurora}
      />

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
        {/* Obsidian Prism '27 Header */}
        <View style={styles.header}>
          <View style={styles.brandGroup}>
            <BrandMark size={28} />
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/radio')}
              style={styles.replayPill}
            >
              <Text style={styles.replayPillText}>REPLAY &apos;27</Text>
              <Ionicons name="play" size={9} color="#FFE28A" />
            </TouchableOpacity>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/import')}
              style={styles.iconPill}
              accessibilityLabel="Import Spotify Playlist"
            >
              <Ionicons name="cloud-download-outline" size={17} color={COLORS.auroraCyan} />
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/profile')}
              style={styles.iconPill}
              accessibilityLabel="Open Profile & Settings"
            >
              <Ionicons name="person-outline" size={17} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Spotlight Stage Hero Card */}
        <View style={styles.spotlightCard}>
          <LinearGradient
            colors={['#0B0E18', '#14192B', '#1C1022']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {spotlight?.coverUrl ? (
            <>
              <Image
                source={{ uri: spotlight.coverUrl }}
                style={[StyleSheet.absoluteFill, styles.spotlightBlurBg]}
                contentFit="cover"
                blurRadius={28}
              />
              <LinearGradient
                colors={['rgba(6, 7, 12, 0.90)', 'rgba(6, 7, 12, 0.72)', 'rgba(6, 7, 12, 0.56)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            </>
          ) : null}

          <View style={styles.spotlightTopRow}>
            <View
              style={[
                styles.editionBadge,
                { backgroundColor: accent.soft, borderColor: accent.primary + '55' },
              ]}
            >
              <Ionicons name="sparkles" size={10} color={accent.primary} />
              <Text style={[styles.editionText, { color: accent.primary }]}>
                NEOTUNES &apos;27 • LOSSLESS • ZERO ADS
              </Text>
            </View>
          </View>

          <View style={styles.spotlightBody}>
            {spotlight?.coverUrl ? (
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => playTrack(spotlight, trending.length > 0 ? trending : [spotlight])}
                style={styles.spotlightArtWrap}
              >
                <Image
                  source={{ uri: spotlight.coverUrl }}
                  style={styles.spotlightArt}
                  contentFit="cover"
                  transition={180}
                />
              </TouchableOpacity>
            ) : (
              <View style={[styles.spotlightArtWrap, styles.spotlightArtFallback]}>
                <Ionicons name="musical-notes" size={26} color={accent.primary} />
              </View>
            )}

            <View style={styles.spotlightMeta}>
              <Text style={styles.spotlightKicker}>
                {spotlight ? 'SPOTLIGHT SELECTION' : `${getGreeting()}, ${profile.name}`}
              </Text>
              <Text style={styles.spotlightTitle} numberOfLines={2}>
                {spotlight ? spotlight.title : 'Pure Fidelity, Built For 2027'}
              </Text>
              <Text style={styles.spotlightSub} numberOfLines={1}>
                {spotlight
                  ? `${spotlight.artist} • Studio Ready`
                  : 'Hi-Res AAC & Kinetic Lyrics Stage'}
              </Text>
            </View>
          </View>

          <View style={styles.spotlightActions}>
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                if (spotlight) playTrack(spotlight, trending.length > 0 ? trending : [spotlight]);
                else handleStartDiscovery();
              }}
              style={[styles.playNowBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="play" size={14} color={accent.onPrimary} />
              <Text style={[styles.playNowText, { color: accent.onPrimary }]}>Play Now</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.86}
              onPress={handleStartDiscovery}
              style={styles.stationBtn}
            >
              <Ionicons name="disc-outline" size={14} color="#FFF" />
              <Text style={styles.stationText}>Station</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2×2 Studio Quick Launch Bento Grid */}
        <View style={styles.bentoGrid}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleStartDiscovery}
            style={styles.bentoTile}
          >
            <View style={[styles.bentoIcon, { backgroundColor: 'rgba(245, 196, 81, 0.16)' }]}>
              <Ionicons name="disc" size={18} color={COLORS.auroraGold} />
            </View>
            <Text style={styles.bentoTitle}>Discovery &apos;27</Text>
            <Text style={styles.bentoSub}>Smart station</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              router.push('/player?tab=lyrics');
            }}
            style={styles.bentoTile}
          >
            <View style={[styles.bentoIcon, { backgroundColor: 'rgba(250, 88, 106, 0.16)' }]}>
              <Ionicons name="mic" size={18} color={COLORS.auroraRose} />
            </View>
            <Text style={styles.bentoTitle}>Kinetic Lyrics</Text>
            <Text style={styles.bentoSub}>Live sing stage</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              router.push('/import');
            }}
            style={styles.bentoTile}
          >
            <View style={[styles.bentoIcon, { backgroundColor: 'rgba(0, 229, 255, 0.16)' }]}>
              <Ionicons name="cloud-download" size={18} color={COLORS.auroraCyan} />
            </View>
            <Text style={styles.bentoTitle}>Import Mix</Text>
            <Text style={styles.bentoSub}>Spotify &amp; lists</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              router.push('/(tabs)/library');
            }}
            style={styles.bentoTile}
          >
            <View style={[styles.bentoIcon, { backgroundColor: 'rgba(16, 185, 129, 0.16)' }]}>
              <Ionicons name="library" size={18} color={COLORS.auroraEmerald} />
            </View>
            <Text style={styles.bentoTitle}>Library Vault</Text>
            <Text style={styles.bentoSub}>Liked &amp; mixes</Text>
          </TouchableOpacity>
        </View>

        {/* Horizontal Filter Pills */}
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
            <Text style={styles.loadingText}>Tuning Obsidian Prism &apos;27...</Text>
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
            {/* Top Picks Hero Snap Rail (Deduplicated Covers) */}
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
                  snapToInterval={252}
                  decelerationRate="fast"
                  contentContainerStyle={styles.heroRail}
                >
                  {/* Discovery Station Card */}
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={handleStartDiscovery}
                    style={styles.heroCard}
                  >
                    <LinearGradient
                      colors={[accent.primary, '#312E81', '#070913']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.discoveryTop}>
                      <View style={styles.discoveryBadge}>
                        <Text style={styles.discoveryBadgeText}>NEW YEAR &apos;27</Text>
                      </View>
                      <Ionicons name="sparkles" size={22} color="#F5C451" />
                    </View>
                    <View style={styles.heroMeta}>
                      <Text style={[styles.heroKicker, { color: '#FFE28A' }]}>Lossless • Zero Ads</Text>
                      <Text style={styles.heroTitle}>Discovery Station</Text>
                      <Text style={styles.heroSub} numberOfLines={2}>
                        2027 lossless soundscapes &amp; nonstop tailored queues
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {uniqueTopPicks.map((item) => (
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
                        colors={['transparent', 'rgba(6, 7, 12, 0.92)']}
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
                  <TouchableOpacity onPress={() => router.push('/(tabs)/library')}>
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
  topAurora: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 300,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  replayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 196, 81, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 196, 81, 0.42)',
  },
  replayPillText: {
    color: '#FFE28A',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightCard: {
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    padding: 16,
    gap: 14,
    marginBottom: 12,
  },
  spotlightBlurBg: {
    opacity: 0.45,
    transform: [{ scale: 1.25 }],
  },
  spotlightTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  editionText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  spotlightBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  spotlightArtWrap: {
    width: 72,
    height: 72,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: COLORS.surfaceElevated,
  },
  spotlightArt: {
    width: 72,
    height: 72,
  },
  spotlightArtFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  spotlightKicker: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  spotlightTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  spotlightSub: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 12,
    fontWeight: '500',
  },
  spotlightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  playNowText: {
    fontSize: 13,
    fontWeight: '900',
  },
  stationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  stationText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 18,
  },
  bentoTile: {
    width: '48.5%',
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  bentoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  bentoTitle: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  bentoSub: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '500',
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
    paddingVertical: 60,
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
    marginBottom: 10,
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
    width: 240,
    height: 266,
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
    backgroundColor: 'rgba(0, 0, 0, 0.36)',
    borderWidth: 1,
    borderColor: 'rgba(245, 196, 81, 0.42)',
  },
  discoveryBadgeText: {
    color: '#FFE28A',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  playBadgeCorner: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(6, 7, 12, 0.56)',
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
    fontSize: 18,
    fontWeight: '900',
  },
  heroSub: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 12,
  },
  listGap: {
    gap: 4,
  },
  errorCard: {
    marginTop: 20,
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
