// Master resolution function
import { sql, isDbAvailable, markDbUnavailable } from '@/lib/db';
import { getSpotifyAccessToken } from '@/services/spotify';

export interface UnifiedTrack {
  id: string; // Spotify Track ID or Custom ID
  title: string;
  artist: {
    id: string;
    name: string;
  };
  album: {
    id: string;
    name: string;
    coverUrl: string;
    releaseDate: string;
    label?: string;
  };
  artistImage: string;
  durationMs: number;
  explicit: boolean;
  genres: string[];
  popularity: number;
  sourceType: 'youtube' | 'cloud';
  sourceId: string; // Linked YouTube Video ID
  copyright?: string;
  spotifyUri?: string;
  youtubeChannel?: string;
}

// Helper to normalize strings for matching
function normalizeString(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\w\s]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Parse ISO 8601 duration (PT3M45S) into milliseconds
function parseYouTubeDuration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 180000;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

// Calculate confidence score for YouTube matching
export function calculateYoutubeConfidence(
  track: { title: string; artist: string; durationMs: number },
  ytVideo: { title: string; channelTitle: string; durationMs: number }
): number {
  const normTrackTitle = normalizeString(track.title);
  const normTrackArtist = normalizeString(track.artist);
  const normYtTitle = normalizeString(ytVideo.title);
  const normYtChannel = normalizeString(ytVideo.channelTitle);

  // Reject any video shorter than 60 seconds (60000ms) or sample clips immediately
  if (ytVideo.durationMs < 60000) return 0;

  // Reject bad uploads & preview clips immediately (teaser, preview, sample, shorts, covers, reactions)
  const excludeKeywords = ['preview', 'sample', 'teaser', 'trailer', 'snippet', 'shorts', 'reaction', 'mashup', '8d', 'boosted', 'nightcore', 'reverb', 'slowed', 'compilation', 'cover'];
  const hasExcludeKeyword = excludeKeywords.some(
    keyword => normYtTitle.includes(keyword) && !normTrackTitle.includes(keyword)
  );
  if (hasExcludeKeyword) return 0;

  let score = 0;

  // 1. Artist Match (up to 30 points)
  const channelContainsArtist = normYtChannel.includes(normTrackArtist);
  const titleContainsArtist = normYtTitle.includes(normTrackArtist);
  if (channelContainsArtist) {
    score += 30;
  } else if (titleContainsArtist) {
    score += 20;
  }

  // 2. Title Match (up to 35 points)
  if (normYtTitle.includes(normTrackTitle)) {
    // Exact or near-exact match
    const titleWithoutArtist = normYtTitle.replace(normTrackArtist, '').trim();
    if (titleWithoutArtist === normTrackTitle || normYtTitle === normTrackTitle) {
      score += 35;
    } else {
      score += 28;
    }
  } else {
    // Word overlap match
    const trackWords = normTrackTitle.split(/\s+/);
    const matchedWords = trackWords.filter(word => normYtTitle.includes(word));
    const overlapRatio = matchedWords.length / trackWords.length;
    score += overlapRatio * 20;
  }

  // 3. Duration Match (up to 25 points)
  const durationDiff = Math.abs(track.durationMs - ytVideo.durationMs);
  if (durationDiff <= 2000) {
    score += 25;
  } else if (durationDiff <= 5000) {
    score += 20;
  } else if (durationDiff <= 10000) {
    score += 12;
  } else if (durationDiff <= 20000) {
    score += 5;
  } else {
    score -= 15; // heavily penalize major duration mismatch
  }

  // 4. Channel Vibe and Verification (up to 10 points)
  const isOfficialVibe =
    normYtChannel.includes('topic') ||
    normYtChannel.includes('vevo') ||
    normYtChannel.includes('official') ||
    ytVideo.channelTitle.endsWith(' - Topic');
  if (isOfficialVibe) {
    score += 10;
  }

  return Math.min(100, Math.max(0, score));
}

