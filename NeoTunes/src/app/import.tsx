import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { API_BASE_URL } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';
import type { Track } from '@/types/music';

interface ExtractedTrackInput {
  title: string;
  artist: string;
  album?: string | null;
  durationSec?: number | null;
  coverUrl?: string | null;
  explicit?: boolean | null;
  previewUrl?: string | null;
  isrc?: string | null;
  sourceVideoId?: string | null;
}

interface ApiMatchedTrack {
  id?: string;
  title?: string;
  artist?: string | { name?: string };
  artists?: Array<string | { name?: string }>;
  album?: string | { name?: string };
  duration?: number;
  durationMs?: number;
  coverUrl?: string;
  artworkUrl?: string;
  sourceId?: string;
  previewUrl?: string;
  explicit?: boolean;
}

interface ImportRow {
  query: ExtractedTrackInput;
  matched: Track | null;
  score: number;
  confidence: 'exact' | 'high' | 'medium' | 'low' | 'none';
  sourceLabel: string;
}

const SAMPLE_TRACKLIST = [
  'Aam Pata Jora Jora - Sagar Ghosh',
  'Kesariya - Arijit Singh',
  'Blinding Lights - The Weeknd',
  'Wavy - Karan Aujla',
].join('\n');

function toMobileTrack(raw: ApiMatchedTrack, fallbackCover?: string | null): Track {
  const artistStr = Array.isArray(raw.artists) && raw.artists.length > 0
    ? raw.artists.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean).join(', ')
    : typeof raw.artist === 'object' && raw.artist !== null
      ? raw.artist.name || 'Artist'
      : String(raw.artist || 'Artist');
  const albumStr =
    typeof raw.album === 'object' && raw.album !== null
      ? raw.album.name || 'Single'
      : String(raw.album || 'Single');
  const durSec =
    typeof raw.duration === 'number' && raw.duration > 0
      ? Math.round(raw.duration)
      : typeof raw.durationMs === 'number' && raw.durationMs > 0
        ? Math.round(raw.durationMs / 1000)
        : 0;
  const ytId =
    raw.sourceId && /^[a-zA-Z0-9_-]{11}$/.test(raw.sourceId)
      ? raw.sourceId
      : raw.id?.startsWith('yt_') && raw.id.slice(3).length === 11
        ? raw.id.slice(3)
        : undefined;
  return {
    id: String(raw.id || ytId || `${raw.title || 'track'}_${Date.now()}`),
    title: String(raw.title || 'Untitled'),
    artist: artistStr || 'Artist',
    album: albumStr || 'Single',
    durationSec: durSec,
    coverUrl: String(raw.artworkUrl || raw.coverUrl || fallbackCover || ''),
    sourceId: ytId,
    youtubeId: ytId,
    previewUrl: raw.previewUrl,
    explicit: Boolean(raw.explicit),
  };
}

function badgeColors(conf: ImportRow['confidence']): { bg: string; border: string; text: string; label: string } {
  switch (conf) {
    case 'exact':
      return { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.35)', text: '#34D399', label: 'EXACT' };
    case 'high':
      return { bg: 'rgba(0, 229, 255, 0.14)', border: 'rgba(0, 229, 255, 0.32)', text: '#67E8F9', label: 'HIGH' };
    case 'medium':
      return { bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.32)', text: '#7DD3FC', label: 'GOOD' };
    case 'low':
      return { bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.32)', text: '#FBBF24', label: 'REVIEW' };
    default:
      return { bg: 'rgba(245, 158, 11, 0.10)', border: 'rgba(245, 158, 11, 0.25)', text: '#FCD34D', label: 'UNMATCHED' };
  }
}

