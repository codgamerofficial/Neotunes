import { decodeHTMLEntities, normalizeString } from '@/lib/searchEngine/normalizer';

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

export interface JioSaavnStreamResult {
  url: string;
  mimeType: string;
  contentLength: number | null;
  userAgent: string;
  expiresAt: number;
}

export function upgradeSaavnImage(rawUrl?: string | null, size: '150x150' | '500x500' = '500x500'): string {
  const raw = String(rawUrl || '').trim();
  if (!raw) return '';
  const httpsUrl = raw.startsWith('http://') ? raw.replace(/^http:\/\//i, 'https://') : raw;
  return httpsUrl
    .replace(/-\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, `-${size}.$1`)
    .replace(/_\d{2,3}x\d{2,3}\.(jpg|jpeg|png|webp)/i, `_${size}.$1`);
}

function normalizeMatchText(raw: string): string {
  return decodeHTMLEntities(String(raw || ''))
    .replace(/\([^)]*(official|video|audio|lyric|lyrics|status|full|hd|4k|visualizer|from\s+[^)]+)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(official|video|audio|lyric|lyrics|hd|4k)[^\]]*\]/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text: string): string[] {
  return normalizeMatchText(text)
    .split(' ')
    .filter((w) => w.length >= 2);
}

const SURNAME_ONLY_BLOCK_NOTE = true;