// iTunes/Apple Music, Deezer, and MusicBrainz Artwork fallback resolver
export async function fetchFallbackArtwork(title: string, artist: string): Promise<string | null> {
  const query = `${artist} ${title}`;

  // 1. iTunes/Apple Music Search
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&limit=1&entity=song`);
    if (res.ok) {
      const data = await res.json();
      const art = data.results?.[0]?.artworkUrl100;
      if (art) {
        return art.replace('100x100bb.jpg', '600x600bb.jpg');
      }
    }
  } catch (err) {
    console.warn('iTunes artwork fallback failed:', err);
  }

  // 2. Deezer Search
  try {
    const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=1`);
    if (res.ok) {
      const data = await res.json();
      const art = data.data?.[0]?.album?.cover_xl || data.data?.[0]?.album?.cover_big;
      if (art) return art;
    }
  } catch (err) {
    console.warn('Deezer artwork fallback failed:', err);
  }

  // 3. MusicBrainz + CoverArtArchive
  try {
    const mbRes = await fetch(
      `https://musicbrainz.org/ws/2/release?query=${encodeURIComponent(title + ' AND artist:' + artist)}&fmt=json`,
      { headers: { 'User-Agent': 'NeoTunes/1.0.0 (saswa@example.com)' } }
    );
    if (mbRes.ok) {
      const mbData = await mbRes.json();
      const releaseId = mbData.releases?.[0]?.id;
      if (releaseId) {
        return `https://coverartarchive.org/release/${releaseId}/front`;
      }
    }
  } catch (err) {
    console.warn('MusicBrainz/CAA artwork fallback failed:', err);
  }

  return null;
}

// Public Fallback Metadata Resolver (Deezer & iTunes)
export async function resolveTrackFallback(title: string, artist: string): Promise<{
  title: string;
  artistName: string;
  artistId: string;
  artistImage: string;
  albumName: string;
  albumId: string;
  albumArt: string;
  albumReleaseDate: string;
  durationMs: number;
  previewUrl: string;
  genres: string[];
} | null> {
  const query = `${artist} ${title}`;
  
  // 1. Try Deezer API first (includes artist details + high-res cover art)
  try {
    const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=1`);
    if (res.ok) {
      const data = await res.json();
      const item = data.data?.[0];
      if (item) {
        return {
          title: item.title,
          artistName: item.artist?.name || artist,
          artistId: String(item.artist?.id || 'dz_artist'),
          artistImage: item.artist?.picture_xl || item.artist?.picture_medium || '',
          albumName: item.album?.title || 'Unknown Album',
          albumId: String(item.album?.id || 'dz_album'),
          albumArt: item.album?.cover_xl || item.album?.cover_big || '',
          albumReleaseDate: new Date().getFullYear().toString(),
          durationMs: (item.duration || 180) * 1000,
          previewUrl: item.preview || '',
          genres: []
        };
      }
    }
  } catch (err) {
    console.warn('Deezer fallback resolver failed:', err);
  }

  // 2. Try iTunes API as secondary fallback
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&limit=1&entity=song`);
    if (res.ok) {
      const data = await res.json();
      const item = data.results?.[0];
      if (item) {
        const art = item.artworkUrl100 || '';
        const hdArt = art.replace('100x100bb.jpg', '600x600bb.jpg');
        return {
          title: item.trackName,
          artistName: item.artistName || artist,
          artistId: String(item.artistId || 'it_artist'),
          artistImage: '',
          albumName: item.collectionName || 'Unknown Album',
          albumId: String(item.collectionId || 'it_album'),
          albumArt: hdArt,
          albumReleaseDate: item.releaseDate ? item.releaseDate.substring(0, 4) : new Date().getFullYear().toString(),
          durationMs: item.trackTimeMillis || 180000,
          previewUrl: item.previewUrl || '',
          genres: item.primaryGenreName ? [item.primaryGenreName] : []
        };
      }
    }
  } catch (err) {
    console.warn('iTunes fallback resolver failed:', err);
  }

  return null;
}

