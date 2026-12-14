import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { resolveTrack } from '@/services/metadataResolver';
import { getInnertube } from '@/services/ytmusic/innertubeService';

const redis = (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    })
  : null;

const YT_RESOLVE_MEM_CACHE = new Map<string, { videoId: string; expiresAt: number }>();
const YT_RESOLVE_MEM_TTL_MS = 30 * 60_000;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const trackId = searchParams.get('trackId');
  const title = searchParams.get('title');
  const artist = searchParams.get('artist');
  const rawQuery = searchParams.get('q');

  if (!trackId && !rawQuery && (!title || !artist)) {
    return NextResponse.json({ error: 'Missing resolve parameters.' }, { status: 400 });
  }

  const memKey = trackId
    ? `yt_resolve:${trackId}`
    : `yt_resolve:${(title || rawQuery || '').toLowerCase()}::${(artist || '').toLowerCase()}`;

  const memHit = YT_RESOLVE_MEM_CACHE.get(memKey);
  if (memHit && memHit.expiresAt > Date.now()) {
    return NextResponse.json({ videoId: memHit.videoId, cached: true });
  }

  // Only invoke full metadataResolver when caller lacks title+artist and supplied a Spotify/DB trackId
  const needsMetadataLookup =
    Boolean(trackId) &&
    (!title || !artist) &&
    !trackId!.startsWith('yt-') &&
    !trackId!.startsWith('yt_') &&
    !trackId!.startsWith('pod-') &&
    !trackId!.startsWith('mood-') &&
    !trackId!.startsWith('jio_') &&
    !trackId!.startsWith('itunes_') &&
    !trackId!.startsWith('dz_');

  if (needsMetadataLookup && trackId) {
    try {
      const resolved = await resolveTrack(trackId, title || undefined, artist || undefined);
      if (resolved && resolved.sourceId) {
        YT_RESOLVE_MEM_CACHE.set(memKey, { videoId: resolved.sourceId, expiresAt: Date.now() + YT_RESOLVE_MEM_TTL_MS });
        return NextResponse.json({
          videoId: resolved.sourceId,
          track: resolved,
          cached: false,
        });
      }
    } catch (err: any) {
      console.warn(`Resolver engine failed for track ${trackId}, falling back to multi-provider search:`, err.message);
    }
  }

  // 2. Redis cache check
  const cacheKey = trackId
    ? `yt_resolve:${trackId}`
    : `yt_resolve:${encodeURIComponent(title || '')}:${encodeURIComponent(artist || '')}`;

  if (redis) {
    try {
      const cachedVideoId = await redis.get<string>(cacheKey);
      if (cachedVideoId && cachedVideoId.length === 11) {
        YT_RESOLVE_MEM_CACHE.set(memKey, { videoId: cachedVideoId, expiresAt: Date.now() + YT_RESOLVE_MEM_TTL_MS });
        return NextResponse.json({ videoId: cachedVideoId, cached: true });
      }
    } catch (err) {
      console.warn('Redis read error for YouTube resolver:', err);
    }
  }

  const searchQuery = rawQuery || `${title || ''} ${artist || ''}`.trim();
  let videoId = '';

  // Priority 0: Keyless YouTube Music InnerTube (capped at 2200ms)
  try {
    const yt = await getInnertube();
    const ytmSearch = await Promise.race([
      yt.music.search(searchQuery, { type: 'song' }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('YTM timeout')), 2200)),
    ]);
    const songItems: any[] = (ytmSearch as any)?.songs?.contents || (ytmSearch as any)?.contents?.[0]?.contents || [];
    const firstValid = songItems.find((item: any) => typeof item?.id === 'string' && item.id.length === 11);
    if (firstValid) {
      videoId = firstValid.id;
    }
  } catch (err) {
    console.warn('InnerTube search fallback:', err);
  }

  // Priority 1: YouTube Data API
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!videoId && apiKey) {
    try {
      const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(searchQuery)}&type=video&videoDuration=medium&key=${apiKey}&maxResults=1`;
      const response = await fetch(ytUrl, { signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        const data = await response.json();
        videoId = data.items?.[0]?.id?.videoId || '';
      }
    } catch (err) {
      console.warn('YouTube Data API resolution error:', err);
    }
  }

  // Priority 2: Piped API
  if (!videoId) {
    try {
      const pipedRes = await fetch(
        `https://pipedapi.kavin.rocks/search?q=${encodeURIComponent(searchQuery)}&filter=music_videos`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (pipedRes.ok) {
        const pipedData = await pipedRes.json();
        const item = pipedData.items?.find((i: any) => i.type === 'stream' && i.url && i.duration > 60);
        if (item) {
          const matched = item.url.replace('/watch?v=', '');
          if (matched && matched.length === 11) videoId = matched;
        }
      }
    } catch (err) {
      console.warn('Piped API resolution error:', err);
    }
  }

  // Priority 3: Direct Web Scraper Fallback (always returns 11-char YouTube ID)
  if (!videoId) {
    try {
      const ytScrapeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
      const res = await fetch(ytScrapeUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const html = await res.text();
        const matches = [...html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)];
        if (matches && matches.length > 0) {
          for (const m of matches) {
            if (m[1] && m[1].length === 11) {
              videoId = m[1];
              break;
            }
          }
        }
      }
    } catch (err) {
      console.warn('YouTube Scraper resolution error:', err);
    }
  }

  if (!videoId) {
    return NextResponse.json({ error: 'No full-length audio stream found.' }, { status: 404 });
  }

  if (videoId.length === 11) {
    YT_RESOLVE_MEM_CACHE.set(memKey, { videoId, expiresAt: Date.now() + YT_RESOLVE_MEM_TTL_MS });
    if (YT_RESOLVE_MEM_CACHE.size > 300) {
      const firstKey = YT_RESOLVE_MEM_CACHE.keys().next().value;
      if (firstKey) YT_RESOLVE_MEM_CACHE.delete(firstKey);
    }
  }

  // Cache resolved video ID in Redis
  if (redis && videoId.length === 11) {
    try {
      await redis.set(cacheKey, videoId);
    } catch (err) {
      console.warn('Redis write error for YouTube resolver:', err);
    }
  }

  return NextResponse.json({ videoId, cached: false });
}
