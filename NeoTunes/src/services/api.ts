import type { LyricLine, LyricsResult, Track, YtmCategoryGroup, YtmShelf, YtmShelfItem } from '@/types/music';

const DEFAULT_API_BASE = 'https://neotunes.vercel.app';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');

const FALLBACK_ART =
  'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80';

function sanitizeImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return FALLBACK_ART;
  if (url.startsWith('//')) return `https:${url}`;
  return url;
}

export function extractVideoId(rawId?: string): string | null {
  if (!rawId) return null;
  const cleaned = rawId.replace(/^ytm?[-_]/i, '').trim();
  return /^[a-zA-Z0-9_-]{11}$/.test(cleaned) ? cleaned : null;
}

export function normalizeSearchTrack(item: any): Track {
  const artistName =
    typeof item?.artist === 'string'
      ? item.artist
      : item?.artist?.name ||
        (Array.isArray(item?.artists)
          ? item.artists.map((a: any) => a?.name || a).filter(Boolean).join(', ')
          : '') ||
        'Unknown Artist';

  const albumName =
    typeof item?.album === 'string'
      ? item.album
      : item?.album?.name || 'Single';

  const rawId = String(item?.id || item?.videoId || Math.random().toString(36).slice(2));
  const vid = extractVideoId(item?.sourceId || item?.youtubeId || rawId) || undefined;
  const coverUrl = sanitizeImageUrl(
    item?.coverUrl || item?.artworkUrl || item?.album?.coverUrl || item?.thumbnail
  );

  return {
    id: rawId,
    title: String(item?.title || item?.name || 'Untitled Track'),
    artist: artistName,
    album: albumName,
    durationSec: item?.durationMs
      ? Math.round(item.durationMs / 1000)
      : Number(item?.durationSec || item?.duration || 210),
    coverUrl,
    sourceId: vid,
    youtubeId: vid,
    previewUrl: item?.previewUrl || undefined,
    explicit: Boolean(item?.explicit),
    isLossless: Boolean(item?.isHQ ?? true),
  };
}

export function normalizeYtmItem(item: YtmShelfItem): Track {
  const artistName =
    item.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
    item.subtitle ||
    'NeoTunes Artist';
  const vid = extractVideoId(item.id) || undefined;
  return {
    id: item.id,
    title: item.title,
    artist: artistName,
    album: item.album?.name || 'Single',
    durationSec: item.durationSec || 210,
    coverUrl: sanitizeImageUrl(item.thumbnail),
    sourceId: vid,
    youtubeId: vid,
    explicit: item.explicit,
    isLossless: true,
  };
}