async function ensureMetadataCacheTable() {
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS public.metadata_cache (
        spotify_id TEXT PRIMARY KEY,
        youtube_video_id TEXT,
        album_art TEXT,
        artist_image TEXT,
        duration INTEGER DEFAULT 0,
        release_date TEXT,
        genres TEXT[] DEFAULT '{}',
        last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `;
  } catch {}
}

// Master resolution function
export async function resolveTrack(spotifyId: string, title?: string, artist?: string): Promise<UnifiedTrack> {
  // 1. Check metadata_cache table in Supabase (valid for 30 days)
  if (isDbAvailable()) {
    try {
      let cached: any[] = [];
      try {
        cached = await sql`
          SELECT * FROM public.metadata_cache 
          WHERE spotify_id = ${spotifyId} 
            AND last_updated > NOW() - INTERVAL '30 days'
          LIMIT 1
        `;
      } catch (err: any) {
        if (err?.code === '42P01') {
          await ensureMetadataCacheTable();
        } else {
          markDbUnavailable(err);
        }
      }
      
      if (cached.length > 0 && isDbAvailable()) {
        const row = cached[0];
        // Fetch tracks metadata from the database
        const dbTrack = await sql`
          SELECT 
            t.title, t.duration_ms, t.popularity,
            a.id as artist_id, a.name as artist_name,
            al.id as album_id, al.name as album_name
          FROM public.tracks t
          JOIN public.artists a ON t.artist_id = a.id
          JOIN public.albums al ON t.album_id = al.id
          WHERE t.id = ${spotifyId}
          LIMIT 1
        `;

        if (dbTrack.length > 0) {
          const track = dbTrack[0];
          return {
            id: spotifyId,
            title: track.title,
            artist: { id: track.artist_id, name: track.artist_name },
            album: { id: track.album_id, name: track.album_name, coverUrl: row.album_art, releaseDate: row.release_date },
            artistImage: row.artist_image,
            durationMs: row.duration,
            explicit: false,
            genres: row.genres || [],
            popularity: track.popularity || 0,
            sourceType: 'youtube',
            sourceId: row.youtube_video_id,
          };
        }
      }
    } catch (err) {
      if (!markDbUnavailable(err)) {
        console.warn('Database cache check failed, running full resolution:', err);
      }
    }
  }

  // Determine search terms if we need to fall back
  let searchTitle = title;
  let searchArtist = artist;

  if ((!searchTitle || !searchArtist) && isDbAvailable()) {
    try {
      const dbTrack = await sql`
        SELECT t.title, a.name as artist_name
        FROM public.tracks t
        JOIN public.artists a ON t.artist_id = a.id
        WHERE t.id = ${spotifyId}
        LIMIT 1
      `;
      if (dbTrack.length > 0) {
        searchTitle = dbTrack[0].title;
        searchArtist = dbTrack[0].artist_name;
      }
    } catch (dbErr) {
      if (!markDbUnavailable(dbErr)) {
        console.warn('DB lookup for search metadata failed:', dbErr);
      }
    }
  }

  // Initialize variables for resolved metadata
  let artistId = `art_${spotifyId}`;
  let artistName = searchArtist || 'Unknown Artist';
  let artistImage = '';
  let genres: string[] = [];
  
  let albumId = `alb_${spotifyId}`;
  let albumName = 'Unknown Album';
  let albumArt = '/images/default-cover.png';
  let albumReleaseDate = '';
  let albumLabel = 'Unknown Label';

  let trackTitle = searchTitle || 'Unknown Track';
  let durationMs = 180000;
  let explicit = false;
  let popularity = 50;
  let previewUrl = '';
  let spotifyUri = '';

  const isDeezerId = spotifyId.startsWith('dz_');

  if (!isDeezerId) {
    // 2. Fetch track info from Spotify (only if not a Deezer track ID)
    try {
      const token = await getSpotifyAccessToken();
      const spotifyRes = await fetch(`https://api.spotify.com/v1/tracks/${spotifyId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!spotifyRes.ok) {
        throw new Error(`Spotify track details returned status ${spotifyRes.status}`);
      }

      const trackData = await spotifyRes.json();
      artistId = trackData.artists[0]?.id || artistId;
      artistName = trackData.artists[0]?.name || artistName;
      albumId = trackData.album?.id || albumId;
      albumName = trackData.album?.name || albumName;
      trackTitle = trackData.name || trackTitle;
      durationMs = trackData.duration_ms || durationMs;
      explicit = trackData.explicit || false;
      popularity = trackData.popularity || popularity;
      previewUrl = trackData.preview_url || '';
      spotifyUri = trackData.uri || '';

      // Fetch Full Artist & Album in parallel
      const [artistRes, albumRes] = await Promise.all([
        fetch(`https://api.spotify.com/v1/artists/${artistId}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`https://api.spotify.com/v1/albums/${albumId}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (artistRes.ok) {
        const artistData = await artistRes.json();
        artistImage = artistData.images?.[0]?.url || '';
        genres = artistData.genres || [];
      }

      if (albumRes.ok) {
        const albumData = await albumRes.json();
        albumLabel = albumData.label || albumData.copyrights?.[0]?.text || 'Unknown Label';
        albumReleaseDate = albumData.release_date || '';
      }

      albumArt = trackData.album?.images?.[0]?.url || '';
      if (!albumArt) {
        const fallbackArt = await fetchFallbackArtwork(trackTitle, artistName);
        albumArt = fallbackArt || '/images/default-cover.png';
      }
    } catch (err: any) {
      console.warn(`Spotify resolution failed for track ${spotifyId}, trying search fallback:`, err.message);
    }
  }

  // If Spotify failed (or it is a Deezer track ID), resolve using Deezer/iTunes fallback search
  if ((!artistImage || !albumArt || albumArt.includes('default-cover')) && (searchTitle && searchArtist)) {
    const fallback = await resolveTrackFallback(searchTitle, searchArtist);
    if (fallback) {
      trackTitle = fallback.title;
      artistName = fallback.artistName;
      artistId = isDeezerId ? spotifyId.replace('dz_', '') : fallback.artistId;
      artistImage = fallback.artistImage;
      albumName = fallback.albumName;
      albumId = fallback.albumId;
      albumArt = fallback.albumArt;
      albumReleaseDate = fallback.albumReleaseDate;
      durationMs = fallback.durationMs;
      previewUrl = fallback.previewUrl;
      genres = fallback.genres;
    }
  }

  // 3. YouTube Playback Resolution
  const apiKey = process.env.YOUTUBE_API_KEY;
  const cleanArtist = artistName.replace(/&|feat\.|ft\./gi, ' ').replace(/\s+/g, ' ').trim();
  const cleanSongTitle = trackTitle.split('(')[0].split('-')[0].trim();
  const query = `${cleanSongTitle} ${cleanArtist}`;

  let videoId = '';
  let finalYtChannel = 'Unknown';
  let verified = false;

  if (apiKey) {
    const ytSearchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(
      query
    )}&type=video&key=${apiKey}&maxResults=4`;

    try {
      let ytResponse = await fetch(ytSearchUrl);
      if (!ytResponse.ok) {
        const fallbackYtUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(
          `${cleanSongTitle} audio`
        )}&type=video&key=${apiKey}&maxResults=4`;
        ytResponse = await fetch(fallbackYtUrl);
      }

      const searchData = await ytResponse.json();
      const videoItems = searchData.items || [];
      const videoIds = videoItems.map((item: any) => item.id?.videoId).filter(Boolean);

      if (videoIds.length > 0) {
        // Batch fetch durations and details
        const detailsRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics,snippet&id=${videoIds.join(
            ','
          )}&key=${apiKey}`
        );
        
        if (detailsRes.ok) {
          const detailsData = await detailsRes.json();
          let bestConfidence = -1;
          let bestVideoId = '';
          let bestChannel = '';

          for (const item of detailsData.items || []) {
            const ytVideo = {
              title: item.snippet?.title || '',
              channelTitle: item.snippet?.channelTitle || '',
              durationMs: parseYouTubeDuration(item.contentDetails?.duration || ''),
            };

            const confidence = calculateYoutubeConfidence(
              { title: trackTitle, artist: artistName, durationMs: durationMs },
              ytVideo
            );

            if (confidence > bestConfidence) {
              bestConfidence = confidence;
              bestVideoId = item.id;
              bestChannel = item.snippet?.channelTitle;
            }
          }

          // High confidence match >95%
          if (bestConfidence >= 95) {
            videoId = bestVideoId;
            finalYtChannel = bestChannel;
            verified = true;
          } else {
            videoId = bestVideoId || videoIds[0];
            finalYtChannel = bestChannel || videoItems[0]?.snippet?.channelTitle || '';
          }
        }
      }
    } catch (err) {
      console.warn('YouTube Data API search failed:', err);
    }
  }

  // Keyless Fallback 1: Piped Public API
  if (!videoId) {
    try {
      const searchStr = `${artistName} ${trackTitle}`;
      const pipedRes = await fetch(
        `https://pipedapi.kavin.rocks/search?q=${encodeURIComponent(searchStr)}&filter=music_videos`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (pipedRes.ok) {
        const pipedData = await pipedRes.json();
        const items = pipedData.items || [];
        const musicVideo = items.find((item: any) => item.type === 'stream' && item.url);
        if (musicVideo) {
          const matchedId = musicVideo.url.replace('/watch?v=', '');
          if (matchedId && matchedId.length === 11) {
            videoId = matchedId;
            finalYtChannel = musicVideo.uploaderName || 'YouTube';
          }
        }
      }
    } catch {
      // Quietly continue to direct HTML lookup
    }
  }

  // Keyless Fallback 2: Direct YouTube Web Search HTML (zero third-party proxy dependency)
  if (!videoId) {
    try {
      const searchStr = `${artistName} ${trackTitle} audio`;
      const scrapeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchStr)}`;
      const scrapeRes = await fetch(scrapeUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(3500),
      });
      if (scrapeRes.ok) {
        const html = await scrapeRes.text();
        const matches = [...html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)];
        if (matches && matches.length > 0) {
          for (const m of matches) {
            if (m[1] && m[1].length === 11) {
              videoId = m[1];
              finalYtChannel = 'YouTube';
              break;
            }
          }
        }
      }
    } catch (scrapeErr) {
      console.warn('YouTube scraper fallback failed:', scrapeErr);
    }
  }

  // Ensure videoId is only set if it is a valid 11-character YouTube video ID
  if (!videoId || videoId.length !== 11) {
    videoId = '';
  }

  // 4. Save/Update cache in Supabase
  if (isDbAvailable()) {
    try {
      // Save Artist
      await sql`
        INSERT INTO public.artists (id, name, genres, popularity, images)
        VALUES (${artistId}, ${artistName}, ${genres}, ${popularity}, ${JSON.stringify([{ url: artistImage }])})
        ON CONFLICT (id) DO UPDATE SET 
          genres = EXCLUDED.genres,
          popularity = EXCLUDED.popularity,
          images = EXCLUDED.images
      `;

      // Save Album
      await sql`
        INSERT INTO public.albums (id, name, artist_id, images, release_date)
        VALUES (${albumId}, ${albumName}, ${artistId}, ${JSON.stringify([{ url: albumArt }])}, ${albumReleaseDate})
        ON CONFLICT (id) DO UPDATE SET 
          images = EXCLUDED.images,
          release_date = EXCLUDED.release_date
      `;

      // Save Track
      await sql`
        INSERT INTO public.tracks (id, title, artist_id, album_id, duration_ms, popularity, preview_url)
        VALUES (${spotifyId}, ${trackTitle}, ${artistId}, ${albumId}, ${durationMs}, ${popularity}, ${previewUrl})
        ON CONFLICT (id) DO UPDATE SET 
          popularity = EXCLUDED.popularity
      `;

      // Save Track Source
      await sql`
        INSERT INTO public.track_sources (track_id, source_type, source_id)
        VALUES (${spotifyId}, 'youtube', ${videoId})
        ON CONFLICT (track_id, source_type) DO UPDATE SET 
          source_id = EXCLUDED.source_id
      `;

      // Save Metadata Cache (valid for 30 days)
      try {
        await sql`
          INSERT INTO public.metadata_cache (spotify_id, youtube_video_id, album_art, artist_image, duration, release_date, genres, last_updated)
          VALUES (${spotifyId}, ${videoId}, ${albumArt}, ${artistImage}, ${durationMs}, ${albumReleaseDate}, ${genres}, NOW())
          ON CONFLICT (spotify_id) DO UPDATE SET
            youtube_video_id = EXCLUDED.youtube_video_id,
            album_art = EXCLUDED.album_art,
            artist_image = EXCLUDED.artist_image,
            duration = EXCLUDED.duration,
            release_date = EXCLUDED.release_date,
            genres = EXCLUDED.genres,
            last_updated = NOW()
        `;
      } catch (cacheErr: any) {
        if (cacheErr?.code === '42P01') {
          await ensureMetadataCacheTable();
          await sql`
            INSERT INTO public.metadata_cache (spotify_id, youtube_video_id, album_art, artist_image, duration, release_date, genres, last_updated)
            VALUES (${spotifyId}, ${videoId}, ${albumArt}, ${artistImage}, ${durationMs}, ${albumReleaseDate}, ${genres}, NOW())
            ON CONFLICT (spotify_id) DO UPDATE SET
              youtube_video_id = EXCLUDED.youtube_video_id,
              album_art = EXCLUDED.album_art,
              artist_image = EXCLUDED.artist_image,
              duration = EXCLUDED.duration,
              release_date = EXCLUDED.release_date,
              genres = EXCLUDED.genres,
              last_updated = NOW()
          `.catch(() => {});
        } else {
          markDbUnavailable(cacheErr);
        }
      }
    } catch (err) {
      if (!markDbUnavailable(err)) {
        console.error('Failed to update cache in Supabase:', err);
      }
    }
  }

  return {
    id: spotifyId,
    title: trackTitle,
    artist: {
      id: artistId,
      name: artistName,
    },
    album: {
      id: albumId,
      name: albumName,
      coverUrl: albumArt,
      releaseDate: albumReleaseDate,
      label: albumLabel,
    },
    artistImage,
    durationMs: durationMs,
    explicit: explicit,
    genres,
    popularity: popularity,
    sourceType: 'youtube',
    sourceId: videoId,
    spotifyUri: spotifyUri,
    youtubeChannel: finalYtChannel,
  };
}
