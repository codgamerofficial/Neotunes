import { NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';
import { getSpotifyAccessToken, isSpotifyApiAvailable, markSpotifyApiBlocked, validateSpotifyCredentials } from '@/services/spotify';
import { sql, isDbAvailable, markDbUnavailable } from '@/lib/db';
import { fetchYtmSearch } from '@/services/ytmusic/innertubeService';
import { searchJioSaavnCatalog } from '@/services/jiosaavn';
import {
  normalizeString,
  cleanTitle,
  canonicalSongKey,
  isSpamOrPromoTitle,
  isGenericArtistName,
  correctSpelling,
  transliterateQuery,
  expandSynonyms,
  classifySemanticIntent,
  calculateConfidenceScore,
  deduplicateTracks,
  getSimilarity,
  getMatchDetails,
  decodeHTMLEntities,
  parseQueryTokens,
  cleanSearchNoise,
  detectLanguage,
  parseSearchQuery,
} from '@/lib/searchEngine';

const redis = (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
  ? new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  })
  : null;

const SEARCH_MEM_CACHE = new Map<string, { expiresAt: number; payload: GroupedSearchResults }>();
const SEARCH_MEM_TTL_MS = 5 * 60_000;

function canonicalDedupeList<T extends { name?: string; title?: string; coverUrl?: string }>(
  items: T[],
  keyFn: (item: T) => string
): T[] {
  const byKey = new Map<string, T>();
  for (const item of items) {
    const key = keyFn(item);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, item);
    } else if (!prev.coverUrl && item.coverUrl) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values());
}

interface UnifiedSearchTrack {
  id: string; // Spotify ID, Deezer ID, or local UUID
  title: string;
  artist: {
    id?: string;
    name: string;
    avatarUrl?: string; // Official Artist Image
  };
  album?: {
    id?: string;
    name: string;
    coverUrl?: string;
    releaseDate?: string;
  };
  durationMs: number;
  popularity: number;
  previewUrl: string;
  sourceType: 'youtube' | 'cloud';
  sourceId?: string; // Cached YouTube Video ID
  coverUrl: string;
  explicit?: boolean;
  genres?: string[];
  score?: number;
  isHQ?: boolean;
  copyright?: string;
  confidence?: any;
}

interface TopArtist {
  id: string;
  name: string;
  coverUrl: string;
  followers: number;
  popularity: number;
  genres: string[];
  verified: boolean;
  country?: string;
  monthlyListeners?: number;
}

