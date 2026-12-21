import { NextResponse } from 'next/server';
import { spotifyProvider } from '@/services/providers';
import { isSpotifyApiAvailable } from '@/services/spotify';
import { searchJioSaavnCatalog } from '@/services/jiosaavn';
import { fetchYtmPlaylist, getInnertube } from '@/services/ytmusic/innertubeService';
import { scoreCandidate, foldAccents, normalizeText } from '@/services/neocore/trackMatcher';
import {
  MAX_IMPORT_TRACKS,
  getSourceDisplayLabel,
  normalizeMatchConfidence,
  parseImportUrl,
  parsePlainTrackList,
  parseSpotifyEmbedEntity,
  type ExtractedPlaylistPayload,
  type ParsedImportTrack,
  type ResolvedImportRow,
} from '@/services/playlistImport';
import { getArtistName, type Track } from '@/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

interface ScoredCandidate {
  track: Track;
  rawScore: number;
  adjustedScore: number;
  sourceLabel: string;
  isYtVideo: boolean;
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function isJunkImportVideo(title: string, durationSec: number | null): boolean {
  const t = title.toLowerCase();
  if (durationSec && durationSec > 900) return true; // >15m compilation / jukebox
  if (durationSec && durationSec > 0 && durationSec < 25) return true; // shorts / teasers
  return (
    /#shorts\b/.test(t) ||
    /\bwhatsapp\s*status\b/.test(t) ||
    /\bstatus\s*video\b/.test(t) ||
    /\bfull\s*album\s*jukebox\b/.test(t) ||
    /\breaction\b/.test(t) ||
    /\bringtone\b/.test(t)
  );
}

function isAllowedSpotifyRedirectHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'open.spotify.com' ||
    h === 'spotify.link' ||
    h === 'spoti.fi' ||
    h.endsWith('.spotify.com')
  );
}

async function resolveSpotifyShortLink(shortUrl: string): Promise<string> {
  try {
    const parsed = new URL(shortUrl);
    if (!isAllowedSpotifyRedirectHost(parsed.hostname)) return shortUrl;
    const res = await fetch(shortUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(5000),
    });
    if (res.url && isAllowedSpotifyRedirectHost(new URL(res.url).hostname)) {
      return res.url;
    }
    return shortUrl;
  } catch {
    return shortUrl;
  }
}

