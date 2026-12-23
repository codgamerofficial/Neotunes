import { Platform } from 'react-native';
import type {
  LyricLine,
  LyricsResult,
  SearchAlbumItem,
  SearchArtistItem,
  SearchMusicResponse,
  SearchPlaylistItem,
  SearchTopResult,
  Track,
  YtmCategoryGroup,
  YtmShelf,
  YtmShelfItem,
} from '@/types/music';

const DEFAULT_API_BASE = 'https://neotunes.vercel.app';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');

const FALLBACK_ART =
  'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80';

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

export function decodeHtmlEntities(text?: string | null): string {
  if (!text) return '';
  return String(text)
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function normalizeKey(str?: string | null): string {
  return decodeHtmlEntities(str || '')
    .toLowerCase()
    .replace(/[^\w\s\u0900-\u09FF\u0A00-\u0A7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return FALLBACK_ART;
  const trimmed = url.trim();
  if (!trimmed) return FALLBACK_ART;
  const https = trimmed.startsWith('//')
    ? `https:${trimmed}`
    : trimmed.startsWith('http://')
      ? trimmed.replace(/^http:\/\//i, 'https://')
      : trimmed;
  return https
    .replace(/-\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, '-500x500.$1')
    .replace(/_\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, '_500x500.$1');
}

export function extractVideoId(rawId?: string): string | null {
  if (!rawId) return null;
  const cleaned = rawId.replace(/^ytm?[-_]/i, '').trim();
  return /^[a-zA-Z0-9_-]{11}$/.test(cleaned) ? cleaned : null;
}

function getCleanTitle(rawTitle: string): string {
  return decodeHtmlEntities(rawTitle)
    .replace(/\([^)]*(official|video|audio|lyric|lyrics|status|full|hd|4k|visualizer|from\s+[^)]+)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPrimaryArtist(rawArtist: string): string {
  return decodeHtmlEntities(rawArtist)
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|•|\|/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalSongKey(title: string): string {
  return normalizeKey(getCleanTitle(title)) || normalizeKey(title);
}

function compactArtistKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\btopic\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function escapeVariantRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasBoundedMobileVariant(text: string, flag: string): boolean {
  const lower = String(text || '').toLowerCase();
  const checkOne = (term: string) =>
    new RegExp(`(?:^|[^a-z0-9])${escapeVariantRegex(term)}(?:[^a-z0-9]|$)`, 'i').test(lower);
  if (checkOne(flag)) return true;
  if (flag === 'lo-fi') return checkOne('lofi');
  if (flag === 'lofi') return checkOne('lo-fi');
  return false;
}

const MOBILE_ARTIST_SEP = /\s*(?:,|&|\/|\||•|\band\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b|\bx\b)\s*/i;
const MOBILE_GENERIC_ARTISTS = new Set(['youtube', 'various artists', 'unknown artist', 'artist']);

function splitMobileArtists(raw: string): string[] {
  return String(raw || '')
    .split(MOBILE_ARTIST_SEP)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !MOBILE_GENERIC_ARTISTS.has(s.toLowerCase()));
}

function hasStrictMobileArtistMatch(queryArtist: string, candArtists: string, allowInTitle = ''): boolean {
  const qList = splitMobileArtists(queryArtist);
  if (qList.length === 0) return false;

  const candArtistList = splitMobileArtists(candArtists);
  const candTitleParts = allowInTitle
    ? allowInTitle.split(/\s*(?:[-–—|•,/&]|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i).map((s) => s.trim()).filter(Boolean)
    : [];
  const exactCandCompacts = new Set(
    [...candArtistList, ...candTitleParts].map(compactArtistKey).filter(Boolean)
  );
  const candCompact = compactArtistKey(`${candArtists} ${allowInTitle}`);
  const candWords = new Set(normalizeKey(`${candArtists} ${allowInTitle}`).split(' ').filter(Boolean));

  for (const qArt of qList) {
    const qCompact = compactArtistKey(qArt);
    const qWords = normalizeKey(qArt).split(' ').filter((w) => w.length >= 2);
    if (!qCompact) continue;
    // Exact boundary-aware match handles short identical artist names (e.g. Sia, U2, BTS, NF, YG)
    if (exactCandCompacts.has(qCompact)) return true;
    if (qCompact.length >= 4 && candCompact.includes(qCompact)) return true;
    if (qWords.length >= 2 && qWords.every((w) => candWords.has(w))) return true;
  }
  return false;
}

function isCleanDirectAudioMatch(
  queryTitle: string,
  queryArtist: string,
  candSong: string,
  candArtists: string,
  options?: { expectedDurationSec?: number; candDurationSec?: number; maxDurationDiffSec?: number }
): boolean {
  const fullQueryTitle = String(queryTitle || '');
  const fullCandTitle = String(candSong || '');
  const qBase = fullQueryTitle.split(/\s*\|\s*/)[0]?.trim() || fullQueryTitle;
  const cBase = fullCandTitle.split(/\s*\|\s*/)[0]?.trim() || fullCandTitle;
  const normQ = canonicalSongKey(qBase);
  const normC = canonicalSongKey(cBase);
  if (!normQ || !normC) return false;

  // Retain full titles for variant checks so labels after "|" (e.g. "| Live") are never stripped
  const variantFlags = [
    'remix', 'remake', 'lofi', 'lo-fi', 'slowed', 'reverb', '8d', 'cover',
    'ai cover', 'karaoke', 'instrumental', 'acoustic', 'unplugged', 'sped up',
    'nightcore', 'flip', 'bootleg', 'mashup', 'rework', 'tribute', 'parody',
    'type beat', 'phonk', 'live', 'concert',
  ];
  const requireIfQueryHas = new Set([
    'remix', 'lofi', 'lo-fi', 'slowed', 'reverb', 'cover', 'karaoke',
    'instrumental', 'acoustic', 'unplugged', 'sped up', 'nightcore', 'phonk', 'live',
  ]);
  for (const flag of variantFlags) {
    const qHas = hasBoundedMobileVariant(fullQueryTitle, flag);
    const cHas = hasBoundedMobileVariant(fullCandTitle, flag);
    if (cHas && !qHas) return false;
    if (qHas && !cHas && requireIfQueryHas.has(flag)) return false;
  }

  const qTokens = normQ.split(' ').filter((w) => w.length >= 2);
  const cTokens = new Set(normC.split(' ').filter((w) => w.length >= 2));
  const matched = qTokens.filter((t) => cTokens.has(t)).length;
  const ratio = qTokens.length > 0 ? matched / qTokens.length : 0;

  if (ratio < 0.78 && normC !== normQ && !normC.includes(normQ) && !normQ.includes(normC)) return false;
  if (qTokens.length === 1 && cTokens.size > 2 && normC !== normQ) return false;

  // Always enforce strict full-name artist match (never match surname-only or skip on titleRatio === 1!)
  if (!hasStrictMobileArtistMatch(queryArtist, candArtists)) return false;

  const maxDiff = options?.maxDurationDiffSec ?? 12;
  if (
    options?.expectedDurationSec &&
    options.expectedDurationSec > 20 &&
    options.candDurationSec &&
    options.candDurationSec > 20
  ) {
    if (Math.abs(options.expectedDurationSec - options.candDurationSec) > maxDiff) return false;
  }
  return true;
}

export function normalizeSearchTrack(item: any): Track {
  const artistNameRaw =
    typeof item?.artist === 'string'
      ? item.artist
      : item?.artist?.name ||
        (Array.isArray(item?.artists)
          ? item.artists.map((a: any) => a?.name || a).filter(Boolean).join(', ')
          : '') ||
        item?.primary_artists ||
        item?.singers ||
        'Unknown Artist';

  const artistName =
    decodeHtmlEntities(artistNameRaw)
      .replace(/^[,\s•|]+|[,\s•|]+$/g, '')
      .replace(/,\s*,+/g, ',') || 'Unknown Artist';
  const albumNameRaw =
    typeof item?.album === 'string' ? item.album : item?.album?.name || 'Single';
  const albumName = decodeHtmlEntities(albumNameRaw) || 'Single';

  const rawId = String(item?.id || item?.videoId || Math.random().toString(36).slice(2));
  const vid = extractVideoId(item?.sourceId || item?.youtubeId || rawId) || undefined;
  const coverUrl = sanitizeImageUrl(
    item?.coverUrl || item?.artworkUrl || item?.album?.coverUrl || item?.thumbnail || item?.image
  );

  return {
    id: rawId,
    title: decodeHtmlEntities(String(item?.title || item?.name || item?.song || 'Untitled Track')),
    artist: artistName,
    album: albumName,
    durationSec: item?.durationMs
      ? Math.round(item.durationMs / 1000)
      : Number(item?.durationSec || item?.duration || 210),
    coverUrl,
    sourceId: vid,
    youtubeId: vid,
    previewUrl: item?.previewUrl || undefined,
    jioEncryptedUrl: item?.jioEncryptedUrl || item?.encrypted_media_url || undefined,
    explicit: Boolean(item?.explicit),
    isLossless: Boolean(item?.isHQ ?? true),
  };
}

export function normalizeYtmItem(item: YtmShelfItem): Track {
  const artistName =
    item.artists?.map((a) => decodeHtmlEntities(a.name)).filter(Boolean).join(', ') ||
    decodeHtmlEntities(item.subtitle) ||
    'NeoTunes Artist';
  const vid = extractVideoId(item.id) || undefined;
  return {
    id: item.id,
    title: decodeHtmlEntities(item.title),
    artist: artistName,
    album: decodeHtmlEntities(item.album?.name) || 'Single',
    durationSec: item.durationSec || 210,
    coverUrl: sanitizeImageUrl(item.thumbnail),
    sourceId: vid,
    youtubeId: vid,
    explicit: item.explicit,
    isLossless: true,
  };
}

async function fetchJson<T>(
  urlOrPath: string,
  timeoutMs = 7000,
  externalSignal?: AbortSignal
): Promise<T | null> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const fullUrl = urlOrPath.startsWith('http') ? urlOrPath : `${API_BASE_URL}${urlOrPath}`;
  try {
    const res = await fetch(fullUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

async function fetchSaavnDirect<T = any>(
  params: Record<string, string>,
  timeoutMs = 3200,
  signal?: AbortSignal
): Promise<T | null> {
  if (Platform.OS === 'web') return null;
  const qs = new URLSearchParams({
    _format: 'json',
    _marker: '0',
    cc: 'in',
    ...params,
  }).toString();
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://www.jiosaavn.com/api.php?${qs}`, {
      headers: { 'User-Agent': MOBILE_UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// ── Caching Stores ───────────────────────────────────────────────
const homeCache: { expiresAt: number; data: Awaited<ReturnType<typeof fetchHomeShelves>> | null } = {
  expiresAt: 0,
  data: null,
};
const exploreCache: { expiresAt: number; data: { shelves: YtmShelf[]; categories: YtmCategoryGroup[] } | null } = {
  expiresAt: 0,
  data: null,
};
const searchCache = new Map<string, { expiresAt: number; data: SearchMusicResponse }>();
const suggestionsCache = new Map<string, { expiresAt: number; data: string[] }>();
const entityCache = new Map<string, { expiresAt: number; data: any }>();
const lyricsCache = new Map<string, { expiresAt: number; data: LyricsResult }>();

export async function fetchHomeShelves(forceRefresh = false): Promise<{
  shelves: YtmShelf[];
  featured: Track[];
  madeForYou: Track[];
  trending: Track[];
}> {
  if (!forceRefresh && homeCache.data && homeCache.expiresAt > Date.now()) {
    return homeCache.data;
  }

  const [ytmRes, trendingRes, mixRes] = await Promise.all([
    fetchJson<{ shelves?: YtmShelf[] }>('/api/ytmusic?action=home', 6500),
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getResults', includeMetaTags: '1', n: '14', q: 'Trending Hindi Hits 2026' }, 3200),
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getResults', includeMetaTags: '1', n: '14', q: 'Arijit Singh Pritam Karan Aujla' }, 3200),
  ]);

  let trending: Track[] = (trendingRes?.results || []).slice(0, 12).map((item, idx) =>
    normalizeSearchTrack({ ...item, id: `jio_${item.id || idx}` })
  );
  let madeForYou: Track[] = (mixRes?.results || []).slice(0, 12).map((item, idx) =>
    normalizeSearchTrack({ ...item, id: `jio_${item.id || idx}` })
  );

  if (trending.length === 0 || madeForYou.length === 0) {
    const [srvT, srvM] = await Promise.all([
      trending.length === 0 ? fetchJson<{ songs?: any[] }>('/api/search?q=' + encodeURIComponent('Arijit Singh Trending Hits 2026'), 7000) : Promise.resolve(null),
      madeForYou.length === 0 ? fetchJson<{ songs?: any[] }>('/api/search?q=' + encodeURIComponent('Pritam Karan Aujla Hits'), 7000) : Promise.resolve(null),
    ]);
    if (trending.length === 0 && srvT?.songs) trending = srvT.songs.slice(0, 12).map(normalizeSearchTrack);
    if (madeForYou.length === 0 && srvM?.songs) madeForYou = srvM.songs.slice(0, 12).map(normalizeSearchTrack);
  }

  const shelves = Array.isArray(ytmRes?.shelves) ? ytmRes.shelves : [];
  const result = {
    shelves,
    featured: trending.slice(0, 6),
    madeForYou,
    trending,
  };

  if (shelves.length > 0 || trending.length > 0) {
    homeCache.data = result;
    homeCache.expiresAt = Date.now() + 5 * 60_000;
  }

  return result;
}

export async function fetchExploreData(forceRefresh = false): Promise<{
  shelves: YtmShelf[];
  categories: YtmCategoryGroup[];
}> {
  if (!forceRefresh && exploreCache.data && exploreCache.expiresAt > Date.now()) {
    return exploreCache.data;
  }

  const data = await fetchJson<{ shelves?: YtmShelf[]; categories?: YtmCategoryGroup[] }>(
    '/api/ytmusic?action=explore',
    7000
  );
  const res = {
    shelves: Array.isArray(data?.shelves) ? data.shelves : [],
    categories: Array.isArray(data?.categories) ? data.categories : [],
  };
  if (res.shelves.length > 0 || res.categories.length > 0) {
    exploreCache.data = res;
    exploreCache.expiresAt = Date.now() + 5 * 60_000;
  }
  return res;
}

// ── Search Ranking & Merging Helpers ─────────────────────────────
function scoreTextMatch(title: string, artist: string, query: string): number {
  const q = normalizeKey(query);
  const t = canonicalSongKey(title);
  const a = normalizeKey(artist);
  if (!q) return 0;
  if (t === q || a === q || `${t} ${a}` === q || `${a} ${t}` === q) return 100;
  if (t.startsWith(q) || a.startsWith(q)) return 90;
  const qTokens = q.split(' ').filter((w) => w.length >= 2);
  if (qTokens.length > 0) {
    const tHits = qTokens.filter((tok) => t.includes(tok)).length;
    const aHits = qTokens.filter((tok) => a.includes(tok)).length;
    const totalCovered = new Set([
      ...qTokens.filter((tok) => t.includes(tok)),
      ...qTokens.filter((tok) => a.includes(tok)),
    ]).size;
    if (totalCovered === qTokens.length && tHits > 0 && aHits > 0) return 96;
    if (tHits === qTokens.length) return 92;
    if (aHits === qTokens.length) return 82;
    if (totalCovered > 0) return Math.round((totalCovered / qTokens.length) * 75);
  }
  if (t.includes(q)) return 68;
  if (a.includes(q)) return 52;
  return 10;
}

function dedupeEntities<T extends { name: string; coverUrl?: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    const key = normalizeKey(item.name);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || (prev.coverUrl === FALLBACK_ART && item.coverUrl && item.coverUrl !== FALLBACK_ART)) {
      map.set(key, item);
    }
  }
  return Array.from(map.values());
}

function buildTopResult(
  query: string,
  artists: SearchArtistItem[],
  songs: Track[],
  albums: SearchAlbumItem[],
  playlists: SearchPlaylistItem[]
): SearchTopResult | null {
  const normQ = normalizeKey(query);
  const topArtist = artists[0];
  const topSong = songs[0];
  const topAlbum = albums[0];

  if (topArtist) {
    const normArt = normalizeKey(topArtist.name);
    if (normArt === normQ || normQ === `${normArt} songs`) {
      return { type: 'artist', data: topArtist };
    }
  }
  if (topAlbum && (normalizeKey(topAlbum.name) === normQ || normQ.includes('album'))) {
    return { type: 'album', data: topAlbum };
  }
  if (topSong && scoreTextMatch(topSong.title, topSong.artist, query) >= 85) {
    return { type: 'song', data: topSong };
  }
  if (topArtist && normalizeKey(topArtist.name).includes(normQ)) {
    return { type: 'artist', data: topArtist };
  }
  if (topSong) return { type: 'song', data: topSong };
  if (topArtist) return { type: 'artist', data: topArtist };
  if (topAlbum) return { type: 'album', data: topAlbum };
  if (playlists[0]) return { type: 'playlist', data: playlists[0] };
  return null;
}

async function searchDirectMobileCatalog(
  trimmed: string,
  signal?: AbortSignal
): Promise<SearchMusicResponse | null> {
  if (Platform.OS === 'web') return null;

  const [sRes, aRes, alRes, pRes, itSongsRes, itAlbRes] = await Promise.allSettled([
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getResults', includeMetaTags: '1', n: '16', q: trimmed }, 2800, signal),
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getArtistResults', n: '6', q: trimmed }, 2400, signal),
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getAlbumResults', n: '6', q: trimmed }, 2400, signal),
    fetchSaavnDirect<{ results?: any[] }>({ __call: 'search.getPlaylistResults', n: '6', q: trimmed }, 2400, signal),
    fetchJson<{ results?: any[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&country=IN&media=music&entity=song&limit=12`,
      2600,
      signal
    ),
    fetchJson<{ results?: any[] }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&country=IN&media=music&entity=album&limit=6`,
      2600,
      signal
    ),
  ]);

  const songMap = new Map<string, Track>();
  const addTrack = (t: Track) => {
    const key = `${canonicalSongKey(t.title)}::${normalizeKey(getPrimaryArtist(t.artist))}`;
    const prev = songMap.get(key);
    if (!prev) {
      songMap.set(key, t);
    } else {
      songMap.set(key, {
        ...prev,
        jioEncryptedUrl: prev.jioEncryptedUrl || t.jioEncryptedUrl,
        sourceId: prev.sourceId || t.sourceId,
        youtubeId: prev.youtubeId || t.youtubeId,
        previewUrl: prev.previewUrl || t.previewUrl,
        coverUrl: prev.coverUrl === FALLBACK_ART ? t.coverUrl : prev.coverUrl,
      });
    }
  };

  if (sRes.status === 'fulfilled' && Array.isArray(sRes.value?.results)) {
    for (const item of sRes.value.results) {
      addTrack(
        normalizeSearchTrack({
          ...item,
          id: `jio_${item.id}`,
        })
      );
    }
  }

  if (itSongsRes.status === 'fulfilled' && Array.isArray(itSongsRes.value?.results)) {
    for (const item of itSongsRes.value.results) {
      addTrack(
        normalizeSearchTrack({
          id: `itunes_${item.trackId}`,
          title: item.trackName,
          artist: item.artistName,
          album: item.collectionName,
          durationMs: item.trackTimeMillis,
          coverUrl: String(item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          previewUrl: item.previewUrl,
        })
      );
    }
  }

  const artistsRaw: SearchArtistItem[] = [];
  if (aRes.status === 'fulfilled' && Array.isArray(aRes.value?.results)) {
    for (const a of aRes.value.results) {
      if (!a?.id || !a?.name) continue;
      artistsRaw.push({
        id: `jio_${a.id}`,
        name: decodeHtmlEntities(String(a.name)),
        coverUrl: sanitizeImageUrl(a.image),
        followers: Number(a.ctr || 0) * 15 || undefined,
      });
    }
  }

  const albumsRaw: SearchAlbumItem[] = [];
  if (alRes.status === 'fulfilled' && Array.isArray(alRes.value?.results)) {
    for (const al of alRes.value.results) {
      const albId = String(al?.albumid || al?.id || '');
      if (!albId) continue;
      albumsRaw.push({
        id: albId.startsWith('jio_alb_') ? albId : `jio_alb_${albId}`,
        name: decodeHtmlEntities(String(al.title || al.text || 'Album')),
        coverUrl: sanitizeImageUrl(al.image),
        artist: decodeHtmlEntities(String(al.music || al.description || '')),
        releaseDate: String(al.year || ''),
      });
    }
  }
  if (itAlbRes.status === 'fulfilled' && Array.isArray(itAlbRes.value?.results)) {
    for (const al of itAlbRes.value.results) {
      if (!al?.collectionId) continue;
      albumsRaw.push({
        id: `itunes_alb_${al.collectionId}`,
        name: decodeHtmlEntities(String(al.collectionName || 'Album')),
        coverUrl: sanitizeImageUrl(String(al.artworkUrl100 || '').replace('100x100bb', '600x600bb')),
        artist: decodeHtmlEntities(String(al.artistName || '')),
        releaseDate: al.releaseDate ? String(al.releaseDate).slice(0, 4) : '',
      });
    }
  }

  const playlistsRaw: SearchPlaylistItem[] = [];
  if (pRes.status === 'fulfilled' && Array.isArray(pRes.value?.results)) {
    for (const pl of pRes.value.results) {
      const plId = String(pl?.listid || pl?.id || '');
      if (!plId) continue;
      playlistsRaw.push({
        id: plId.startsWith('jio_pl_') ? plId : `jio_pl_${plId}`,
        name: decodeHtmlEntities(String(pl.listname || pl.title || 'Playlist')),
        coverUrl: sanitizeImageUrl(pl.image),
        owner: decodeHtmlEntities(String(pl.username || 'JioSaavn')),
        trackCount: Number(pl.song_count || 0),
      });
    }
  }

  const songs = Array.from(songMap.values()).sort(
    (a, b) => scoreTextMatch(b.title, b.artist, trimmed) - scoreTextMatch(a.title, a.artist, trimmed)
  );
  const artists = dedupeEntities(artistsRaw).sort(
    (a, b) => scoreTextMatch(b.name, '', trimmed) - scoreTextMatch(a.name, '', trimmed)
  );
  const albums = dedupeEntities(albumsRaw).sort(
    (a, b) => scoreTextMatch(b.name, b.artist || '', trimmed) - scoreTextMatch(a.name, a.artist || '', trimmed)
  );
  const playlists = dedupeEntities(playlistsRaw);

  if (songs.length === 0 && artists.length === 0 && albums.length === 0 && playlists.length === 0) {
    return null;
  }

  return {
    topResult: buildTopResult(trimmed, artists, songs, albums, playlists),
    songs: songs.slice(0, 20),
    artists: artists.slice(0, 10),
    albums: albums.slice(0, 10),
    playlists: playlists.slice(0, 10),
  };
}

function mapServerSearchResponse(query: string, data: any): SearchMusicResponse {
  const rawSongs = [
    ...(Array.isArray(data.songs) ? data.songs : []),
    ...(Array.isArray(data.videos) ? data.videos : []),
  ];
  const uniqueMap = new Map<string, Track>();
  for (const s of rawSongs) {
    const norm = normalizeSearchTrack(s);
    const dedup = `${canonicalSongKey(norm.title)}::${normalizeKey(getPrimaryArtist(norm.artist))}`;
    if (!uniqueMap.has(dedup)) uniqueMap.set(dedup, norm);
  }

  const artists = dedupeEntities<SearchArtistItem>(
    (Array.isArray(data.artists) ? data.artists : []).map((a: any) => ({
      id: String(a.id || a.name),
      name: decodeHtmlEntities(String(a.name || 'Artist')),
      coverUrl: sanitizeImageUrl(a.coverUrl || a.avatarUrl || a.imageUrl),
      followers: typeof a.followers === 'number' ? a.followers : undefined,
    }))
  );

  const albums = dedupeEntities<SearchAlbumItem>(
    (Array.isArray(data.albums) ? data.albums : []).map((al: any) => ({
      id: String(al.id || al.name),
      name: decodeHtmlEntities(String(al.name || al.title || 'Album')),
      coverUrl: sanitizeImageUrl(al.coverUrl),
      artist: decodeHtmlEntities(typeof al.artist === 'string' ? al.artist : al.artist?.name || al.artistName || ''),
      releaseDate: al.releaseDate ? String(al.releaseDate) : undefined,
    }))
  );

  const playlists = dedupeEntities<SearchPlaylistItem>(
    (Array.isArray(data.playlists) ? data.playlists : []).map((p: any) => ({
      id: String(p.id || p.name),
      name: decodeHtmlEntities(String(p.name || p.title || 'Playlist')),
      coverUrl: sanitizeImageUrl(p.coverUrl || p.artworkUrl),
      owner: decodeHtmlEntities(String(p.owner || 'NeoTunes')),
      trackCount: Number(p.trackCount || p.totalTracks || 0),
    }))
  );

  const songs = Array.from(uniqueMap.values());
  return {
    topResult: buildTopResult(query, artists, songs, albums, playlists),
    songs,
    artists,
    albums,
    playlists,
    correctedQuery: data.didYouMean ? data.correctedQuery : null,
  };
}

function mergeSearchResponses(
  query: string,
  primary: SearchMusicResponse | null,
  secondary: SearchMusicResponse | null
): SearchMusicResponse {
  if (!primary && !secondary) {
    return { topResult: null, songs: [], artists: [], albums: [], playlists: [] };
  }
  if (!primary) return secondary!;
  if (!secondary) return primary;

  const songMap = new Map<string, Track>();
  for (const s of [...primary.songs, ...secondary.songs]) {
    const key = `${canonicalSongKey(s.title)}::${normalizeKey(getPrimaryArtist(s.artist))}`;
    const prev = songMap.get(key);
    if (!prev) {
      songMap.set(key, s);
    } else {
      songMap.set(key, {
        ...prev,
        sourceId: prev.sourceId || s.sourceId,
        youtubeId: prev.youtubeId || s.youtubeId,
        jioEncryptedUrl: prev.jioEncryptedUrl || s.jioEncryptedUrl,
        previewUrl: prev.previewUrl || s.previewUrl,
        coverUrl: prev.coverUrl === FALLBACK_ART ? s.coverUrl : prev.coverUrl,
      });
    }
  }

  const songs = Array.from(songMap.values()).sort(
    (a, b) => scoreTextMatch(b.title, b.artist, query) - scoreTextMatch(a.title, a.artist, query)
  );
  const artists = dedupeEntities([...primary.artists, ...secondary.artists]).sort(
    (a, b) => scoreTextMatch(b.name, '', query) - scoreTextMatch(a.name, '', query)
  );
  const albums = dedupeEntities([...primary.albums, ...secondary.albums]).sort(
    (a, b) => scoreTextMatch(b.name, b.artist || '', query) - scoreTextMatch(a.name, a.artist || '', query)
  );
  const playlists = dedupeEntities([...primary.playlists, ...secondary.playlists]);

  return {
    topResult: buildTopResult(query, artists, songs, albums, playlists),
    songs: songs.slice(0, 22),
    artists: artists.slice(0, 10),
    albums: albums.slice(0, 10),
    playlists: playlists.slice(0, 10),
    correctedQuery: secondary.correctedQuery || primary.correctedQuery,
  };
}

export async function searchMusic(
  query: string,
  options?: { signal?: AbortSignal; onPartial?: (partial: SearchMusicResponse) => void }
): Promise<SearchMusicResponse> {
  const trimmed = query.trim();
  if (!trimmed) return { topResult: null, songs: [], artists: [], albums: [], playlists: [] };

  const cacheKey = normalizeKey(trimmed);
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const directPromise = searchDirectMobileCatalog(trimmed, options?.signal);
  const serverPromise = fetchJson<any>(`/api/search?q=${encodeURIComponent(trimmed)}`, 7500, options?.signal).then(
    (data) => (data ? mapServerSearchResponse(trimmed, data) : null)
  );

  // Immediately deliver fast direct results (~250-450ms) so UI never hangs on slow server cold starts
  let partialRes: SearchMusicResponse | null = null;
  if (Platform.OS !== 'web') {
    partialRes = await directPromise;
    if (partialRes && !options?.signal?.aborted) {
      options?.onPartial?.(partialRes);
    }
  }

  const serverRes = await serverPromise;
  const merged = mergeSearchResponses(trimmed, partialRes, serverRes);

  if (
    !options?.signal?.aborted &&
    (merged.songs.length > 0 || merged.artists.length > 0 || merged.albums.length > 0 || merged.playlists.length > 0)
  ) {
    searchCache.set(cacheKey, { expiresAt: Date.now() + 4 * 60_000, data: merged });
    if (searchCache.size > 60) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }
  }

  return merged;
}

export async function fetchSearchSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = normalizeKey(trimmed);
  const cached = suggestionsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const [jioRes, ytmRes] = await Promise.allSettled([
    fetchSaavnDirect<any>({ __call: 'autocomplete.get', query: trimmed }, 1800, signal),
    fetchJson<{ queries?: Array<string | { text?: string; typed?: string; rest?: string }> }>(
      `/api/ytmusic?action=suggestions&q=${encodeURIComponent(trimmed)}`,
      2200,
      signal
    ),
  ]);

  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw?: string) => {
    const clean = decodeHtmlEntities(raw || '').trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  };

  if (jioRes.status === 'fulfilled' && jioRes.value) {
    const j = jioRes.value;
    (j.artists?.data || []).slice(0, 2).forEach((a: any) => push(a?.title || a?.name));
    (j.songs?.data || []).slice(0, 3).forEach((s: any) => push(s?.title));
    (j.albums?.data || []).slice(0, 2).forEach((al: any) => push(al?.title));
  }

  if (ytmRes.status === 'fulfilled' && Array.isArray(ytmRes.value?.queries)) {
    for (const q of ytmRes.value.queries) {
      const label =
        typeof q === 'string'
          ? q
          : q && typeof q === 'object'
            ? String(q.text || `${q.typed || ''}${q.rest || ''}`)
            : '';
      push(label);
      if (out.length >= 6) break;
    }
  }

  const sliced = out.slice(0, 6);
  if (sliced.length > 0 && !signal?.aborted) {
    suggestionsCache.set(cacheKey, { expiresAt: Date.now() + 3 * 60_000, data: sliced });
  }
  return sliced;
}

// ── Entity Detail Loaders (Artist, Album, Playlist) ──────────────
export async function fetchArtistDetails(
  idOrName: string,
  fallbackName?: string
): Promise<{
  artist: SearchArtistItem;
  topSongs: Track[];
  albums: SearchAlbumItem[];
} | null> {
  const cacheKey = `artist:${idOrName}:${fallbackName || ''}`;
  const cached = entityCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  let result: { artist: SearchArtistItem; topSongs: Track[]; albums: SearchAlbumItem[] } | null = null;

  // 1. Direct JioSaavn artist on native
  if (idOrName.startsWith('jio_') && Platform.OS !== 'web') {
    const cleanId = idOrName.replace(/^jio_/, '');
    const data = await fetchSaavnDirect<any>(
      { __call: 'artist.getArtistPageDetails', artistId: cleanId, n_song: '20', n_album: '12', page: '0' },
      3500
    );
    if (data?.name) {
      const rawTop = Array.isArray(data.topSongs?.songs) ? data.topSongs.songs : Array.isArray(data.topSongs) ? data.topSongs : [];
      const rawAlbs = Array.isArray(data.topAlbums?.albums) ? data.topAlbums.albums : Array.isArray(data.topAlbums) ? data.topAlbums : [];
      result = {
        artist: {
          id: `jio_${cleanId}`,
          name: decodeHtmlEntities(String(data.name)),
          coverUrl: sanitizeImageUrl(data.image),
          followers: Number(data.follower_count || 0) || undefined,
        },
        topSongs: rawTop.map((t: any, i: number) => normalizeSearchTrack({ ...t, id: `jio_${t.id || i}` })),
        albums: rawAlbs.map((al: any) => ({
          id: `jio_alb_${al.albumid || al.id}`,
          name: decodeHtmlEntities(String(al.title || al.name || 'Album')),
          coverUrl: sanitizeImageUrl(al.image),
          artist: decodeHtmlEntities(String(data.name)),
          releaseDate: String(al.year || ''),
        })),
      };
    }
  }

  // 2. YTM Artist (UC... / MPLAUC...)
  if (!result && (idOrName.startsWith('UC') || idOrName.startsWith('MPLAUC'))) {
    const cleanId = idOrName.startsWith('MPLAUC') ? idOrName.slice(4) : idOrName;
    const res = await fetchJson<{ artist?: any }>(`/api/ytmusic?action=artist&id=${encodeURIComponent(cleanId)}`, 6000);
    if (res?.artist) {
      const ytm = res.artist;
      const albumsFromShelves: SearchAlbumItem[] = [];
      for (const sh of ytm.shelves || []) {
        for (const it of sh.items || []) {
          if (it.kind === 'album') {
            albumsFromShelves.push({
              id: it.id,
              name: decodeHtmlEntities(it.title),
              coverUrl: sanitizeImageUrl(it.thumbnail),
              artist: decodeHtmlEntities(ytm.name),
            });
          }
        }
      }
      result = {
        artist: {
          id: ytm.id || cleanId,
          name: decodeHtmlEntities(ytm.name || fallbackName || 'Artist'),
          coverUrl: sanitizeImageUrl(ytm.heroImage),
        },
        topSongs: (ytm.topSongs || []).map((t: any) =>
          normalizeSearchTrack({
            id: `yt_${t.videoId}`,
            sourceId: t.videoId,
            title: t.title,
            artists: t.artists,
            album: t.album,
            durationSec: t.durationSec,
            thumbnail: t.thumbnail || ytm.heroImage,
          })
        ),
        albums: albumsFromShelves,
      };
    }
  }

  // 3. Server catalog_artist (handles jio_, itunes_, dz_)
  if (!result && (idOrName.startsWith('jio_') || idOrName.startsWith('itunes_') || idOrName.startsWith('dz_'))) {
    const data = await fetchJson<{ artist?: any; tracks?: any[]; albums?: any[] }>(
      `/api/ytmusic?action=catalog_artist&id=${encodeURIComponent(idOrName)}`,
      5000
    );
    if (data?.artist) {
      result = {
        artist: {
          id: idOrName,
          name: decodeHtmlEntities(data.artist.name),
          coverUrl: sanitizeImageUrl(data.artist.imageUrl || data.artist.avatarUrl),
          followers: data.artist.followers,
        },
        topSongs: (data.tracks || []).map(normalizeSearchTrack),
        albums: (data.albums || []).map((al: any) => ({
          id: String(al.id),
          name: decodeHtmlEntities(String(al.title || al.name || 'Album')),
          coverUrl: sanitizeImageUrl(al.thumbnail),
          artist: decodeHtmlEntities(data.artist.name),
        })),
      };
    }
  }

  // 4. Smart search fallback by artist name
  if (!result || result.topSongs.length === 0) {
    const term = decodeHtmlEntities(fallbackName || idOrName.replace(/^(jio_|dz_|itunes_)/, '').replace(/[-_]/g, ' '));
    const sr = await searchMusic(term);
    if (sr.songs.length > 0 || sr.artists.length > 0) {
      const matchedArt = sr.artists.find((a) => normalizeKey(a.name).includes(normalizeKey(term))) || sr.artists[0];
      result = {
        artist: result?.artist || matchedArt || {
          id: idOrName,
          name: term,
          coverUrl: sr.songs[0]?.coverUrl || FALLBACK_ART,
        },
        topSongs: sr.songs,
        albums: result?.albums?.length ? result.albums : sr.albums,
      };
    }
  }

  if (result) {
    entityCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, data: result });
  }
  return result;
}

export async function fetchAlbumDetails(
  idOrName: string,
  fallbackTitle?: string,
  fallbackArtist?: string
): Promise<{ album: SearchAlbumItem; tracks: Track[] } | null> {
  const cacheKey = `album:${idOrName}:${fallbackTitle || ''}`;
  const cached = entityCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  let result: { album: SearchAlbumItem; tracks: Track[] } | null = null;

  if ((idOrName.startsWith('jio_alb_') || idOrName.startsWith('jio_')) && Platform.OS !== 'web') {
    const cleanId = idOrName.replace(/^jio_alb_/, '').replace(/^jio_/, '');
    const data = await fetchSaavnDirect<any>({ __call: 'content.getAlbumDetails', albumid: cleanId }, 3500);
    if (data?.title || data?.name) {
      const title = decodeHtmlEntities(String(data.title || data.name));
      const cover = sanitizeImageUrl(data.image);
      result = {
        album: {
          id: `jio_alb_${cleanId}`,
          name: title,
          coverUrl: cover,
          artist: decodeHtmlEntities(String(data.primary_artists || data.music || fallbackArtist || 'Artist')),
          releaseDate: String(data.year || ''),
        },
        tracks: (Array.isArray(data.songs) ? data.songs : []).map((t: any, i: number) =>
          normalizeSearchTrack({ ...t, id: `jio_${t.id || i}`, album: title, coverUrl: sanitizeImageUrl(t.image || cover) })
        ),
      };
    }
  }

  if (!result && (idOrName.startsWith('MPREb_') || idOrName.startsWith('OLAK5uy_'))) {
    const data = await fetchJson<{ album?: any }>(`/api/ytmusic?action=album&id=${encodeURIComponent(idOrName)}`, 6000);
    if (data?.album) {
      const alb = data.album;
      const artistText = (alb.artists || []).map((a: any) => a.name).join(', ') || alb.subtitle || fallbackArtist || 'Artist';
      result = {
        album: {
          id: idOrName,
          name: decodeHtmlEntities(alb.title || fallbackTitle || 'Album'),
          coverUrl: sanitizeImageUrl(alb.thumbnail),
          artist: decodeHtmlEntities(artistText),
          releaseDate: alb.meta ? String(alb.meta) : '',
        },
        tracks: (alb.tracks || []).map((t: any) =>
          normalizeSearchTrack({
            id: `yt_${t.videoId}`,
            sourceId: t.videoId,
            title: t.title,
            artists: t.artists,
            album: alb.title,
            durationSec: t.durationSec,
            thumbnail: t.thumbnail || alb.thumbnail,
          })
        ),
      };
    }
  }

  if (!result && (idOrName.startsWith('jio_') || idOrName.startsWith('itunes_alb_') || idOrName.startsWith('dz_') || /^\d+$/.test(idOrName))) {
    const data = await fetchJson<{ album?: any; tracks?: any[] }>(
      `/api/ytmusic?action=catalog_album&id=${encodeURIComponent(idOrName)}`,
      5000
    );
    if (data?.album) {
      result = {
        album: {
          id: idOrName,
          name: decodeHtmlEntities(data.album.title || data.album.name),
          coverUrl: sanitizeImageUrl(data.album.artworkUrl || data.album.coverUrl),
          artist: decodeHtmlEntities(data.album.artistName || fallbackArtist || 'Artist'),
          releaseDate: String(data.album.releaseDate || ''),
        },
        tracks: (data.tracks || []).map(normalizeSearchTrack),
      };
    }
  }

  if (!result || result.tracks.length === 0) {
    const term = decodeHtmlEntities(`${fallbackTitle || idOrName.replace(/[-_]/g, ' ')} ${fallbackArtist || ''}`.trim());
    const sr = await searchMusic(term);
    if (sr.songs.length > 0) {
      result = {
        album: result?.album || {
          id: idOrName,
          name: fallbackTitle || term,
          coverUrl: sr.songs[0]!.coverUrl,
          artist: fallbackArtist || sr.songs[0]!.artist,
        },
        tracks: sr.songs,
      };
    }
  }

  if (result) {
    entityCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, data: result });
  }
  return result;
}

export async function fetchPlaylistDetails(
  idOrName: string,
  fallbackTitle?: string
): Promise<{ playlist: SearchPlaylistItem; tracks: Track[] } | null> {
  const cacheKey = `playlist:${idOrName}:${fallbackTitle || ''}`;
  const cached = entityCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  let result: { playlist: SearchPlaylistItem; tracks: Track[] } | null = null;

  if (idOrName.startsWith('jio_pl_') && Platform.OS !== 'web') {
    const cleanId = idOrName.replace(/^jio_pl_/, '');
    const data = await fetchSaavnDirect<any>({ __call: 'playlist.getDetails', listid: cleanId }, 3500);
    if (data?.listname || data?.title) {
      const cover = sanitizeImageUrl(data.image);
      const rawSongs = Array.isArray(data.songs) ? data.songs : [];
      result = {
        playlist: {
          id: `jio_pl_${cleanId}`,
          name: decodeHtmlEntities(String(data.listname || data.title)),
          coverUrl: cover,
          owner: decodeHtmlEntities(String(data.username || 'JioSaavn')),
          trackCount: rawSongs.length,
        },
        tracks: rawSongs.map((t: any, i: number) =>
          normalizeSearchTrack({ ...t, id: `jio_${t.id || i}`, coverUrl: sanitizeImageUrl(t.image || cover) })
        ),
      };
    }
  }

  if (!result && (idOrName.startsWith('VL') || idOrName.startsWith('PL') || idOrName.startsWith('RDCLAK') || idOrName.startsWith('OLAK'))) {
    const data = await fetchJson<{ playlist?: any }>(`/api/ytmusic?action=playlist&id=${encodeURIComponent(idOrName)}`, 6000);
    if (data?.playlist) {
      const pl = data.playlist;
      result = {
        playlist: {
          id: pl.id || idOrName,
          name: decodeHtmlEntities(pl.title || fallbackTitle || 'Playlist'),
          coverUrl: sanitizeImageUrl(pl.thumbnail),
          owner: 'YouTube Music',
          trackCount: pl.tracks?.length || 0,
        },
        tracks: (pl.tracks || []).map((t: any) =>
          normalizeSearchTrack({
            id: `yt_${t.videoId}`,
            sourceId: t.videoId,
            title: t.title,
            artists: t.artists,
            album: t.album || pl.title,
            durationSec: t.durationSec,
            thumbnail: t.thumbnail || pl.thumbnail,
          })
        ),
      };
    }
  }

  if (!result && (idOrName.startsWith('jio_pl_') || idOrName.startsWith('dz_pl_'))) {
    const data = await fetchJson<{ playlist?: any; tracks?: any[] }>(
      `/api/ytmusic?action=catalog_playlist&id=${encodeURIComponent(idOrName)}`,
      5000
    );
    if (data?.playlist) {
      result = {
        playlist: {
          id: idOrName,
          name: decodeHtmlEntities(data.playlist.name || data.playlist.title),
          coverUrl: sanitizeImageUrl(data.playlist.coverUrl || data.playlist.artworkUrl),
          owner: decodeHtmlEntities(data.playlist.owner || 'NeoTunes'),
          trackCount: data.tracks?.length || 0,
        },
        tracks: (data.tracks || []).map(normalizeSearchTrack),
      };
    }
  }

  if (!result || result.tracks.length === 0) {
    const term = decodeHtmlEntities(fallbackTitle || idOrName.replace(/[-_]/g, ' '));
    const sr = await searchMusic(term);
    if (sr.songs.length > 0) {
      result = {
        playlist: result?.playlist || {
          id: idOrName,
          name: fallbackTitle || term,
          coverUrl: sr.songs[0]!.coverUrl,
          owner: 'NeoTunes Mix',
          trackCount: sr.songs.length,
        },
        tracks: sr.songs,
      };
    }
  }

  if (result) {
    entityCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, data: result });
  }
  return result;
}

// ── Fast Multi-Tier Audio Stream Resolution ─────────────────────
export interface ResolvedAudioStream {
  url: string;
  headers?: Record<string, string>;
  source:
    | 'archive_flac'
    | 'jiosaavn'
    | 'audius'
    | 'soundcloud'
    | 'youtube_ios'
    | 'youtube_android'
    | 'proxy'
    | 'preview';
  qualityLabel: string;
  bitrateKbps: number;
  expiresAt: number;
}

const streamUrlCache = new Map<string, ResolvedAudioStream>();
const inFlightStreamResolutions = new Map<string, Promise<ResolvedAudioStream | null>>();
const failedUrlsByTrack = new Map<string, Set<string>>();
const STREAM_CACHE_TTL_MS = 18 * 60_000;

const YT_IOS_CLIENT_SPEC = {
  source: 'youtube_ios' as const,
  ua: 'com.google.ios.youtube/20.11.6 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)',
  clientNameHeader: '5',
  clientVersion: '20.11.6',
  client: {
    clientName: 'IOS',
    clientVersion: '20.11.6',
    deviceModel: 'iPhone16,2',
    osVersion: '18.3.1.22D72',
    hl: 'en',
    gl: 'IN',
  },
};

const YT_ANDROID_CLIENT_SPEC = {
  source: 'youtube_android' as const,
  ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 14; en_US; Pixel 8 Build/UQ1A.240205.004) gzip',
  clientNameHeader: '3',
  clientVersion: '20.10.38',
  client: {
    clientName: 'ANDROID',
    clientVersion: '20.10.38',
    androidSdkVersion: 34,
    hl: 'en',
    gl: 'IN',
  },
};