interface GroupedSearchResults {
  topResult?: { type: 'artist' | 'song' | 'album' | 'playlist'; data: any } | null;
  topArtist: TopArtist | null;
  artists: any[];
  songs: UnifiedSearchTrack[];
  albums: any[];
  playlists: any[];
  videos: UnifiedSearchTrack[];
  podcasts: UnifiedSearchTrack[];
  covers: UnifiedSearchTrack[];
  live: UnifiedSearchTrack[];
  aiMix: any | null;
  cached: boolean;
  didYouMean: boolean;
  originalQuery?: string;
  correctedQuery?: string;
  intent?: string;
  language?: string;
  suggestedArtists?: any[];
  suggestedSongs?: UnifiedSearchTrack[];
  popularBengaliSongs?: UnifiedSearchTrack[];
  diagnostics?: {
    originalQuery: string;
    correctedQuery: string;
    pipelineSteps: Array<{ name: string; status: 'passed' | 'failed' | 'skipped'; details?: string }>;
    providerStats: { local: number; spotify: number; youtube: number; deezer: number };
    isBroadened: boolean;
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');
  const force = searchParams.get('force') === 'true';

  if (!query) {
    return NextResponse.json({ error: 'Query parameter "q" is required.' }, { status: 400 });
  }

  // Stage 1: Normalize Input
  const normalizedQuery = normalizeString(query);
  if (!normalizedQuery) {
    return NextResponse.json({ error: 'Query parameter "q" is empty.' }, { status: 400 });
  }

  // Stage 2: Spell Correction
  let correctedQuery = query;
  let didYouMean = false;

  if (!force) {
    const spellCheck = correctSpelling(normalizedQuery);
    if (spellCheck.changed) {
      correctedQuery = spellCheck.corrected;
      didYouMean = true;
    }
  }

  // Stage 3: Language & Script Detection
  const detectedLang = detectLanguage(correctedQuery);

  // Stage 4: Transliteration
  const searchTerms = transliterateQuery(correctedQuery);

  // Stage 5: Synonym Expansion
  const expandedSynonyms = expandSynonyms(correctedQuery);

  // Stage 6: Intent & Entity Parsing
  const parsedSearch = parseSearchQuery(correctedQuery);
  const semanticIntent = classifySemanticIntent(correctedQuery);

  const cleanedQuery = cleanSearchNoise(correctedQuery) || correctedQuery;
  const cacheKey = `ai_search_v16:${force ? 'f_' : ''}${normalizeString(cleanedQuery)}`;

  // 0. Fast in-memory cache check (< 5ms)
  const memCached = SEARCH_MEM_CACHE.get(cacheKey);
  if (memCached && memCached.expiresAt > Date.now()) {
    return NextResponse.json({ ...memCached.payload, cached: true });
  }

  // Try checking Redis Cache (only serve if cached results contain playable tracks)
  if (redis) {
    try {
      const cachedData = await redis.get<GroupedSearchResults>(cacheKey);
      if (cachedData && cachedData.songs && cachedData.songs.length > 0) {
        SEARCH_MEM_CACHE.set(cacheKey, { expiresAt: Date.now() + SEARCH_MEM_TTL_MS, payload: cachedData });
        return NextResponse.json({ ...cachedData, cached: true });
      }
    } catch (err) {
      console.warn('Redis read error in hybrid search:', err);
    }
  }

  try {
    const hasSpotify =
      validateSpotifyCredentials(process.env.SPOTIFY_CLIENT_ID, process.env.SPOTIFY_CLIENT_SECRET) &&
      isSpotifyApiAvailable();

    // Run ALL authoritative music catalogs in parallel (never serialize fallback or wait on unconfigured DB/Spotify)
    const [spotifyResults, ytmResults, dbResults, iTunesResults, deezerResults, jioResults] =
      await Promise.allSettled([
        hasSpotify ? searchSpotify(cleanedQuery) : Promise.resolve(null),
        fetchYtmSearch(cleanedQuery),
        Promise.race([
          searchLocalDatabase(cleanedQuery, searchTerms, expandedSynonyms),
          new Promise<UnifiedSearchTrack[]>((resolve) => setTimeout(() => resolve([]), 1500)),
        ]),
        searchITunes(cleanedQuery),
        searchDeezerFallback(cleanedQuery),
        searchJioSaavnCatalog(cleanedQuery),
      ]);

    let spotifyTracks: UnifiedSearchTrack[] = [];
    let spotifyTopArtist: TopArtist | null = null;
    let rawAlbums: any[] = [];
    let rawPlaylists: any[] = [];
    let artistsList: any[] = [];

    if (spotifyResults.status === 'fulfilled' && spotifyResults.value) {
      spotifyTracks = spotifyResults.value.tracks;
      spotifyTopArtist = spotifyResults.value.topArtist;
      rawAlbums = spotifyResults.value.albums || [];
      rawPlaylists = spotifyResults.value.playlists || [];
      artistsList = spotifyResults.value.artists || [];
    }

    let ytmTracks: UnifiedSearchTrack[] = [];
    let ytmVideoTracks: UnifiedSearchTrack[] = [];
    let ytmPlaylists: any[] = [];
    if (ytmResults.status === 'fulfilled' && ytmResults.value) {
      const ytm = ytmResults.value;
      const toYtmTrack = (item: any, isVideo = false, idx = 0): UnifiedSearchTrack => {
        const parsedArtist =
          item.artists && item.artists.length > 0
            ? item.artists.map((a: any) => a.name).filter((n: string) => !isGenericArtistName(n)).join(', ')
            : '';
        const subtitleArtist =
          (item.subtitle || '')
            .split('•')
            .map((s: string) => s.trim())
            .find(
              (s: string) =>
                s &&
                !/^(song|video|album|ep|single)$/i.test(s) &&
                !/^\d{1,2}:\d{2}/.test(s) &&
                !/\b(views?|plays?)\b/i.test(s) &&
                !isGenericArtistName(s)
            ) || '';
        const artistName = parsedArtist || subtitleArtist || 'Featured Artist';
        const cover =
          item.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') ||
          `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
        const rankPopularity = isVideo ? Math.max(45, 72 - idx * 3) : Math.max(60, 97 - idx * 2);
        return {
          id: isVideo ? `yt_${item.id}` : `ytm_${item.id}`,
          title: cleanTitle(item.title),
          artist: {
            id: item.artists?.[0]?.id || undefined,
            name: artistName,
            avatarUrl: cover,
          },
          album: item.album?.name
            ? { id: item.album.id || undefined, name: item.album.name, coverUrl: cover }
            : { name: 'Single', coverUrl: cover },
          durationMs: (item.durationSec || 210) * 1000,
          popularity: rankPopularity,
          previewUrl: '',
          sourceType: 'youtube',
          sourceId: item.id,
          coverUrl: cover,
          explicit: Boolean(item.explicit),
          genres: [],
        };
      };

      ytmTracks = (ytm.songs || [])
        .map((s, idx) => toYtmTrack(s, false, idx))
        .filter((t) => !isSpamOrPromoTitle(t.title, t.artist.name));

      ytmVideoTracks = (ytm.videos || [])
        .map((v, idx) => toYtmTrack(v, true, idx))
        .filter((t) => !isSpamOrPromoTitle(t.title, t.artist.name));

      if (ytm.albums?.length) {
        const ytmAlbums = ytm.albums.map((al) => ({
          id: al.id,
          name: al.title,
          coverUrl: al.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || '',
          releaseDate: '',
          type: 'album',
          artist: {
            name: al.artists?.map((a) => a.name).join(', ') || al.subtitle || 'Artist',
          },
        }));
        if (rawAlbums.length === 0) {
          rawAlbums = ytmAlbums;
        } else {
          const existingAlbumKeys = new Set(rawAlbums.map((a: any) => normalizeString(a.name || '')));
          ytmAlbums.forEach((al) => {
            if (!existingAlbumKeys.has(normalizeString(al.name))) rawAlbums.push(al);
          });
        }
      }

      if (ytm.artists?.length) {
        const ytmArtists = ytm.artists.map((a) => ({
          id: a.id,
          source: 'youtube',
          name: a.title,
          coverUrl: a.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || '',
          imageUrl: a.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || '',
          avatarUrl: a.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || '',
          followers: 500000,
          popularity: 85,
          genres: ['Music'],
          verified: true,
        }));
        artistsList.push(...ytmArtists);
      }

      if (ytm.playlists?.length) {
        ytmPlaylists = ytm.playlists.map((pl) => ({
          id: pl.id,
          source: 'youtube',
          name: pl.title,
          coverUrl: pl.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || '',
          owner: pl.subtitle || 'YouTube Music',
          trackCount: 0,
        }));
      }
    }

    let localTracks: UnifiedSearchTrack[] = [];
    if (dbResults.status === 'fulfilled' && dbResults.value) {
      localTracks = dbResults.value;
    }

    let iTunesTracks: UnifiedSearchTrack[] = [];
    let iTunesTopArtist: TopArtist | null = null;
    let iTunesArtists: any[] = [];
    let iTunesAlbums: any[] = [];
    if (iTunesResults.status === 'fulfilled' && iTunesResults.value) {
      iTunesTracks = iTunesResults.value.tracks;
      iTunesTopArtist = iTunesResults.value.topArtist;
      iTunesArtists = iTunesResults.value.artists || [];
      iTunesAlbums = iTunesResults.value.albums || [];
    }

    const deezerVal = deezerResults.status === 'fulfilled' ? deezerResults.value : null;
    const jioVal = jioResults.status === 'fulfilled' ? jioResults.value : null;

    if (jioVal) {
      artistsList.push(...jioVal.artists);
      rawAlbums.push(...jioVal.albums);
      rawPlaylists.push(...jioVal.playlists);
      spotifyTopArtist = spotifyTopArtist || jioVal.topArtist;
    }

    if (deezerVal) {
      artistsList.push(...(deezerVal.artists || []));
      rawAlbums.push(...(deezerVal.albums || []));
      rawPlaylists.push(...(deezerVal.playlists || []));
      spotifyTopArtist = spotifyTopArtist || deezerVal.topArtist;
    }

    if (ytmPlaylists.length > 0) {
      rawPlaylists.push(...ytmPlaylists);
    }

    artistsList.push(...iTunesArtists);
    rawAlbums.push(...iTunesAlbums);

    // Only invoke YouTube video search fallback when no authoritative music catalog tracks were found
    let youtubeTracks: UnifiedSearchTrack[] = [];
    const primarySongCount =
      spotifyTracks.length +
      ytmTracks.length +
      localTracks.length +
      iTunesTracks.length +
      (jioVal?.tracks?.length || 0) +
      (deezerVal?.tracks?.length || 0);
    if (primarySongCount < 3) {
      youtubeTracks = await searchYouTube(cleanedQuery).catch(() => []);
      if (youtubeTracks.length === 0 && ytmVideoTracks.length > 0) {
        ytmTracks.push(...ytmVideoTracks.slice(0, 6));
      }
    }

    // Merge and Deduplicate results
    const mergedTracksMap = new Map<string, UnifiedSearchTrack>();

    if (deezerVal?.tracks?.length) {
      deezerVal.tracks.forEach((dt) => {
        const key = `${normalizeString(dt.title)}::${normalizeString(dt.artist.name)}`;
        if (!mergedTracksMap.has(key)) {
          mergedTracksMap.set(key, dt);
        }
      });
    }

    if (jioVal?.tracks?.length) {
      jioVal.tracks.forEach((jt: any) => {
        const key = `${canonicalSongKey(jt.title)}::${normalizeString(jt.artist.name.split(',')[0] || jt.artist.name)}`;
        if (!mergedTracksMap.has(key)) {
          mergedTracksMap.set(key, jt);
        }
      });
    }

    // Query Broadening: if still zero tracks, try individual words from the query
    let isBroadened = false;
    if (primarySongCount === 0 && spotifyTracks.length === 0 && mergedTracksMap.size === 0 && cleanedQuery.split(/\s+/).length > 1) {
      isBroadened = true;
      const words = cleanedQuery.split(/\s+/).filter((w) => w.length > 2);
      for (const word of words) {
        if (mergedTracksMap.size >= 12) break;
        const [dzRes, itRes] = await Promise.allSettled([
          searchDeezerFallback(word),
          searchITunes(word),
        ]);
        if (dzRes.status === 'fulfilled' && dzRes.value) {
          dzRes.value.tracks.forEach((t) => {
            const key = `${normalizeString(t.title)}::${normalizeString(t.artist.name)}`;
            if (!mergedTracksMap.has(key)) mergedTracksMap.set(key, t);
          });
        }
        if (itRes.status === 'fulfilled' && itRes.value) {
          itRes.value.tracks.forEach((t) => {
            const key = `${normalizeString(t.title)}::${normalizeString(t.artist.name)}`;
            if (!mergedTracksMap.has(key)) mergedTracksMap.set(key, t);
          });
        }
      }
    }

    // Add local database results (high priority caching)
    localTracks.forEach((track) => {
      const dedupKey = `${normalizeString(track.title)}::${normalizeString(track.artist.name)}`;
      mergedTracksMap.set(dedupKey, track);
    });

    // Add Spotify results, merging duplicate tracks
    spotifyTracks.forEach((track) => {
      const dedupKey = `${normalizeString(track.title)}::${normalizeString(track.artist.name)}`;
      if (mergedTracksMap.has(dedupKey)) {
        const existing = mergedTracksMap.get(dedupKey)!;
        mergedTracksMap.set(dedupKey, {
          ...track,
          id: existing.id || track.id,
          sourceType: existing.sourceType || track.sourceType,
          sourceId: existing.sourceId || track.sourceId,
          popularity: Math.max(existing.popularity || 0, track.popularity || 0),
          artist: {
            ...track.artist,
            avatarUrl: existing.artist.avatarUrl || track.artist.avatarUrl,
          },
        });
      } else {
        mergedTracksMap.set(dedupKey, track);
      }
    });

    // Add YouTube Music InnerTube official songs (match & enrich existing catalog tracks with instant playable sourceId)
    ytmTracks.forEach((track) => {
      const songCanon = canonicalSongKey(track.title);
      const primaryArt = normalizeString(track.artist.name.split(/[,&]|feat\.?/i)[0] || track.artist.name);
      const dedupKey = `${songCanon}::${primaryArt}`;

      // Check existing catalog tracks by canonical song + artist overlap to attach sourceId
      let matchedKey: string | null = null;
      if (mergedTracksMap.has(dedupKey)) {
        matchedKey = dedupKey;
      } else {
        for (const [k, ex] of mergedTracksMap.entries()) {
          if (canonicalSongKey(ex.title) === songCanon) {
            const exArt = normalizeString(ex.artist.name);
            const ytmTokens = primaryArt.split(' ').filter((w) => w.length >= 3);
            if (exArt.includes(primaryArt) || ytmTokens.some((tok) => exArt.includes(tok))) {
              matchedKey = k;
              break;
            }
          }
        }
      }

      if (matchedKey) {
        const existing = mergedTracksMap.get(matchedKey)!;
        mergedTracksMap.set(matchedKey, {
          ...existing,
          sourceId: existing.sourceId || track.sourceId,
          sourceType: existing.sourceType || track.sourceType,
          coverUrl: existing.coverUrl || track.coverUrl,
        });
      } else {
        mergedTracksMap.set(dedupKey, track);
      }
    });

    // Add YouTube fallback results only when authoritative sources are sparse
    youtubeTracks
      .filter((t) => !isSpamOrPromoTitle(t.title, t.artist.name) && !isGenericArtistName(t.artist.name))
      .forEach((track) => {
        const dedupKey = `${canonicalSongKey(track.title)}::${normalizeString(track.artist.name)}`;
        if (mergedTracksMap.has(dedupKey)) {
          const existing = mergedTracksMap.get(dedupKey)!;
          mergedTracksMap.set(dedupKey, {
            ...existing,
            sourceId: existing.sourceId || track.sourceId,
            sourceType: existing.sourceType || track.sourceType,
          });
        } else {
          mergedTracksMap.set(dedupKey, track);
        }
      });

    // Add iTunes results (high reliability global + regional catalog metadata)
    iTunesTracks.forEach((track) => {
      const primaryArt = normalizeString(track.artist.name.split(/[,&]|feat\.?/i)[0] || track.artist.name);
      const dedupKey = `${canonicalSongKey(track.title)}::${primaryArt}`;
      if (!mergedTracksMap.has(dedupKey)) {
        // Attach playable YTM sourceId if a matching YTM song exists
        const ytmMatch = ytmTracks.find(
          (ytm) =>
            canonicalSongKey(ytm.title) === canonicalSongKey(track.title) &&
            (normalizeString(ytm.artist.name).includes(primaryArt) || primaryArt.includes(normalizeString(ytm.artist.name.split(',')[0] || '')))
        );
        mergedTracksMap.set(dedupKey, ytmMatch?.sourceId ? { ...track, sourceId: ytmMatch.sourceId } : track);
      }
    });

    if (!spotifyTopArtist && iTunesTopArtist) {
      spotifyTopArtist = iTunesTopArtist;
    }

    // Batch query local DB cache for resolved YouTube video IDs for Spotify tracks
    const mergedList = Array.from(mergedTracksMap.values());
    const spotifyIds = mergedList.map(t => t.id).filter(id => !id.startsWith('yt_') && !id.startsWith('dz_') && id.length > 5);

    if (spotifyIds.length > 0 && isDbAvailable()) {
      try {
        const resolvedSources = await sql`
          SELECT track_id, source_id 
          FROM public.track_sources 
          WHERE track_id = ANY(${spotifyIds})
            AND source_type = 'youtube'
        `;

        const sourceMap = new Map<string, string>();
        resolvedSources.forEach((row: any) => {
          sourceMap.set(row.track_id, row.source_id);
        });

        // Inject cached YouTube IDs directly
        mergedList.forEach(t => {
          if (sourceMap.has(t.id)) {
            t.sourceId = sourceMap.get(t.id);
          }
        });
      } catch (dbErr) {
        markDbUnavailable(dbErr);
        console.warn('Failed to query batch track sources:', dbErr);
      }
    }

    // Rank and Score all tracks with detailed Confidence Metrics
    const rankedTracks = mergedList.map((track) => {
      const confidence = calculateConfidenceScore(
        track,
        correctedQuery,
        parsedSearch,
        searchTerms
      );

      const matchDetails = getMatchDetails(
        track,
        correctedQuery,
        parsedSearch
      );

      // Extract canonical metadata parameters without synthetic fake counts
      const language = matchDetails.matchedLanguage || 'English';
      const mood = matchDetails.matchedMood || 'neutral';
      const genre = matchDetails.matchedGenre || 'Pop';
      const activity = matchDetails.matchedActivity || 'chill';

      return {
        ...track,
        score: confidence.overallConfidence,
        confidence,
        isHQ: confidence.overallConfidence > 65,
        language,
        genre,
        mood,
        activity,
        matchDetails,
      };
    });

    // Sort by Quality Score desc
    rankedTracks.sort((a, b) => b.score! - a.score!);

    // Deduplicate redundant versions after sorting
    const dedupedRankedTracks = deduplicateTracks(rankedTracks);

    // Classify and Group results into Sections
    const songs: UnifiedSearchTrack[] = [];
    const videos: UnifiedSearchTrack[] = [...ytmVideoTracks];
    const podcasts: UnifiedSearchTrack[] = [];
    const covers: UnifiedSearchTrack[] = [];
    const live: UnifiedSearchTrack[] = [];

    dedupedRankedTracks.forEach((track) => {
      const normTitle = normalizeString(track.title);
      const durationSec = track.durationMs / 1000;

      if (track.id.startsWith('pod-') || normTitle.includes('podcast') || durationSec > 900) {
        podcasts.push(track);
      } else if (isSpamOrPromoTitle(track.title, track.artist?.name)) {
        // Never allow promos, teasers, or status spam inside primary songs list
        videos.push(track);
      } else if (normTitle.includes('cover') || normTitle.includes('tribute') || normTitle.includes('remix') || normTitle.includes('mashup')) {
        covers.push(track);
      } else if (normTitle.includes('live') || normTitle.includes('concert') || normTitle.includes('session')) {
        live.push(track);
      } else if (normTitle.includes('music video') || normTitle.includes('official video') || normTitle.includes('video song') || normTitle.includes('visualizer')) {
        videos.push(track);
      } else {
        songs.push(track);
      }
    });

    // Format Top Artist details — avoid substring collisions with song titles
    // (e.g. "The Blinding Lights" vs "Blinding Lights", "Pankaj Kesariya" vs "Kesariya")
    const normQueryForArtist = normalizeString(correctedQuery);
    const hasExactSongTitleMatch =
      songs.length > 0 &&
      canonicalSongKey(songs[0]!.title) === canonicalSongKey(correctedQuery);
    const isStrongArtistMatch = (artistName: string): boolean => {
      const normA = normalizeString(artistName || '');
      if (!normA || !normQueryForArtist) return false;
      if (normA === normQueryForArtist || getSimilarity(normQueryForArtist, normA) >= 0.88) return true;
      // Only treat substring artist match as valid when the query isn't already an exact song title
      if (!hasExactSongTitleMatch && (normQueryForArtist.includes(normA) || (normA.includes(normQueryForArtist) && normA.length <= normQueryForArtist.length + 6))) {
        return getSimilarity(normQueryForArtist, normA) >= 0.65;
      }
      return false;
    };

    let topArtist: TopArtist | null = spotifyTopArtist;

    if (topArtist) {
      if (!isStrongArtistMatch(topArtist.name)) {
        topArtist = null;
      } else {
        topArtist.country = topArtist.country || 'IN';
        topArtist.monthlyListeners =
          topArtist.monthlyListeners ||
          (topArtist.followers * 1.6 > 100000
            ? Math.round(topArtist.followers * 1.6)
            : 2450893);
      }
    }

    if (!topArtist && artistsList.length > 0) {
      const matchedArtist =
        artistsList.find((a: any) => isStrongArtistMatch(a.name || '')) ||
        (parsedSearch.intent === 'artist' && !hasExactSongTitleMatch ? artistsList[0] : null);

      if (matchedArtist) {
        const artImg = matchedArtist.coverUrl || matchedArtist.images?.[0]?.url || matchedArtist.avatarUrl || matchedArtist.imageUrl || '';
        topArtist = {
          id: matchedArtist.id,
          name: matchedArtist.name,
          coverUrl: artImg,
          imageUrl: artImg,
          avatarUrl: artImg,
          followers: matchedArtist.followers || 150000,
          popularity: matchedArtist.popularity || 75,
          genres: matchedArtist.genres || ['Artist'],
          verified: true,
        } as TopArtist & { imageUrl?: string; avatarUrl?: string };
      }
    }

    if (topArtist) {
      const artImg = topArtist.coverUrl || (topArtist as any).imageUrl || (topArtist as any).avatarUrl || '';
      (topArtist as any).imageUrl = artImg;
      (topArtist as any).avatarUrl = artImg;
    }

    if (topArtist && !artistsList.some((a: any) => normalizeString(a.name) === normalizeString(topArtist!.name))) {
      artistsList.unshift({
        id: topArtist.id,
        name: topArtist.name,
        coverUrl: topArtist.coverUrl,
        followers: topArtist.followers,
        popularity: topArtist.popularity,
        genres: topArtist.genres,
        verified: true,
      });
    }

    // Deduplicate identical artists, albums, and playlists while preferring entries with cover artwork
    artistsList = canonicalDedupeList(artistsList, (a) => normalizeString(a?.name || ''));
    rawAlbums = canonicalDedupeList(
      rawAlbums,
      (al) => `${normalizeString(al?.name || al?.title || '')}::${normalizeString(al?.artist?.name || al?.artistName || '')}`
    );
    rawPlaylists = canonicalDedupeList(rawPlaylists, (pl) => normalizeString(pl?.name || ''));

    // Support AI queries (generate dynamic playlist metadata on the fly if query matches mood/intent)
    let aiMix = null;
    if (semanticIntent.intent !== 'general') {
      let emoji = '🤖';
      let gradient = 'from-cyan-500 via-purple-600 to-indigo-500';

      if (semanticIntent.intent === 'mood') {
        if (semanticIntent.vibe === 'sleep') { emoji = '☁️'; gradient = 'from-slate-800 via-slate-900 to-neutral-900'; }
        if (semanticIntent.vibe === 'gym' || semanticIntent.vibe === 'workout') { emoji = '⚡'; gradient = 'from-red-500 via-orange-600 to-amber-500'; }
        if (semanticIntent.vibe === 'study' || semanticIntent.vibe === 'coding') { emoji = '📚'; gradient = 'from-blue-600 via-cyan-600 to-emerald-500'; }
        if (semanticIntent.vibe === 'rain') { emoji = '🌧️'; gradient = 'from-sky-700 via-teal-800 to-indigo-900'; }
        if (semanticIntent.vibe === 'sad') { emoji = '🖤'; gradient = 'from-neutral-700 via-zinc-800 to-slate-900'; }
        if (semanticIntent.vibe === 'romantic') { emoji = '💖'; gradient = 'from-rose-500 via-pink-600 to-purple-500'; }
      } else if (semanticIntent.intent === 'similarity') {
        emoji = '🎵';
        gradient = 'from-indigo-500 via-purple-600 to-pink-500';
      }

      aiMix = {
        title: `AI ${correctedQuery.charAt(0).toUpperCase() + correctedQuery.slice(1)} Mix`,
        description: `A custom generated station optimized for your search: "${correctedQuery}"`,
        tracks: songs.slice(0, 8),
        icon: emoji,
        gradient: gradient
      };
    }

    // Check if the results list is completely empty or low-confidence
    const totalResults = songs.length + videos.length + covers.length + live.length + artistsList.length + rawAlbums.length;
    const hasLowConfidence = rankedTracks.length > 0 && rankedTracks[0].score! < 30;

    let suggestedArtists: any[] = [];
    let suggestedSongs: UnifiedSearchTrack[] = [];
    let popularBengaliSongs: UnifiedSearchTrack[] = [];

    if (totalResults === 0) {
      console.log('No search results found from providers. Fetching fallback suggestions...');

      // 1. Fetch Suggested Artists from local database
      try {
        const topLocalArtists = await sql`
          SELECT id, name, genres, popularity, images
          FROM public.artists
          ORDER BY popularity DESC
          LIMIT 6
        `;
        suggestedArtists = topLocalArtists.map((a: any) => {
          let coverUrl = '';
          if (a.images) {
            try {
              const imgs = typeof a.images === 'string' ? JSON.parse(a.images) : a.images;
              coverUrl = imgs?.[0]?.url || '';
            } catch { }
          }
          return {
            id: a.id,
            name: a.name,
            coverUrl,
            followers: 124058,
            popularity: a.popularity || 60,
            genres: a.genres || [],
            verified: true,
          };
        });
      } catch (err) {
        console.warn('Fallback artist lookup failed:', err);
      }

      // 2. Fetch Suggested Songs (trending tracks in local database)
      try {
        const topLocalTracks = await sql`
          SELECT 
            t.id, t.title, t.duration_ms as "durationMs", t.popularity, t.preview_url as "previewUrl",
            a.id as artist_id, a.name as artist_name,
            al.id as album_id, al.name as album_name, al.images as album_images
          FROM public.tracks t
          JOIN public.artists a ON t.artist_id = a.id
          LEFT JOIN public.albums al ON t.album_id = al.id
          ORDER BY t.popularity DESC
          LIMIT 10
        `;
        suggestedSongs = topLocalTracks.map((row: any) => {
          let coverUrl = '';
          if (row.album_images) {
            try {
              const imgs = typeof row.album_images === 'string' ? JSON.parse(row.album_images) : row.album_images;
              coverUrl = imgs?.[0]?.url || '';
            } catch { }
          }
          return {
            id: row.id,
            title: row.title,
            artist: { id: row.artist_id, name: row.artist_name },
            album: { id: row.album_id, name: row.album_name, coverUrl },
            durationMs: row.durationMs || 180000,
            popularity: row.popularity || 50,
            previewUrl: row.previewUrl || '',
            sourceType: 'youtube',
            coverUrl,
          };
        });
      } catch (err) {
        console.warn('Fallback songs lookup failed:', err);
      }

      // 3. Dynamic Spotify Search for Popular Bengali Songs
      try {
        const bengaliSearch = await searchSpotify('Popular Bengali Songs');
        popularBengaliSongs = bengaliSearch.tracks.slice(0, 6);
      } catch (err) {
        console.warn('Failed to resolve popular Bengali songs fallback:', err);
      }
    }

    // Determine Top Result: prefer exact song match when user queries song title or artist + song title.
    // Only let an artist with the same name as a song title beat the song if top songs actually feature that artist.
    let topResult: { type: 'artist' | 'song' | 'album' | 'playlist'; data: any } | null = null;
    const normQ = normalizeString(correctedQuery);
    const normTopArtist = topArtist ? normalizeString(topArtist.name) : '';
    const isExactArtistQuery =
      Boolean(topArtist) &&
      (normTopArtist === normQ || getSimilarity(normQ, normTopArtist) >= 0.9);
    const topSongsFeatureTopArtist =
      Boolean(topArtist) &&
      songs.slice(0, 3).some((s) => {
        const sArt = normalizeString(s.artist?.name || '');
        return Boolean(normTopArtist) && (sArt === normTopArtist || sArt.includes(normTopArtist) || normTopArtist.includes(sArt));
      });
    const topSongStrongMatch =
      songs.length > 0 &&
      (hasExactSongTitleMatch || (songs[0]!.score || 0) >= 88 || Boolean(parsedSearch.entities?.track));

    if (isExactArtistQuery && topArtist && (!hasExactSongTitleMatch || topSongsFeatureTopArtist)) {
      topResult = { type: 'artist', data: topArtist };
    } else if (songs.length > 0 && topSongStrongMatch) {
      topResult = { type: 'song', data: songs[0] };
    } else if (topArtist) {
      topResult = { type: 'artist', data: topArtist };
    } else if (songs.length > 0) {
      topResult = { type: 'song', data: songs[0] };
    } else if (rawAlbums.length > 0) {
      topResult = { type: 'album', data: rawAlbums[0] };
    } else if (rawPlaylists.length > 0) {
      topResult = { type: 'playlist', data: rawPlaylists[0] };
    }

    const responsePayload: GroupedSearchResults = {
      topResult,
      topArtist,
      artists: artistsList.slice(0, 6),
      songs: songs.slice(0, 15),
      albums: rawAlbums.slice(0, 6),
      playlists: rawPlaylists.slice(0, 6),
      videos: videos.slice(0, 6),
      podcasts: podcasts.slice(0, 6),
      covers: covers.slice(0, 6),
      live: live.slice(0, 6),
      aiMix,
      cached: false,
      didYouMean,
      originalQuery: query,
      correctedQuery,
      intent: parsedSearch.intent,
      language: detectedLang.language,
      suggestedArtists,
      suggestedSongs,
      popularBengaliSongs,
      diagnostics: {
        originalQuery: query,
        correctedQuery,
        pipelineSteps: [
          { name: 'Spell Correction', status: didYouMean ? 'passed' : 'skipped', details: didYouMean ? `Corrected to "${correctedQuery}"` : 'Exact query' },
          { name: 'Phonetic & Transliteration', status: searchTerms.length > 1 ? 'passed' : 'skipped', details: `${searchTerms.length} search variations` },
          { name: 'Multi-Provider Search', status: mergedTracksMap.size > 0 ? 'passed' : 'failed', details: `Found ${mergedTracksMap.size} tracks` },
          { name: 'Query Broadening Cascade', status: isBroadened ? (mergedTracksMap.size > 0 ? 'passed' : 'failed') : 'skipped', details: isBroadened ? `Broadened tokens parsed` : 'Not required' },
          { name: 'Metadata & Source Resolution', status: songs.length > 0 ? 'passed' : 'failed', details: `${songs.length} playable tracks` }
        ],
        providerStats: {
          local: localTracks.length,
          spotify: spotifyTracks.length,
          youtube: youtubeTracks.length + ytmTracks.length,
          deezer: 0
        },
        isBroadened
      }
    };

    // Cache result in memory (instant repeat) & Redis (10 minutes)
    if (totalResults > 0) {
      SEARCH_MEM_CACHE.set(cacheKey, { expiresAt: Date.now() + SEARCH_MEM_TTL_MS, payload: responsePayload });
      if (SEARCH_MEM_CACHE.size > 150) {
        const firstKey = SEARCH_MEM_CACHE.keys().next().value;
        if (firstKey) SEARCH_MEM_CACHE.delete(firstKey);
      }
    }
    if (redis && totalResults > 0) {
      try {
        await redis.set(cacheKey, responsePayload, { ex: 600 });
      } catch (err) {
        console.warn('Redis write error in hybrid search:', err);
      }
    }

    return NextResponse.json(responsePayload);
  } catch (error: any) {
    console.error('Grouped search route error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Helper to query YouTube Search API with keyless web scraper fallback
async function searchYouTube(query: string): Promise<UnifiedSearchTrack[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;

  if (apiKey) {
    try {
      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(
        query
      )}&type=video&key=${apiKey}&maxResults=8`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        const items = data.items || [];
        if (items.length > 0) {
          return items.map((item: any) => {
            const coverUrl = item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || '';
            return {
              id: `yt_${item.id.videoId}`,
              title: decodeHTMLEntities(item.snippet?.title || 'Unknown Video'),
              artist: {
                name: decodeHTMLEntities(item.snippet?.channelTitle || 'Unknown Creator'),
              },
              album: {
                name: 'YouTube',
                coverUrl,
              },
              durationMs: 240000,
              popularity: 50,
              previewUrl: '',
              sourceType: 'youtube' as const,
              sourceId: item.id.videoId,
              coverUrl,
              genres: [],
            };
          });
        }
      }
    } catch (err) {
      console.warn('YouTube search API request failed:', err);
    }
  }

  // Keyless YouTube Web Fallback (last resort: extracts real channel/artist or rejects unattributed spam)
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const blocks = html.split('"videoRenderer":{"videoId":"').slice(1, 10);
    const parsed: UnifiedSearchTrack[] = [];
    for (const block of blocks) {
      const vid = block.slice(0, 11);
      if (!/^[a-zA-Z0-9_-]{11}$/.test(vid)) continue;
      const titleM = /"title":\{"runs":\[\{"text":"([^"]+)"/.exec(block);
      const ownerM = /"(?:ownerText|shortBylineText|longBylineText)":\{"runs":\[\{"text":"([^"]+)"/.exec(block);
      if (!titleM) continue;
      const rawTitle = decodeHTMLEntities(titleM[1]!.replace(/\\u0026/g, '&').replace(/\\"/g, '"'));
      let channelArtist = ownerM ? decodeHTMLEntities(ownerM[1]!.replace(/\\u0026/g, '&').replace(/\\"/g, '"')).replace(/\s*-\s*Topic$/i, '').trim() : '';
      // Prefer explicit "Song - Artist" or "Artist - Song" if channel is a label/distributor
      if (!channelArtist || /youtube|vevo|records|music|t-series|sony|zee/i.test(channelArtist)) {
        const dashParts = rawTitle.split('|')[0]?.split(/\s+[-–]\s+/);
        if (dashParts && dashParts.length >= 2 && dashParts[1]!.length < 40) {
          channelArtist = cleanTitle(dashParts[1]!);
        }
      }
      if (!channelArtist || isGenericArtistName(channelArtist) || isSpamOrPromoTitle(rawTitle, channelArtist)) {
        continue;
      }
      const coverUrl = `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
      parsed.push({
        id: `yt_${vid}`,
        title: cleanTitle(rawTitle),
        artist: { name: channelArtist },
        album: { name: 'Single', coverUrl },
        durationMs: 210000,
        popularity: 55,
        previewUrl: '',
        sourceType: 'youtube' as const,
        sourceId: vid,
        coverUrl,
        genres: [],
      });
      if (parsed.length >= 5) break;
    }
    return parsed;
  } catch {
    return [];
  }
}

// Helper to query Deezer Search API (tracks, artists, albums, playlists) with strict timeouts
async function searchDeezerFallback(query: string): Promise<{ tracks: UnifiedSearchTrack[]; topArtist: TopArtist | null; artists?: any[]; albums?: any[]; playlists?: any[] }> {
  try {
    const [res, artistRes, albumRes, playlistRes] = await Promise.allSettled([
      fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=25`, { signal: AbortSignal.timeout(2500) }),
      fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=5`, { signal: AbortSignal.timeout(2500) }),
      fetch(`https://api.deezer.com/search/album?q=${encodeURIComponent(query)}&limit=6`, { signal: AbortSignal.timeout(2500) }),
      fetch(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=6`, { signal: AbortSignal.timeout(2500) }),
    ]);

    const data = res.status === 'fulfilled' && res.value.ok ? await res.value.json() : { data: [] };
    const items = data.data || [];

    const artistData = artistRes.status === 'fulfilled' && artistRes.value.ok ? await artistRes.value.json() : { data: [] };
    const deezerArtists = artistData.data || [];

    const albumData = albumRes.status === 'fulfilled' && albumRes.value.ok ? await albumRes.value.json() : { data: [] };
    const deezerAlbums = albumData.data || [];

    const playlistData = playlistRes.status === 'fulfilled' && playlistRes.value.ok ? await playlistRes.value.json() : { data: [] };
    const deezerPlaylists = playlistData.data || [];

    let topArtist: TopArtist | null = null;
    const normQ = normalizeString(query);

    // 1. Check direct Deezer artist endpoint for exact/close artist match
    if (deezerArtists.length > 0) {
      const matched = deezerArtists.find((a: any) => {
        const normA = normalizeString(a.name || '');
        return normQ === normA || normQ.includes(normA) || normA.includes(normQ) || getSimilarity(normQ, normA) >= 0.6;
      }) || deezerArtists[0];

      if (matched) {
        topArtist = {
          id: `dz_${matched.id}`,
          name: matched.name,
          coverUrl: matched.picture_xl || matched.picture_big || matched.picture_medium || '',
          followers: matched.nb_fan || 500000,
          popularity: 88,
          genres: ['Pop', 'Hits'],
          verified: true,
        };
      }
    }

    // 2. Fallback check tracks first artist if direct artist match wasn't found
    if (!topArtist && items.length > 0) {
      const best = items[0];
      const artistName = best.artist?.name || '';
      const normA = normalizeString(artistName);
      if (normQ && normA && (normQ === normA || normQ.includes(normA) || normA.includes(normQ) || getSimilarity(normQ, normA) >= 0.6)) {
        topArtist = {
          id: `dz_${best.artist?.id || 'artist'}`,
          name: artistName,
          coverUrl: best.artist?.picture_xl || best.artist?.picture_medium || '',
          followers: 1250000,
          popularity: 85,
          genres: ['Pop', 'Hits'],
          verified: true,
        };
      }
    }

    const artistsMap = new Map();
    if (topArtist) {
      artistsMap.set(topArtist.id, {
        id: topArtist.id,
        name: topArtist.name,
        coverUrl: topArtist.coverUrl,
        followers: topArtist.followers,
        popularity: topArtist.popularity,
        genres: topArtist.genres,
        verified: true,
      });
    }

    deezerArtists.forEach((a: any) => {
      const artId = `dz_${a.id}`;
      if (!artistsMap.has(artId)) {
        artistsMap.set(artId, {
          id: artId,
          name: a.name,
          coverUrl: a.picture_xl || a.picture_big || a.picture_medium || '',
          followers: a.nb_fan || 300000,
          popularity: 80,
          genres: ['Music'],
          verified: true,
        });
      }
    });

    const albumsMap = new Map();
    deezerAlbums.forEach((al: any) => {
      if (!al?.id) return;
      const albId = String(al.id);
      albumsMap.set(albId, {
        id: `dz_${albId}`,
        source: 'deezer',
        name: al.title,
        coverUrl: al.cover_xl || al.cover_big || al.cover_medium || '',
        releaseDate: '',
        type: al.record_type || 'album',
        artist: { name: al.artist?.name || 'Artist' },
      });
    });

    const parsedPlaylists = deezerPlaylists
      .filter((p: any) => p?.id && p?.title)
      .map((p: any) => ({
        id: `dz_pl_${p.id}`,
        source: 'deezer',
        name: p.title,
        coverUrl: p.picture_xl || p.picture_big || p.picture_medium || '',
        owner: p.user?.name || 'Deezer',
        trackCount: p.nb_tracks || 0,
      }));

    const tracks: UnifiedSearchTrack[] = items.map((item: any) => {
      const artId = `dz_${item.artist?.id || 'artist'}`;
      const cover = item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || '';

      if (item.artist && !artistsMap.has(artId)) {
        artistsMap.set(artId, {
          id: artId,
          name: item.artist.name,
          coverUrl: item.artist.picture_medium || '',
          followers: 500000,
          popularity: 75,
          genres: [],
          verified: true
        });
      }

      const albId = String(item.album?.id || 'album');
      if (item.album && !albumsMap.has(albId)) {
        albumsMap.set(albId, {
          id: albId,
          name: item.album.title,
          coverUrl: cover,
          releaseDate: new Date().getFullYear().toString(),
          type: 'album',
          artist: { name: item.artist?.name || 'Unknown Artist' }
        });
      }

      return {
        id: `dz_${item.id}`,
        title: item.title,
        artist: {
          id: artId,
          name: item.artist?.name || 'Unknown Artist',
          avatarUrl: item.artist?.picture_medium || '',
        },
        album: {
          id: albId,
          name: item.album?.title || 'Unknown Album',
          coverUrl: cover,
          releaseDate: new Date().getFullYear().toString(),
        },
        durationMs: (item.duration || 180) * 1000,
        popularity: 70,
        previewUrl: item.preview || '',
        sourceType: 'youtube' as const,
        coverUrl: cover,
        explicit: item.explicit_lyrics || false,
        genres: [],
      };
    });

    return {
      tracks,
      topArtist,
      artists: Array.from(artistsMap.values()),
      albums: Array.from(albumsMap.values()),
      playlists: parsedPlaylists
    };
  } catch (err) {
    console.error('Deezer search fallback failed:', err);
    return { tracks: [], topArtist: null, artists: [], albums: [], playlists: [] };
  }
}

// Helper to query Spotify Search
async function searchSpotify(query: string): Promise<{ tracks: UnifiedSearchTrack[]; topArtist: TopArtist | null; artists?: any[]; albums?: any[]; playlists?: any[] }> {
  if (!isSpotifyApiAvailable()) {
    return searchDeezerFallback(query);
  }
  try {
    const token = await getSpotifyAccessToken();
    const response = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track,artist,album,playlist&limit=25`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(4000),
      }
    );

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        markSpotifyApiBlocked(15);
      }
      console.warn('Spotify API failed in hybrid search, falling back to Deezer. Status:', response.statusText);
      return searchDeezerFallback(query);
    }

    const data = await response.json();

    let topArtist: TopArtist | null = null;
    const spotifyArtists = data.artists?.items || [];
    if (spotifyArtists.length > 0) {
      const bestArtist = spotifyArtists[0];
      if (normalizeString(bestArtist.name).includes(normalizeString(query)) || normalizeString(query).includes(normalizeString(bestArtist.name))) {
        topArtist = {
          id: bestArtist.id,
          name: bestArtist.name,
          coverUrl: bestArtist.images?.[0]?.url || '',
          followers: bestArtist.followers?.total || 0,
          popularity: bestArtist.popularity || 0,
          genres: bestArtist.genres || [],
          verified: true,
        };
      }
    }

    const spotifyTracks = (data.tracks?.items || []).filter((item: any) => item && item.id);

    const artistIds = Array.from(new Set<string>(
      spotifyTracks.map((item: any) => item.artists?.[0]?.id).filter(Boolean)
    ));

    const artistDetailsMap = new Map<string, { avatarUrl: string; genres: string[] }>();
    if (artistIds.length > 0) {
      try {
        const batchArtistsRes = await fetch(
          `https://api.spotify.com/v1/artists?ids=${artistIds.slice(0, 50).join(',')}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (batchArtistsRes.ok) {
          const batchData = await batchArtistsRes.json();
          batchData.artists?.forEach((art: any) => {
            if (art) {
              artistDetailsMap.set(art.id, {
                avatarUrl: art.images?.[0]?.url || '',
                genres: art.genres || [],
              });
            }
          });
        }
      } catch (batchErr) {
        console.warn('Failed to batch resolve Spotify artists details:', batchErr);
      }
    }

    const tracks: UnifiedSearchTrack[] = spotifyTracks.map((item: any) => {
      const artId = item.artists?.[0]?.id;
      const details = artId ? artistDetailsMap.get(artId) : undefined;

      return {
        id: item.id,
        title: item.name,
        artist: {
          id: artId,
          name: item.artists?.[0]?.name || 'Unknown Artist',
          avatarUrl: details?.avatarUrl || '',
        },
        album: {
          id: item.album?.id,
          name: item.album?.name,
          coverUrl: item.album?.images?.[0]?.url || '',
          releaseDate: item.album?.release_date || '',
        },
        durationMs: item.duration_ms,
        popularity: item.popularity || 0,
        previewUrl: item.preview_url || '',
        sourceType: 'youtube',
        coverUrl: item.album?.images?.[0]?.url || '',
        explicit: item.explicit || false,
        genres: details?.genres || [],
      };
    });

    const parsedArtists = (spotifyArtists || []).filter((a: any) => a && a.id).map((a: any) => ({
      id: a.id,
      name: a.name,
      coverUrl: a.images?.[0]?.url || '',
      followers: a.followers?.total || 0,
      popularity: a.popularity || 0,
      genres: a.genres || [],
      verified: true
    }));

    const parsedAlbums = (data.albums?.items || []).filter((a: any) => a && a.id).map((a: any) => ({
      id: a.id,
      name: a.name,
      coverUrl: a.images?.[0]?.url || '',
      releaseDate: a.release_date || '',
      type: a.album_type || 'album',
      artist: { name: a.artists?.[0]?.name || 'Unknown Artist' }
    }));

    const parsedPlaylists = (data.playlists?.items || []).filter((p: any) => p && p.id).map((p: any) => ({
      id: p.id,
      name: p.name,
      coverUrl: p.images?.[0]?.url || '',
      owner: p.owner?.display_name || 'Spotify',
      trackCount: p.tracks?.total || 0
    }));

    return {
      tracks,
      topArtist,
      artists: parsedArtists,
      albums: parsedAlbums,
      playlists: parsedPlaylists
    };
  } catch (error) {
    console.warn('Error searching Spotify, falling back to Deezer:', error);
    return searchDeezerFallback(query);
  }
}

// Helper to query local database with Trigram fuzzy match & script matches
async function searchLocalDatabase(
  query: string,
  searchTerms: string[],
  expandedSynonyms: string[]
): Promise<UnifiedSearchTrack[]> {
  if (!isDbAvailable()) return [];
  try {
    const termsCondition = searchTerms.map(t => `%${t.toLowerCase()}%`);
    const synonymsCondition = expandedSynonyms.map(t => `%${t.toLowerCase()}%`);

    const results = await sql`
      SELECT 
        t.id, 
        t.title, 
        t.duration_ms as "durationMs", 
        t.popularity, 
        t.preview_url as "previewUrl",
        a.id as artist_id,
        a.name as artist_name,
        a.images as artist_images,
        a.genres as artist_genres,
        al.id as album_id,
        al.name as album_name,
        al.images as album_images,
        al.release_date as album_release,
        ts.source_type as "sourceType",
        ts.source_id as "sourceId"
      FROM public.tracks t
      JOIN public.artists a ON t.artist_id = a.id
      LEFT JOIN public.albums al ON t.album_id = al.id
      LEFT JOIN public.track_sources ts ON t.id = ts.track_id
      WHERE similarity(t.title, ${query}) > 0.12 
         OR similarity(a.name, ${query}) > 0.12
         ${termsCondition.length > 0 ? sql`OR LOWER(t.title) LIKE ANY(${termsCondition}) OR LOWER(a.name) LIKE ANY(${termsCondition})` : sql``}
         ${synonymsCondition.length > 0 ? sql`OR LOWER(t.title) LIKE ANY(${synonymsCondition}) OR LOWER(a.name) LIKE ANY(${synonymsCondition}) OR a.genres::text LIKE ANY(${synonymsCondition})` : sql``}
      ORDER BY similarity(t.title, ${query}) DESC
      LIMIT 20
    `;

    return results.map((row: any) => {
      let coverUrl = '';
      if (row.album_images) {
        try {
          const imgs = typeof row.album_images === 'string' ? JSON.parse(row.album_images) : row.album_images;
          coverUrl = imgs?.[0]?.url || '';
        } catch { }
      }

      let avatarUrl = '';
      if (row.artist_images) {
        try {
          const imgs = typeof row.artist_images === 'string' ? JSON.parse(row.artist_images) : row.artist_images;
          avatarUrl = imgs?.[0]?.url || '';
        } catch { }
      }

      return {
        id: row.id,
        title: row.title,
        artist: {
          id: row.artist_id,
          name: row.artist_name,
          avatarUrl,
        },
        album: {
          id: row.album_id,
          name: row.album_name,
          coverUrl,
          releaseDate: row.album_release,
        },
        durationMs: row.durationMs || 0,
        popularity: row.popularity || 0,
        previewUrl: row.previewUrl || '',
        sourceType: (row.sourceType as 'youtube' | 'cloud') || 'youtube',
        sourceId: row.sourceId || undefined,
        coverUrl,
        genres: row.artist_genres || [],
      };
    });
  } catch (error) {
    markDbUnavailable(error);
    console.error('Error searching local database:', error);
    return [];
  }
}

// Helper to query iTunes Search API directly (tracks, artists, and dedicated albums)
async function searchITunes(query: string): Promise<{ tracks: UnifiedSearchTrack[]; topArtist: TopArtist | null; artists?: any[]; albums?: any[] }> {
  try {
    const [songsInRes, songsUsRes, artistsRes, albumsRes] = await Promise.allSettled([
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=IN&media=music&entity=song&limit=18`, { signal: AbortSignal.timeout(2600) }),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=US&media=music&entity=song&limit=18`, { signal: AbortSignal.timeout(2600) }),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=IN&media=music&entity=musicArtist&limit=5`, { signal: AbortSignal.timeout(2600) }),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=IN&media=music&entity=album&limit=6`, { signal: AbortSignal.timeout(2600) }),
    ]);

    const inData = songsInRes.status === 'fulfilled' && songsInRes.value.ok ? await songsInRes.value.json() : { results: [] };
    const usData = songsUsRes.status === 'fulfilled' && songsUsRes.value.ok ? await songsUsRes.value.json() : { results: [] };
    const rawCombined = [...(inData.results || []), ...(usData.results || [])];
    const seenTrackIds = new Set<number>();
    const results = rawCombined.filter((item: any) => {
      if (!item?.trackId || seenTrackIds.has(item.trackId)) return false;
      seenTrackIds.add(item.trackId);
      return true;
    });

    const artistData = artistsRes.status === 'fulfilled' && artistsRes.value.ok ? await artistsRes.value.json() : { results: [] };
    const artistResults = artistData.results || [];

    let topArtist: TopArtist | null = null;
    const normQ = normalizeString(query);

    // 1. Check direct iTunes musicArtist entity results
    if (artistResults.length > 0) {
      const bestArtist = artistResults.find((a: any) => {
        const normA = normalizeString(a.artistName || '');
        return normQ === normA || normQ.includes(normA) || normA.includes(normQ) || getSimilarity(normQ, normA) >= 0.6;
      }) || artistResults[0];

      if (bestArtist) {
        // Find high-res image from song results if available
        const matchingSong = results.find((s: any) => s.artistId === bestArtist.artistId);
        const artCover = matchingSong ? (matchingSong.artworkUrl100 || '').replace('100x100bb', '600x600bb') : '';

        topArtist = {
          id: `itunes_${bestArtist.artistId || 'artist'}`,
          name: bestArtist.artistName || 'Unknown Artist',
          coverUrl: artCover,
          followers: 850000,
          popularity: 85,
          genres: [bestArtist.primaryGenreName || 'Pop'],
          verified: true,
        };
      }
    }

    // 2. Fallback check first song's artist if artist search wasn't conclusive
    if (!topArtist && results.length > 0) {
      const best = results[0];
      const normA = normalizeString(best.artistName || '');
      if (normQ === normA || normQ.includes(normA) || normA.includes(normQ) || getSimilarity(normQ, normA) >= 0.6) {
        topArtist = {
          id: `itunes_${best.artistId || 'artist'}`,
          name: best.artistName || 'Unknown Artist',
          coverUrl: (best.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          followers: 850000,
          popularity: 80,
          genres: [best.primaryGenreName || 'Pop'],
          verified: true,
        };
      }
    }

    const artistsMap = new Map();
    if (topArtist) {
      artistsMap.set(topArtist.id, {
        id: topArtist.id,
        name: topArtist.name,
        coverUrl: topArtist.coverUrl,
        followers: topArtist.followers,
        popularity: topArtist.popularity,
        genres: topArtist.genres,
        verified: true,
      });
    }

    artistResults.forEach((a: any) => {
      const artId = `itunes_${a.artistId}`;
      if (!artistsMap.has(artId)) {
        const matchingSong = results.find((s: any) => s.artistId === a.artistId);
        const artCover = matchingSong ? (matchingSong.artworkUrl100 || '').replace('100x100bb', '600x600bb') : '';
        artistsMap.set(artId, {
          id: artId,
          name: a.artistName,
          coverUrl: artCover,
          followers: 500000,
          popularity: 75,
          genres: [a.primaryGenreName || 'Pop'],
          verified: true,
        });
      }
    });

    const albumsMap = new Map();
    const albumData = albumsRes.status === 'fulfilled' && albumsRes.value.ok ? await albumsRes.value.json() : { results: [] };
    (albumData.results || []).forEach((al: any) => {
      if (!al?.collectionId) return;
      const highRes = (al.artworkUrl100 || al.artworkUrl60 || '').replace('100x100bb', '600x600bb');
      albumsMap.set(al.collectionId, {
        id: `itunes_alb_${al.collectionId}`,
        source: 'itunes',
        name: al.collectionName || 'Unknown Album',
        coverUrl: highRes,
        releaseDate: al.releaseDate ? al.releaseDate.substring(0, 4) : '',
        type: 'album',
        artist: { name: al.artistName || 'Artist' },
      });
    });

    const tracks: UnifiedSearchTrack[] = results.map((item: any, idx: number) => {
      const highResCover = (item.artworkUrl100 || item.artworkUrl60 || '').replace('100x100bb', '600x600bb').replace('60x60bb', '600x600bb');
      const artId = `itunes_${item.artistId}`;

      if (!artistsMap.has(artId)) {
        artistsMap.set(artId, {
          id: artId,
          name: item.artistName || 'Unknown Artist',
          coverUrl: highResCover,
          followers: 350000,
          popularity: 70,
          genres: [item.primaryGenreName || 'Pop'],
          verified: true,
        });
      }

      if (item.collectionId && !albumsMap.has(item.collectionId)) {
        albumsMap.set(item.collectionId, {
          id: `itunes_alb_${item.collectionId}`,
          name: item.collectionName || 'Unknown Album',
          coverUrl: highResCover,
          releaseDate: item.releaseDate ? item.releaseDate.substring(0, 4) : '',
          type: 'album',
          artist: { name: item.artistName || 'Unknown Artist' },
        });
      }

      return {
        id: `itunes_${item.trackId}`,
        title: item.trackName || 'Unknown Track',
        artist: {
          id: artId,
          name: item.artistName || 'Unknown Artist',
          avatarUrl: highResCover,
        },
        album: {
          id: `itunes_alb_${item.collectionId}`,
          name: item.collectionName || 'Unknown Album',
          coverUrl: highResCover,
          releaseDate: item.releaseDate ? item.releaseDate.substring(0, 4) : '',
        },
        durationMs: item.trackTimeMillis || 200000,
        popularity: Math.max(40, 89 - idx * 2),
        previewUrl: item.previewUrl || '',
        sourceType: 'youtube' as const,
        coverUrl: highResCover,
        explicit: item.trackExpliciteness === 'explicit',
        genres: item.primaryGenreName ? [item.primaryGenreName] : [],
      };
    });

    return {
      tracks,
      topArtist,
      artists: Array.from(artistsMap.values()),
      albums: Array.from(albumsMap.values())
    };
  } catch (err) {
    console.warn('iTunes Search API failed:', err);
    return { tracks: [], topArtist: null, artists: [], albums: [] };
  }
}
