import type { Track } from '@/types';

export type ImportSourcePlatform = 'spotify' | 'youtube' | 'deezer' | 'text' | 'file';

export interface ParsedImportTrack {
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

export interface ExtractedPlaylistPayload {
  playlistName: string;
  playlistSubtitle: string;
  playlistCover: string | null;
  sourcePlatform: ImportSourcePlatform;
  sourceUrl: string | null;
  totalRequested: number;
  totalTruncated: boolean;
  tracks: ParsedImportTrack[];
}

export interface ResolvedImportRow {
  query: ParsedImportTrack;
  matched: Track | null;
  score: number;
  confidence: 'exact' | 'high' | 'medium' | 'low' | 'none';
  sourceLabel: string;
  alternatives: Track[];
}

export interface ParsedImportUrl {
  platform: 'spotify' | 'youtube' | 'deezer';
  kind: 'playlist' | 'album' | 'track' | 'shortlink';
  id: string;
  canonicalUrl: string;
}

export const MAX_IMPORT_TRACKS = 100;

export function parseImportUrl(rawInput: string): ParsedImportUrl | null {
  const input = String(rawInput || '').trim();
  if (!input) return null;

  // Spotify URI: spotify:playlist:ID / spotify:album:ID / spotify:track:ID
  const spotifyUri = input.match(/^spotify:(playlist|album|track):([a-zA-Z0-9]+)$/);
  if (spotifyUri) {
    const kind = spotifyUri[1] as 'playlist' | 'album' | 'track';
    const id = spotifyUri[2]!;
    return {
      platform: 'spotify',
      kind,
      id,
      canonicalUrl: `https://open.spotify.com/${kind}/${id}`,
    };
  }

  // Spotify short links: spotify.link/... or spoti.fi/...
  const spotifyShort = input.match(/^https?:\/\/(?:www\.)?(spotify\.link|spoti\.fi)\/[a-zA-Z0-9_-]+/i);
  if (spotifyShort) {
    return {
      platform: 'spotify',
      kind: 'shortlink',
      id: input,
      canonicalUrl: input,
    };
  }

  // Spotify web URL (supports /intl-en/, ?si=..., &utm_source=whatsapp, etc.)
  const spotifyWeb = input.match(
    /open\.spotify\.com\/(?:embed\/)?(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album|track)\/([a-zA-Z0-9]+)/i
  );
  if (spotifyWeb) {
    const kind = spotifyWeb[1]!.toLowerCase() as 'playlist' | 'album' | 'track';
    const id = spotifyWeb[2]!;
    return {
      platform: 'spotify',
      kind,
      id,
      canonicalUrl: `https://open.spotify.com/${kind}/${id}`,
    };
  }

  // YouTube / YouTube Music playlist URL
  const ytPlaylist = input.match(
    /(?:music\.)?(?:www\.)?(?:youtube\.com|youtu\.be)\/.*[?&]list=([a-zA-Z0-9_-]+)/i
  );
  if (ytPlaylist && ytPlaylist[1]) {
    const id = ytPlaylist[1];
    return {
      platform: 'youtube',
      kind: 'playlist',
      id,
      canonicalUrl: `https://music.youtube.com/playlist?list=${id}`,
    };
  }

  // YouTube / YouTube Music single video/track URL
  const ytTrack = input.match(
    /(?:music\.)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  if (ytTrack && ytTrack[1]) {
    const id = ytTrack[1];
    return {
      platform: 'youtube',
      kind: 'track',
      id,
      canonicalUrl: `https://music.youtube.com/watch?v=${id}`,
    };
  }

  // Deezer URL
  const deezer = input.match(
    /deezer\.com\/(?:[a-z]{2}\/)?(playlist|album|track)\/(\d+)/i
  );
  if (deezer) {
    const kind = deezer[1]!.toLowerCase() as 'playlist' | 'album' | 'track';
    const id = deezer[2]!;
    return {
      platform: 'deezer',
      kind,
      id,
      canonicalUrl: `https://www.deezer.com/${kind}/${id}`,
    };
  }

  return null;
}

export function describeImportUrl(rawInput: string): string | null {
  const parsed = parseImportUrl(rawInput);
  if (!parsed) return null;
  if (parsed.kind === 'shortlink') return 'Spotify Short Link';
  const platLabel =
    parsed.platform === 'spotify'
      ? 'Spotify'
      : parsed.platform === 'youtube'
        ? 'YouTube Music'
        : 'Deezer';
  const kindLabel =
    parsed.kind === 'playlist'
      ? 'Playlist'
      : parsed.kind === 'album'
        ? 'Album'
        : 'Track';
  return `${platLabel} ${kindLabel}`;
}

function pickLargestImage(sources: unknown): string | null {
  if (!Array.isArray(sources) || sources.length === 0) return null;
  let bestUrl: string | null = null;
  let bestArea = -1;
  for (const s of sources) {
    const url = typeof (s as any)?.url === 'string' ? (s as any).url.trim() : '';
    if (!url) continue;
    const w = Number((s as any)?.maxWidth || (s as any)?.width || 0);
    const h = Number((s as any)?.maxHeight || (s as any)?.height || w || 0);
    const area = w * h;
    if (area > bestArea || !bestUrl) {
      bestArea = area;
      bestUrl = url;
    }
  }
  return bestUrl;
}

export function parseSpotifyEmbedEntity(entity: any, sourceUrl?: string | null): ExtractedPlaylistPayload | null {
  if (!entity || typeof entity !== 'object') return null;

  const name = String(entity?.name || entity?.title || 'Spotify Collection').trim();
  const isSingleTrack = entity?.type === 'track' && !Array.isArray(entity?.trackList);
  const cover =
    pickLargestImage(entity?.coverArt?.sources) ||
    pickLargestImage(entity?.visualIdentity?.image) ||
    pickLargestImage(entity?.images) ||
    null;

  const entityArtists = Array.isArray(entity?.artists)
    ? entity.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
    : '';
  const subtitle = String(entity?.subtitle || entityArtists || 'Spotify').trim();

  const rawTracks: any[] = Array.isArray(entity?.trackList)
    ? entity.trackList
    : isSingleTrack || entity?.title || entity?.name
      ? [
          {
            title: entity?.title || entity?.name,
            subtitle: entityArtists || entity?.subtitle || '',
            duration: entity?.duration || 0,
            isExplicit: entity?.isExplicit,
            audioPreview: entity?.audioPreview,
            coverUrl: cover,
          },
        ]
      : [];

  const allParsed: ParsedImportTrack[] = rawTracks
    .map((t: any) => ({
      title: String(t?.title || t?.name || '').trim(),
      artist: String(t?.subtitle || (Array.isArray(t?.artists) ? t.artists.map((a: any) => a?.name).filter(Boolean).join(', ') : '') || '').trim(),
      album: entity?.type === 'album' ? name : null,
      durationSec: typeof t?.duration === 'number' && t.duration > 0 ? Math.round(t.duration / 1000) : null,
      coverUrl: t?.coverUrl || (entity?.type === 'album' || isSingleTrack ? cover : null),
      explicit: typeof t?.isExplicit === 'boolean' ? t.isExplicit : null,
      previewUrl: typeof t?.audioPreview?.url === 'string' ? t.audioPreview.url : null,
    }))
    .filter((t) => Boolean(t.title));

  if (allParsed.length === 0) return null;

  return {
    playlistName: name,
    playlistSubtitle: subtitle,
    playlistCover: cover,
    sourcePlatform: 'spotify',
    sourceUrl: sourceUrl || null,
    totalRequested: allParsed.length,
    totalTruncated: allParsed.length > MAX_IMPORT_TRACKS,
    tracks: allParsed.slice(0, MAX_IMPORT_TRACKS),
  };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseCsvTracks(text: string): ParsedImportTrack[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]!).map((h) => h.toLowerCase().trim());
  const findCol = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const titleCol = findCol([/^track name$/, /^title$/, /^song$/, /^name$/]);
  const artistCol = findCol([/artist name/, /^artists?$/, /^performer$/]);
  const albumCol = findCol([/^album name$/, /^album$/]);
  const durMsCol = findCol([/duration.*ms/, /^duration_ms$/]);
  const durSecCol = findCol([/^duration(\s*\(s(ec)?\))?$/]);
  const isrcCol = findCol([/^isrc$/]);

  if (titleCol === -1) return [];

  const out: ParsedImportTrack[] = [];
  for (let i = 1; i < lines.length && out.length < MAX_IMPORT_TRACKS; i++) {
    const cols = splitCsvLine(lines[i]!);
    const title = (cols[titleCol] || '').trim();
    if (!title) continue;
    const rawArtist = artistCol >= 0 ? (cols[artistCol] || '').trim() : '';
    const artist = rawArtist.replace(/;/g, ', ');
    const album = albumCol >= 0 ? (cols[albumCol] || '').trim() || null : null;
    let durationSec: number | null = null;
    if (durMsCol >= 0 && cols[durMsCol]) {
      const ms = Number(cols[durMsCol]);
      if (Number.isFinite(ms) && ms > 0) durationSec = Math.round(ms / 1000);
    } else if (durSecCol >= 0 && cols[durSecCol]) {
      const s = Number(cols[durSecCol]);
      if (Number.isFinite(s) && s > 0) durationSec = s > 1800 ? Math.round(s / 1000) : Math.round(s);
    }
    const isrc = isrcCol >= 0 ? (cols[isrcCol] || '').trim() || null : null;
    out.push({ title, artist, album, durationSec, isrc });
  }
  return out;
}

export function parseM3uTracks(text: string): ParsedImportTrack[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const out: ParsedImportTrack[] = [];
  for (const raw of lines) {
    if (out.length >= MAX_IMPORT_TRACKS) break;
    const line = raw.trim();
    if (!line.startsWith('#EXTINF:')) continue;
    const commaIdx = line.indexOf(',');
    if (commaIdx === -1) continue;
    const meta = line.slice(8, commaIdx).trim();
    const label = line.slice(commaIdx + 1).trim();
    const durNum = Number(meta.split(/\s+/)[0]);
    const durationSec = Number.isFinite(durNum) && durNum > 0 ? Math.round(durNum) : null;
    const sep = label.split(/\s+[-–—]\s+/);
    if (sep.length >= 2) {
      out.push({
        artist: sep[0]!.trim(),
        title: sep.slice(1).join(' - ').trim(),
        durationSec,
      });
    } else if (label) {
      out.push({ title: label, artist: '', durationSec });
    }
  }
  return out;
}

export function parseJsonTracks(text: string): { name?: string; tracks: ParsedImportTrack[] } {
  const parsed = JSON.parse(text);
  const name = !Array.isArray(parsed) && typeof parsed?.name === 'string' ? parsed.name.trim() : undefined;
  const items: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.tracks)
      ? parsed.tracks
      : [];

