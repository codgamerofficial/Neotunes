import { NextResponse } from 'next/server';
import { getSpotifyAccessToken, isSpotifyApiAvailable } from '@/services/spotify';
import { sql, isDbAvailable, markDbUnavailable } from '@/lib/db';
import { fetchJioSaavnAutocomplete } from '@/services/jiosaavn';
import {
  normalizeString,
  correctSpelling,
  transliterateQuery,
  getSimilarity,
  parseSearchQuery,
} from '@/lib/searchEngine';

// In-memory LRU prefix cache for fast sub-50ms suggestions
const SUGGESTIONS_CACHE = new Map<string, { timestamp: number; data: any }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query || !query.trim()) {
    return NextResponse.json({
      query: '',
      didYouMean: false,
      songs: [],
      artists: [],
      albums: [],
      playlists: [],
      genres: [],
      aiSuggestions: [],
    });
  }

  const normalized = normalizeString(query);
  const cacheKey = `sug_${normalized}`;

  // Check in-memory cache
  const cached = SUGGESTIONS_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return NextResponse.json(cached.data);
  }

  const spellCheck = correctSpelling(normalized);
  const spellChecked = spellCheck.corrected;
  const didYouMean = spellCheck.changed;
  const searchTerms = transliterateQuery(spellChecked);
  const parsed = parseSearchQuery(spellChecked);

  let songs: any[] = [];
  let artists: any[] = [];
  let albums: any[] = [];
  let playlists: any[] = [];
  const genresSet = new Set<string>();

  // 1. Try Spotify API only if available
  let spotifySuccess = false;
  if (isSpotifyApiAvailable()) {
    try {
      const token = await getSpotifyAccessToken();
      const spotifyUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(spellChecked)}&type=track,artist,album,playlist&limit=5`;
      const spotifyRes = await fetch(spotifyUrl, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(2000),
      });

      if (spotifyRes.ok) {
        const data = await spotifyRes.json();
        spotifySuccess = true;

        songs = (data.tracks?.items || []).filter(Boolean).map((t: any) => ({
          id: t.id,
          title: t.name,
          artist: t.artists?.[0]?.name || 'Unknown Artist',
          coverUrl: t.album?.images?.[0]?.url || '',
          type: 'song',
        }));

        artists = (data.artists?.items || []).filter(Boolean).map((a: any) => {
          a.genres?.slice(0, 2).forEach((g: string) => genresSet.add(g));
          return {
            id: a.id,
            name: a.name,
            coverUrl: a.images?.[0]?.url || '',
            type: 'artist',
          };
        });

        albums = (data.albums?.items || []).filter(Boolean).map((a: any) => ({
          id: a.id,
          name: a.name,
          artist: a.artists?.[0]?.name || 'Unknown Artist',
          coverUrl: a.images?.[0]?.url || '',
          type: 'album',
        }));

        playlists = (data.playlists?.items || []).filter(Boolean).map((p: any) => ({
          id: p.id,
          name: p.name,
          coverUrl: p.images?.[0]?.url || '',
          type: 'playlist',
        }));
      }
    } catch {
      spotifySuccess = false;
    }
  }

  // 2. If Spotify failed or incomplete, query fast JioSaavn Autocomplete + iTunes IN/US in parallel
  if (!spotifySuccess || (songs.length === 0 && artists.length === 0)) {
    try {
      const [jioAutoRes, inRes, usRes] = await Promise.allSettled([
        fetchJioSaavnAutocomplete(spellChecked),
        fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(spellChecked)}&country=IN&media=music&entity=song,musicArtist&limit=6`, { signal: AbortSignal.timeout(2000) }),
        fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(spellChecked)}&country=US&media=music&entity=song,musicArtist&limit=4`, { signal: AbortSignal.timeout(2000) }),
      ]);

      const seenSongs = new Set<string>();
      const seenArtists = new Set<string>();

      if (jioAutoRes.status === 'fulfilled' && jioAutoRes.value) {
        jioAutoRes.value.artists.forEach((a: any) => {
          const ak = String(a.name || '').toLowerCase();
          if (ak && !seenArtists.has(ak)) {
            seenArtists.add(ak);
            artists.push(a);
          }
        });
        jioAutoRes.value.songs.forEach((s: any) => {
          const k = `${String(s.title || '').toLowerCase()}::${String(s.artist || '').toLowerCase()}`;
          if (s.title && !seenSongs.has(k)) {
            seenSongs.add(k);
            songs.push(s);
          }
        });
        albums.push(...jioAutoRes.value.albums);
        playlists.push(...jioAutoRes.value.playlists);
      }

      const inData = inRes.status === 'fulfilled' && inRes.value.ok ? await inRes.value.json() : { results: [] };
      const usData = usRes.status === 'fulfilled' && usRes.value.ok ? await usRes.value.json() : { results: [] };
      const results = [...(inData.results || []), ...(usData.results || [])];

      results.forEach((item: any) => {
        if (item.wrapperType === 'track') {
          const k = `${String(item.trackName || '').toLowerCase()}::${String(item.artistName || '').toLowerCase()}`;
          if (seenSongs.has(k)) return;
          seenSongs.add(k);
          const cover = (item.artworkUrl100 || item.artworkUrl60 || '').replace('100x100bb', '300x300bb');
          songs.push({
            id: `itunes_${item.trackId}`,
            title: item.trackName,
            artist: item.artistName,
            coverUrl: cover,
            type: 'song',
          });
          if (item.primaryGenreName) genresSet.add(item.primaryGenreName);
        } else if (item.wrapperType === 'artist') {
          const ak = String(item.artistName || '').toLowerCase();
          if (seenArtists.has(ak)) return;
          seenArtists.add(ak);
          artists.push({
            id: `itunes_${item.artistId}`,
            name: item.artistName,
            coverUrl: '',
            type: 'artist',
          });
        }
      });
    } catch (fallbackErr) {
      console.warn('Fast suggestions fallback error:', fallbackErr);
    }
  }

  // 3. Query Local Database ONLY when DB is healthy, capped at 800ms
  if (isDbAvailable()) {
    try {
      const localMatches = await Promise.race([
        sql`
          SELECT t.id, t.title, a.name as artist_name, al.images as album_images
          FROM public.tracks t
          JOIN public.artists a ON t.artist_id = a.id
          LEFT JOIN public.albums al ON t.album_id = al.id
          WHERE similarity(t.title, ${spellChecked}) > 0.12
             OR similarity(a.name, ${spellChecked}) > 0.12
          LIMIT 4
        `,
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('DB suggestion timeout')), 800)),
      ]);
      (localMatches as any[]).forEach((row: any) => {
        let coverUrl = '';
        if (row.album_images) {
          try {
            const imgs = typeof row.album_images === 'string' ? JSON.parse(row.album_images) : row.album_images;
            coverUrl = imgs?.[0]?.url || '';
          } catch {}
        }
        const isDuplicate = songs.some(s => s.title.toLowerCase() === row.title.toLowerCase());
        if (!isDuplicate) {
          songs.push({
            id: row.id,
            title: row.title,
            artist: row.artist_name,
            coverUrl,
            type: 'song',
          });
        }
      });
    } catch (dbErr) {
      markDbUnavailable(dbErr);
    }
  }

  // Filter genres matching query
  const genresList = Array.from(genresSet).filter(g => g.toLowerCase().includes(normalized));
  if (genresList.length === 0 && genresSet.size > 0) {
    genresList.push(...Array.from(genresSet).slice(0, 3));
  }

  // AI & Semantic Suggestions
  const aiSuggestions: string[] = [];
  if (didYouMean) {
    aiSuggestions.push(`Did you mean "${spellChecked}"?`);
  }
  if (parsed.entities.artist) {
    aiSuggestions.push(`Top hits by ${parsed.entities.artist}`);
  }
  if (songs.length > 0) {
    aiSuggestions.push(`Songs like ${songs[0].title}`);
  }

  const payload = {
    query,
    normalized,
    correctedQuery: spellChecked,
    didYouMean,
    songs: songs.slice(0, 5),
    artists: artists.slice(0, 3),
    albums: albums.slice(0, 3),
    playlists: playlists.slice(0, 3),
    genres: genresList.slice(0, 3),
    aiSuggestions: aiSuggestions.slice(0, 3),
  };

  // Cache in LRU map (cap at 100 entries)
  if (SUGGESTIONS_CACHE.size > 100) {
    const oldestKey = SUGGESTIONS_CACHE.keys().next().value;
    if (oldestKey) SUGGESTIONS_CACHE.delete(oldestKey);
  }
  SUGGESTIONS_CACHE.set(cacheKey, { timestamp: Date.now(), data: payload });

  return NextResponse.json(payload);
}
