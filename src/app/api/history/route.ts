import { NextResponse } from 'next/server';
import { createClientServer } from '@/lib/supabase-server';
import { sql, ensureDbUser, isDbAvailable, markDbUnavailable } from '@/lib/db';

function getSafeArtistName(track: any): string {
  if (typeof track.artist === 'string' && track.artist.trim()) return track.artist.trim();
  if (track.artist?.name) return String(track.artist.name).trim();
  if (Array.isArray(track.artists) && track.artists.length > 0) {
    const first = track.artists[0];
    return typeof first === 'string' ? first : (first?.name || 'Unknown Artist');
  }
  return 'Unknown Artist';
}

function getSafeAlbumName(track: any): string {
  if (typeof track.album === 'string' && track.album.trim()) return track.album.trim();
  if (track.album?.name) return String(track.album.name).trim();
  return '';
}

export async function GET() {
  if (!isDbAvailable()) {
    return NextResponse.json({ history: [], offline: true });
  }

  const supabase = await createClientServer();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ history: [], guest: true });
  }

  await ensureDbUser(user);

  try {
    const history = await sql`
      SELECT 
        lh.id as history_id,
        lh.played_at as "playedAt",
        t.id, 
        t.title, 
        t.duration_ms as "durationMs", 
        t.popularity, 
        t.preview_url as "previewUrl",
        a.id as artist_id,
        a.name as artist_name,
        al.id as album_id,
        al.name as album_name,
        al.images as album_images,
        ts.source_type as "sourceType",
        ts.source_id as "sourceId"
      FROM public.listening_history lh
      JOIN public.tracks t ON lh.track_id = t.id
      JOIN public.artists a ON t.artist_id = a.id
      LEFT JOIN public.albums al ON t.album_id = al.id
      LEFT JOIN public.track_sources ts ON t.id = ts.track_id
      WHERE lh.user_id = ${user.id}
      ORDER BY lh.played_at DESC
      LIMIT 50
    `;

    const formattedTracks = history.map((row: any) => {
      let coverUrl = '';
      if (row.album_images) {
        try {
          const imgs = typeof row.album_images === 'string' ? JSON.parse(row.album_images) : row.album_images;
          coverUrl = imgs?.[0]?.url || '';
        } catch {
          // ignore
        }
      }

      return {
        id: row.id,
        title: row.title,
        artist: {
          id: row.artist_id,
          name: row.artist_name,
        },
        album: {
          id: row.album_id,
          name: row.album_name,
          coverUrl,
        },
        durationMs: row.durationMs || 0,
        popularity: row.popularity || 0,
        previewUrl: row.previewUrl || '',
        sourceType: (row.sourceType as 'youtube' | 'cloud') || 'youtube',
        sourceId: row.sourceId || undefined,
        coverUrl,
        playedAt: row.playedAt,
      };
    });

    return NextResponse.json({ history: formattedTracks });
  } catch (error: any) {
    if (markDbUnavailable(error)) {
      return NextResponse.json({ history: [], offline: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isDbAvailable()) {
    return NextResponse.json({ success: true, fallback: 'local' });
  }

  const supabase = await createClientServer();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ success: true, guest: true });
  }

  await ensureDbUser(user);

  try {
    const { trackId, track } = await request.json();
    if (!trackId || !track) {
      return NextResponse.json({ error: 'Missing trackDetails' }, { status: 400 });
    }

    const artistName = getSafeArtistName(track);
    const artistId = (typeof track.artist === 'object' && track.artist?.id)
      ? track.artist.id
      : `local_${normalizeName(artistName) || 'artist'}`;

    const GENERIC_ALBUM_NAMES = ['youtube video', 'unknown album', 'single', ''];
    const rawAlbumName = getSafeAlbumName(track);
    const isGenericAlbum = GENERIC_ALBUM_NAMES.includes(rawAlbumName.toLowerCase().trim());
    const albumId = (typeof track.album === 'object' && track.album?.id)
      ? track.album.id
      : (rawAlbumName && !isGenericAlbum ? `local_${normalizeName(rawAlbumName)}` : null);
    const coverUrl = track.coverUrl || track.artworkUrl || (typeof track.album === 'object' ? track.album?.coverUrl : '') || '';

    await sql`
      INSERT INTO public.artists (id, name)
      VALUES (${artistId}, ${artistName})
      ON CONFLICT (id) DO NOTHING
    `;

    if (albumId && rawAlbumName) {
      const albumImages = coverUrl ? [{ url: coverUrl }] : [];
      await sql`
        INSERT INTO public.albums (id, name, artist_id, images)
        VALUES (${albumId}, ${rawAlbumName}, ${artistId}, ${JSON.stringify(albumImages)})
        ON CONFLICT (id) DO NOTHING
      `;
    }

    const trackIdVal = track.id || trackId;
    await sql`
      INSERT INTO public.tracks (id, title, artist_id, album_id, duration_ms, popularity, preview_url)
      VALUES (
        ${trackIdVal}, 
        ${track.title || 'Untitled Track'}, 
        ${artistId}, 
        ${albumId}, 
        ${track.durationMs || (track.duration ? Math.round(track.duration * 1000) : 0)}, 
        ${track.popularity || 0}, 
        ${track.previewUrl || ''}
      )
      ON CONFLICT (id) DO NOTHING
    `;

    const dbSourceType = track.sourceType === 'cloud'
      ? 'cloud'
      : (track.sourceType === 'youtube' || (typeof track.sourceId === 'string' && track.sourceId.length === 11))
        ? 'youtube'
        : null;

    if (track.sourceId && dbSourceType) {
      await sql`
        INSERT INTO public.track_sources (track_id, source_type, source_id)
        VALUES (${trackIdVal}, ${dbSourceType}, ${track.sourceId})
        ON CONFLICT (track_id, source_type) DO UPDATE
        SET source_id = EXCLUDED.source_id
      `;
    }

    await sql`
      INSERT INTO public.listening_history (user_id, track_id)
      VALUES (${user.id}, ${trackIdVal})
    `;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (markDbUnavailable(error)) {
      return NextResponse.json({ success: true, fallback: 'local' });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

function normalizeName(str: string): string {
  return (str || '').toLowerCase().replace(/[^\w]/g, '');
}