  const tracks = items
    .slice(0, MAX_IMPORT_TRACKS)
    .map((item): ParsedImportTrack => {
      if (typeof item === 'string') {
        const parts = item.split(/\s+[-–—]\s+/);
        return parts.length >= 2
          ? { title: parts[0]!.trim(), artist: parts.slice(1).join(' - ').trim() }
          : { title: item.trim(), artist: '' };
      }
      const title = String(item?.title || item?.name || '').trim();
      const artist =
        typeof item?.artist === 'string'
          ? item.artist.trim()
          : typeof item?.artist?.name === 'string'
            ? item.artist.name.trim()
            : Array.isArray(item?.artists)
              ? item.artists.map((a: any) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean).join(', ')
              : '';
      const rawDurMs = Number(item?.durationMs || item?.duration_ms || 0);
      const rawDur = Number(item?.duration || 0);
      const durationSec =
        rawDurMs > 0
          ? Math.round(rawDurMs / 1000)
          : rawDur > 0
            ? rawDur > 1800
              ? Math.round(rawDur / 1000)
              : Math.round(rawDur)
            : null;
      return {
        title,
        artist,
        album: typeof item?.album === 'string' ? item.album : item?.album?.name || null,
        durationSec,
        isrc: typeof item?.isrc === 'string' ? item.isrc : null,
      };
    })
    .filter((t) => Boolean(t.title));