export function invalidateTrackStreamCache(trackId: string, failedUrl?: string): void {
  const prev = streamUrlCache.get(trackId);
  if (prev?.url) {
    const set = failedUrlsByTrack.get(trackId) ?? new Set<string>();
    set.add(prev.url);
    failedUrlsByTrack.set(trackId, set);
  }
  if (failedUrl) {
    const set = failedUrlsByTrack.get(trackId) ?? new Set<string>();
    set.add(failedUrl);
    failedUrlsByTrack.set(trackId, set);
  }
  streamUrlCache.delete(trackId);
}

export function clearTrackFailureHistory(trackId: string): void {
  failedUrlsByTrack.delete(trackId);
}

export function getResolvedStreamInfo(
  trackId: string
): { qualityLabel: string; source: string; bitrateKbps: number } | null {
  const hit = streamUrlCache.get(trackId);
  if (!hit || hit.expiresAt <= Date.now()) return null;
  return {
    qualityLabel: hit.qualityLabel,
    source: hit.source,
    bitrateKbps: hit.bitrateKbps,
  };
}

async function resolveSaavnCdnFromEncrypted(
  encryptedUrl: string,
  failedSet?: Set<string>
): Promise<ResolvedAudioStream | null> {
  if (!encryptedUrl || Platform.OS === 'web') return null;
  const authJson = await fetchSaavnDirect<{ auth_url?: string }>(
    {
      __call: 'song.generateAuthToken',
      url: encryptedUrl,
      bitrate: '320',
      api_version: '4',
      ctx: 'web6dot0',
    },
    2600
  );
  const rawAuthUrl = String(authJson?.auth_url || '');
  if (!rawAuthUrl) return null;

  const cleanAacUrl = rawAuthUrl.split('?')[0]!.replace('web.saavncdn.com', 'aac.saavncdn.com');
  const queryAacUrl = rawAuthUrl.replace('web.saavncdn.com', 'aac.saavncdn.com');
  const candidates = Array.from(new Set([cleanAacUrl, queryAacUrl, rawAuthUrl])).filter(
    (u) => !failedSet?.has(u)
  );

  for (const candidateUrl of candidates) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1600);
    try {
      const probe = await fetch(candidateUrl, {
        headers: { 'User-Agent': MOBILE_UA, Range: 'bytes=0-511' },
        signal: ctrl.signal,
      });
      if (probe.ok || probe.status === 206) {
        return {
          url: candidateUrl,
          headers: { 'User-Agent': MOBILE_UA },
          source: 'jiosaavn',
          qualityLabel: '320k AAC • Direct CDN',
          bitrateKbps: 320,
          expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
        };
      }
    } catch {
      // Try next CDN URL variant
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function resolveSaavnCdnDirectly(
  track: Track,
  failedSet?: Set<string>
): Promise<ResolvedAudioStream | null> {
  if (Platform.OS === 'web') return null;
  if (track.jioEncryptedUrl) {
    const fast = await resolveSaavnCdnFromEncrypted(track.jioEncryptedUrl, failedSet);
    if (fast) return fast;
  }

  const cleanTitle = getCleanTitle(track.title) || track.title;
  const primaryArtist = getPrimaryArtist(track.artist);
  const hasRealArtist = Boolean(
    primaryArtist &&
      !['youtube', 'various artists', 'unknown artist', 'artist'].includes(primaryArtist.toLowerCase())
  );
  if (!hasRealArtist) return null;
  const searchQ = `${cleanTitle} ${primaryArtist}`.trim();

  const data = await fetchSaavnDirect<{ results?: any[] }>(
    { __call: 'search.getResults', includeMetaTags: '1', n: '8', q: searchQ },
    3200
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  const match = results.find((item: any) => {
    const songTitle = String(item?.song || item?.title || '');
    const singers = String(item?.primary_artists || item?.singers || item?.more_info?.singers || '');
    const rawDur = Number(item?.duration || item?.more_info?.duration || 0);
    const candDurationSec = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : undefined;
    return (
      Boolean(item?.encrypted_media_url) &&
      isCleanDirectAudioMatch(track.title, track.artist, songTitle, singers, {
        expectedDurationSec: track.durationSec,
        candDurationSec,
        maxDurationDiffSec: 12,
      })
    );
  });

  if (match?.encrypted_media_url) {
    return resolveSaavnCdnFromEncrypted(match.encrypted_media_url, failedSet);
  }
  return null;
}

async function resolveDirectYouTubeInnertubeAudio(
  videoId: string,
  failedSet?: Set<string>
): Promise<ResolvedAudioStream | null> {
  if (Platform.OS === 'web' || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

  for (const spec of [YT_IOS_CLIENT_SPEC, YT_ANDROID_CLIENT_SPEC]) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3200);
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': spec.ua,
          'X-YouTube-Client-Name': spec.clientNameHeader,
          'X-YouTube-Client-Version': spec.clientVersion,
        },
        body: JSON.stringify({
          videoId,
          context: { client: spec.client },
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) continue;

      const payload = await res.json();
      if (payload?.playabilityStatus?.status !== 'OK') continue;

      const formats = [
        ...(Array.isArray(payload?.streamingData?.adaptiveFormats) ? payload.streamingData.adaptiveFormats : []),
        ...(Array.isArray(payload?.streamingData?.formats) ? payload.streamingData.formats : []),
      ].filter(
        (f: any) =>
          f?.url &&
          typeof f.mimeType === 'string' &&
          f.mimeType.startsWith('audio/') &&
          !failedSet?.has(f.url)
      );
      if (formats.length === 0) continue;

      formats.sort((a: any, b: any) => {
        const aMp4 = String(a.mimeType).includes('audio/mp4') ? 1 : 0;
        const bMp4 = String(b.mimeType).includes('audio/mp4') ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
        return (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0);
      });

      const chosen = formats[0];
      if (!chosen?.url) continue;

      // Critical: verify past Google's ~64KB BotGuard PO wall before handing URL to ExoPlayer
      const midCtrl = new AbortController();
      const midTimer = setTimeout(() => midCtrl.abort(), 2000);
      let midOk = false;
      try {
        const midProbe = await fetch(chosen.url, {
          headers: { 'User-Agent': spec.ua, Range: 'bytes=262144-327679' },
          signal: midCtrl.signal,
        });
        midOk = midProbe.status === 206 || midProbe.ok;
      } catch {
        midOk = false;
      } finally {
        clearTimeout(midTimer);
      }
      if (!midOk) continue;

      const kbps = Math.max(96, Math.round((Number(chosen.bitrate) || 131000) / 1000));
      const isMp4 = String(chosen.mimeType).includes('audio/mp4');
      return {
        url: chosen.url,
        headers: { 'User-Agent': spec.ua },
        source: spec.source,
        qualityLabel: `${kbps}k ${isMp4 ? 'M4A' : 'Opus'} • Direct HD`,
        bitrateKbps: kbps,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
      };
    } catch {
      // Try next YouTube Innertube client
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

const SC_VARIANT_FLAGS = [
  'slowed',
  'reverb',
  'lofi',
  'lo-fi',
  'remix',
  'remake',
  'cover',
  'ai cover',
  'karaoke',
  'instrumental',
  '8d',
  'acoustic',
  'unplugged',
  'sped up',
  'nightcore',
  'live',
  'concert',
  'flip',
  'bootleg',
  'mashup',
  'rework',
  'tribute',
  'parody',
  'type beat',
  'phonk',
];

let scMobileCidCache: { id: string; expiresAt: number } | null = null;

async function getMobileSoundCloudClientId(): Promise<string | null> {
  if (scMobileCidCache && scMobileCidCache.expiresAt > Date.now()) {
    return scMobileCidCache.id;
  }
  try {
    const html = await fetch('https://soundcloud.com/discover', {
      headers: { 'User-Agent': MOBILE_UA },
    }).then((r) => (r.ok ? r.text() : ''));
    if (!html) return null;
    const scripts = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map((m) => m[0]);
    for (const sUrl of scripts.slice(-5).reverse()) {
      const js = await fetch(sUrl, { headers: { 'User-Agent': MOBILE_UA } }).then((r) => (r.ok ? r.text() : ''));
      const m = js.match(/client_id\s*[:=]\s*"([a-zA-Z0-9]{20,40})"/);
      if (m?.[1]) {
        scMobileCidCache = { id: m[1], expiresAt: Date.now() + 6 * 60 * 60_000 };
        return m[1];
      }
    }
  } catch {
    // SoundCloud client extraction unavailable
  }
  return null;
}

async function resolveDirectSoundCloudAudio(
  track: Track,
  failedSet?: Set<string>
): Promise<ResolvedAudioStream | null> {
  if (Platform.OS === 'web') return null;
  const clientId = await getMobileSoundCloudClientId();
  if (!clientId) return null;

  const cleanTitle = getCleanTitle(track.title) || track.title;
  const primaryArt = getPrimaryArtist(track.artist);
  const query = `${cleanTitle} ${primaryArt && !primaryArt.toLowerCase().includes('youtube') ? primaryArt : ''}`.trim();

  const data = await fetchJson<{ collection?: any[] }>(
    `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(clientId)}&limit=8`,
    3200
  );
  const items = Array.isArray(data?.collection) ? data.collection : [];
  const normQ = normalizeKey(cleanTitle);

  const scored = items
    .filter((item) => item?.duration > 40_000 && item?.policy !== 'BLOCK' && item?.policy !== 'SNIPPET' && item?.policy !== 'SNIP')
    .map((item) => {
      const cTitle = String(item.title || '');
      const cUser = String(item.user?.username || item.user?.full_name || '');
      for (const flag of SC_VARIANT_FLAGS) {
        const qHas = hasBoundedMobileVariant(track.title, flag);
        const cHas = hasBoundedMobileVariant(cTitle, flag);
        if (cHas && !qHas) return { item, score: -1 };
        if (qHas && !cHas && ['slowed', 'lofi', 'lo-fi', 'remix', 'instrumental', 'acoustic', 'phonk', 'live'].includes(flag)) {
          return { item, score: -1 };
        }
      }
      const normC = normalizeKey(getCleanTitle(cTitle) || cTitle);
      const qTokens = normQ.split(' ').filter((w) => w.length >= 2);
      const cTokens = new Set(normC.split(' ').filter((w) => w.length >= 2));
      const matched = qTokens.filter((t) => cTokens.has(t)).length;
      const ratio = qTokens.length > 0 ? matched / qTokens.length : 0;
      if (ratio < 0.85 && !normC.includes(normQ)) return { item, score: -1 };

      if (!hasStrictMobileArtistMatch(track.artist, cUser, cTitle)) return { item, score: -1 };

      let score = normC === normQ ? 70 : Math.round(48 * ratio);
      score += 35;
      if (track.durationSec && track.durationSec > 20) {
        const diff = Math.abs(track.durationSec - Math.round(item.duration / 1000));
        if (diff > 18) return { item, score: -1 };
        if (diff <= 5) score += 25;
        else if (diff <= 12) score += 12;
      }
      if (item.policy === 'ALLOW') score += 10;
      return { item, score };
    })
    .filter((x) => x.score >= 85)
    .sort((a, b) => b.score - a.score);

  for (const { item } of scored.slice(0, 2)) {
    const transcodings: any[] = Array.isArray(item?.media?.transcodings) ? item.media.transcodings : [];
    const ordered = [
      ...transcodings.filter((t) => t?.format?.protocol === 'progressive'),
      ...transcodings.filter((t) => t?.format?.protocol === 'hls' && String(t?.format?.mime_type || '').includes('mp4')),
      ...transcodings.filter((t) => t?.format?.protocol === 'hls'),
    ];
    for (const tr of ordered) {
      if (!tr?.url) continue;
      const resolved = await fetchJson<{ url?: string }>(
        `${tr.url}${tr.url.includes('?') ? '&' : '?'}client_id=${encodeURIComponent(clientId)}`,
        2400
      );
      const streamUrl = String(resolved?.url || '');
      if (!streamUrl || failedSet?.has(streamUrl)) continue;
      const isHls = tr.format?.protocol === 'hls' || streamUrl.includes('.m3u8');
      const isAac = String(tr.format?.mime_type || '').includes('mp4');
      return {
        url: streamUrl,
        headers: { 'User-Agent': MOBILE_UA },
        source: 'soundcloud',
        qualityLabel: isHls ? (isAac ? '160k AAC • Direct HLS' : 'Audio HLS • SoundCloud') : 'MP3 HQ • SoundCloud',
        bitrateKbps: isHls && isAac ? 160 : 128,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
      };
    }
  }
  return null;
}

export async function resolveTrackStream(
  track: Track,
  options?: { forceProxyFallback?: boolean; failedUrl?: string }
): Promise<ResolvedAudioStream | null> {
  const forceRecovery = Boolean(options?.forceProxyFallback);
  if (options?.failedUrl) {
    invalidateTrackStreamCache(track.id, options.failedUrl);
  }
  const failedSet = failedUrlsByTrack.get(track.id);

  const cached = !forceRecovery ? streamUrlCache.get(track.id) : undefined;
  if (cached && cached.expiresAt > Date.now() && !failedSet?.has(cached.url)) {
    return cached;
  }

  const cacheKey = forceRecovery ? `${track.id}:recovery` : track.id;
  const pending = inFlightStreamResolutions.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<ResolvedAudioStream | null> => {
    const cleanTitle = getCleanTitle(track.title) || track.title;
    const primaryArtist = getPrimaryArtist(track.artist);
    let vid = extractVideoId(track.sourceId || track.youtubeId || track.id);

    // 1. Mobile Zero-Block Pipeline: race Direct JioSaavn (320k AAC) + Direct SoundCloud (160k AAC HLS) + Server /api/stream (Archive FLAC + Audius + Proxy)
    if (Platform.OS !== 'web') {
      const saavnPromise = resolveSaavnCdnDirectly(track, failedSet).catch(() => null);
      const scPromise = resolveDirectSoundCloudAudio(track, failedSet).catch(() => null);
      const vidPromise = vid
        ? Promise.resolve(vid)
        : fetchJson<{ videoId?: string }>(
            `/api/youtube/search?${new URLSearchParams({
              trackId: track.id,
              title: track.title,
              artist: track.artist,
            }).toString()}`,
            3800
          )
            .then((r) => extractVideoId(r?.videoId))
            .catch(() => null);

      const directSaavn = await saavnPromise;
      if (directSaavn && !failedSet?.has(directSaavn.url)) {
        streamUrlCache.set(track.id, directSaavn);
        return directSaavn;
      }

      const directSc = await scPromise;
      if (directSc && !failedSet?.has(directSc.url)) {
        streamUrlCache.set(track.id, directSc);
        return directSc;
      }

      vid = await vidPromise;
    } else if (!vid && cleanTitle) {
      const resolved = await fetchJson<{ videoId?: string }>(
        `/api/youtube/search?${new URLSearchParams({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
        }).toString()}`,
        3800
      ).catch(() => null);
      vid = extractVideoId(resolved?.videoId);
    }

    // 2. Unified NeoTunes Stream JSON (Lossless Archive FLAC, Audius 320k, JioSaavn, SoundCloud, or Verified YouTube)
    if (vid || cleanTitle) {
      const params = new URLSearchParams({
        ...(vid ? { videoId: vid } : {}),
        title: cleanTitle,
        artist: primaryArtist,
        ...(track.durationSec ? { durationSec: String(Math.round(track.durationSec)) } : {}),
      }).toString();

      const jsonHit = await fetchJson<{
        url?: string;
        directSafe?: boolean;
        mimeType?: string;
        isHls?: boolean;
        isLossless?: boolean;
        qualityLabel?: string;
        bitrateKbps?: number;
      }>(`/api/stream?${params}&mode=json`, 4500);

      if (jsonHit?.url && jsonHit.directSafe && !failedSet?.has(jsonHit.url)) {
        const resolvedDirect: ResolvedAudioStream = {
          url: jsonHit.url,
          headers: { 'User-Agent': MOBILE_UA },
          source: jsonHit.isLossless ? 'archive_flac' : jsonHit.isHls ? 'soundcloud' : 'jiosaavn',
          qualityLabel:
            jsonHit.qualityLabel ||
            (jsonHit.isLossless ? '24-Bit FLAC • Lossless' : jsonHit.isHls ? '160k AAC • Direct HLS' : '320k AAC • Studio CDN'),
          bitrateKbps: jsonHit.bitrateKbps || (jsonHit.isLossless ? 1100 : jsonHit.isHls ? 160 : 320),
          expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
        };
        streamUrlCache.set(track.id, resolvedDirect);
        return resolvedDirect;
      }

      if (jsonHit?.url && vid && !failedSet?.has(`${API_BASE_URL}/api/stream?${params}`)) {
        const proxyUrl = `${API_BASE_URL}/api/stream?${params}`;
        const proxyRes: ResolvedAudioStream = {
          url: proxyUrl,
          source: 'proxy',
          qualityLabel: jsonHit.qualityLabel || (jsonHit.mimeType?.includes('mp4') ? '160k AAC • Cloud Proxy' : 'Opus • Cloud Proxy'),
          bitrateKbps: jsonHit.bitrateKbps || 160,
          expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
        };
        streamUrlCache.set(track.id, proxyRes);
        return proxyRes;
      }
    }

    // 3. Verified YouTube Innertube direct check (only passes if 262KB+ mid-stream range returns 206!)
    if (Platform.OS !== 'web' && vid) {
      const verifiedYt = await resolveDirectYouTubeInnertubeAudio(vid, failedSet);
      if (verifiedYt && !failedSet?.has(verifiedYt.url)) {
        streamUrlCache.set(track.id, verifiedYt);
        return verifiedYt;
      }
    }

    // 4. Final safety net: preview clip
    if (track.previewUrl && !failedSet?.has(track.previewUrl)) {
      const previewRes: ResolvedAudioStream = {
        url: track.previewUrl,
        source: 'preview',
        qualityLabel: '128k Preview',
        bitrateKbps: 128,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
      };
      streamUrlCache.set(track.id, previewRes);
      return previewRes;
    }

    return null;
  })();

  inFlightStreamResolutions.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightStreamResolutions.delete(cacheKey);
  }
}

export async function resolveTrackStreamUrl(
  track: Track,
  options?: { forceProxyFallback?: boolean }
): Promise<string | null> {
  const res = await resolveTrackStream(track, options);
  return res?.url ?? null;
}

export function prefetchTrackStreamUrl(track?: Track | null): void {
  if (!track) return;
  const cached = streamUrlCache.get(track.id);
  if (cached && cached.expiresAt > Date.now()) return;
  resolveTrackStream(track).catch(() => {});
}

export async function fetchUpNextTracks(videoId: string): Promise<Track[]> {
  const vid = extractVideoId(videoId);
  if (!vid) return [];
  const data = await fetchJson<{ tracks?: any[] }>(`/api/ytmusic?action=upnext&id=${vid}`, 5000);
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

export async function fetchSongRadio(track: Track): Promise<Track[]> {
  if (track.youtubeId) {
    const upNext = await fetchUpNextTracks(track.youtubeId);
    if (upNext.length > 0) return upNext;
  }
  const res = await searchMusic(`${getCleanTitle(track.title)} ${getPrimaryArtist(track.artist)}`);
  return res.songs.filter((s) => canonicalSongKey(s.title) !== canonicalSongKey(track.title)).slice(0, 15);
}

function parseEnhancedWordTags(text: string, lineTimeSec: number): { cleanText: string; words?: LyricLine['words'] } {
  // Matches enhanced LRC inline word stamps like <00:12.34>Word
  const hasWordTags = /<\d{1,2}:\d{2}(?:\.\d{1,3})?>/.test(text);
  if (!hasWordTags) {
    return { cleanText: decodeHtmlEntities(text).trim() };
  }
  const tagRe = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>([^<]*)/g;
  const words: NonNullable<LyricLine['words']> = [];
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(text)) !== null) {
    const min = Number(match[1] || 0);
    const sec = Number(match[2] || 0);
    const fracRaw = match[3] || '0';
    const ms =
      fracRaw.length === 1 ? Number(fracRaw) * 100 : fracRaw.length === 2 ? Number(fracRaw) * 10 : Number(fracRaw);
    const startSec = min * 60 + sec + ms / 1000;
    const rawChunk = decodeHtmlEntities(match[4] || '').trim();
    if (!rawChunk) continue;
    if (words.length > 0) {
      words[words.length - 1]!.endSec = Math.max(words[words.length - 1]!.startSec + 0.08, startSec);
    }
    words.push({ startSec, endSec: startSec + 0.45, text: rawChunk });
  }
  if (words.length === 0) {
    return { cleanText: decodeHtmlEntities(text.replace(/<[^>]+>/g, '')).trim() };
  }
  if (words[0]!.startSec < lineTimeSec) {
    words[0]!.startSec = lineTimeSec;
  }
  return {
    cleanText: words.map((w) => w.text).join(' ').trim(),
    words,
  };
}

