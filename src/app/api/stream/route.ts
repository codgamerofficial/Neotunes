import { NextResponse } from 'next/server';
import { getInnertube } from '@/services/ytmusic/innertubeService';
import { resolveJioSaavnStreamByMeta } from '@/services/jiosaavn';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const preferredRegion = ['bom1', 'sin1'];

interface CachedAudioStream {
  url: string;
  mimeType: string;
  contentLength: number | null;
  userAgent: string;
  expiresAt: number;
  directSafe?: boolean;
}

const IOS_USER_AGENT =
  'com.google.ios.youtube/20.11.6 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)';
const ANDROID_USER_AGENT =
  'com.google.android.youtube/20.10.38 (Linux; U; Android 14; en_US; Pixel 8 Build/UQ1A.240205.004) gzip';
const ANDROID_VR_USER_AGENT =
  'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';

async function resolveDirectInnertubeHttp(videoId: string, now: number): Promise<CachedAudioStream | null> {
  const specs = [
    {
      ua: IOS_USER_AGENT,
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
    },
    {
      ua: ANDROID_USER_AGENT,
      clientNameHeader: '3',
      clientVersion: '20.10.38',
      client: {
        clientName: 'ANDROID',
        clientVersion: '20.10.38',
        androidSdkVersion: 34,
        hl: 'en',
        gl: 'IN',
      },
    },
  ];

  for (const spec of specs) {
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
        signal: AbortSignal.timeout(2200),
      });
      if (!res.ok) continue;
      const payload = await res.json();
      const formats = [
        ...(payload?.streamingData?.adaptiveFormats || []),
        ...(payload?.streamingData?.formats || []),
      ].filter((f: any) => f?.url && typeof f.mimeType === 'string' && f.mimeType.startsWith('audio/'));
      if (formats.length === 0) continue;

      formats.sort((a: any, b: any) => {
        const aMp4 = String(a.mimeType).includes('audio/mp4') ? 1 : 0;
        const bMp4 = String(b.mimeType).includes('audio/mp4') ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
        return (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0);
      });

      const chosen = formats[0];
      if (!chosen?.url) continue;

      return {
        url: chosen.url,
        mimeType: String(chosen.mimeType).split(';')[0] || 'audio/mp4',
        contentLength: chosen.contentLength ? Number(chosen.contentLength) : null,
        userAgent: spec.ua,
        expiresAt: now + 20 * 60 * 1000,
        directSafe: false,
      };
    } catch {
      // Try next Innertube profile
    }
  }
  return null;
}

// Global cache survives hot reloads & keeps range scrubbing instantaneous
const globalStreamCache: Map<string, CachedAudioStream> =
  (globalThis as any).__neotunes_audio_stream_cache__ || new Map<string, CachedAudioStream>();
(globalThis as any).__neotunes_audio_stream_cache__ = globalStreamCache;

async function resolveAudioStream(
  videoId: string,
  options: { forceRefresh?: boolean; title?: string; artist?: string } = {}
): Promise<CachedAudioStream | null> {
  const { forceRefresh = false, title = '', artist = '' } = options;
  const now = Date.now();
  const cacheKey = videoId || `meta:${title.toLowerCase()}::${artist.toLowerCase()}`;
  const cached = !forceRefresh ? globalStreamCache.get(cacheKey) : undefined;
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  const jioPromise = title.trim()
    ? resolveJioSaavnStreamByMeta(title, artist).catch(() => null)
    : Promise.resolve(null);

  const ytPromise = /^[a-zA-Z0-9_-]{11}$/.test(videoId)
    ? (async (): Promise<CachedAudioStream | null> => {
        const directHttpHit = await resolveDirectInnertubeHttp(videoId, now);
        if (directHttpHit) return directHttpHit;

        try {
          const yt = await getInnertube();
          const attempts: Array<{ client: 'IOS' | 'ANDROID' | 'ANDROID_VR'; ua: string }> = [
            { client: 'IOS', ua: IOS_USER_AGENT },
            { client: 'ANDROID', ua: ANDROID_USER_AGENT },
            { client: 'ANDROID_VR', ua: ANDROID_VR_USER_AGENT },
          ];
          for (const { client, ua } of attempts) {
            try {
              const info = await Promise.race([
                yt.getBasicInfo(videoId, { client }),
                new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 1900)),
              ]);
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

              return {
                url: chosen.url,
                mimeType: String(chosen.mime_type).split(';')[0] || 'audio/mp4',
                contentLength: chosen.content_length ? Number(chosen.content_length) : null,
                userAgent: ua,
                expiresAt: now + 20 * 60 * 1000,
                directSafe: false,
              };
            } catch {
              // Try next client
            }
          }
        } catch {
          // Innertube unavailable from this edge IP
        }
        return null;
      })()
    : Promise.resolve(null);

  // Race JioSaavn (public CDN, fast from anywhere) and Innertube concurrently; return whichever lands first cleanly
  const firstValid = await new Promise<CachedAudioStream | null>((resolve) => {
    let pending = 2;
    let settled = false;

    const finishOne = (res: CachedAudioStream | null, directSafe: boolean) => {
      pending -= 1;
      if (res && !settled) {
        settled = true;
        resolve({ ...res, directSafe });
        return;
      }
      if (pending === 0 && !settled) {
        settled = true;
        resolve(null);
      }
    };

    jioPromise.then((res) => finishOne(res, true)).catch(() => finishOne(null, true));
    ytPromise.then((res) => finishOne(res, false)).catch(() => finishOne(null, false));
  });

  if (firstValid) {
    globalStreamCache.set(cacheKey, firstValid);
    if (globalStreamCache.size > 200) {
      const oldestKey = globalStreamCache.keys().next().value;
      if (oldestKey) globalStreamCache.delete(oldestKey);
    }
    return firstValid;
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
  const mode = searchParams.get('mode') || '';

  const hasValidVid = /^[a-zA-Z0-9_-]{11}$/.test(videoId);
  if (!hasValidVid && !title.trim()) {
    return NextResponse.json(
      { error: 'Valid 11-character videoId or track title is required' },
      { status: 400, headers: corsHeaders() }
    );
  }

  const incomingRange = request.headers.get('range');
  let streamMeta = await resolveAudioStream(videoId, { forceRefresh: false, title, artist });
  if (!streamMeta) {
    return NextResponse.json(
      { error: 'Direct background audio stream unavailable' },
      { status: 404, headers: corsHeaders() }
    );
  }

  if (mode === 'json') {
    return NextResponse.json(
      {
        url: streamMeta.url,
        mimeType: streamMeta.mimeType,
        contentLength: streamMeta.contentLength,
        directSafe: Boolean(streamMeta.directSafe),
      },
      { headers: corsHeaders({ 'Cache-Control': 'private, max-age=300' }) }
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

  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !title.trim()) {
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
