import { NextResponse } from 'next/server';
import { getInnertube } from '@/services/ytmusic/innertubeService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const preferredRegion = ['bom1', 'sin1'];

interface CachedAudioStream {
  url: string;
  mimeType: string;
  contentLength: number | null;
  userAgent: string;
  expiresAt: number;
}

const IOS_USER_AGENT =
  'com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)';
const ANDROID_VR_USER_AGENT =
  'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';
const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

// Global cache survives hot reloads & keeps range scrubbing instantaneous
const globalStreamCache: Map<string, CachedAudioStream> =
  (globalThis as any).__neotunes_audio_stream_cache__ || new Map<string, CachedAudioStream>();
(globalThis as any).__neotunes_audio_stream_cache__ = globalStreamCache;

function normalizeMatchText(raw: string): string {
  return String(raw || '')
    .replace(/&amp;/gi, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\([^)]*(official|video|audio|lyric|lyrics|status|full|hd|4k|Visualizer)[^)]*\)/gi, ' ')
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

function isJioSaavnMatchGood(
  queryTitle: string,
  queryArtist: string,
  candSong: string,
  candArtists: string
): boolean {
  const normQ = normalizeMatchText(queryTitle);
  const normC = normalizeMatchText(candSong);
  if (!normQ || !normC) return false;

  // Guard against accidental remix/lofi/slowed/cover substitution when user wants original
  const variantFlags = ['remix', 'lofi', 'lo-fi', 'slowed', 'reverb', '8d', 'cover', 'karaoke', 'instrumental'];
  for (const flag of variantFlags) {
    if (candSong.toLowerCase().includes(flag) && !queryTitle.toLowerCase().includes(flag)) {
      return false;
    }
  }

  const qTokens = tokenize(queryTitle);
  const cTokens = new Set(tokenize(candSong));
  const matched = qTokens.filter((t) => cTokens.has(t)).length;
  const titleRatio = qTokens.length > 0 ? matched / qTokens.length : 0;

  if (titleRatio < 0.75 && !normC.includes(normQ) && !normQ.includes(normC)) {
    return false;
  }

  const cleanArtist = normalizeMatchText(queryArtist);
  if (cleanArtist && !['youtube', 'various artists', 'unknown artist'].includes(cleanArtist)) {
    const aTokens = tokenize(queryArtist);
    const candArtNorm = normalizeMatchText(candArtists);
    if (aTokens.length > 0) {
      const artistHit = aTokens.some((t) => t.length >= 3 && candArtNorm.includes(t));
      if (!artistHit && titleRatio < 1) {
        return false;
      }
    }
  }
  return true;
}