function parseClientLrc(lrcText: string): LyricLine[] {
  const out: LyricLine[] = [];
  const offsetMatch = String(lrcText || '').match(/\[offset:\s*([+-]?\d+)\s*\]/i);
  const globalOffsetSec = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;
  const stampRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const raw of String(lrcText || '').split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const stamps: number[] = [];
    let lastEnd = 0;
    let m: RegExpExecArray | null;
    stampRe.lastIndex = 0;
    while ((m = stampRe.exec(trimmed)) !== null) {
      if (m.index !== lastEnd) break;
      const min = Number(m[1] || 0);
      const sec = Number(m[2] || 0);
      const fracRaw = m[3] || '0';
      const ms =
        fracRaw.length === 1 ? Number(fracRaw) * 100 : fracRaw.length === 2 ? Number(fracRaw) * 10 : Number(fracRaw);
      stamps.push(Math.max(0, min * 60 + sec + ms / 1000 - globalOffsetSec));
      lastEnd = m.index + m[0].length;
    }
    if (stamps.length === 0) continue;
    const body = trimmed.slice(lastEnd).trim();
    if (!body) continue;

    const baseParsed = parseEnhancedWordTags(body, stamps[0]!);
    if (!baseParsed.cleanText) continue;
    const baseWordStart = baseParsed.words?.[0]?.startSec ?? stamps[0]!;
    for (const timeSec of stamps) {
      const shift = timeSec - baseWordStart;
      const shiftedWords = baseParsed.words?.map((w) => ({
        text: w.text,
        startSec: Math.max(0, w.startSec + shift),
        endSec: Math.max(0.06, w.endSec + shift),
      }));
      out.push({
        timeSec,
        text: baseParsed.cleanText,
        ...(shiftedWords && shiftedWords.length > 0 ? { words: shiftedWords } : {}),
      });
    }
  }
  return out.sort((a, b) => a.timeSec - b.timeSec);
}

