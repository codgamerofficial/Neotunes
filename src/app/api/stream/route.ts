import { NextResponse } from 'next/server';
import { getInnertube } from '@/services/ytmusic/innertubeService';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface CachedAudioStream {
  url: string;
  mimeType: string;
  contentLength: number | null;
  userAgent: string;
  expiresAt: number;
}

const IOS_USER_AGENT =
  'com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)';
const ANDROID_VR_USER_AGENT =
  'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';

// Global cache survives hot reloads & keeps range scrubbing instantaneous
const globalStreamCache: Map<string, CachedAudioStream> =
  (globalThis as any).__neotunes_audio_stream_cache__ || new Map<string, CachedAudioStream>();
(globalThis as any).__neotunes_audio_stream_cache__ = globalStreamCache;

async function resolveAudioStream(videoId: string, forceRefresh = false): Promise<CachedAudioStream | null> {
  const now = Date.now();
  const cached = !forceRefresh ? globalStreamCache.get(videoId) : undefined;
  if (cached && cached.expiresAt > now) {
    return cached;
  }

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

      // Prefer AAC audio/mp4 first (100% compatible with iOS Safari, Android Chrome, and Chromium WebAudio),
      // ordered by highest audio bitrate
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
        // googlevideo URLs typically last ~5-6h; refresh well before expiry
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

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json({ error: 'Valid 11-character videoId is required' }, { status: 400, headers: corsHeaders() });
  }

  const incomingRange = request.headers.get('range');
  let streamMeta = await resolveAudioStream(videoId, false);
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
    streamMeta = await resolveAudioStream(videoId, true);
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

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return new NextResponse(null, { status: 400, headers: corsHeaders() });
  }

  const streamMeta = await resolveAudioStream(videoId, false);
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