async function resolveJioSaavnStream(title: string, artist: string): Promise<CachedAudioStream | null> {
  const cleanTitle = normalizeMatchText(title);
  if (!cleanTitle) return null;
  const primaryArtistRaw = artist.split(/,|&|\bfeat\.?\b|\bft\.?\b|•|\|/i)[0]?.trim() || '';
  const cleanFullArtist = normalizeMatchText(artist);
  const cleanPrimaryArtist = normalizeMatchText(primaryArtistRaw);

  const queryAttempts: Array<{ q: string; artistCheck: string }> = [];
  if (cleanFullArtist && !cleanFullArtist.includes('youtube')) {
    queryAttempts.push({ q: `${cleanTitle} ${cleanFullArtist}`, artistCheck: artist });
  }
  if (cleanPrimaryArtist && cleanPrimaryArtist !== cleanFullArtist && !cleanPrimaryArtist.includes('youtube')) {
    queryAttempts.push({ q: `${cleanTitle} ${cleanPrimaryArtist}`, artistCheck: primaryArtistRaw });
  }
  queryAttempts.push({ q: cleanTitle, artistCheck: primaryArtistRaw || artist });

  try {
    let match: any = null;
    for (const attempt of queryAttempts) {
      const searchRes = await fetch(
        `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(attempt.q)}`,
        { headers: { 'User-Agent': BROWSER_USER_AGENT }, signal: AbortSignal.timeout(6000) }
      );
      if (!searchRes.ok) continue;
      const data = await searchRes.json();
      const results = Array.isArray(data?.results) ? data.results : [];

      match = results.find((item: any) => {
        const songTitle = String(item?.song || item?.title || '');
        const singers = String(
          item?.primary_artists || item?.singers || item?.more_info?.singers || item?.music || ''
        );
        return Boolean(item?.encrypted_media_url) && isJioSaavnMatchGood(title, attempt.artistCheck, songTitle, singers);
      });
      if (match?.encrypted_media_url) break;
    }
    if (!match?.encrypted_media_url) return null;

    const authRes = await fetch(
      `https://www.jiosaavn.com/api.php?__call=song.generateAuthToken&url=${encodeURIComponent(
        match.encrypted_media_url
      )}&bitrate=320&api_version=4&_format=json&ctx=web6dot0&_marker=0`,
      { headers: { 'User-Agent': BROWSER_USER_AGENT }, signal: AbortSignal.timeout(6000) }
    );
    if (!authRes.ok) return null;
    const authJson = await authRes.json();
    const rawAuthUrl = String(authJson?.auth_url || '');
    if (!rawAuthUrl) return null;

    // aac.saavncdn.com path cleanly supports public byte-range streaming across regions
    const cleanAacUrl = rawAuthUrl.split('?')[0].replace('web.saavncdn.com', 'aac.saavncdn.com');
    const candidates = [cleanAacUrl, rawAuthUrl.replace('web.saavncdn.com', 'aac.saavncdn.com'), rawAuthUrl];

    for (const candidateUrl of candidates) {
      try {
        const probe = await fetch(candidateUrl, {
          headers: { 'User-Agent': BROWSER_USER_AGENT, Range: 'bytes=0-1023' },
          signal: AbortSignal.timeout(4500),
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
        // try next CDN URL
      }
    }
  } catch {
    // ignore fallback error
  }
  return null;
}

async function resolveAudioStream(
  videoId: string,
  options: { forceRefresh?: boolean; title?: string; artist?: string } = {}
): Promise<CachedAudioStream | null> {
  const { forceRefresh = false, title = '', artist = '' } = options;
  const now = Date.now();
  const cached = !forceRefresh ? globalStreamCache.get(videoId) : undefined;
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  try {
    const yt = await getInnertube();
    const attempts: Array<{ client: 'IOS' | 'ANDROID_VR'; ua: string }> = [
      { client: 'IOS', ua: IOS_USER_AGENT },
      { client: 'ANDROID_VR', ua: ANDROID_VR_USER_AGENT },
    ];

    for (const { client, ua } of attempts) {
      try {
        const info = await yt.getBasicInfo(videoId, { client });
        const formats = [
          ...(info.streaming_data?.adaptive_formats || []),
          ...(info.streaming_data?.formats || []),
        ].filter((f: any) => f?.url && typeof f.mime_type === 'string' && f.mime_type.startsWith('audio/'));

        if (formats.length === 0) continue;

        formats.sort((a: any, b: any) => {
          const aMp4 = a.mime_type.includes('audio/mp4') ? 1 : 0;
          const bMp4 = b.mime_type.includes('audio/mp4') ? 1 : 0;
          if (aMp4 !== bMp4) return bMp4 - aMp4;
          return (b.bitrate || 0) - (a.bitrate || 0);
        });

        const chosen: any = formats[0];
        if (!chosen?.url) continue;

        const mimeType = String(chosen.mime_type).split(';')[0] || 'audio/mp4';
        const contentLength = chosen.content_length ? Number(chosen.content_length) : null;
        const entry: CachedAudioStream = {
          url: chosen.url,
          mimeType,
          contentLength: Number.isFinite(contentLength) ? contentLength : null,
          userAgent: ua,
          expiresAt: now + 20 * 60 * 1000,
        };
        globalStreamCache.set(videoId, entry);
        if (globalStreamCache.size > 150) {
          const oldestKey = globalStreamCache.keys().next().value;
          if (oldestKey) globalStreamCache.delete(oldestKey);
        }
        return entry;
      } catch {
        // Try next client
      }
    }
  } catch {
    // Innertube unavailable from this edge IP
  }

  // Fallback for cloud/serverless regions (e.g., Vercel) using strict title/artist match
  if (title.trim()) {
    const jioEntry = await resolveJioSaavnStream(title, artist);
    if (jioEntry) {
      globalStreamCache.set(videoId, jioEntry);
      if (globalStreamCache.size > 150) {
        const oldestKey = globalStreamCache.keys().next().value;
        if (oldestKey) globalStreamCache.delete(oldestKey);
      }
      return jioEntry;
    }
  }

  return null;
}

function corsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Content-Type',
    'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges, Content-Type',
    ...extra,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get('videoId') || '';
  const title = searchParams.get('title') || '';
  const artist = searchParams.get('artist') || '';

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json({ error: 'Valid 11-character videoId is required' }, { status: 400, headers: corsHeaders() });
  }

  const incomingRange = request.headers.get('range');
  let streamMeta = await resolveAudioStream(videoId, { forceRefresh: false, title, artist });
  if (!streamMeta) {
    return NextResponse.json(
      { error: 'Direct background audio stream unavailable' },
      { status: 404, headers: corsHeaders() }
    );
  }

  const fetchUpstream = async (meta: CachedAudioStream) => {
    const headers: Record<string, string> = {
      'User-Agent': meta.userAgent,
      Accept: '*/*',
    };
    if (incomingRange) {
      headers.Range = incomingRange;
    }
    return fetch(meta.url, {
      headers,
      signal: AbortSignal.timeout(15_000),
    });
  };

  let upstream = await fetchUpstream(streamMeta);

  // Retry once with fresh signed URL if upstream URL expired or returned 403
  if (upstream.status === 403 || upstream.status === 410) {
    streamMeta = await resolveAudioStream(videoId, { forceRefresh: true, title, artist });
    if (!streamMeta) {
      return NextResponse.json({ error: 'Stream expired and re-resolution failed' }, { status: 502, headers: corsHeaders() });
    }
    upstream = await fetchUpstream(streamMeta);
  }

  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json(
      { error: `Upstream audio returned HTTP ${upstream.status}` },
      { status: 502, headers: corsHeaders() }
    );
  }

  const outHeaders = corsHeaders({
    'Content-Type': upstream.headers.get('content-type') || streamMeta.mimeType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=300',
  });

  const contentRange = upstream.headers.get('content-range');
  if (contentRange) outHeaders['Content-Range'] = contentRange;

  const contentLength = upstream.headers.get('content-length');
  if (contentLength) outHeaders['Content-Length'] = contentLength;

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

export async function HEAD(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get('videoId') || '';
  const title = searchParams.get('title') || '';
  const artist = searchParams.get('artist') || '';

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return new NextResponse(null, { status: 400, headers: corsHeaders() });
  }

  const streamMeta = await resolveAudioStream(videoId, { forceRefresh: false, title, artist });
  if (!streamMeta) {
    return new NextResponse(null, { status: 404, headers: corsHeaders() });
  }

  const headers = corsHeaders({
    'Content-Type': streamMeta.mimeType,
    'Accept-Ranges': 'bytes',
    ...(streamMeta.contentLength ? { 'Content-Length': String(streamMeta.contentLength) } : {}),
  });
  return new NextResponse(null, { status: 200, headers });
}