const LYRIC_VARIANT_TERMS = ['slowed', 'reverb', 'sped up', 'nightcore', '8d', 'live', 'acoustic', 'unplugged', 'remix', 'instrumental', 'karaoke', 'lofi', 'lo fi', 'cover'];

function scoreLrcCandidate(item: any, rawQueryTitle: string, cleanTitleStr: string, cleanArtistStr: string, durSec: number): number | null {
  if (!item || item.instrumental || (!item.syncedLyrics && !item.plainLyrics)) return null;
  const candTitleRaw = String(item.trackName || item.name || '');
  const candArtRaw = String(item.artistName || '');
  const normCandTitle = normalizeKey(candTitleRaw);
  const normQueryFull = normalizeKey(rawQueryTitle);
  const normCleanTitle = normalizeKey(cleanTitleStr);
  const normArt = normalizeKey(cleanArtistStr);
  const normCandArt = normalizeKey(candArtRaw);

  if (!normCandTitle) return null;

  // Reject mismatched version variants (e.g. Live/Remix/Slowed lyrics for studio track)
  for (const term of LYRIC_VARIANT_TERMS) {
    const qHas = new RegExp(`\\b${escapeVariantRegex(term)}\\b`, 'i').test(normQueryFull);
    const cHas = new RegExp(`\\b${escapeVariantRegex(term)}\\b`, 'i').test(normCandTitle);
    if (qHas !== cHas) return null;
  }

  let score = 0;
  if (normCandTitle === normCleanTitle || normCandTitle === normQueryFull) score += 60;
  else if (normCandTitle.includes(normCleanTitle) || normCleanTitle.includes(normCandTitle)) score += 36;
  else return null;

  if (normArt && normCandArt) {
    const qPrimary = compactArtistKey(normArt);
    const cCompact = compactArtistKey(normCandArt);
    if (normCandArt === normArt || (qPrimary.length >= 2 && cCompact === qPrimary)) score += 45;
    else if (normCandArt.includes(normArt) || normArt.includes(normCandArt)) score += 30;
    else {
      const qTokens = normArt.split(' ').filter((w) => w.length >= 2);
      const overlap = qTokens.filter((w) => normCandArt.includes(w)).length;
      if (overlap === 0) return null;
      score += overlap * 12;
    }
  }

  const candDur = Number(item.duration || 0);
  if (durSec > 0 && candDur > 0) {
    const diff = Math.abs(candDur - durSec);
    if (diff > 18) return null;
    if (diff <= 2) score += 50;
    else if (diff <= 5) score += 35;
    else if (diff <= 10) score += 18;
    else score -= 8;
  }

  if (item.syncedLyrics) score += 40;
  return score;
}