  return { name, tracks };
}

export function parsePlainTrackList(text: string): ParsedImportTrack[] {
  const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  // Auto-detect JSON
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const jsonParsed = parseJsonTracks(trimmed);
      if (jsonParsed.tracks.length > 0) return jsonParsed.tracks;
    } catch {}
  }

  // Auto-detect M3U / M3U8
  if (trimmed.includes('#EXTINF:')) {
    const m3u = parseM3uTracks(trimmed);
    if (m3u.length > 0) return m3u;
  }

  // Auto-detect CSV (Exportify / Soundiiz / TuneMyMusic)
  const firstLine = trimmed.split(/\r?\n/)[0] || '';
  if (firstLine.includes(',') && /(track\s*name|artist\s*name|title.*artist|song.*artist)/i.test(firstLine)) {
    const csv = parseCsvTracks(trimmed);
    if (csv.length > 0) return csv;
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .slice(0, MAX_IMPORT_TRACKS)
    .map((line) => {
      // Tab-separated "Title\tArtist"
      if (line.includes('\t')) {
        const cols = line.split('\t').map((c) => c.trim()).filter(Boolean);
        if (cols.length >= 2) {
          return { title: cols[0]!, artist: cols[1]!, album: cols[2] || null };
        }
      }
      // "Title - Artist" / "Title – Artist" / "Title — Artist"
      const dashParts = line.split(/\s+[-–—]\s+/);
      if (dashParts.length >= 2) {
        return { title: dashParts[0]!.trim(), artist: dashParts.slice(1).join(' ').trim() };
      }
      // "Title by Artist"
      const byParts = line.split(/\s+by\s+/i);
      if (byParts.length >= 2) {
        return { title: byParts[0]!.trim(), artist: byParts.slice(1).join(' ').trim() };
      }
      return { title: line, artist: '' };
    })
    .filter((t) => Boolean(t.title));
}