async function fetchJson<T>(path: string, timeoutMs = 12000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHomeShelves(): Promise<{
  shelves: YtmShelf[];
  featured: Track[];
  madeForYou: Track[];
  trending: Track[];
}> {
  const [ytmRes, trendingRes, mixRes] = await Promise.all([
    fetchJson<{ shelves?: YtmShelf[] }>('/api/ytmusic?action=home'),
    fetchJson<{ songs?: any[] }>('/api/search?q=' + encodeURIComponent('Arijit Singh Trending Hits 2026')),
    fetchJson<{ songs?: any[] }>('/api/search?q=' + encodeURIComponent('Pritam Karan Aujla Hits')),
  ]);

  const trending = (trendingRes?.songs || []).slice(0, 12).map(normalizeSearchTrack);
  const madeForYou = (mixRes?.songs || []).slice(0, 12).map(normalizeSearchTrack);
  const shelves = Array.isArray(ytmRes?.shelves) ? ytmRes.shelves : [];

  return {
    shelves,
    featured: trending.slice(0, 6),
    madeForYou,
    trending,
  };
}

export async function fetchExploreData(): Promise<{
  shelves: YtmShelf[];
  categories: YtmCategoryGroup[];
}> {
  const data = await fetchJson<{ shelves?: YtmShelf[]; categories?: YtmCategoryGroup[] }>(
    '/api/ytmusic?action=explore'
  );
  return {
    shelves: Array.isArray(data?.shelves) ? data.shelves : [],
    categories: Array.isArray(data?.categories) ? data.categories : [],
  };
}

export async function searchMusic(query: string): Promise<{
  songs: Track[];
  artists: Array<{ id: string; name: string; coverUrl: string; followers?: number }>;
  albums: Array<{ id: string; name: string; coverUrl: string; artist?: string }>;
  correctedQuery?: string | null;
}> {
  const trimmed = query.trim();
  if (!trimmed) return { songs: [], artists: [], albums: [] };

  const data = await fetchJson<any>(`/api/search?q=${encodeURIComponent(trimmed)}`);
  if (!data) return { songs: [], artists: [], albums: [] };

  const rawSongs = [
    ...(Array.isArray(data.songs) ? data.songs : []),
    ...(Array.isArray(data.videos) ? data.videos : []),
  ];
  const uniqueMap = new Map<string, Track>();
  for (const s of rawSongs) {
    const norm = normalizeSearchTrack(s);
    if (!uniqueMap.has(norm.id)) uniqueMap.set(norm.id, norm);
  }

  const artists = (Array.isArray(data.artists) ? data.artists : []).map((a: any) => ({
    id: String(a.id || a.name),
    name: String(a.name || 'Artist'),
    coverUrl: sanitizeImageUrl(a.coverUrl || a.avatarUrl || a.imageUrl),
    followers: typeof a.followers === 'number' ? a.followers : undefined,
  }));

  const albums = (Array.isArray(data.albums) ? data.albums : []).map((al: any) => ({
    id: String(al.id || al.name),
    name: String(al.name || al.title || 'Album'),
    coverUrl: sanitizeImageUrl(al.coverUrl),
    artist: typeof al.artist === 'string' ? al.artist : al.artist?.name || '',
  }));

  return {
    songs: Array.from(uniqueMap.values()),
    artists,
    albums,
    correctedQuery: data.didYouMean ? data.correctedQuery : null,
  };
}

export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const data = await fetchJson<{ queries?: Array<string | { text?: string; typed?: string; rest?: string }> }>(
    `/api/ytmusic?action=suggestions&q=${encodeURIComponent(trimmed)}`
  );
  if (!Array.isArray(data?.queries)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of data.queries) {
    const label =
      typeof q === 'string'
        ? q.trim()
        : q && typeof q === 'object'
          ? String(q.text || `${q.typed || ''}${q.rest || ''}`).trim()
          : '';
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      out.push(label);
    }
    if (out.length >= 6) break;
  }
  return out;
}

export async function fetchUpNextTracks(videoId: string): Promise<Track[]> {
  const vid = extractVideoId(videoId);
  if (!vid) return [];
  const data = await fetchJson<{ tracks?: any[] }>(`/api/ytmusic?action=upnext&id=${vid}`);
  if (!Array.isArray(data?.tracks)) return [];
  return data.tracks.map((t: any) =>
    normalizeSearchTrack({
      id: t.videoId || t.id,
      sourceId: t.videoId,
      title: t.title,
      artists: t.artists,
      album: t.album,
      durationSec: t.durationSec,
      thumbnail: t.thumbnail,
    })
  );
}

const streamUrlCache = new Map<string, { url: string; expiresAt: number }>();
const STREAM_CACHE_TTL_MS = 12 * 60_000;