async function fetchDirectMobileLyricsFallback(
  rawQueryTitle: string,
  cleanTitleStr: string,
  cleanArtistStr: string,
  durSec: number
): Promise<LyricsResult | null> {
  if (Platform.OS === 'web') return null;

  // Try direct LRCLIB get & search on mobile in parallel with LyricsPlus
  const [lrcExact, lrcSearch, lrcPlus] = await Promise.allSettled([
    fetchJson<any>(
      `https://lrclib.net/api/get?${new URLSearchParams({
        track_name: cleanTitleStr,
        artist_name: cleanArtistStr,
        ...(durSec > 0 ? { duration: String(durSec) } : {}),
      }).toString()}`,
      4200
    ),
    fetchJson<any[]>(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitleStr} ${cleanArtistStr}`.trim())}`,
      4200
    ),
    fetchJson<any>(
      `https://lyricsplus.binimum.org/v2/lyrics/get?${new URLSearchParams({
        title: cleanTitleStr,
        artist: cleanArtistStr,
        ...(durSec > 0 ? { duration: String(durSec) } : {}),
      }).toString()}`,
      4200
    ),
  ]);

  if (lrcPlus.status === 'fulfilled' && Array.isArray(lrcPlus.value?.lyrics) && lrcPlus.value.lyrics.length > 0) {
    const lines: LyricLine[] = lrcPlus.value.lyrics
      .map((item: any) => {
        const sMs = Number(item.time ?? item.startTimeMs ?? 0);
        const text = decodeHtmlEntities(String(item.text || '')).trim();
        const words = Array.isArray(item.syllabus)
          ? item.syllabus
              .map((w: any) => ({
                startSec: Number(w.time ?? sMs) / 1000,
                endSec: Math.max(Number(w.time ?? sMs) + 50, Number(w.time ?? sMs) + Number(w.duration ?? 350)) / 1000,
                text: String(w.text || ''),
              }))
              .filter((w: { text: string }) => w.text.trim().length > 0)
          : undefined;
        return { timeSec: sMs / 1000, text, ...(words?.length ? { words } : {}) };
      })
      .filter((l: LyricLine) => Boolean(l.text))
      .sort((a: LyricLine, b: LyricLine) => a.timeSec - b.timeSec);

    const hasTimestamps = lines.some((l) => l.timeSec > 0.5);
    if (lines.length > 0 && hasTimestamps) {
      return {
        providerLabel: 'LyricsPlus',
        isSynced: true,
        timingKind: lines.some((l) => l.words && l.words.length > 0) ? 'syllable' : 'line',
        lines,
      };
    }
  }

  const exactHit = lrcExact.status === 'fulfilled' ? lrcExact.value : null;
  const exactDurOk =
    exactHit &&
    !exactHit.instrumental &&
    !(durSec > 0 && Number(exactHit.duration || 0) > 0 && Math.abs(Number(exactHit.duration) - durSec) > 14);
  if (exactDurOk && exactHit?.syncedLyrics) {
    const lines = parseClientLrc(exactHit.syncedLyrics);
    if (lines.length > 0) {
      const hasWords = lines.some((l) => l.words && l.words.length > 0);
      return { providerLabel: 'LRCLIB', isSynced: true, timingKind: hasWords ? 'syllable' : 'line', lines };
    }
  }

  const list = lrcSearch.status === 'fulfilled' && Array.isArray(lrcSearch.value) ? lrcSearch.value : [];
  let bestMatch: { item: any; score: number } | null = null;
  for (const item of list) {
    const sc = scoreLrcCandidate(item, rawQueryTitle, cleanTitleStr, cleanArtistStr, durSec);
    if (sc !== null && (!bestMatch || sc > bestMatch.score)) {
      bestMatch = { item, score: sc };
    }
  }

  if (bestMatch?.item?.syncedLyrics) {
    const lines = parseClientLrc(bestMatch.item.syncedLyrics);
    if (lines.length > 0) {
      const hasWords = lines.some((l) => l.words && l.words.length > 0);
      return { providerLabel: 'LRCLIB', isSynced: true, timingKind: hasWords ? 'syllable' : 'line', lines };
    }
  }
  if (exactDurOk && exactHit?.plainLyrics) {
    const lines = String(exactHit.plainLyrics)
      .split(/\r?\n/)
      .map((t, i) => ({ timeSec: i * 3.5, text: t.trim() }))
      .filter((l) => l.text);
    if (lines.length > 0) return { providerLabel: 'LRCLIB (Unsynced)', isSynced: false, timingKind: 'plain', lines };
  }
  if (bestMatch?.item?.plainLyrics) {
    const lines = String(bestMatch.item.plainLyrics)
      .split(/\r?\n/)
      .map((t, i) => ({ timeSec: i * 3.5, text: t.trim() }))
      .filter((l) => l.text);
    if (lines.length > 0) return { providerLabel: 'LRCLIB (Unsynced)', isSynced: false, timingKind: 'plain', lines };
  }

  return null;
}