async function fetchPublicSpotify(
  kind: 'playlist' | 'album' | 'track',
  id: string,
  canonicalUrl: string
): Promise<ExtractedPlaylistPayload | null> {
  // 1. Keyless Spotify Embed __NEXT_DATA__ (up to 100 tracks + full metadata + cover)
  try {
    const embedUrl = `https://open.spotify.com/embed/${kind}/${id}`;
    const res = await fetch(embedUrl, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const html = await res.text();
      const scriptMatch = html.match(
        /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
      );
      if (scriptMatch?.[1]) {
        const json = JSON.parse(scriptMatch[1]);
        const entity = json?.props?.pageProps?.state?.data?.entity;
        const parsed = parseSpotifyEmbedEntity(entity, canonicalUrl);
        if (parsed && parsed.tracks.length > 0) return parsed;
      }
    }
  } catch {}

  // 2. Fallback to Spotify Web API if credentials are configured and circuit is open
  if (spotifyProvider.isConfigured && isSpotifyApiAvailable()) {
    try {
      if (kind === 'playlist') {
        const pl = await spotifyProvider.getPlaylist(id);
        if (pl?.tracks?.length) {
          return {
            playlistName: pl.name || 'Spotify Playlist',
            playlistSubtitle: pl.owner || 'Spotify',
            playlistCover: pl.artworkUrl || pl.coverUrl || null,
            sourcePlatform: 'spotify',
            sourceUrl: canonicalUrl,
            totalRequested: pl.tracks.length,
            totalTruncated: pl.tracks.length > MAX_IMPORT_TRACKS,
            tracks: pl.tracks.slice(0, MAX_IMPORT_TRACKS).map((t) => ({
              title: t.title,
              artist: getArtistName(t.artists || t.artist),
              album: typeof t.album === 'string' ? t.album : t.album?.name || null,
              durationSec: t.duration || (t.durationMs ? Math.round(t.durationMs / 1000) : null),
              coverUrl: t.artworkUrl || t.coverUrl || null,
              explicit: t.explicit ?? null,
            })),
          };
        }
      } else if (kind === 'album') {
        const [alb, tracks] = await Promise.all([
          spotifyProvider.getAlbum(id),
          spotifyProvider.getAlbumTracks(id),
        ]);
        if (tracks?.length) {
          return {
            playlistName: alb?.name || alb?.title || 'Spotify Album',
            playlistSubtitle: alb?.artistName || 'Spotify',
            playlistCover: alb?.artworkUrl || alb?.coverUrl || null,
            sourcePlatform: 'spotify',
            sourceUrl: canonicalUrl,
            totalRequested: tracks.length,
            totalTruncated: tracks.length > MAX_IMPORT_TRACKS,
            tracks: tracks.slice(0, MAX_IMPORT_TRACKS).map((t) => ({
              title: t.title,
              artist: getArtistName(t.artists || t.artist),
              album: alb?.name || alb?.title || null,
              durationSec: t.duration || (t.durationMs ? Math.round(t.durationMs / 1000) : null),
              coverUrl: t.artworkUrl || alb?.artworkUrl || null,
            })),
          };
        }
      } else if (kind === 'track') {
        const trk = await spotifyProvider.getTrack(id);
        if (trk) {
          return {
            playlistName: trk.title,
            playlistSubtitle: getArtistName(trk.artists || trk.artist),
            playlistCover: trk.artworkUrl || trk.coverUrl || null,
            sourcePlatform: 'spotify',
            sourceUrl: canonicalUrl,
            totalRequested: 1,
            totalTruncated: false,
            tracks: [
              {
                title: trk.title,
                artist: getArtistName(trk.artists || trk.artist),
                album: typeof trk.album === 'string' ? trk.album : trk.album?.name || null,
                durationSec: trk.duration || (trk.durationMs ? Math.round(trk.durationMs / 1000) : null),
                coverUrl: trk.artworkUrl || trk.coverUrl || null,
              },
            ],
          };
        }
      }
    } catch {}
  }

  // 3. Last-resort oEmbed metadata for single track title/thumbnail
  if (kind === 'track') {
    try {
      const oRes = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (oRes.ok) {
        const oData = await oRes.json();
        if (oData?.title) {
          return {
            playlistName: String(oData.title),
            playlistSubtitle: String(oData.author_name || 'Spotify'),
            playlistCover: typeof oData.thumbnail_url === 'string' ? oData.thumbnail_url : null,
            sourcePlatform: 'spotify',
            sourceUrl: canonicalUrl,
            totalRequested: 1,
            totalTruncated: false,
            tracks: [
              {
                title: String(oData.title),
                artist: String(oData.author_name || ''),
                coverUrl: typeof oData.thumbnail_url === 'string' ? oData.thumbnail_url : null,
              },
            ],
          };
        }
      }
    } catch {}
  }

  return null;
}

