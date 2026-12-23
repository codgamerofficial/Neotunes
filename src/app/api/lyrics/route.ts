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

export const dynamic = 'force-dynamic';
export const preferredRegion = ['bom1', 'sin1'];

export interface LyricsProviderMeta {
  id: string;
  label: string;
}

export const ALL_LYRICS_PROVIDERS: LyricsProviderMeta[] = [
  { id: 'lrc_red', label: 'lrc.red (Apple Syllable)' },
  { id: 'bini_lyrics', label: 'BiniLyrics' },
  { id: 'lyrics_plus', label: 'LyricsPlus' },
  { id: 'unison', label: 'Unison' },
  { id: 'lrclib', label: 'LRCLIB' },
  { id: 'better_lyrics', label: 'BetterLyrics' },
  { id: 'better_lyrics_portato', label: 'BetterLyrics Portato' },
  { id: 'youtube_captions', label: 'YouTube Captions' },
];

function cleanTitle(raw: string): string {
  return (
    raw
      .replace(/\(.*?\)/g, ' ')
      .replace(/\[.*?\]/g, ' ')
      .replace(/\b(official\s+(?:video|audio|music\s+video|lyric\s+video)|full\s+(?:song|video)|video\s+song|song\s+promo|promo|lyrics?|audio|slowed\s*(?:&|\+|and)?\s*reverb|slowed|lo-?fi|reverb|8d|sped\s+up)\b/gi, ' ')
      .split(/[|/]/)[0]
      ?.replace(/\s+-\s+(?:official|lofi|lo-?fi|slowed|remix|acoustic).*$/i, '')
      .replace(/\s+-\s+.*$/, '')
      .replace(/\s+/g, ' ')
      .trim() || raw.trim()
  );
}