export function normalizeMatchConfidence(
  rawScore: number | null
): { score: number; confidence: 'exact' | 'high' | 'medium' | 'low' | 'none' } {
  if (rawScore === null || !Number.isFinite(rawScore) || rawScore <= 0) {
    return { score: 0, confidence: 'none' };
  }
  // TrackMatcher max theoretical score: 100 exact + 25 artist + 40 dur + 30 album + 15 explicit = 210
  // Typical strong match without album/explicit: 100 + 25 + 40 = 165
  const pct = Math.max(40, Math.min(100, Math.round((rawScore / 155) * 100)));
  if (rawScore >= 135) return { score: Math.min(100, Math.max(94, pct)), confidence: 'exact' };
  if (rawScore >= 105) return { score: Math.min(93, Math.max(82, pct)), confidence: 'high' };
  if (rawScore >= 75) return { score: Math.min(81, Math.max(66, pct)), confidence: 'medium' };
  return { score: Math.min(65, Math.max(45, pct)), confidence: 'low' };
}

export function formatDurationShort(sec?: number | null): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getSourceDisplayLabel(track: Track | null): string {
  if (!track) return 'Unmatched';
  const src = String(track.source || '').toLowerCase();
  const id = String(track.id || '');
  if (src === 'jiosaavn' || id.startsWith('jio_')) return 'JioSaavn 320k';
  if (id.startsWith('ytm_')) return 'YouTube Music';
  if (src === 'youtube' || id.startsWith('yt_')) return 'YouTube';
  if (src === 'spotify' || id.startsWith('spotify:')) return 'Spotify';
  if (src === 'deezer' || id.startsWith('dz_')) return 'Deezer';
  if (src === 'itunes' || id.startsWith('itunes_')) return 'iTunes';
  return 'Hi-Res Catalog';
}

export function exportTracksToCsv(tracks: Track[]): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Track Name', 'Artist Name(s)', 'Album Name', 'Duration (ms)', 'Source', 'ID'].join(',');
  const rows = tracks.map((t) => {
    const artist = Array.isArray(t.artists)
      ? t.artists.map((a) => (typeof a === 'string' ? a : (a as any)?.name || '')).filter(Boolean).join(', ')
      : typeof t.artist === 'string'
        ? t.artist
        : t.artist?.name || '';
    const album = typeof t.album === 'string' ? t.album : t.album?.name || '';
    const durMs = t.durationMs || (t.duration ? t.duration * 1000 : 0);
    return [esc(t.title), esc(artist), esc(album), esc(durMs), esc(t.source || ''), esc(t.id)].join(',');
  });
  return [header, ...rows].join('\n');
}

export function exportTracksToM3u(playlistName: string, tracks: Track[]): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${playlistName}`];
  for (const t of tracks) {
    const artist = Array.isArray(t.artists)
      ? t.artists.map((a) => (typeof a === 'string' ? a : (a as any)?.name || '')).filter(Boolean).join(', ')
      : typeof t.artist === 'string'
        ? t.artist
        : t.artist?.name || 'Unknown';
    const dur = Math.round(t.duration || (t.durationMs ? t.durationMs / 1000 : 0));
    lines.push(`#EXTINF:${dur},${artist} - ${t.title}`);
    lines.push(`neotunes://track/${t.id}`);
  }
  return lines.join('\n');
}