async function fetchPublicYouTube(
  kind: 'playlist' | 'track',
  id: string,
  canonicalUrl: string
): Promise<ExtractedPlaylistPayload | null> {
  if (kind === 'playlist') {
    try {
      const pl = await withTimeout(fetchYtmPlaylist(id), 7500, null);
      if (!pl || !pl.tracks?.length) return null;
      const tracks: ParsedImportTrack[] = pl.tracks
        .filter((t) => Boolean(t?.title && t?.videoId))
        .map((t) => ({
          title: t.title,
          artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(', '),
          album: t.album?.name || null,
          durationSec: t.durationSec ?? null,
          coverUrl: t.thumbnail || `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
          explicit: t.explicit ?? null,
          sourceVideoId: t.videoId,
        }));
      if (tracks.length === 0) return null;
      return {
        playlistName: pl.title || 'YouTube Playlist',
        playlistSubtitle: pl.subtitle || pl.meta || 'YouTube Music',
        playlistCover: pl.thumbnail || tracks[0]?.coverUrl || null,
        sourcePlatform: 'youtube',
        sourceUrl: canonicalUrl,
        totalRequested: tracks.length,
        totalTruncated: tracks.length > MAX_IMPORT_TRACKS,
        tracks: tracks.slice(0, MAX_IMPORT_TRACKS),
      };
    } catch {
      return null;
    }
  }

  // Single YouTube video / track URL
  try {
    const yt = await withTimeout(getInnertube(), 4500, null);
    if (!yt) return null;
    const info = await withTimeout(yt.getBasicInfo(id), 4500, null);
    const basic = (info as any)?.basic_info;
    const title = String(basic?.title || '').trim();
    if (!title) return null;
    const author = String(basic?.author || '').trim();
    const durationSec = Number(basic?.duration || 0) || null;
    const thumbs = Array.isArray(basic?.thumbnail) ? basic.thumbnail : [];
    const cover =
      thumbs.sort((a: any, b: any) => (b?.width || 0) - (a?.width || 0))[0]?.url ||
      `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    return {
      playlistName: title,
      playlistSubtitle: author || 'YouTube Music',
      playlistCover: cover,
      sourcePlatform: 'youtube',
      sourceUrl: canonicalUrl,
      totalRequested: 1,
      totalTruncated: false,
      tracks: [
        {
          title,
          artist: author,
          durationSec,
          coverUrl: cover,
          sourceVideoId: id,
        },
      ],
    };
  } catch {
    return null;
  }
}

async function fetchPublicDeezer(
  kind: 'playlist' | 'album' | 'track',
  id: string,
  canonicalUrl: string
): Promise<ExtractedPlaylistPayload | null> {
  try {
    const res = await fetch(`https://api.deezer.com/${kind}/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.error) return null;

    if (kind === 'track') {
      const title = String(data.title || '').trim();
      if (!title) return null;
      const cover = data.album?.cover_big || data.album?.cover_medium || data.album?.cover || null;
      return {
        playlistName: title,
        playlistSubtitle: String(data.artist?.name || 'Deezer'),
        playlistCover: cover,
        sourcePlatform: 'deezer',
        sourceUrl: canonicalUrl,
        totalRequested: 1,
        totalTruncated: false,
        tracks: [
          {
            title,
            artist: String(data.artist?.name || ''),
            album: data.album?.title || null,
            durationSec: Number(data.duration || 0) || null,
            coverUrl: cover,
            explicit: Boolean(data.explicit_lyrics),
            previewUrl: data.preview || null,
            isrc: data.isrc || null,
          },
        ],
      };
    }

    const cover =
      data.picture_big || data.picture_medium || data.cover_big || data.cover_medium || null;
    const rawTracks: any[] = Array.isArray(data.tracks?.data) ? data.tracks.data : [];
    const tracks: ParsedImportTrack[] = rawTracks
      .map((t) => ({
        title: String(t?.title || '').trim(),
        artist: String(t?.artist?.name || data?.artist?.name || '').trim(),
        album: t?.album?.title || (kind === 'album' ? data.title : null),
        durationSec: Number(t?.duration || 0) || null,
        coverUrl: t?.album?.cover_big || t?.album?.cover_medium || cover,
        explicit: typeof t?.explicit_lyrics === 'boolean' ? t.explicit_lyrics : null,
        previewUrl: typeof t?.preview === 'string' ? t.preview : null,
      }))
      .filter((t) => Boolean(t.title));

    if (tracks.length === 0) return null;
    return {
      playlistName: String(data.title || 'Deezer Collection'),
      playlistSubtitle: String(data.creator?.name || data.artist?.name || 'Deezer'),
      playlistCover: cover,
      sourcePlatform: 'deezer',
      sourceUrl: canonicalUrl,
      totalRequested: tracks.length,
      totalTruncated: tracks.length > MAX_IMPORT_TRACKS,
      tracks: tracks.slice(0, MAX_IMPORT_TRACKS),
    };
  } catch {
    return null;
  }
}

async function searchITunesFast(query: string): Promise<Track[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=6`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: any[] = Array.isArray(data?.results) ? data.results : [];
    return list.map((item) => {
      const artwork = String(item.artworkUrl100 || item.artworkUrl60 || '')
        .replace('100x100bb', '600x600bb')
        .replace('60x60bb', '600x600bb');
      const id = `itunes_${item.trackId}`;
      const artistName = String(item.artistName || 'Unknown Artist');
      const durMs = Number(item.trackTimeMillis || 0);
      return {
        id,
        canonicalId: id,
        source: 'itunes',
        sourceId: String(item.trackId),
        title: String(item.trackName || 'Untitled'),
        artists: [artistName],
        artist: artistName,
        album: String(item.collectionName || 'Single'),
        artworkUrl: artwork,
        coverUrl: artwork,
        duration: durMs > 0 ? Math.round(durMs / 1000) : 0,
        durationMs: durMs,
        explicit: item.trackExplicitness === 'explicit',
        previewUrl: item.previewUrl || undefined,
        playable: true,
        sourceType: 'stream',
      } as Track;
    });
  } catch {
    return [];
  }
}

async function searchDeezerFast(query: string): Promise<Track[]> {
  try {
    const res = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=6`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: any[] = Array.isArray(data?.data) ? data.data : [];
    return list.map((item) => {
      const artwork = item.album?.cover_big || item.album?.cover_medium || item.album?.cover || '';
      const id = `dz_${item.id}`;
      const artistName = String(item.artist?.name || 'Unknown Artist');
      const durSec = Number(item.duration || 0);
      return {
        id,
        canonicalId: id,
        source: 'deezer',
        sourceId: String(item.id),
        title: String(item.title || item.title_short || 'Untitled'),
        artists: [artistName],
        artist: artistName,
        album: String(item.album?.title || 'Single'),
        artworkUrl: artwork,
        coverUrl: artwork,
        duration: durSec,
        durationMs: durSec * 1000,
        explicit: Boolean(item.explicit_lyrics),
        previewUrl: item.preview || undefined,
        playable: true,
        sourceType: 'stream',
      } as Track;
    });
  } catch {
    return [];
  }
}

function parseYtmDurationSec(val: any): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val?.seconds === 'number') return val.seconds;
  const text = String(val?.text || val || '').trim();
  const m = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return (Number(m[1] || 0) * 3600) + (Number(m[2]) * 60) + Number(m[3]);
}

function mapYtmFlexItem(item: any, isVideo: boolean): Track | null {
  const id = item?.id || item?.video_id || item?.videoId;
  if (!id || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
  const rawTitle = String(item?.title?.text || item?.title?.toString?.() || item?.title || '').trim();
  if (!rawTitle) return null;

  const artistsArr: string[] = Array.isArray(item?.artists)
    ? item.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean)
    : [];
  const flexArtist = String(
    item?.flex_columns?.[1]?.title?.runs
      ?.map((r: any) => String(r?.text || '').trim())
      .find(
        (s: string) =>
          s &&
          s !== '•' &&
          !/^(song|video|album|ep|single)$/i.test(s) &&
          !/^\d{1,2}:\d{2}/.test(s) &&
          !/\b(views?|plays?)\b/i.test(s)
      ) || ''
  ).trim();
  const authorFallback = String(item?.author?.name || '').trim();
  const finalArtists = artistsArr.length > 0 ? artistsArr : [flexArtist || authorFallback || 'Artist'];
  const durSec = parseYtmDurationSec(item?.duration) || null;

  if (isVideo && isJunkImportVideo(rawTitle, durSec)) return null;

  const thumbs = Array.isArray(item?.thumbnail?.contents)
    ? item.thumbnail.contents
    : Array.isArray(item?.thumbnails)
      ? item.thumbnails
      : Array.isArray(item?.thumbnail)
        ? item.thumbnail
        : [];
  const rawThumb =
    [...thumbs].sort((a: any, b: any) => (b?.width || 0) - (a?.width || 0))[0]?.url ||
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const cover = String(rawThumb).replace(/=w\d+-h\d+/, '=w600-h600');

  const trackId = isVideo ? `yt_${id}` : `ytm_${id}`;
  return {
    id: trackId,
    canonicalId: trackId,
    source: 'youtube',
    sourceId: id,
    title: rawTitle,
    artists: finalArtists,
    artist: finalArtists.join(', '),
    album: String(item?.album?.name || 'Single'),
    artworkUrl: cover,
    coverUrl: cover,
    duration: durSec || 0,
    durationMs: (durSec || 0) * 1000,
    explicit: Array.isArray(item?.badges)
      ? item.badges.some((b: any) => /explicit/i.test(b?.label || '') || /EXPLICIT/.test(b?.icon_type || ''))
      : false,
    playable: true,
    sourceType: 'youtube',
  } as Track;
}

function collectYtmTracks(res: any, isVideo: boolean): Track[] {
  const out: Track[] = [];
  const sources = [
    ...(Array.isArray(res?.results) ? res.results : []),
    ...(Array.isArray(res?.contents)
      ? res.contents.flatMap((sec: any) => (Array.isArray(sec?.contents) ? sec.contents : []))
      : []),
  ];
  for (const item of sources) {
    const mapped = mapYtmFlexItem(item, isVideo);
    if (mapped) out.push(mapped);
  }
  return out.slice(0, 6);
}

async function fetchYtmSongAndVideoFast(query: string): Promise<{ songs: Track[]; videos: Track[] }> {
  try {
    const yt = await withTimeout(getInnertube(), 3000, null);
    if (!yt) return { songs: [], videos: [] };
    const [songRes, videoRes] = await Promise.allSettled([
      withTimeout(yt.music.search(query, { type: 'song' }), 3200, null),
      withTimeout(yt.music.search(query, { type: 'video' }), 3200, null),
    ]);
    const songs =
      songRes.status === 'fulfilled' && songRes.value ? collectYtmTracks(songRes.value, false) : [];
    const videos =
      videoRes.status === 'fulfilled' && videoRes.value ? collectYtmTracks(videoRes.value, true) : [];
    return { songs, videos };
  } catch {
    return { songs: [], videos: [] };
  }
}

async function fetchYouTubeVideoFallback(query: string): Promise<Track[]> {
  try {
    const yt = await withTimeout(getInnertube(), 2800, null);
    if (!yt) return [];
    const res = await withTimeout(yt.search(query, { type: 'video' }), 3200, null);
    const videos = Array.isArray((res as any)?.videos) ? (res as any).videos : [];
    const out: Track[] = [];
    for (const v of videos.slice(0, 6)) {
      const id = v?.id;
      const title = String(v?.title?.toString?.() || v?.title?.text || '').trim();
      const durSec = typeof v?.duration?.seconds === 'number' ? v.duration.seconds : null;
      if (!id || !title || !/^[a-zA-Z0-9_-]{11}$/.test(id)) continue;
      if (isJunkImportVideo(title, durSec)) continue;
      const author = String(v?.author?.name || 'YouTube').trim();
      const cover = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      out.push({
        id: `yt_${id}`,
        canonicalId: `yt_${id}`,
        source: 'youtube',
        sourceId: id,
        title,
        artists: [author],
        artist: author,
        album: 'Single',
        artworkUrl: cover,
        coverUrl: cover,
        duration: durSec || 0,
        durationMs: (durSec || 0) * 1000,
        playable: true,
        sourceType: 'youtube',
      } as Track);
    }
    return out;
  } catch {
    return [];
  }
}

function mapJioCatalogTrack(jt: any): Track {
  const artistName =
    typeof jt?.artist === 'string'
      ? jt.artist
      : jt?.artist?.name || 'Unknown Artist';
  const cover = jt?.coverUrl || jt?.artworkUrl || jt?.album?.coverUrl || '';
  const durMs = Number(jt?.durationMs || 0);
  return {
    id: String(jt.id),
    canonicalId: String(jt.canonicalId || jt.id),
    source: 'jiosaavn',
    sourceId: '',
    title: String(jt.title || 'Untitled'),
    artists: artistName.split(',').map((s: string) => s.trim()).filter(Boolean),
    artist: artistName,
    album: typeof jt?.album === 'string' ? jt.album : jt?.album?.name || 'Single',
    artworkUrl: cover,
    coverUrl: cover,
    duration: durMs > 0 ? Math.round(durMs / 1000) : 0,
    durationMs: durMs,
    explicit: Boolean(jt?.explicit),
    playable: true,
    sourceType: 'stream',
  } as Track;
}

function qualityBonusForTrack(track: Track): number {
  const id = String(track.id || '');
  if (track.source === 'jiosaavn' || id.startsWith('jio_')) return 10;
  if (id.startsWith('ytm_')) return 8;
  if (track.source === 'spotify') return 6;
  if (track.source === 'deezer' || id.startsWith('dz_')) return 5;
  if (track.source === 'itunes' || id.startsWith('itunes_')) return 4;
  return 0; // YouTube video fallback
}

function evaluatePool(
  pool: Array<{ track: Track; isYtVideo: boolean }>,
  q: ParsedImportTrack,
  relaxedVideoMode = false
): ScoredCandidate[] {
  const scored: ScoredCandidate[] = [];
  const seen = new Set<string>();

  for (const entry of pool) {
    const trk = entry.track;
    const dedupeKey = `${trk.sourceId || trk.id}::${foldAccents(normalizeText(trk.title))}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const artistStr = getArtistName(trk.artists || trk.artist);
    const albumStr = typeof trk.album === 'object' && trk.album ? trk.album.name || null : trk.album || null;
    const durSec = trk.duration || (trk.durationMs ? Math.round(trk.durationMs / 1000) : null) || null;

    const rawScore = scoreCandidate(
      {
        title: trk.title,
        artist: artistStr,
        album: albumStr,
        durationSec: durSec,
        explicit: trk.explicit ?? null,
      },
      {
        title: q.title,
        artist: q.artist,
        album: q.album,
        durationSec: q.durationSec,
        isExplicit: q.explicit,
        isVideo: relaxedVideoMode || entry.isYtVideo,
      }
    );

    if (rawScore === null) continue;

    // Extra safety in relaxed video mode: require tight duration match if known
    if (relaxedVideoMode && q.durationSec && durSec) {
      if (Math.abs(q.durationSec - durSec) > 15) continue;
    }

    scored.push({
      track: trk,
      rawScore,
      adjustedScore: rawScore + qualityBonusForTrack(trk),
      sourceLabel: getSourceDisplayLabel(trk),
      isYtVideo: entry.isYtVideo,
    });
  }

  return scored.sort((a, b) => b.adjustedScore - a.adjustedScore || b.rawScore - a.rawScore);
}

async function resolveSingleTrack(q: ParsedImportTrack): Promise<ResolvedImportRow> {
  // Fast path: tracks extracted directly from a YouTube/YTM playlist already have a playable videoId
  if (q.sourceVideoId && /^[a-zA-Z0-9_-]{11}$/.test(q.sourceVideoId)) {
    const cover = q.coverUrl || `https://i.ytimg.com/vi/${q.sourceVideoId}/hqdefault.jpg`;
    const durSec = q.durationSec || 0;
    const track: Track = {
      id: `ytm_${q.sourceVideoId}`,
      canonicalId: `ytm_${q.sourceVideoId}`,
      source: 'youtube',
      sourceId: q.sourceVideoId,
      title: q.title,
      artists: q.artist ? q.artist.split(',').map((s) => s.trim()).filter(Boolean) : ['Artist'],
      artist: q.artist || 'Artist',
      album: q.album || 'Single',
      artworkUrl: cover,
      coverUrl: cover,
      duration: durSec,
      durationMs: durSec * 1000,
      explicit: Boolean(q.explicit),
      playable: true,
      sourceType: 'youtube',
    };
    return {
      query: q,
      matched: track,
      score: 100,
      confidence: 'exact',
      sourceLabel: 'YouTube Music',
      alternatives: [],
    };
  }

  const searchStr = `${q.title} ${q.artist}`.trim();
  const hasSpotify = spotifyProvider.isConfigured && isSpotifyApiAvailable();

  // Keyless parallel catalog retrieval (JioSaavn 320k + YTM songs/videos + iTunes + Deezer + optional Spotify)
  const [spotifyRes, jioRes, ytmRes, itunesRes, deezerRes] = await Promise.allSettled([
    hasSpotify
      ? withTimeout(
          spotifyProvider.search(searchStr, { limit: 5, offset: 0, market: 'IN', type: ['track'] }),
          3000,
          { songs: [], artists: [], albums: [], playlists: [] }
        )
      : Promise.resolve({ songs: [], artists: [], albums: [], playlists: [] }),
    withTimeout(searchJioSaavnCatalog(searchStr), 3500, null),
    fetchYtmSongAndVideoFast(searchStr),
    searchITunesFast(searchStr),
    searchDeezerFast(searchStr),
  ]);

  const pool: Array<{ track: Track; isYtVideo: boolean }> = [];
  const ytmPlayableMatches: Track[] = [];

  if (spotifyRes.status === 'fulfilled' && spotifyRes.value?.songs?.length) {
    for (const t of spotifyRes.value.songs) pool.push({ track: t, isYtVideo: false });
  }
  if (jioRes.status === 'fulfilled' && jioRes.value?.tracks?.length) {
    for (const jt of jioRes.value.tracks.slice(0, 6)) {
      pool.push({ track: mapJioCatalogTrack(jt), isYtVideo: false });
    }
  }
  if (ytmRes.status === 'fulfilled' && ytmRes.value) {
    for (const s of ytmRes.value.songs) {
      pool.push({ track: s, isYtVideo: false });
      ytmPlayableMatches.push(s);
    }
    for (const v of ytmRes.value.videos) {
      pool.push({ track: v, isYtVideo: true });
      ytmPlayableMatches.push(v);
    }
  }
  if (itunesRes.status === 'fulfilled' && itunesRes.value?.length) {
    for (const t of itunesRes.value) pool.push({ track: t, isYtVideo: false });
  }
  if (deezerRes.status === 'fulfilled' && deezerRes.value?.length) {
    for (const t of deezerRes.value) pool.push({ track: t, isYtVideo: false });
  }

  let ranked = evaluatePool(pool, q, false);

  // If no strong match yet (e.g. brand-new 2026 indie/regional/phonk release not yet indexed on music tabs),
  // query standard YouTube video search as a fallback.
  if (ranked.length === 0 || ranked[0]!.rawScore < 100) {
    const ytFallback = await fetchYouTubeVideoFallback(searchStr);
    if (ytFallback.length > 0) {
      for (const v of ytFallback) {
        pool.push({ track: v, isYtVideo: true });
        ytmPlayableMatches.push(v);
      }
      ranked = evaluatePool(pool, q, false);
    }
  }

  // Secondary careful relaxed pass for video uploads with slight duration drift (strictly guarded)
  if (ranked.length === 0) {
    ranked = evaluatePool(pool, q, true);
  }

  if (ranked.length === 0) {
    return {
      query: q,
      matched: null,
      score: 0,
      confidence: 'none',
      sourceLabel: 'Unmatched',
      alternatives: [],
    };
  }

  const best = ranked[0]!;
  const bestTrack: Track = { ...best.track };

  // Preserve clean imported metadata when matched to a noisy raw YouTube video title
  // (keeps player display crisp and enables accurate lyrics lookup)
  const rawTitleLooksNoisy =
    best.isYtVideo ||
    bestTrack.title.includes('|') ||
    bestTrack.title.length > Math.max(60, q.title.length * 1.8);
  if (q.title.trim() && rawTitleLooksNoisy) {
    bestTrack.title = q.title.trim();
  }
  if (q.artist.trim() && q.artist.toLowerCase() !== 'various artists' && best.isYtVideo) {
    bestTrack.artist = q.artist.trim();
    bestTrack.artists = q.artist
      .split(/\s*(?:,|&|\bfeat\.?|\bft\.?)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (bestTrack.artists.length === 0) bestTrack.artists = [q.artist.trim()];
  }
  if (
    q.album?.trim() &&
    (!bestTrack.album ||
      (typeof bestTrack.album === 'string' && bestTrack.album === 'Single') ||
      best.isYtVideo)
  ) {
    bestTrack.album = q.album.trim();
  }
  if (q.durationSec && q.durationSec > 0 && (!bestTrack.duration || best.isYtVideo)) {
    bestTrack.duration = q.durationSec;
    bestTrack.durationMs = q.durationSec * 1000;
  }

  // Prefer crisp square Spotify/Deezer album cover over 16:9 letterboxed YouTube video thumbnails
  if (q.coverUrl && (best.isYtVideo || !bestTrack.artworkUrl)) {
    bestTrack.artworkUrl = q.coverUrl;
    bestTrack.coverUrl = q.coverUrl;
  }

  // Preserve Spotify 30s preview fallback if catalog track has none
  if (!bestTrack.previewUrl && q.previewUrl) {
    bestTrack.previewUrl = q.previewUrl;
  }

  // Attach playable YouTube video ID to catalog tracks (JioSaavn/iTunes/Deezer/Spotify) when matched cleanly
  if (!bestTrack.sourceId || !/^[a-zA-Z0-9_-]{11}$/.test(bestTrack.sourceId)) {
    const matchingYt = evaluatePool(
      ytmPlayableMatches.map((t) => ({ track: t, isYtVideo: t.id.startsWith('yt_') })),
      {
        title: bestTrack.title,
        artist: getArtistName(bestTrack.artists || bestTrack.artist),
        durationSec: bestTrack.duration || q.durationSec || null,
      },
      false
    )[0];
    if (matchingYt?.track.sourceId) {
      bestTrack.sourceId = matchingYt.track.sourceId;
    }
  }

  const { score, confidence } = normalizeMatchConfidence(best.rawScore);

  const alternatives: Track[] = [];
  const altSeen = new Set<string>([bestTrack.id]);
  for (const cand of ranked.slice(1)) {
    if (alternatives.length >= 3) break;
    if (altSeen.has(cand.track.id)) continue;
    altSeen.add(cand.track.id);
    const altClone: Track = { ...cand.track };
    if (q.coverUrl && !altClone.artworkUrl) {
      altClone.artworkUrl = q.coverUrl;
      altClone.coverUrl = q.coverUrl;
    }
    alternatives.push(altClone);
  }

  return {
    query: q,
    matched: bestTrack,
    score,
    confidence,
    sourceLabel: best.sourceLabel,
    alternatives,
  };
}

async function resolveWithConcurrency(
  queries: ParsedImportTrack[],
  concurrency = 5
): Promise<ResolvedImportRow[]> {
  const results: ResolvedImportRow[] = new Array(queries.length);
  let cursor = 0;

  async function worker() {
    while (cursor < queries.length) {
      const idx = cursor++;
      const q = queries[idx]!;
      try {
        results[idx] = await resolveSingleTrack(q);
      } catch {
        results[idx] = {
          query: q,
          matched: null,
          score: 0,
          confidence: 'none',
          sourceLabel: 'Unmatched',
          alternatives: [],
        };
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, queries.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const mode = String(body?.mode || 'full').toLowerCase();

    // Batch resolve mode (used by the redesigned UI for fast progressive resolution of up to 100 tracks)
    if (mode === 'resolve') {
      const rawTracks: any[] = Array.isArray(body?.tracks) ? body.tracks : [];
      const sanitized: ParsedImportTrack[] = rawTracks
        .slice(0, 12)
        .map((t) => ({
          title: String(t?.title || '').trim(),
          artist: String(t?.artist || '').trim(),
          album: t?.album ? String(t.album).trim() : null,
          durationSec:
            typeof t?.durationSec === 'number' && t.durationSec > 0 ? Math.round(t.durationSec) : null,
          coverUrl: typeof t?.coverUrl === 'string' && t.coverUrl.trim() ? t.coverUrl.trim() : null,
          explicit: typeof t?.explicit === 'boolean' ? t.explicit : null,
          previewUrl: typeof t?.previewUrl === 'string' ? t.previewUrl : null,
          isrc: typeof t?.isrc === 'string' ? t.isrc : null,
          sourceVideoId:
            typeof t?.sourceVideoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(t.sourceVideoId)
              ? t.sourceVideoId
              : null,
        }))
        .filter((t) => Boolean(t.title));

      if (sanitized.length === 0) {
        return NextResponse.json({ resolved: [] });
      }

      const resolved = await resolveWithConcurrency(sanitized, 4);
      return NextResponse.json({ resolved });
    }

    // Extract metadata + tracks from URL or text (mode === 'extract' or 'full')
    const rawUrl = String(body?.url || '').trim();
    const rawText = String(body?.text || '').trim();
    const customTitle = String(body?.playlistName || '').trim();

    let extracted: ExtractedPlaylistPayload | null = null;

    if (rawUrl) {
      let targetUrl = rawUrl;
      let parsedUrl = parseImportUrl(targetUrl);

      if (parsedUrl?.platform === 'spotify' && parsedUrl.kind === 'shortlink') {
        targetUrl = await resolveSpotifyShortLink(targetUrl);
        parsedUrl = parseImportUrl(targetUrl);
      }

      if (parsedUrl?.platform === 'spotify' && parsedUrl.kind !== 'shortlink') {
        extracted = await fetchPublicSpotify(parsedUrl.kind, parsedUrl.id, parsedUrl.canonicalUrl);
      } else if (parsedUrl?.platform === 'youtube' && (parsedUrl.kind === 'playlist' || parsedUrl.kind === 'track')) {
        extracted = await fetchPublicYouTube(parsedUrl.kind, parsedUrl.id, parsedUrl.canonicalUrl);
      } else if (parsedUrl?.platform === 'deezer' && parsedUrl.kind !== 'shortlink') {
        extracted = await fetchPublicDeezer(parsedUrl.kind, parsedUrl.id, parsedUrl.canonicalUrl);
      }
    }

    if (!extracted && rawText) {
      const parsedText = parsePlainTrackList(rawText);
      if (parsedText.length > 0) {
        extracted = {
          playlistName: customTitle || 'Imported Mix',
          playlistSubtitle: `${parsedText.length} tracks • Custom List`,
          playlistCover: null,
          sourcePlatform: body?.sourcePlatform === 'file' ? 'file' : 'text',
          sourceUrl: null,
          totalRequested: parsedText.length,
          totalTruncated: parsedText.length >= MAX_IMPORT_TRACKS,
          tracks: parsedText,
        };
      }
    }

    if (!extracted || extracted.tracks.length === 0) {
      return NextResponse.json(
        {
          error: rawUrl
            ? 'Could not extract tracks from that link. Make sure the playlist is public (Spotify, YouTube Music, or Deezer), or paste track lines / upload a CSV instead.'
            : 'Paste a public Spotify, YouTube Music, or Deezer link, upload a CSV/M3U/JSON file, or paste track lines ("Title - Artist").',
        },
        { status: 400 }
      );
    }

    if (mode === 'extract') {
      return NextResponse.json(extracted);
    }

    // Backwards-compatible 'full' mode: extract and resolve up to 20 tracks in one request
    const resolved = await resolveWithConcurrency(extracted.tracks.slice(0, 20), 5);
    return NextResponse.json({
      playlistName: extracted.playlistName,
      playlistSubtitle: extracted.playlistSubtitle,
      playlistCover: extracted.playlistCover,
      sourcePlatform: extracted.sourcePlatform,
      sourceUrl: extracted.sourceUrl,
      totalRequested: extracted.totalRequested,
      totalTruncated: extracted.totalTruncated,
      resolved,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Playlist import failed' }, { status: 500 });
  }
}