function cleanArtist(raw: string): string {
  const first = raw
    .split(/[,&]|feat\.|ft\.|\bwith\b|\bx\b|-|Topic/i)[0]
    ?.replace(/\b(official|vevo|music|records|youtube)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || '';
  if (/^(unknown artist|various artists|youtube|artist)$/i.test(first)) return '';
  return first;
}

function normStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LYRIC_VARIANT_TERMS = [
  'slowed',
  'reverb',
  'sped up',
  'nightcore',
  '8d',
  'live',
  'acoustic',
  'unplugged',
  'remix',
  'instrumental',
  'karaoke',
  'lofi',
  'lo fi',
  'cover',
];

function scoreLyricCandidate(
  candTitle: string | undefined,
  candArtist: string | undefined,
  candDurSec: number | undefined,
  targetTitle: string,
  targetArtist: string,
  targetDurationMs: number,
  rawTargetTitle = ''
): number {
  const cRaw = normStr(candTitle || '');
  const tRaw = normStr(rawTargetTitle || targetTitle);
  const cTitle = normStr(cleanTitle(candTitle || ''));
  const tTitle = normStr(targetTitle);
  if (!cTitle || !tTitle) return -1;

  // Reject version mismatches (e.g. Live/Remix/Slowed lyrics for a studio recording)
  for (const term of LYRIC_VARIANT_TERMS) {
    const re = new RegExp(`\\b${term}\\b`, 'i');
    if (re.test(tRaw) !== re.test(cRaw)) return -1;
  }

  // Check title containment or token match
  let score = 0;
  if (cTitle === tTitle) score += 60;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 45;
  else {
    const tTokens = tTitle.split(' ').filter((w) => w.length >= 2);
    const cTokens = new Set(cTitle.split(' '));
    const overlap = tTokens.filter((w) => cTokens.has(w)).length;
    if (tTokens.length === 0 || overlap / tTokens.length < 0.6) return -1;
    score += 30 * (overlap / tTokens.length);
  }

  // Validate artist if both exist (reject blatantly mismatched artists)
  const cArt = normStr(candArtist || '');
  const tArt = normStr(targetArtist || '');
  let matchesArtist = false;
  if (tArt && cArt) {
    const tArtWords = tArt.split(' ').filter((w) => w.length >= 2);
    matchesArtist =
      cArt.includes(tArt) ||
      tArt.includes(cArt) ||
      tArtWords.some((w) => cArt.includes(w));
    if (!matchesArtist) return -1;
    score += 30;
  }

  // Strict duration window so lyrics stay tightly locked to the exact master cut
  if (targetDurationMs > 0 && candDurSec && candDurSec > 0) {
    const diffSec = Math.abs(targetDurationMs / 1000 - candDurSec);
    const maxDiff = matchesArtist && score >= 75 ? 25 : 18;
    if (diffSec > maxDiff) return -1;
    score += Math.max(0, 28 - Math.min(28, diffSec * 1.4));
  }

  return score;
}

async function safeFetchText(url: string, timeoutMs = 2600): Promise<string | null> {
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
  album: string,
  rawTitle = ''
): Promise<RichLyricLine[] | null> {
  const secs = durationMs > 0 ? Math.round(durationMs / 1000) : 0;

  switch (id) {
    case 'bini_lyrics': {
      const qs = new URLSearchParams({ track: title, artist });
      if (album) qs.set('album', album);
      if (secs > 0) qs.set('duration', String(secs));
      const data = await safeFetchJson<{
        results?: Array<{ lyricsUrl?: string; isrc?: string; track_name?: string; artist_name?: string; duration?: number }>;
      }>(`https://lyrics-api.binimum.org/?${qs.toString()}`);
      const ranked = (data?.results || [])
        .map((r) => ({
          r,
          s: scoreLyricCandidate(r.track_name || title, r.artist_name, r.duration, title, artist, durationMs, rawTitle),
        }))
        .filter((x) => x.r.lyricsUrl && x.s >= 0)
        .sort((a, b) => b.s - a.s);
      const hit = ranked[0]?.r;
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
      const ranked = (data?.hits || [])
        .map((h) => ({
          h,
          s: scoreLyricCandidate(h.title, h.artist, h.duration, title, artist, durationMs, rawTitle),
        }))
        .filter((x) => x.h.isrc && x.s >= 0)
        .sort((a, b) => b.s - a.s);
      const hit = ranked[0]?.h;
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
      const mirrors = ['https://lyricsplus.binimum.org', 'https://lyricsplus.prjktla.my.id'];
      const qs = new URLSearchParams({ title, artist });
      if (secs > 0) qs.set('duration', String(secs));
      if (album) qs.set('album', album);
      try {
        return await Promise.any(
          mirrors.map(async (m) => {
            const data = await safeFetchJson<any>(`${m}/v2/lyrics/get?${qs.toString()}`, 2600);
            if (data?.metadata) {
              const s = scoreLyricCandidate(
                data.metadata.title,
                data.metadata.artist,
                data.metadata.duration ? data.metadata.duration / 1000 : undefined,
                title,
                artist,
                durationMs,
                rawTitle
              );
              if (s < 0) throw new Error('mismatch');
            }
            const parsed = parseLyricsPlusResponse(data);
            if (parsed.length) return parsed;
            throw new Error('empty');
          })
        );
      } catch {
        return null;
      }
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
        const yt = await Promise.race([
          getInnertube(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('yt-timeout')), 2200)),
        ]);
        const info = await Promise.race([
          yt.getBasicInfo(videoId),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('info-timeout')), 2200)),
        ]);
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
          if (!txt || txt === '\n' || /^\[?(music|applause|laughter)\]?$/i.test(txt)) continue;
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
        const qs = new URLSearchParams({ artist_name: artist, track_name: title });
        if (secs > 0) qs.set('duration', String(secs));
        if (album) qs.set('album_name', album);
        const exact = await safeFetchJson<any>(`https://lrclib.net/api/get?${qs.toString()}`);
        if (exact && !exact.instrumental) {
          const exactScore = scoreLyricCandidate(
            exact.trackName,
            exact.artistName,
            exact.duration,
            title,
            artist,
            durationMs,
            rawTitle
          );
          if (exactScore >= 0) {
            if (exact.syncedLyrics) return parseLrcLyrics(exact.syncedLyrics);
            if (exact.plainLyrics) return parsePlainLyrics(exact.plainLyrics, durationMs);
          }
        }
      }
      const list = await safeFetchJson<any[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${artist} ${title}`.trim())}`
      );
      const ranked = (Array.isArray(list) ? list : [])
        .filter((r) => !r.instrumental && (r.syncedLyrics || r.plainLyrics))
        .map((r) => ({
          r,
          s:
            scoreLyricCandidate(r.trackName, r.artistName, r.duration, title, artist, durationMs, rawTitle) +
            (r.syncedLyrics ? 40 : 0),
        }))
        .filter((x) => x.s >= 40 || (x.s >= 0 && !x.r.syncedLyrics))
        .sort((a, b) => b.s - a.s);
      const hit = ranked[0]?.r;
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

  const preferSyllable = searchParams.get('preferSyllable') !== '0';

  const requestedOrder = forcedProvider
    ? [forcedProvider]
    : orderParam
      ? orderParam.split(',').filter(Boolean)
      : ['lrc_red', 'bini_lyrics', 'lyrics_plus', 'lrclib', 'unison', 'youtube_captions'];

  // Query all providers with strict per-provider timeout cap so slow mirrors never stall fast results
  const settled = await Promise.all(
    requestedOrder.map(async (pid) => {
      try {
        const rawLines = await Promise.race([
          queryProvider(pid, title, artist, durationMs, videoId, album, rawTitle),
          new Promise<null>((res) => setTimeout(() => res(null), 3400)),
        ]);
        if (!rawLines || rawLines.length === 0) return null;
        return { pid, lines: rawLines, timingKind: detectTimingKind(rawLines) };
      } catch {
        return null;
      }
    })
  );

  const candidates = settled.filter(
    (item): item is { pid: string; lines: RichLyricLine[]; timingKind: 'syllable' | 'line' | 'plain' } => Boolean(item)
  );

  if (forcedProvider && candidates[0]) {
    return buildLyricsResponse(candidates[0].pid, candidates[0].timingKind, candidates[0].lines);
  }

  const bestSyllable = candidates.find((c) => c.timingKind === 'syllable');
  const bestLine = candidates.find((c) => c.timingKind === 'line');
  const bestPlain = candidates.find((c) => c.timingKind === 'plain');

  if (preferSyllable) {
    if (bestSyllable) return buildLyricsResponse(bestSyllable.pid, 'syllable', bestSyllable.lines);
    if (bestLine) return buildLyricsResponse(bestLine.pid, 'line', bestLine.lines);
  } else {
    const firstSynced = candidates.find((c) => c.timingKind !== 'plain');
    if (firstSynced) return buildLyricsResponse(firstSynced.pid, firstSynced.timingKind, firstSynced.lines);
  }

  if (bestPlain) {
    return buildLyricsResponse(bestPlain.pid, 'plain', bestPlain.lines);
  }

  return NextResponse.json({
    providerId: null,
    providerLabel: null,
    timingKind: 'plain',
    isSynced: false,
    richLines: [],
    lyrics: null,
    availableProviders: ALL_LYRICS_PROVIDERS,
  });
}

function buildLyricsResponse(pid: string, timingKind: 'syllable' | 'line' | 'plain', rawLines: RichLyricLine[]) {
  const richLines = timingKind === 'plain' ? rawLines : withInstrumentalGaps(rawLines);
  const meta = ALL_LYRICS_PROVIDERS.find((p) => p.id === pid) || { id: pid, label: pid };
  const label = timingKind === 'plain' ? `${meta.label} (Unsynced)` : meta.label;

  const legacyLines = richLines
    .filter((l) => !l.isGap)
    .map((l) => ({
      time: l.timeMs / 1000,
      text: l.text,
    }));

  return NextResponse.json({
    providerId: meta.id,
    providerLabel: label,
    timingKind,
    isSynced: timingKind !== 'plain',
    richLines,
    lyrics: legacyLines,
    availableProviders: ALL_LYRICS_PROVIDERS,
  });
}
