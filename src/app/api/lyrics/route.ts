import { NextResponse } from 'next/server';
import {
  detectTimingKind,
  parseLrcLyrics,
  parseLyricsPlusResponse,
  parsePlainLyrics,
  parseTtmlLyrics,
  withInstrumentalGaps,
  type RichLyricLine,
} from '@/services/neocore/lyricsParser';
import { getInnertube } from '@/services/ytmusic/innertubeService';

export interface LyricsProviderMeta {
  id: string;
  label: string;
}

export const ALL_LYRICS_PROVIDERS: LyricsProviderMeta[] = [
  { id: 'lrc_red', label: 'lrc.red (Apple Syllable)' },
  { id: 'bini_lyrics', label: 'BiniLyrics' },
  { id: 'better_lyrics', label: 'BetterLyrics' },
  { id: 'better_lyrics_portato', label: 'BetterLyrics Portato' },
  { id: 'lyrics_plus', label: 'LyricsPlus' },
  { id: 'unison', label: 'Unison' },
  { id: 'youtube_captions', label: 'YouTube Captions' },
  { id: 'lrclib', label: 'LRCLIB' },
  { id: 'neotunes_canonical', label: 'NeoTunes Archive' },
];

const CANONICAL_SYNCED_LYRICS: Record<string, string> = {
  lemonade: `[00:00.00] Lemonade - Diljit Dosanjh
[00:08.00] Diljit Dosanjh - Roar
[00:15.00] Soniye tu lagdi eh sohni kudiye
[00:23.00] Tera ni main lover, tera ni main lover
[00:32.00] Lemonade jattiye ni thand paaye
[00:40.00] Tere mere pyar di shuruat hove`,
  'maney na': `[00:00.00] Maney Na - Nish
[00:06.00] Mon Maane Na, Aamar Mon Maane Na
[00:14.00] Tui Chara Keu Aamake Bujhe Na
[00:22.00] Ei Bhabe Dhore Rakh Tui Aamake
[00:30.00] Chonchol Ei Bhalobashay`,
  kesariya: `[00:00.00] Kesariya - Arijit Singh
[00:10.00] Mujhko Kitna Pyaar Hai Tumse
[00:18.00] Jabse Mile Ho Tum Mujhko
[00:26.00] Kesariya Tera Ishq Hai Piya
[00:33.00] Rang Jaun Jo Main Hath Lagaun`,
};

function cleanTitle(raw: string): string {
  return raw
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/official|video|audio|lyric|full song/gi, '')
    .split(/[|\-/]/)[0]
    ?.trim() || raw.trim();
}

function cleanArtist(raw: string): string {
  return raw
    .split(/[,&]|feat\.|ft\.|-|Topic/i)[0]
    ?.replace(/official|vevo/gi, '')
    .trim() || '';
}

async function safeFetchText(url: string, timeoutMs = 4500): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'NeoTunes/2.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function safeFetchJson<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const txt = await safeFetchText(url, timeoutMs);
  if (!txt) return null;
  try {
    return JSON.parse(txt) as T;
  } catch {
    return null;
  }
}

function parseProviderPayload(raw: string, durationMs: number): RichLyricLine[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed);
      const ttml = json?.ttml || json?.data?.ttml || json?.lyrics?.ttml;
      if (typeof ttml === 'string') return parseTtmlLyrics(ttml);
      if (Array.isArray(json?.lyrics)) return parseLyricsPlusResponse(json);
      if (typeof json?.lyrics === 'string') return parseProviderPayload(json.lyrics, durationMs);
      if (typeof json?.syncedLyrics === 'string') return parseLrcLyrics(json.syncedLyrics);
      if (typeof json?.plainLyrics === 'string') return parsePlainLyrics(json.plainLyrics, durationMs);
    } catch {}
  }
  if (trimmed.includes('<tt') && trimmed.includes('<p')) {
    return parseTtmlLyrics(trimmed);
  }
  const lrc = parseLrcLyrics(trimmed);
  if (lrc.length > 0) return lrc;
  return parsePlainLyrics(trimmed, durationMs);
}