function normalizeCompactArtist(raw: string): string {
  return decodeHTMLEntities(String(raw || ''))
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\btopic\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function splitArtistCandidates(raw: string): string[] {
  return decodeHTMLEntities(String(raw || ''))
    .split(/\s*(?:,|&|\/|\||•|\band\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b|\bx\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !['youtube', 'various artists', 'unknown artist', 'artist'].includes(s.toLowerCase()));
}

export function hasStrictArtistMatch(queryArtist: string, candArtists: string, allowInTitleFallback = ''): boolean {
  const qList = splitArtistCandidates(queryArtist);
  if (qList.length === 0) return true; // Caller provided no artist to check

  const cList = splitArtistCandidates(candArtists);
  const candCompactAll = normalizeCompactArtist(`${candArtists} ${allowInTitleFallback}`);
  const candWords = new Set(normalizeMatchText(`${candArtists} ${allowInTitleFallback}`).split(' ').filter(Boolean));
  void SURNAME_ONLY_BLOCK_NOTE;

  for (const qArt of qList) {
    const qCompact = normalizeCompactArtist(qArt);
    const qWords = normalizeMatchText(qArt).split(' ').filter((w) => w.length >= 2);
    if (!qCompact) continue;

    // 1. Exact full artist name match inside candidate artist list
    if (cList.some((c) => normalizeCompactArtist(c) === qCompact)) return true;

    // 2. Full compact artist name containment (prevents "Sagar Ghosh" matching "Japamala Ghosh"!)
    if (qCompact.length >= 4 && candCompactAll.includes(qCompact)) return true;

    // 3. Multi-word artist: ALL significant words must appear (prevents surname-only collisions!)
    if (qWords.length >= 2 && qWords.every((w) => candWords.has(w))) return true;
  }

  return false;
}

export function stripPipeMetadata(rawTitle: string): string {
  const base = decodeHTMLEntities(String(rawTitle || '')).trim();
  const pipeParts = base.split(/\s*\|\s*/);
  return (pipeParts[0] || base).trim();
}

function escapeSaavnRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasBoundedSaavnVariant(text: string, flag: string): boolean {
  const lower = String(text || '').toLowerCase();
  const check = (term: string) =>
    new RegExp(`(?:^|[^a-z0-9])${escapeSaavnRegex(term)}(?:[^a-z0-9]|$)`, 'i').test(lower);
  if (check(flag)) return true;
  if (flag === 'lo-fi') return check('lofi');
  if (flag === 'lofi') return check('lo-fi');
  return false;
}

export function isCleanOriginalAudioMatch(
  queryTitle: string,
  queryArtist: string,
  candSong: string,
  candArtists: string,
  options?: { expectedDurationSec?: number; candDurationSec?: number; maxDurationDiffSec?: number }
): boolean {
  const fullQueryTitle = decodeHTMLEntities(String(queryTitle || ''));
  const fullCandTitle = decodeHTMLEntities(String(candSong || ''));
  const qBase = stripPipeMetadata(fullQueryTitle);
  const cBase = stripPipeMetadata(fullCandTitle);
  const normQ = normalizeMatchText(qBase);
  const normC = normalizeMatchText(cBase);
  if (!normQ || !normC) return false;

  // Retain full titles for bounded variant checks so labels after "|" are preserved
  // while substrings in artist names (e.g. Olivia, Flipp) never trigger false rejections
  const variantFlags = [
    'remix', 'remake', 'lofi', 'lo-fi', 'slowed', 'reverb', '8d', 'cover',
    'karaoke', 'instrumental', 'acoustic', 'unplugged', 'sped up', 'nightcore',
    'flip', 'bootleg', 'mashup', 'rework', 'tribute', 'parody', 'type beat',
    'ai cover', 'phonk', 'live', 'concert',
  ];
  const requireIfQueryHas = new Set([
    'remix', 'lofi', 'lo-fi', 'slowed', 'reverb', 'cover', 'karaoke',
    'instrumental', 'acoustic', 'unplugged', 'sped up', 'nightcore', 'phonk', 'live',
  ]);
  for (const flag of variantFlags) {
    const qHas = hasBoundedSaavnVariant(fullQueryTitle, flag);
    const cHas = hasBoundedSaavnVariant(fullCandTitle, flag);
    if (cHas && !qHas) return false;
    if (qHas && !cHas && requireIfQueryHas.has(flag)) return false;
  }

  const qTokens = tokenize(qBase);
  const cTokens = new Set(tokenize(cBase));
  const matched = qTokens.filter((t) => cTokens.has(t)).length;
  const titleRatio = qTokens.length > 0 ? matched / qTokens.length : 0;

  if (titleRatio < 0.78 && normC !== normQ && !normC.includes(normQ) && !normQ.includes(normC)) {
    return false;
  }

  // Reject extra unrelated words on short titles (e.g. "Wavy" vs "Wavy Days")
  if (qTokens.length === 1 && cTokens.size > 2 && normC !== normQ) {
    return false;
  }

  // STRICT artist verification — NEVER skip just because titleRatio === 1!
  if (!hasStrictArtistMatch(queryArtist, candArtists)) {
    return false;
  }

  // Duration parity guard when both durations are known
  const maxDiff = options?.maxDurationDiffSec ?? 12;
  if (
    options?.expectedDurationSec &&
    options.expectedDurationSec > 20 &&
    options.candDurationSec &&
    options.candDurationSec > 20
  ) {
    if (Math.abs(options.expectedDurationSec - options.candDurationSec) > maxDiff) {
      return false;
    }
  }

  return true;
}

function extractSaavnArtists(item: any): string {
  const fromPrimary = item?.primary_artists || item?.singers || item?.more_info?.singers || item?.music;
  if (typeof fromPrimary === 'string' && fromPrimary.trim()) {
    return decodeHTMLEntities(fromPrimary.trim());
  }
  const primaryList = item?.more_info?.artistMap?.primary_artists;
  if (Array.isArray(primaryList) && primaryList.length > 0) {
    return primaryList
      .map((a: any) => decodeHTMLEntities(a?.name || ''))
      .filter(Boolean)
      .join(', ');
  }
  return 'Unknown Artist';
}

function mapSaavnTrack(item: any, idx = 0) {
  const title = decodeHTMLEntities(String(item?.song || item?.title || 'Untitled Track'));
  const artistName = extractSaavnArtists(item);
  const coverUrl = upgradeSaavnImage(item?.image || item?.more_info?.image, '500x500');
  const rawDur = Number(item?.duration || item?.more_info?.duration || 210);
  const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 210;
  const albumTitle = decodeHTMLEntities(String(item?.album || item?.more_info?.album || 'Single'));
  const albumIdRaw = item?.albumid || item?.more_info?.album_id;
  const rawId = String(item?.id || `saavn_${idx}`);
  const id = rawId.startsWith('jio_') ? rawId : `jio_${rawId}`;

  return {
    id,
    canonicalId: id,
    source: 'jiosaavn',
    title,
    artist: {
      id: item?.artistid ? `jio_${item.artistid}` : undefined,
      name: artistName,
      avatarUrl: coverUrl,
    },
    album: {
      id: albumIdRaw ? `jio_alb_${albumIdRaw}` : undefined,
      name: albumTitle,
      coverUrl,
      releaseDate: String(item?.year || item?.more_info?.year || ''),
    },
    durationMs: durationSec * 1000,
    popularity: Math.max(55, 93 - idx * 2),
    previewUrl: '',
    sourceType: 'youtube' as const,
    coverUrl,
    explicit: Boolean(item?.explicit_content === '1' || item?.explicit_content === 1),
    genres: item?.language ? [String(item.language)] : [],
    jioEncryptedUrl: item?.encrypted_media_url || item?.more_info?.encrypted_media_url || '',
  };
}

async function fetchSaavnJson<T = any>(params: Record<string, string>, timeoutMs = 2400): Promise<T | null> {
  const qs = new URLSearchParams({
    _format: 'json',
    _marker: '0',
    cc: 'in',
    ...params,
  }).toString();

  try {
    const res = await fetch(`https://www.jiosaavn.com/api.php?${qs}`, {
      headers: { 'User-Agent': BROWSER_USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function resolveJioSaavnDirectStream(encryptedMediaUrl: string): Promise<JioSaavnStreamResult | null> {
  if (!encryptedMediaUrl) return null;
  const authJson = await fetchSaavnJson<{ auth_url?: string }>(
    {
      __call: 'song.generateAuthToken',
      url: encryptedMediaUrl,
      bitrate: '320',
      api_version: '4',
      ctx: 'web6dot0',
    },
    3200
  );

  const rawAuthUrl = String(authJson?.auth_url || '');
  if (!rawAuthUrl) return null;

  const cleanAacUrl = rawAuthUrl.split('?')[0]!.replace('web.saavncdn.com', 'aac.saavncdn.com');
  const candidates = [cleanAacUrl, rawAuthUrl.replace('web.saavncdn.com', 'aac.saavncdn.com'), rawAuthUrl];

  for (const candidateUrl of candidates) {
    try {
      const probe = await fetch(candidateUrl, {
        headers: { 'User-Agent': BROWSER_USER_AGENT, Range: 'bytes=0-1023' },
        signal: AbortSignal.timeout(2500),
      });
      if (probe.ok || probe.status === 206) {
        const rangeHeader = probe.headers.get('content-range') || '';
        const totalMatch = rangeHeader.match(/\/(\d+)$/);
        const len = totalMatch ? Number(totalMatch[1]) : Number(probe.headers.get('content-length') || 0);
        return {
          url: candidateUrl,
          mimeType: probe.headers.get('content-type') || 'audio/mp4',
          contentLength: Number.isFinite(len) && len > 0 ? len : null,
          userAgent: BROWSER_USER_AGENT,
          expiresAt: Date.now() + 25 * 60 * 1000,
        };
      }
    } catch {
      // try next CDN variant
    }
  }
  return null;
}

export async function resolveJioSaavnStreamByMeta(
  title: string,
  artist: string,
  expectedDurationSec?: number
): Promise<JioSaavnStreamResult | null> {
  const baseTitle = stripPipeMetadata(title);
  const cleanTitle = normalizeMatchText(baseTitle);
  if (!cleanTitle) return null;

  const primaryArtistRaw = artist.split(/,|&|\bfeat\.?\b|\bft\.?\b|•|\|/i)[0]?.trim() || '';
  const cleanFullArtist = normalizeMatchText(artist);
  const cleanPrimaryArtist = normalizeMatchText(primaryArtistRaw);

  // Refuse blind artist-less JioSaavn lookup when caller gave an unknown/generic artist
  const hasRealArtist =
    Boolean(cleanPrimaryArtist) &&
    !['youtube', 'various artists', 'unknown artist', 'artist'].includes(cleanPrimaryArtist);
  if (!hasRealArtist) return null;

  const attempts: Array<{ q: string; artistCheck: string }> = [];
  if (cleanFullArtist && !cleanFullArtist.includes('youtube')) {
    attempts.push({ q: `${cleanTitle} ${cleanFullArtist}`, artistCheck: artist });
  }
  if (cleanPrimaryArtist && cleanPrimaryArtist !== cleanFullArtist && !cleanPrimaryArtist.includes('youtube')) {
    attempts.push({ q: `${cleanTitle} ${cleanPrimaryArtist}`, artistCheck: primaryArtistRaw });
  }

  const responses = await Promise.allSettled(
    attempts.slice(0, 2).map((a) =>
      fetchSaavnJson<{ results?: any[] }>(
        { __call: 'search.getResults', includeMetaTags: '1', n: '8', q: a.q },
        3600
      )
    )
  );

  for (let i = 0; i < responses.length; i++) {
    const res = responses[i];
    if (res?.status !== 'fulfilled' || !Array.isArray(res.value?.results)) continue;
    const checkArtist = attempts[i]?.artistCheck || artist;
    const match = res.value.results.find((item: any) => {
      const songTitle = String(item?.song || item?.title || '');
      const singers = extractSaavnArtists(item);
      const rawDur = Number(item?.duration || item?.more_info?.duration || 0);
      const candDurationSec = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : undefined;
      return (
        Boolean(item?.encrypted_media_url) &&
        isCleanOriginalAudioMatch(title, checkArtist, songTitle, singers, {
          expectedDurationSec,
          candDurationSec,
          maxDurationDiffSec: 12,
        })
      );
    });
    if (match?.encrypted_media_url) {
      const stream = await resolveJioSaavnDirectStream(match.encrypted_media_url);
      if (stream) return stream;
    }
  }

  // Never fall back to title-only (artist='') — doing so plays completely wrong artists
  // (e.g. Ankita Das / Japamala Ghosh instead of Sagar Ghosh).
  return null;
}

export async function searchJioSaavnCatalog(query: string) {
  const q = query.trim();
  if (!q) {
    return { tracks: [], artists: [], albums: [], playlists: [], topArtist: null };
  }

  const [songsData, albumsData, artistsData, playlistsData] = await Promise.all([
    fetchSaavnJson<{ results?: any[] }>({ __call: 'search.getResults', includeMetaTags: '1', n: '20', p: '1', q }, 2400),
    fetchSaavnJson<{ results?: any[] }>({ __call: 'search.getAlbumResults', n: '8', p: '1', q }, 2200),
    fetchSaavnJson<{ results?: any[] }>({ __call: 'search.getArtistResults', n: '8', p: '1', q }, 2200),
    fetchSaavnJson<{ results?: any[] }>({ __call: 'search.getPlaylistResults', n: '8', p: '1', q }, 2200),
  ]);

  const tracks = Array.isArray(songsData?.results)
    ? songsData.results.slice(0, 18).map((item, idx) => mapSaavnTrack(item, idx))
    : [];

  const artists = Array.isArray(artistsData?.results)
    ? artistsData.results
        .filter((a) => a?.id && a?.name)
        .slice(0, 8)
        .map((a, idx) => ({
          id: `jio_${a.id}`,
          source: 'jiosaavn',
          name: decodeHTMLEntities(String(a.name)),
          coverUrl: upgradeSaavnImage(a.image, '500x500'),
          imageUrl: upgradeSaavnImage(a.image, '500x500'),
          avatarUrl: upgradeSaavnImage(a.image, '500x500'),
          followers: Number(a.ctr || 0) * 15 || 250000,
          popularity: Math.max(60, 92 - idx * 3),
          genres: ['Music'],
          verified: Boolean(a.isRadioPresent ?? true),
        }))
    : [];

  const normQ = normalizeString(q);
  const topArtistMatch = artists.find((a) => {
    const normA = normalizeString(a.name);
    return normA === normQ || normA.includes(normQ) || normQ.includes(normA);
  });

  const albums = Array.isArray(albumsData?.results)
    ? albumsData.results
        .filter((al) => (al?.albumid || al?.id) && (al?.title || al?.text))
        .slice(0, 8)
        .map((al) => {
          const albId = String(al.albumid || al.id);
          const artistText = decodeHTMLEntities(
            String(al.music || al.more_info?.music || al.description || 'Various Artists')
          );
          return {
            id: albId.startsWith('jio_alb_') ? albId : `jio_alb_${albId}`,
            source: 'jiosaavn',
            name: decodeHTMLEntities(String(al.title || al.text || 'Album')),
            title: decodeHTMLEntities(String(al.title || al.text || 'Album')),
            coverUrl: upgradeSaavnImage(al.image, '500x500'),
            releaseDate: String(al.year || al.more_info?.year || ''),
            type: 'album',
            artist: { name: artistText },
            artistName: artistText,
          };
        })
    : [];

  const playlists = Array.isArray(playlistsData?.results)
    ? playlistsData.results
        .filter((pl) => (pl?.listid || pl?.id) && (pl?.listname || pl?.title))
        .slice(0, 8)
        .map((pl) => {
          const plId = String(pl.listid || pl.id);
          return {
            id: plId.startsWith('jio_pl_') ? plId : `jio_pl_${plId}`,
            source: 'jiosaavn',
            name: decodeHTMLEntities(String(pl.listname || pl.title || 'Playlist')),
            coverUrl: upgradeSaavnImage(pl.image, '500x500'),
            owner: decodeHTMLEntities(String(pl.username || pl.firstname || 'JioSaavn')),
            trackCount: Number(pl.song_count || pl.more_info?.song_count || 0),
          };
        })
    : [];

  return {
    tracks,
    artists,
    albums,
    playlists,
    topArtist: topArtistMatch || null,
  };
}

export async function fetchJioSaavnAutocomplete(query: string) {
  const data = await fetchSaavnJson<any>(
    { __call: 'autocomplete.get', query: query.trim() },
    1800
  );
  if (!data) {
    return { songs: [], artists: [], albums: [], playlists: [] };
  }

  const songs = (data.songs?.data || []).slice(0, 5).map((s: any) => ({
    id: `jio_${s.id}`,
    title: decodeHTMLEntities(String(s.title || '')),
    artist: decodeHTMLEntities(String(s.more_info?.primary_artists || s.more_info?.singers || s.description || 'Artist')),
    coverUrl: upgradeSaavnImage(s.image, '150x150'),
    type: 'song' as const,
  }));

  const artists = (data.artists?.data || []).slice(0, 3).map((a: any) => ({
    id: `jio_${a.id}`,
    name: decodeHTMLEntities(String(a.title || a.name || '')),
    coverUrl: upgradeSaavnImage(a.image, '150x150'),
    type: 'artist' as const,
  }));

  const albums = (data.albums?.data || []).slice(0, 3).map((al: any) => ({
    id: `jio_alb_${al.id}`,
    name: decodeHTMLEntities(String(al.title || '')),
    artist: decodeHTMLEntities(String(al.music || al.description || '')),
    coverUrl: upgradeSaavnImage(al.image, '150x150'),
    type: 'album' as const,
  }));

  const playlists = (data.playlists?.data || []).slice(0, 3).map((pl: any) => ({
    id: `jio_pl_${pl.id}`,
    name: decodeHTMLEntities(String(pl.title || '')),
    coverUrl: upgradeSaavnImage(pl.image, '150x150'),
    type: 'playlist' as const,
  }));

  return { songs, artists, albums, playlists };
}

export async function fetchJioSaavnArtist(rawId: string) {
  const cleanId = rawId.replace(/^jio_/, '');
  const data = await fetchSaavnJson<any>(
    { __call: 'artist.getArtistPageDetails', artistId: cleanId, n_song: '20', n_album: '12', page: '0' },
    4000
  );
  if (!data?.name) return null;

  const img = upgradeSaavnImage(data.image, '500x500');
  const rawTopSongs = Array.isArray(data.topSongs?.songs)
    ? data.topSongs.songs
    : Array.isArray(data.topSongs)
      ? data.topSongs
      : [];
  const rawTopAlbums = Array.isArray(data.topAlbums?.albums)
    ? data.topAlbums.albums
    : Array.isArray(data.topAlbums)
      ? data.topAlbums
      : [];

  return {
    artist: {
      id: `jio_${cleanId}`,
      name: decodeHTMLEntities(String(data.name)),
      imageUrl: img,
      avatarUrl: img,
      followers: Number(data.follower_count || data.fan_count || 0),
      genres: data.dominantType ? [String(data.dominantType)] : ['Music'],
    },
    tracks: rawTopSongs.map((t: any, idx: number) => {
      const mapped = mapSaavnTrack(t, idx);
      return {
        ...mapped,
        artists: mapped.artist.name.split(',').map((s) => s.trim()).filter(Boolean),
        artist: mapped.artist.name,
        album: mapped.album.name,
        artworkUrl: mapped.coverUrl,
        duration: Math.round(mapped.durationMs / 1000),
        playable: true,
      };
    }),
    albums: rawTopAlbums.map((al: any) => {
      const albId = String(al.albumid || al.id);
      return {
        id: albId.startsWith('jio_alb_') ? albId : `jio_alb_${albId}`,
        title: decodeHTMLEntities(String(al.title || al.name || 'Album')),
        subtitle: String(al.year || data.name || 'Album'),
        thumbnail: upgradeSaavnImage(al.image, '500x500'),
      };
    }),
  };
}

export async function fetchJioSaavnAlbum(rawId: string) {
  const cleanId = rawId.replace(/^jio_alb_/, '').replace(/^jio_/, '');
  const data = await fetchSaavnJson<any>(
    { __call: 'content.getAlbumDetails', albumid: cleanId },
    4000
  );
  const title = decodeHTMLEntities(String(data?.title || data?.name || ''));
  if (!title) return null;

  const cover = upgradeSaavnImage(data.image, '500x500');
  const rawSongs = Array.isArray(data.songs) ? data.songs : [];
  const artistName = decodeHTMLEntities(
    String(data.primary_artists || data.music || rawSongs[0]?.primary_artists || 'Artist')
  );

  return {
    album: {
      id: `jio_alb_${cleanId}`,
      title,
      name: title,
      artists: artistName.split(',').map((s) => s.trim()).filter(Boolean),
      artistName,
      artworkUrl: cover,
      coverUrl: cover,
      releaseDate: String(data.year || ''),
      totalTracks: rawSongs.length,
    },
    tracks: rawSongs.map((t: any, idx: number) => {
      const mapped = mapSaavnTrack(t, idx);
      return {
        ...mapped,
        artists: mapped.artist.name.split(',').map((s) => s.trim()).filter(Boolean),
        artist: mapped.artist.name,
        album: title,
        artworkUrl: mapped.coverUrl || cover,
        coverUrl: mapped.coverUrl || cover,
        duration: Math.round(mapped.durationMs / 1000),
        playable: true,
      };
    }),
  };
}

export async function fetchJioSaavnPlaylist(rawId: string) {
  const cleanId = rawId.replace(/^jio_pl_/, '').replace(/^jio_/, '');
  const data = await fetchSaavnJson<any>(
    { __call: 'playlist.getDetails', listid: cleanId },
    4000
  );
  const title = decodeHTMLEntities(String(data?.listname || data?.title || ''));
  if (!title) return null;

  const cover = upgradeSaavnImage(data.image, '500x500');
  const rawSongs = Array.isArray(data.songs) ? data.songs : [];

  return {
    playlist: {
      id: `jio_pl_${cleanId}`,
      title,
      name: title,
      owner: decodeHTMLEntities(String(data.username || data.firstname || 'JioSaavn')),
      artworkUrl: cover,
      coverUrl: cover,
      totalTracks: rawSongs.length,
    },
    tracks: rawSongs.map((t: any, idx: number) => {
      const mapped = mapSaavnTrack(t, idx);
      return {
        ...mapped,
        artists: mapped.artist.name.split(',').map((s) => s.trim()).filter(Boolean),
        artist: mapped.artist.name,
        album: mapped.album.name,
        artworkUrl: mapped.coverUrl || cover,
        coverUrl: mapped.coverUrl || cover,
        duration: Math.round(mapped.durationMs / 1000),
        playable: true,
      };
    }),
  };
}
