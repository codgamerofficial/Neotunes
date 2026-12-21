import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { resolveTrack } from '@/services/metadataResolver';
import { getInnertube } from '@/services/ytmusic/innertubeService';
import { scoreCandidate } from '@/services/neocore/trackMatcher';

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
  const durationSec = Number(searchParams.get('durationSec') || '0') || undefined;

  if (!trackId && !rawQuery && (!title || !artist)) {
    return NextResponse.json({ error: 'Missing resolve parameters.' }, { status: 400 });
  }

  const durBucket = durationSec ? Math.round(durationSec) : 0;
  const memKey = trackId
    ? `yt_resolve_v2:${trackId}:d${durBucket}`
    : `yt_resolve_v2:${(title || rawQuery || '').toLowerCase()}::${(artist || '').toLowerCase()}::d${durBucket}`;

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

  // 2. Redis cache check (v2 key includes duration bucket so enriched requests never reuse incompatible hits)
  const cacheKey = trackId
    ? `yt_resolve_v2:${trackId}:d${durBucket}`
    : `yt_resolve_v2:${encodeURIComponent(title || '')}:${encodeURIComponent(artist || '')}:d${durBucket}`;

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
  const targetTitle = (title || rawQuery || '').trim();
  const targetArtist = (artist || '').trim();
  let videoId = '';

  const parseDur = (val: any): number | null => {
    if (!val) return null;
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val?.seconds === 'number') return val.seconds;
    const text = String(val?.text || val || '').trim();
    const m = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  };

  const parseIsoDurationSec = (iso: string): number | null => {
    const m = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!m) return null;
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  };

  const YT_VARIANT_FLAGS = [
    'live', 'concert', 'cover', 'ai cover', 'remix', 'remake', 'karaoke',
    'instrumental', 'slowed', 'reverb', 'lofi', 'lo-fi', 'flip', 'bootleg',
    'mashup', 'nightcore', 'sped up', 'unplugged', 'acoustic', 'phonk',
    'parody', 'tribute', 'rework', 'type beat',
  ];
  const hasBoundedVariant = (text: string, flag: string): boolean => {
    const esc = flag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const hit = (term: string) => new RegExp(`(?:^|[^a-z0-9])${term}(?:[^a-z0-9]|$)`, 'i').test(text);
    if (hit(esc)) return true;
    if (flag === 'lo-fi') return hit('lofi');
    if (flag === 'lofi') return hit('lo-fi');
    return false;
  };
  const scoreAcceptableMatch = (
    cand: { title: string; artist: string; dur: number | null; isVideo: boolean },
    wantTitle: string,
    wantArtist: string
  ): number | null => {
    // Reject unbracketed live-vs-studio / variant mismatches (e.g. "Song Live at Arena")
    for (const flag of YT_VARIANT_FLAGS) {
      const qHas = hasBoundedVariant(wantTitle, flag);
      const cHas = hasBoundedVariant(cand.title, flag);
      if (cHas && !qHas) return null;
      if (qHas && !cHas && ['live', 'remix', 'cover', 'karaoke', 'instrumental', 'slowed', 'lofi', 'lo-fi', 'acoustic', 'phonk'].includes(flag)) {
        return null;
      }
    }
    const s = scoreCandidate(
      { title: cand.title, artist: cand.artist, durationSec: cand.dur, album: null },
      { title: wantTitle, artist: wantArtist, durationSec: durationSec ?? null, isVideo: cand.isVideo }
    );
    // Reject low penalty scores (e.g. scoreCandidate's -45 artist mismatch penalty returning 35)
    if (s === null || s < 80) return null;
    return s;
  };

  // Priority 0: Keyless YouTube Music InnerTube (songs + videos, scored with TrackMatcher!)
  try {
    const yt = await getInnertube();
    const [songRes, videoRes] = await Promise.allSettled([
      Promise.race([
        yt.music.search(searchQuery, { type: 'song' }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('YTM song timeout')), 2400)),
      ]),
      Promise.race([
        yt.music.search(searchQuery, { type: 'video' }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('YTM video timeout')), 2400)),
      ]),
    ]);

    const collect = (res: any, isVideo: boolean) => {
      const lists = [
        ...(Array.isArray(res?.results) ? res.results : []),
        ...(Array.isArray(res?.songs?.contents) ? res.songs.contents : []),
        ...(Array.isArray(res?.contents)
          ? res.contents.flatMap((c: any) => (Array.isArray(c?.contents) ? c.contents : []))
          : []),
      ];
      return lists
        .filter((item: any) => typeof item?.id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(item.id))
        .slice(0, 6)
        .map((item: any) => ({
          id: item.id as string,
          title: String(item?.title?.text || item?.title?.toString?.() || item?.title || '').trim(),
          artist: Array.isArray(item?.artists)
            ? item.artists.map((a: any) => String(a?.name || '').trim()).filter(Boolean).join(', ')
            : String(item?.author?.name || item?.subtitle?.text || '').trim(),
          dur: parseDur(item?.duration),
          isVideo,
        }));
    };

    const pool = [
      ...(songRes.status === 'fulfilled' ? collect(songRes.value, false) : []),
      ...(videoRes.status === 'fulfilled' ? collect(videoRes.value, true) : []),
    ];

    let bestScore = -Infinity;
    for (const cand of pool) {
      if (!cand.title) continue;
      if (targetTitle && targetArtist) {
        const s = scoreAcceptableMatch(cand, targetTitle, targetArtist);
        if (s !== null) {
          const adj = s + (cand.isVideo ? 0 : 8);
          if (adj > bestScore) {
            bestScore = adj;
            videoId = cand.id;
          }
        }
      } else if (!videoId && !cand.isVideo) {
        videoId = cand.id;
      }
    }
    // If title+artist were passed and nothing scored tightly on YTM, try general YouTube video search with scoring
    if (!videoId && targetTitle && targetArtist) {
      const ytv = await Promise.race([
        yt.search(searchQuery, { type: 'video' }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2400)),
      ]);
      const vids = Array.isArray((ytv as any)?.videos) ? (ytv as any).videos : [];
      for (const v of vids.slice(0, 6)) {
        const vid = v?.id;
        const vTitle = String(v?.title?.toString?.() || v?.title?.text || '').trim();
        const vAuthor = String(v?.author?.name || '').trim();
        const vDur = typeof v?.duration?.seconds === 'number' ? v.duration.seconds : null;
        if (!vid || !/^[a-zA-Z0-9_-]{11}$/.test(vid) || !vTitle) continue;
        const s = scoreAcceptableMatch(
          { title: vTitle, artist: vAuthor, dur: vDur, isVideo: true },
          targetTitle,
          targetArtist
        );
        if (s !== null && s > bestScore) {
          bestScore = s;
          videoId = vid;
        }
      }
    }
    if (!videoId && !targetArtist && pool.length > 0) {
      videoId = pool[0]!.id;
    }
  } catch (err) {
    console.warn('InnerTube search fallback:', err);
  }

  // Priority 1: YouTube Data API
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!videoId && apiKey) {
    try {
      const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(searchQuery)}&type=video&videoDuration=medium&key=${apiKey}&maxResults=5`;
      const response = await fetch(ytUrl, { signal: AbortSignal.timeout(3000) });
      if (response.ok) {
        const data = await response.json();
        const items: any[] = Array.isArray(data?.items) ? data.items : [];
        const durationsById = new Map<string, number>();
        if (durationSec && items.length > 0) {
          const ids = items.map((x) => x?.id?.videoId).filter((id): id is string => typeof id === 'string' && id.length === 11);
          if (ids.length > 0) {
            try {
              const dRes = await fetch(
                `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${ids.join(',')}&key=${apiKey}`,
                { signal: AbortSignal.timeout(2500) }
              );
              if (dRes.ok) {
                const dJson = await dRes.json();
                for (const det of dJson?.items || []) {
                  const sec = parseIsoDurationSec(det?.contentDetails?.duration || '');
                  if (det?.id && sec) durationsById.set(det.id, sec);
                }
              }
            } catch {}
          }
        }
        let bestScore = -Infinity;
        for (const item of items) {
          const vid = item?.id?.videoId;
          const vTitle = String(item?.snippet?.title || '');
          const vAuthor = String(item?.snippet?.channelTitle || '');
          if (!vid || vid.length !== 11) continue;
          if (!targetArtist) {
            videoId = vid;
            break;
          }
          const s = scoreAcceptableMatch(
            { title: vTitle, artist: vAuthor, dur: durationsById.get(vid) ?? null, isVideo: true },
            targetTitle,
            targetArtist
          );
          if (s !== null && s > bestScore) {
            bestScore = s;
            videoId = vid;
          }
        }
      }
    } catch (err) {
      console.warn('YouTube Data API resolution error:', err);
    }
  }

  // Priority 2: Piped API (scored with TrackMatcher!)
  if (!videoId) {
    try {
      const pipedRes = await fetch(
        `https://pipedapi.kavin.rocks/search?q=${encodeURIComponent(searchQuery)}&filter=music_videos`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (pipedRes.ok) {
        const pipedData = await pipedRes.json();
        const items: any[] = Array.isArray(pipedData?.items) ? pipedData.items : [];
        let bestScore = -Infinity;
        for (const i of items.slice(0, 6)) {
          if (i?.type !== 'stream' || !i?.url || !(i.duration > 45)) continue;
          const matched = String(i.url).replace('/watch?v=', '');
          if (matched.length !== 11) continue;
          if (!targetArtist) {
            videoId = matched;
            break;
          }
          const s = scoreAcceptableMatch(
            { title: String(i.title || ''), artist: String(i.uploaderName || ''), dur: Number(i.duration) || null, isVideo: true },
            targetTitle,
            targetArtist
          );
          if (s !== null && s > bestScore) {
            bestScore = s;
            videoId = matched;
          }
        }
      }
    } catch (err) {
      console.warn('Piped API resolution error:', err);
    }
  }

  // Priority 3: Direct Web Scraper Fallback only when artist was not constrained
  if (!videoId && !targetArtist) {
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