export default function ImportScreen() {
  const router = useRouter();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const addTrackToPlaylist = usePlayerStore((s) => s.addTrackToPlaylist);
  const showToast = usePlayerStore((s) => s.showToast);
  const accent = ACCENT_PRESETS[accentKey];

  const [mode, setMode] = useState<'link' | 'text'>('link');
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [playlistSubtitle, setPlaylistSubtitle] = useState('');
  const [playlistCover, setPlaylistCover] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const matchedTracks = useMemo(
    () => rows.map((r) => r.matched).filter((t): t is Track => Boolean(t)),
    [rows]
  );

  const exactOrHighCount = useMemo(
    () => rows.filter((r) => r.matched && (r.confidence === 'exact' || r.confidence === 'high')).length,
    [rows]
  );

  const handleResolve = async () => {
    const trimmedUrl = urlInput.trim();
    const trimmedText = textInput.trim();
    if (mode === 'link' && !trimmedUrl) {
      setErrorMsg('Paste a public Spotify, YouTube Music, or Deezer link.');
      return;
    }
    if (mode === 'text' && !trimmedText) {
      setErrorMsg('Paste one track per line as "Title - Artist".');
      return;
    }

    Haptics.selectionAsync().catch(() => {});
    setLoading(true);
    setErrorMsg(null);
    setRows([]);
    setProgressText('Extracting tracks...');

    try {
      const extractRes = await fetch(`${API_BASE_URL}/api/spotify/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'extract',
          url: mode === 'link' ? trimmedUrl : '',
          text: mode === 'text' ? trimmedText : '',
        }),
      });
      const extracted = await extractRes.json();
      if (!extractRes.ok || !Array.isArray(extracted?.tracks) || extracted.tracks.length === 0) {
        setErrorMsg(extracted?.error || 'Could not extract tracks from that source.');
        return;
      }

      const title = String(extracted.playlistName || 'Imported Mix');
      const subtitle = String(extracted.playlistSubtitle || `${extracted.tracks.length} tracks`);
      setPlaylistTitle(title);
      setPlaylistSubtitle(subtitle);
      setPlaylistCover(typeof extracted.playlistCover === 'string' ? extracted.playlistCover : null);

      const allInputs: ExtractedTrackInput[] = extracted.tracks.slice(0, 50);
      const batchSize = 8;
      const accumulated: ImportRow[] = [];

      for (let i = 0; i < allInputs.length; i += batchSize) {
        const chunk = allInputs.slice(i, i + batchSize);
        setProgressText(`Matching ${Math.min(i + chunk.length, allInputs.length)} / ${allInputs.length}...`);
        const resolveRes = await fetch(`${API_BASE_URL}/api/spotify/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'resolve', tracks: chunk }),
        });
        if (!resolveRes.ok) continue;
        const data = await resolveRes.json();
        const resolvedList: Array<{
          query: ExtractedTrackInput;
          matched: ApiMatchedTrack | null;
          score?: number;
          confidence?: ImportRow['confidence'];
          sourceLabel?: string;
        }> = Array.isArray(data?.resolved) ? data.resolved : [];

        for (const item of resolvedList) {
          accumulated.push({
            query: item.query,
            matched: item.matched ? toMobileTrack(item.matched, item.query?.coverUrl || extracted.playlistCover) : null,
            score: typeof item.score === 'number' ? item.score : 0,
            confidence: item.confidence || 'none',
            sourceLabel: item.sourceLabel || 'Unmatched',
          });
        }
        setRows([...accumulated]);
      }

      if (accumulated.length === 0) {
        setErrorMsg('No matching playable tracks were found.');
      }
    } catch {
      setErrorMsg('Network error reaching NeoTunes Importer. Check your connection and try again.');
    } finally {
      setLoading(false);
      setProgressText('');
    }
  };

  const handleSavePlaylist = () => {
    if (matchedTracks.length === 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const created = createPlaylist(playlistTitle || 'Imported Mix', playlistSubtitle || 'Imported via NeoTunes');
    for (const track of matchedTracks) {
      addTrackToPlaylist(created.id, track);
    }
    showToast(`Saved ${matchedTracks.length} tracks to "${created.name}"`);
    router.push('/(tabs)/library');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0, 229, 255, 0.16)', 'rgba(250, 88, 106, 0.10)', 'transparent']}
        locations={[0, 0.4, 1]}
        style={styles.topAurora}
      />

      {/* Top Navigation */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.kicker}>ZERO API KEYS • EXACT MATCH</Text>
          <Text style={styles.title} numberOfLines={1}>Spotify &amp; Playlist Import</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Mode Switcher */}
        <View style={styles.modeSwitch}>
          {(['link', 'text'] as const).map((tab) => {
            const active = mode === tab;
            return (
              <TouchableOpacity
                key={tab}
                activeOpacity={0.85}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setMode(tab);
                  setErrorMsg(null);
                }}
                style={[
                  styles.modeTab,
                  active && { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.16)' },
                ]}
              >
                <Ionicons
                  name={tab === 'link' ? 'link-outline' : 'list-outline'}
                  size={15}
                  color={active ? COLORS.textPrimary : COLORS.textSecondary}
                />
                <Text style={[styles.modeText, active && { color: COLORS.textPrimary }]}>
                  {tab === 'link' ? 'Public Link' : 'Paste Tracklist'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Input Prism Card */}
        <View style={styles.inputCard}>
          {mode === 'link' ? (
            <>
              <Text style={styles.inputLabel}>Spotify, YouTube Music, or Deezer URL</Text>
              <TextInput
                value={urlInput}
                onChangeText={setUrlInput}
                placeholder="https://open.spotify.com/track/... or /playlist/..."
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.urlInput}
              />
              <Text style={styles.hint}>
                Supports public Spotify tracks, albums, playlists, shortlinks, YouTube Music &amp; Deezer playlists.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Tracklist (Title - Artist per line)</Text>
                <TouchableOpacity onPress={() => setTextInput(SAMPLE_TRACKLIST)}>
                  <Text style={[styles.sampleLink, { color: COLORS.auroraCyan }]}>Try sample</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                value={textInput}
                onChangeText={setTextInput}
                placeholder={SAMPLE_TRACKLIST}
                placeholderTextColor={COLORS.textMuted}
                multiline
                textAlignVertical="top"
                style={styles.textArea}
              />
            </>
          )}

          {errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#F87171" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <TouchableOpacity
            activeOpacity={0.86}
            disabled={loading}
            onPress={handleResolve}
            style={[styles.resolveBtn, { backgroundColor: accent.primary, opacity: loading ? 0.72 : 1 }]}
          >
            {loading ? (
              <>
                <ActivityIndicator size="small" color={accent.onPrimary} />
                <Text style={[styles.resolveBtnText, { color: accent.onPrimary }]}>
                  {progressText || 'Resolving...'}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="sparkles" size={16} color={accent.onPrimary} />
                <Text style={[styles.resolveBtnText, { color: accent.onPrimary }]}>
                  Resolve Playable Tracks
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Resolved Summary & Results */}
        {rows.length > 0 && (
          <View style={styles.resultsWrap}>
            <View style={styles.summaryCard}>
              {playlistCover ? (
                <Image source={{ uri: playlistCover }} style={styles.summaryCover} contentFit="cover" />
              ) : (
                <View style={[styles.summaryCover, styles.coverFallback]}>
                  <Ionicons name="musical-notes" size={24} color={accent.primary} />
                </View>
              )}
              <View style={styles.summaryCopy}>
                <Text style={styles.summaryTitle} numberOfLines={2}>{playlistTitle}</Text>
                <Text style={styles.summaryMeta} numberOfLines={1}>
                  {matchedTracks.length} / {rows.length} matched • {exactOrHighCount} exact/high
                </Text>
                <View style={styles.summaryActions}>
                  <TouchableOpacity
                    disabled={matchedTracks.length === 0}
                    onPress={() => {
                      if (matchedTracks[0]) {
                        playTrack(matchedTracks[0], matchedTracks);
                        router.push('/player');
                      }
                    }}
                    style={[styles.miniCta, { backgroundColor: accent.primary }]}
                  >
                    <Ionicons name="play" size={13} color={accent.onPrimary} />
                    <Text style={[styles.miniCtaText, { color: accent.onPrimary }]}>Play All</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={matchedTracks.length === 0}
                    onPress={handleSavePlaylist}
                    style={styles.miniCtaGlass}
                  >
                    <Ionicons name="bookmark-outline" size={13} color={COLORS.textPrimary} />
                    <Text style={styles.miniCtaGlassText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={styles.rowsList}>
              {rows.map((row, idx) => {
                const badge = badgeColors(row.confidence);
                const art = row.matched?.coverUrl || row.query.coverUrl || '';
                return (
                  <TouchableOpacity
                    key={`${row.query.title}_${idx}`}
                    activeOpacity={row.matched ? 0.8 : 1}
                    disabled={!row.matched}
                    onPress={() => {
                      if (row.matched) {
                        Haptics.selectionAsync().catch(() => {});
                        playTrack(row.matched, matchedTracks);
                      }
                    }}
                    style={styles.rowCard}
                  >
                    {art ? (
                      <Image source={{ uri: art }} style={styles.rowArt} contentFit="cover" />
                    ) : (
                      <View style={[styles.rowArt, styles.coverFallback]}>
                        <Ionicons name="musical-note" size={18} color={COLORS.textMuted} />
                      </View>
                    )}

                    <View style={styles.rowMeta}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {row.matched?.title || row.query.title}
                      </Text>
                      <Text style={styles.rowArtist} numberOfLines={1}>
                        {row.matched?.artist || row.query.artist}
                      </Text>
                    </View>

                    <View style={styles.rowRight}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: badge.bg, borderColor: badge.border },
                        ]}
                      >
                        <Text style={[styles.badgeText, { color: badge.text }]}>
                          {badge.label}{row.score > 0 ? ` ${row.score}%` : ''}
                        </Text>
                      </View>
                      {row.matched && (
                        <Ionicons name="play-circle" size={24} color={accent.primary} />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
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
  topAurora: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 240,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  kicker: {
    color: COLORS.auroraCyan,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 44,
    gap: 16,
  },
  modeSwitch: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  modeText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '800',
  },
  inputCard: {
    borderRadius: 24,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 16,
    gap: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  sampleLink: {
    fontSize: 12,
    fontWeight: '800',
  },
  urlInput: {
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    color: COLORS.textPrimary,
    fontSize: 13.5,
  },
  textArea: {
    minHeight: 116,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    color: COLORS.textPrimary,
    fontSize: 13,
    lineHeight: 20,
  },
  hint: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
  },
  errorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '600',
  },
  resolveBtn: {
    height: 48,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  resolveBtnText: {
    fontSize: 14,
    fontWeight: '900',
  },
  resultsWrap: {
    gap: 14,
  },
  summaryCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
  },
  summaryCover: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
  },
  coverFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  summaryTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  summaryMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  summaryActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  miniCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  miniCtaText: {
    fontSize: 12,
    fontWeight: '900',
  },
  miniCtaGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  miniCtaGlassText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  rowsList: {
    gap: 8,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowArt: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceElevated,
  },
  rowMeta: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  rowArtist: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