async function probePlayableUrl(url: string, timeoutMs = 5500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function probeFirstPlayable(urls: string[]): Promise<string | null> {
  if (urls.length === 0) return null;
  if (urls.length === 1) {
    return (await probePlayableUrl(urls[0])) ? urls[0] : null;
  }
  return new Promise((resolve) => {
    let remaining = urls.length;
    let settled = false;
    urls.forEach((candidateUrl) => {
      probePlayableUrl(candidateUrl)
        .then((ok) => {
          if (ok && !settled) {
            settled = true;
            resolve(candidateUrl);
          }
        })
        .catch(() => {})
        .finally(() => {
          remaining -= 1;
          if (remaining === 0 && !settled) {
            settled = true;
            resolve(null);
          }
        });
    });
  });
}

function getCleanTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPrimaryArtist(rawArtist: string): string {
  return rawArtist
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|•|\|/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

export async function resolveTrackStreamUrl(track: Track): Promise<string | null> {
  const cached = streamUrlCache.get(track.id);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  let vid = extractVideoId(track.sourceId || track.youtubeId || track.id);

  if (!vid) {
    const query = new URLSearchParams({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
    }).toString();
    const resolved = await fetchJson<{ videoId?: string }>(`/api/youtube/search?${query}`);
    vid = extractVideoId(resolved?.videoId);
  }

  if (vid) {
    const cleanTitle = getCleanTitle(track.title) || track.title;
    const primaryArtist = getPrimaryArtist(track.artist);
    const candidates: Array<{ title: string; artist: string }> = [
      { title: track.title, artist: track.artist },
    ];
    if (primaryArtist && (primaryArtist !== track.artist || cleanTitle !== track.title)) {
      candidates.push({ title: cleanTitle, artist: primaryArtist });
    }
    if (cleanTitle && cleanTitle !== track.title) {
      candidates.push({ title: cleanTitle, artist: '' });
    }

    const candidateUrls = candidates.map((c) => {
      const params = new URLSearchParams({
        videoId: vid!,
        title: c.title,
        artist: c.artist,
      }).toString();
      return `${API_BASE_URL}/api/stream?${params}`;
    });

    const winner = await probeFirstPlayable(candidateUrls);
    if (winner) {
      streamUrlCache.set(track.id, { url: winner, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
      return winner;
    }
  }

  return track.previewUrl || null;
}

export function prefetchTrackStreamUrl(track?: Track | null): void {
  if (!track) return;
  const cached = streamUrlCache.get(track.id);
  if (cached && cached.expiresAt > Date.now()) return;
  resolveTrackStreamUrl(track).catch(() => {});
}

export async function fetchSongRadio(track: Track): Promise<Track[]> {
  if (track.youtubeId) {
    const upNext = await fetchUpNextTracks(track.youtubeId);
    if (upNext.length > 0) return upNext;
  }
  const res = await searchMusic(`${getCleanTitle(track.title)} ${getPrimaryArtist(track.artist)} radio mix`);
  return res.songs.filter((s) => s.id !== track.id).slice(0, 15);
}

export async function fetchTrackLyrics(track: Track): Promise<LyricsResult> {
  const vid = extractVideoId(track.sourceId || track.youtubeId || track.id) || '';
  const params = new URLSearchParams({
    title: track.title,
    artist: track.artist,
    durationMs: String(Math.max(0, (track.durationSec || 200) * 1000)),
    ...(vid ? { videoId: vid } : {}),
  }).toString();

  const data = await fetchJson<any>(`/api/lyrics?${params}`);
  if (!data) {
    return { providerLabel: null, isSynced: false, timingKind: 'plain', lines: [] };
  }

  const lines: LyricLine[] = [];
  if (Array.isArray(data.richLines) && data.richLines.length > 0) {
    for (const row of data.richLines) {
      if (row.isGap) continue;
      lines.push({
        timeSec: (row.timeMs || 0) / 1000,
        text: String(row.text || ''),
        words: Array.isArray(row.words)
          ? row.words.map((w: any) => {
              const sMs = w.startMs ?? w.startTimeMs ?? w.timeMs ?? row.timeMs ?? 0;
              const eMs = w.endMs ?? w.endTimeMs ?? sMs + 400;
              return {
                startSec: sMs / 1000,
                endSec: Math.max(sMs + 50, eMs) / 1000,
                text: String(w.text || ''),
              };
            })
          : undefined,
      });
    }
  } else if (Array.isArray(data.lyrics)) {
    for (const row of data.lyrics) {
      lines.push({
        timeSec: Number(row.time || 0),
        text: String(row.text || ''),
      });
    }
  }

  return {
    providerLabel: data.providerLabel || null,
    isSynced: Boolean(data.isSynced),
    timingKind: data.timingKind || (data.isSynced ? 'line' : 'plain'),
    lines,
  };
}
