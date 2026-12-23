import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import {
  fetchSearchSuggestions,
  prefetchTrackStreamUrl,
  searchMusic,
} from '@/services/api';
import { pushAlbumScreen, pushArtistScreen, pushPlaylistScreen } from '@/utils/navigation';
import { usePlayerStore } from '@/store/playerStore';
import type {
  SearchAlbumItem,
  SearchArtistItem,
  SearchPlaylistItem,
  SearchTopResult,
  Track,
} from '@/types/music';

const TRENDING_TAGS = [
  'Arijit Singh',
  'Karan Aujla',
  'Aashiqui 2',
  'Bengali Acoustic',
  'The Weeknd',
  'Lo-Fi Beats',
  'Diljit Dosanjh',
];

type SearchFilterTab = 'All' | 'Songs' | 'Artists' | 'Albums' | 'Playlists';

export default function SearchScreen() {
  const router = useRouter();
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const recentSearches = usePlayerStore((s) => s.recentSearches);
  const addSearchHistory = usePlayerStore((s) => s.addSearchHistory);
  const clearSearchHistory = usePlayerStore((s) => s.clearSearchHistory);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const accent = ACCENT_PRESETS[accentKey];

  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SearchFilterTab>('All');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [topResult, setTopResult] = useState<SearchTopResult | null>(null);
  const [songs, setSongs] = useState<Track[]>([]);
  const [artists, setArtists] = useState<SearchArtistItem[]>([]);
  const [albums, setAlbums] = useState<SearchAlbumItem[]>([]);
  const [playlists, setPlaylists] = useState<SearchPlaylistItem[]>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);
  const searchReqIdRef = useRef(0);

  // Fast debounced autocomplete suggestions (140ms) with cancellation
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || trimmed === submittedQuery.trim()) {
      setSuggestions([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetchSearchSuggestions(trimmed, ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) setSuggestions(res);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setSuggestions([]);
        });
    }, 140);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [query, submittedQuery]);

  const executeSearch = useCallback(
    async (term: unknown) => {
      const clean = typeof term === 'string' ? term.trim() : '';
      if (!clean) return;

      Keyboard.dismiss();
      searchAbortRef.current?.abort();
      const ctrl = new AbortController();
      searchAbortRef.current = ctrl;
      const reqId = ++searchReqIdRef.current;

      setQuery(clean);
      setSubmittedQuery(clean);
      setSuggestions([]);
      setSearchError(null);
      addSearchHistory(clean);
      setLoading(true);

      let hasPaintedPartial = false;

      try {
        const res = await searchMusic(clean, {
          signal: ctrl.signal,
          onPartial: (partial) => {
            if (ctrl.signal.aborted || reqId !== searchReqIdRef.current) return;
            hasPaintedPartial = true;
            setTopResult(partial.topResult);
            setSongs(partial.songs);
            setArtists(partial.artists);
            setAlbums(partial.albums);
            setPlaylists(partial.playlists);
            setLoading(false);
          },
        });

        if (ctrl.signal.aborted || reqId !== searchReqIdRef.current) return;

        setTopResult(res.topResult);
        setSongs(res.songs);
        setArtists(res.artists);
        setAlbums(res.albums);
        setPlaylists(res.playlists);
        setCorrectedQuery(res.correctedQuery || null);

        // Warm top 2 tracks quietly so tapping plays almost immediately
        if (res.songs[0]) prefetchTrackStreamUrl(res.songs[0]);
        if (res.songs[1]) prefetchTrackStreamUrl(res.songs[1]);
      } catch {
        if (!ctrl.signal.aborted && reqId === searchReqIdRef.current && !hasPaintedPartial) {
          setSearchError('Could not load search results. Check your connection.');
        }
      } finally {
        if (!ctrl.signal.aborted && reqId === searchReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [addSearchHistory]
  );

  const openArtist = (art: SearchArtistItem) => {
    Haptics.selectionAsync().catch(() => {});
    pushArtistScreen(router, art.id, art.name);
  };

  const openAlbum = (alb: SearchAlbumItem) => {
    Haptics.selectionAsync().catch(() => {});
    pushAlbumScreen(router, alb.id, alb.name, alb.artist || '');
  };

  const openPlaylist = (pl: SearchPlaylistItem) => {
    Haptics.selectionAsync().catch(() => {});
    pushPlaylistScreen(router, pl.id, pl.name);
  };

  const handleTopResultPress = () => {
    if (!topResult) return;
    Haptics.selectionAsync().catch(() => {});
    if (topResult.type === 'song') {
      playTrack(topResult.data, songs.length > 0 ? songs : [topResult.data]);
    } else if (topResult.type === 'artist') {
      openArtist(topResult.data);
    } else if (topResult.type === 'album') {
      openAlbum(topResult.data);
    } else {
      openPlaylist(topResult.data);
    }
  };

  const hasAnyResults =
    Boolean(topResult) || songs.length > 0 || artists.length > 0 || albums.length > 0 || playlists.length > 0;

  const filterTabs: Array<{ id: SearchFilterTab; label: string; count?: number }> = [
    { id: 'All', label: 'All' },
    { id: 'Songs', label: 'Songs', count: songs.length },
    { id: 'Artists', label: 'Artists', count: artists.length },
    { id: 'Albums', label: 'Albums', count: albums.length },
    { id: 'Playlists', label: 'Playlists', count: playlists.length },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0, 229, 255, 0.14)', 'rgba(250, 88, 106, 0.08)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 240 }}
      />
      <View style={styles.topArea}>
        <Text style={styles.title}>Search</Text>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Songs, artists, albums, playlists..."
            placeholderTextColor={COLORS.textMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => executeSearch(query)}
          />
          {loading ? (
            <ActivityIndicator size="small" color={accent.primary} />
          ) : (
            query.length > 0 && (
              <TouchableOpacity
                hitSlop={8}
                onPress={() => {
                  searchAbortRef.current?.abort();
                  setQuery('');
                  setSubmittedQuery('');
                  setTopResult(null);
                  setSongs([]);
                  setArtists([]);
                  setAlbums([]);
                  setPlaylists([]);
                  setSearchError(null);
                  setSuggestions([]);
                  setActiveTab('All');
                  setLoading(false);
                }}
              >
                <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            )
          )}
        </View>

        {/* Trending Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tagRail}
        >
          {TRENDING_TAGS.map((tag) => {
            const active = submittedQuery.toLowerCase() === tag.toLowerCase();
            return (
              <TouchableOpacity
                key={tag}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  executeSearch(tag);
                }}
                style={[
                  styles.tagChip,
                  active && { backgroundColor: accent.primary, borderColor: accent.primary },
                ]}
              >
                <Text
                  style={[
                    styles.tagText,
                    active && { color: accent.onPrimary, fontWeight: '800' },
                  ]}
                >
                  {tag}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Category Filter Tabs when results present */}
        {submittedQuery.length > 0 && hasAnyResults && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterTabRail}
          >
            {filterTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setActiveTab(tab.id);
                  }}
                  style={[
                    styles.filterPill,
                    active && { backgroundColor: accent.soft, borderColor: accent.primary },
                  ]}
                >
                  <Text style={[styles.filterPillText, active && { color: accent.primary }]}>
                    {tab.label}
                    {typeof tab.count === 'number' && tab.count > 0 ? ` (${tab.count})` : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Autocomplete Suggestions while typing */}
        {suggestions.length > 0 && query.trim() !== submittedQuery.trim() && (
          <View style={styles.suggestionsBox}>
            {suggestions.map((sug, idx) => (
              <TouchableOpacity
                key={`sug_${idx}_${sug}`}
                onPress={() => executeSearch(sug)}
                style={styles.suggestionRow}
              >
                <Ionicons name="search-outline" size={15} color={COLORS.textMuted} />
                <Text style={styles.suggestionText} numberOfLines={1}>
                  {sug}
                </Text>
                <Ionicons
                  name="arrow-up-outline"
                  size={14}
                  color={COLORS.textMuted}
                  style={{ transform: [{ rotate: '-45deg' }] }}
                />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {loading && !hasAnyResults ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={accent.primary} />
            <Text style={styles.loadingText}>Searching NeoTunes catalog...</Text>
          </View>
        ) : searchError && !hasAnyResults ? (
          <View style={styles.emptyBox}>
            <Ionicons name="cloud-offline-outline" size={34} color={accent.primary} />
            <Text style={styles.emptyTitle}>Connection Issue</Text>
            <Text style={styles.emptyDesc}>{searchError}</Text>
            <TouchableOpacity
              onPress={() => executeSearch(submittedQuery || query)}
              style={[styles.retryPill, { backgroundColor: accent.primary }]}
            >
              <Text style={[styles.retryText, { color: accent.onPrimary }]}>Retry Search</Text>
            </TouchableOpacity>
          </View>
        ) : hasAnyResults ? (
          <>
            {!!correctedQuery && (
              <Text style={styles.didYouMean}>
                Showing results for <Text style={{ color: accent.primary, fontWeight: '800' }}>{correctedQuery}</Text>
              </Text>
            )}

            {/* Top Result Spotlight */}
            {activeTab === 'All' && topResult && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>TOP RESULT</Text>
                <TouchableOpacity
                  activeOpacity={0.86}
                  onPress={handleTopResultPress}
                  style={styles.topCard}
                >
                  <Image
                    source={{
                      uri:
                        topResult.type === 'song'
                          ? topResult.data.coverUrl
                          : topResult.data.coverUrl,
                    }}
                    style={[
                      styles.topCardImg,
                      topResult.type === 'artist' && { borderRadius: 34 },
                    ]}
                    contentFit="cover"
                  />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={[styles.topBadge, { color: accent.primary }]}>
                      {topResult.type.toUpperCase()}
                    </Text>
                    <Text style={styles.topTitle} numberOfLines={1}>
                      {topResult.type === 'song' ? topResult.data.title : topResult.data.name}
                    </Text>
                    <Text style={styles.topSub} numberOfLines={1}>
                      {topResult.type === 'song'
                        ? topResult.data.artist
                        : topResult.type === 'album'
                          ? topResult.data.artist || 'Album'
                          : topResult.type === 'playlist'
                            ? topResult.data.owner || 'Playlist'
                            : 'Verified Artist • Tap to open'}
                    </Text>
                  </View>
                  <View style={[styles.topPlayCircle, { backgroundColor: accent.primary }]}>
                    <Ionicons
                      name={topResult.type === 'song' ? 'play' : 'chevron-forward'}
                      size={18}
                      color={accent.onPrimary}
                    />
                  </View>
                </TouchableOpacity>
              </View>
            )}

            {/* Artists */}
            {(activeTab === 'All' || activeTab === 'Artists') && artists.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>ARTISTS</Text>
                {activeTab === 'Artists' ? (
                  artists.map((art) => (
                    <TouchableOpacity key={art.id} onPress={() => openArtist(art)} style={styles.listCardRow}>
                      <Image source={{ uri: art.coverUrl }} style={styles.listArtistImg} contentFit="cover" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listCardTitle} numberOfLines={1}>{art.name}</Text>
                        <Text style={styles.listCardSub}>Artist</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  ))
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.artistRail}>
                    {artists.map((art) => (
                      <TouchableOpacity key={art.id} onPress={() => openArtist(art)} style={styles.artistCard}>
                        <Image source={{ uri: art.coverUrl }} style={styles.artistImg} contentFit="cover" />
                        <Text style={styles.artistName} numberOfLines={1}>
                          {art.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Albums */}
            {(activeTab === 'All' || activeTab === 'Albums') && albums.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>ALBUMS</Text>
                {activeTab === 'Albums' ? (
                  albums.map((alb) => (
                    <TouchableOpacity key={alb.id} onPress={() => openAlbum(alb)} style={styles.listCardRow}>
                      <Image source={{ uri: alb.coverUrl }} style={styles.listSquareImg} contentFit="cover" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listCardTitle} numberOfLines={1}>{alb.name}</Text>
                        <Text style={styles.listCardSub} numberOfLines={1}>
                          {[alb.artist, alb.releaseDate].filter(Boolean).join(' • ') || 'Album'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  ))
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.artistRail}>
                    {albums.map((alb) => (
                      <TouchableOpacity key={alb.id} onPress={() => openAlbum(alb)} style={styles.albumCard}>
                        <Image source={{ uri: alb.coverUrl }} style={styles.albumImg} contentFit="cover" />
                        <Text style={styles.albumName} numberOfLines={1}>
                          {alb.name}
                        </Text>
                        {!!alb.artist && (
                          <Text style={styles.albumArtist} numberOfLines={1}>
                            {alb.artist}
                          </Text>
                        )}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Playlists */}
            {(activeTab === 'All' || activeTab === 'Playlists') && playlists.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>PLAYLISTS</Text>
                {activeTab === 'Playlists' ? (
                  playlists.map((pl) => (
                    <TouchableOpacity key={pl.id} onPress={() => openPlaylist(pl)} style={styles.listCardRow}>
                      <Image source={{ uri: pl.coverUrl }} style={styles.listSquareImg} contentFit="cover" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listCardTitle} numberOfLines={1}>{pl.name}</Text>
                        <Text style={styles.listCardSub} numberOfLines={1}>
                          {pl.owner ? `By ${pl.owner}` : 'Playlist'}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  ))
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.artistRail}>
                    {playlists.map((pl) => (
                      <TouchableOpacity key={pl.id} onPress={() => openPlaylist(pl)} style={styles.albumCard}>
                        <Image source={{ uri: pl.coverUrl }} style={styles.albumImg} contentFit="cover" />
                        <Text style={styles.albumName} numberOfLines={1}>
                          {pl.name}
                        </Text>
                        {!!pl.owner && (
                          <Text style={styles.albumArtist} numberOfLines={1}>
                            By {pl.owner}
                          </Text>
                        )}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </View>
            )}

            {/* Songs */}
            {(activeTab === 'All' || activeTab === 'Songs') && songs.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>SONGS</Text>
                {songs.map((trk, idx) => (
                  <TrackRow
                    key={`res_${trk.id}_${idx}`}
                    track={trk}
                    contextQueue={songs}
                  />
                ))}
              </View>
            )}
          </>
        ) : submittedQuery ? (
          <View style={styles.emptyBox}>
            <Ionicons name="musical-notes-outline" size={34} color={accent.primary} />
            <Text style={styles.emptyTitle}>No matches found</Text>
            <Text style={styles.emptyDesc}>Try another song title, artist name, or album.</Text>
          </View>
        ) : (
          <View style={styles.section}>
            <View style={styles.recentHead}>
              <Text style={[styles.kicker, { color: accent.primary, marginBottom: 0 }]}>
                RECENT SEARCHES
              </Text>
              {recentSearches.length > 0 && (
                <TouchableOpacity onPress={clearSearchHistory}>
                  <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>

            {recentSearches.length === 0 ? (
              <Text style={styles.emptyRecent}>Tap a trending chip above or type to search globally.</Text>
            ) : (
              recentSearches.map((item, idx) => (
                <TouchableOpacity
                  key={`rec_${idx}_${item}`}
                  onPress={() => executeSearch(item)}
                  style={styles.recentRow}
                >
                  <Ionicons name="time-outline" size={16} color={COLORS.textMuted} />
                  <Text style={styles.recentText}>{item}</Text>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topArea: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  title: { color: COLORS.textPrimary, fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  searchBar: {
    height: 48,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.textPrimary, fontSize: 14.5 },
  tagRail: { gap: 8, paddingRight: 16, paddingBottom: 4 },
  tagChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  filterTabRail: { gap: 8, paddingRight: 16, paddingBottom: 4 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8 },
  suggestionsBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
    overflow: 'hidden',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  suggestionText: { flex: 1, color: COLORS.textPrimary, fontSize: 13.5 },
  loadingWrap: { paddingVertical: 64, alignItems: 'center', gap: 12 },
  loadingText: { color: COLORS.textSecondary, fontSize: 13 },
  didYouMean: { color: COLORS.textSecondary, fontSize: 12.5, marginBottom: 12 },
  section: { marginBottom: 22 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 10 },
  topCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  topCardImg: { width: 68, height: 68, borderRadius: 14, backgroundColor: COLORS.surfaceElevated },
  topBadge: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  topTitle: { color: COLORS.textPrimary, fontSize: 16.5, fontWeight: '800' },
  topSub: { color: COLORS.textSecondary, fontSize: 12.5 },
  topPlayCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  artistRail: { gap: 12, paddingRight: 16 },
  artistCard: { width: 94, alignItems: 'center', gap: 6 },
  artistImg: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artistName: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  albumCard: { width: 118, gap: 4 },
  albumImg: {
    width: 118,
    height: 118,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  albumName: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  albumArtist: { color: COLORS.textSecondary, fontSize: 11 },
  listCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  listArtistImg: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.surfaceElevated },
  listSquareImg: { width: 52, height: 52, borderRadius: 12, backgroundColor: COLORS.surfaceElevated },
  listCardTitle: { color: COLORS.textPrimary, fontSize: 14.5, fontWeight: '700' },
  listCardSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  retryPill: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999 },
  retryText: { fontSize: 12.5, fontWeight: '800' },
  emptyBox: { alignItems: 'center', paddingVertical: 48, gap: 8 },
  emptyTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  emptyDesc: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  recentHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  clearText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  emptyRecent: { color: COLORS.textMuted, fontSize: 13 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  recentText: { color: COLORS.textPrimary, fontSize: 14 },
});