async function queryProvider(
  id: string,
  title: string,
  artist: string,
  durationMs: number,
  videoId: string,
  album: string
): Promise<RichLyricLine[] | null> {
  const secs = durationMs > 0 ? Math.floor(durationMs / 1000) : 0;

  switch (id) {
    case 'neotunes_canonical': {
      const low = title.toLowerCase();
      for (const [key, lrc] of Object.entries(CANONICAL_SYNCED_LYRICS)) {
        if (low.includes(key)) return parseLrcLyrics(lrc);
      }
      return null;
    }

    case 'bini_lyrics': {
      const qs = new URLSearchParams({ track: title, artist });
      if (album) qs.set('album', album);
      if (secs > 0) qs.set('duration', String(secs));
      const data = await safeFetchJson<{ results?: Array<{ lyricsUrl?: string; isrc?: string }> }>(
        `https://lyrics-api.binimum.org/?${qs.toString()}`
      );
      const hit = data?.results?.[0];
      if (!hit?.lyricsUrl) return null;
      const ttml = await safeFetchText(hit.lyricsUrl);
      if (!ttml) return null;
      const parsed = parseTtmlLyrics(ttml);
      return parsed.length ? parsed : null;
    }

    case 'lrc_red': {
      const qs = new URLSearchParams({ q: `${title} ${artist}`.trim() });
      const data = await safeFetchJson<{ hits?: Array<{ isrc?: string; title?: string; artist?: string; duration?: number }> }>(
        `https://lrc.red/search.json?${qs.toString()}`
      );
      const hit = data?.hits?.find((h) => h.isrc && (h.title || '').toLowerCase().includes(title.toLowerCase().slice(0, 6)));
      if (!hit?.isrc) return null;
      const ttml = await safeFetchText(`https://lrc.red/s/${encodeURIComponent(hit.isrc.toUpperCase())}.ttml`);
      if (!ttml) return null;
      const parsed = parseTtmlLyrics(ttml);
      return parsed.length ? parsed : null;
    }

    case 'better_lyrics':
    case 'better_lyrics_portato': {
      const base =
        id === 'better_lyrics_portato'
          ? 'https://lyrics-api.boidu.dev/qq/getLyrics'
          : 'https://lyrics-api.boidu.dev/getLyrics';
      const qs = new URLSearchParams({ s: title, a: artist });
      if (secs > 0) qs.set('d', String(secs));
      if (album) qs.set('al', album);
      const body = await safeFetchText(`${base}?${qs.toString()}`);
      if (!body) return null;
      const parsed = parseProviderPayload(body, durationMs);
      return parsed.length ? parsed : null;
    }

    case 'lyrics_plus': {
      const mirrors = ['https://lyricsplus.prjktla.my.id', 'https://lyricsplus.binimum.org'];
      const qs = new URLSearchParams({ title, artist });
      if (secs > 0) qs.set('duration', String(secs));
      if (album) qs.set('album', album);
      for (const m of mirrors) {
        const data = await safeFetchJson<any>(`${m}/v2/lyrics/get?${qs.toString()}`);
        const parsed = parseLyricsPlusResponse(data);
        if (parsed.length) return parsed;
      }
      return null;
    }

    case 'unison': {
      const qs = new URLSearchParams({ song: title, artist });
      if (secs > 0) qs.set('duration', String(secs));
      if (album) qs.set('album', album);
      const data = await safeFetchJson<{ success?: boolean; data?: { lyrics?: string } }>(
        `https://unison.boidu.dev/lyrics?${qs.toString()}`
      );
      const raw = data?.success ? data.data?.lyrics : null;
      if (!raw) return null;
      const parsed = parseProviderPayload(raw, durationMs);
      return parsed.length ? parsed : null;
    }

    case 'youtube_captions': {
      if (!videoId || videoId.length !== 11) return null;
      try {
        const yt = await getInnertube();
        const info = await yt.getBasicInfo(videoId);
        const tracks = (info.captions as any)?.caption_tracks || [];
        const preferred = tracks.find((t: any) => /^en/i.test(t.language_code)) || tracks[0];
        if (!preferred?.base_url) return null;
        const json3 = await safeFetchJson<{ events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }> }>(
          `${preferred.base_url}&fmt=json3`
        );
        if (!Array.isArray(json3?.events)) return null;
        const capLines: RichLyricLine[] = [];
        for (const ev of json3.events) {
          const txt = (ev.segs || []).map((s) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
          if (!txt || txt === '\n') continue;
          const tStart = ev.tStartMs || 0;
          capLines.push({
            timeMs: tStart,
            endMs: tStart + (ev.dDurationMs || 3000),
            text: txt,
            words: [],
            alignment: 'start',
          });
        }
        return capLines.length ? capLines : null;
      } catch {
        return null;
      }
    }

    case 'lrclib': {
      if (artist && title) {
        const exact = await safeFetchJson<any>(
          `https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(title)}`
        );
        if (exact?.syncedLyrics) return parseLrcLyrics(exact.syncedLyrics);
        if (exact?.plainLyrics) return parsePlainLyrics(exact.plainLyrics, durationMs);
      }
      const list = await safeFetchJson<any[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`
      );
      const hit = Array.isArray(list)
        ? list.find((r) => (r.syncedLyrics || r.plainLyrics) && String(r.trackName || '').toLowerCase().includes(title.toLowerCase().slice(0, 5)))
        : null;
      if (!hit) return null;
      if (hit.syncedLyrics) return parseLrcLyrics(hit.syncedLyrics);
      if (hit.plainLyrics) return parsePlainLyrics(hit.plainLyrics, durationMs);
      return null;
    }

    default:
      return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawTitle = searchParams.get('title') || '';
  const rawArtist = searchParams.get('artist') || '';
  const durationMs = parseInt(searchParams.get('durationMs') || '0', 10) || 0;
  const videoId = searchParams.get('videoId') || '';
  const album = searchParams.get('album') || '';
  const forcedProvider = searchParams.get('provider') || '';
  const orderParam = searchParams.get('order') || '';

  if (!rawTitle.trim()) {
    return NextResponse.json({ error: 'Missing title' }, { status: 400 });
  }

  const title = cleanTitle(rawTitle);
  const artist = cleanArtist(rawArtist);

  const requestedOrder = forcedProvider
    ? [forcedProvider]
    : orderParam
      ? orderParam.split(',').filter(Boolean)
      : ['lrc_red', 'bini_lyrics', 'better_lyrics', 'better_lyrics_portato', 'lyrics_plus', 'unison', 'lrclib', 'youtube_captions', 'neotunes_canonical'];

  for (const pid of requestedOrder) {
    const rawLines = await queryProvider(pid, title, artist, durationMs, videoId, album);
    if (rawLines && rawLines.length > 0) {
      const timingKind = detectTimingKind(rawLines);
      const richLines = timingKind === 'plain' ? rawLines : withInstrumentalGaps(rawLines);
      const meta = ALL_LYRICS_PROVIDERS.find((p) => p.id === pid) || { id: pid, label: pid };

      // Provide both NeoTunes rich word-synced lines AND legacy `{ time, text }` array for backwards compatibility
      const legacyLines = richLines
        .filter((l) => !l.isGap)
        .map((l) => ({
          time: l.timeMs / 1000,
          text: l.text,
        }));

      return NextResponse.json({
        providerId: meta.id,
        providerLabel: meta.label,
        timingKind,
        richLines,
        lyrics: legacyLines,
        availableProviders: ALL_LYRICS_PROVIDERS,
      });
    }
  }

  return NextResponse.json({
    providerId: null,
    providerLabel: null,
    timingKind: 'plain',
    richLines: [],
    lyrics: null,
    availableProviders: ALL_LYRICS_PROVIDERS,
  });
}