export async function fetchTrackLyrics(track: Track, forceRefresh = false): Promise<LyricsResult> {
  const cleanArt = track.artist.replace(/^[,\s•|]+|[,\s•|]+$/g, '').trim();
  const durSec = Math.round(track.durationSec || 0);
  const durBucket = durSec > 0 ? Math.round(durSec / 10) : 0;
  const key = `${normalizeKey(track.title)}::${normalizeKey(getPrimaryArtist(cleanArt))}::${durBucket}`;
  const cached = !forceRefresh ? lyricsCache.get(key) : undefined;
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const vid = extractVideoId(track.sourceId || track.youtubeId || track.id) || '';
  const params = new URLSearchParams({
    title: track.title,
    artist: cleanArt,
    ...(durSec > 0 ? { durationMs: String(durSec * 1000) } : {}),
    ...(track.album && track.album !== 'Single' ? { album: track.album } : {}),
    ...(vid ? { videoId: vid } : {}),
  }).toString();

  const data = await fetchJson<any>(`/api/lyrics?${params}`, 9500);
  const lines: LyricLine[] = [];
  if (data && Array.isArray(data.richLines) && data.richLines.length > 0) {
    for (const row of data.richLines) {
      if (row.isGap) continue;
      lines.push({
        timeSec: (row.timeMs || 0) / 1000,
        text: decodeHtmlEntities(String(row.text || '')),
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
  } else if (data && Array.isArray(data.lyrics)) {
    for (const row of data.lyrics) {
      lines.push({
        timeSec: Number(row.time || 0),
        text: decodeHtmlEntities(String(row.text || '')),
      });
    }
  }

  let serverResult: LyricsResult | null = null;
  if (lines.length > 0) {
    serverResult = {
      providerLabel: data.providerLabel || null,
      isSynced: Boolean(data.isSynced),
      timingKind: data.timingKind || (data.isSynced ? 'line' : 'plain'),
      lines: lines.sort((a, b) => a.timeSec - b.timeSec),
    };
    if (serverResult.isSynced) {
      lyricsCache.set(key, { expiresAt: Date.now() + 20 * 60_000, data: serverResult });
      return serverResult;
    }
  }

  // Direct mobile fallback when Vercel fails, times out, or only returned unsynced lyrics
  const cleanedTitle = getCleanTitle(track.title)
    .replace(/\b(slowed|lo-?fi|reverb|8d|sped\s+up)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || track.title;
  const primaryArt = getPrimaryArtist(cleanArt);
  const directRes = await fetchDirectMobileLyricsFallback(track.title, cleanedTitle, primaryArt, durSec);
  if (directRes && directRes.lines.length > 0 && (directRes.isSynced || !serverResult)) {
    lyricsCache.set(key, { expiresAt: Date.now() + 20 * 60_000, data: directRes });
    return directRes;
  }

  if (serverResult) {
    lyricsCache.set(key, { expiresAt: Date.now() + 10 * 60_000, data: serverResult });
    return serverResult;
  }

  return { providerLabel: null, isSynced: false, timingKind: 'plain', lines: [] };
}
