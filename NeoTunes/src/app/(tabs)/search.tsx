import React, { useEffect, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { fetchSearchSuggestions, searchMusic } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { Track } from '@/types/music';

const TRENDING_TAGS = [
  'Arijit Singh',
  'Karan Aujla',
  'The Weeknd',
  'Bengali Acoustic',
  'Lo-Fi Beats',
  'Diljit Dosanjh',
];

export default function SearchScreen() {
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const recentSearches = usePlayerStore((s) => s.recentSearches);
  const addSearchHistory = usePlayerStore((s) => s.addSearchHistory);
  const clearSearchHistory = usePlayerStore((s) => s.clearSearchHistory);
  const accent = ACCENT_PRESETS[accentKey];

  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [songs, setSongs] = useState<Track[]>([]);
  const [artists, setArtists] = useState<Array<{ id: string; name: string; coverUrl: string }>>([]);
  const [albums, setAlbums] = useState<Array<{ id: string; name: string; coverUrl: string; artist?: string }>>([]);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Debounced suggestions while typing
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchSearchSuggestions(trimmed).then(setSuggestions).catch(() => setSuggestions([]));
    }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  const executeSearch = async (term: unknown) => {
    const clean = typeof term === 'string' ? term.trim() : '';
    if (!clean) return;
    Keyboard.dismiss();
    setQuery(clean);
    setSubmittedQuery(clean);
    setSuggestions([]);
    setSearchError(null);
    addSearchHistory(clean);
    setLoading(true);
    try {
      const res = await searchMusic(clean);
      setSongs(res.songs);
      setArtists(res.artists);
      setAlbums(res.albums);
      setCorrectedQuery(res.correctedQuery || null);
    } catch {
      setSearchError('Could not load search results. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.topArea}>
        <Text style={styles.title}>Search</Text>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.input}
            placeholder="Songs, artists, albums, lyrics..."
            placeholderTextColor={COLORS.textMuted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={() => executeSearch(query)}
          />
          {query.length > 0 && (
            <TouchableOpacity
              hitSlop={8}
              onPress={() => {
                setQuery('');
                setSubmittedQuery('');
                setSongs([]);
                setArtists([]);
                setAlbums([]);
                setSearchError(null);
                setSuggestions([]);
              }}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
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
                <Ionicons name="arrow-up-outline" size={14} color={COLORS.textMuted} style={{ transform: [{ rotate: '-45deg' }] }} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={accent.primary} />
            <Text style={styles.loadingText}>Searching NeoTunes catalog...</Text>
          </View>
        ) : searchError ? (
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
        ) : songs.length > 0 || artists.length > 0 || albums.length > 0 ? (
          <>
            {!!correctedQuery && (
              <Text style={styles.didYouMean}>
                Showing results for <Text style={{ color: accent.primary, fontWeight: '800' }}>{correctedQuery}</Text>
              </Text>
            )}

            {artists.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>ARTISTS</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.artistRail}>
                  {artists.map((art) => (
                    <TouchableOpacity
                      key={art.id}
                      onPress={() => executeSearch(art.name)}
                      style={styles.artistCard}
                    >
                      <Image source={{ uri: art.coverUrl }} style={styles.artistImg} contentFit="cover" />
                      <Text style={styles.artistName} numberOfLines={1}>
                        {art.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {albums.length > 0 && (
              <View style={styles.section}>
                <Text style={[styles.kicker, { color: accent.primary }]}>ALBUMS</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.artistRail}>
                  {albums.map((alb) => (
                    <TouchableOpacity
                      key={alb.id}
                      onPress={() => executeSearch(`${alb.name} ${alb.artist || ''}`.trim())}
                      style={styles.albumCard}
                    >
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
              </View>
            )}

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
          </>
        ) : submittedQuery ? (
          <View style={styles.emptyBox}>
            <Ionicons name="musical-notes-outline" size={34} color={accent.primary} />
            <Text style={styles.emptyTitle}>No matches found</Text>
            <Text style={styles.emptyDesc}>Try another song title, artist name, or mood tag.</Text>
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
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topArea: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 12,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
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
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14.5,
  },
  tagRail: {
    gap: 8,
    paddingRight: 16,
    paddingBottom: 6,
  },
  tagChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tagText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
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
  suggestionText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13.5,
  },
  loadingWrap: {
    paddingVertical: 64,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  didYouMean: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginBottom: 12,
  },
  section: {
    marginBottom: 22,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 10,
  },
  artistRail: {
    gap: 12,
    paddingRight: 16,
  },
  artistCard: {
    width: 94,
    alignItems: 'center',
    gap: 6,
  },
  artistImg: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  artistName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  albumCard: {
    width: 118,
    gap: 4,
  },
  albumImg: {
    width: 118,
    height: 118,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  albumName: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2,
  },
  albumArtist: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  retryPill: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
  },
  retryText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '800',
  },
  emptyDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  recentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  clearText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyRecent: {
    color: COLORS.textMuted,
    fontSize: 13,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  recentText: {
    color: COLORS.textPrimary,
    fontSize: 14,
  },
});
