import { NextResponse } from 'next/server';
import { spotifyProvider } from '@/services/providers';
import { pickBestMatch } from '@/services/neocore/trackMatcher';
import { getArtistName, type Track } from '@/types';

export const dynamic = 'force-dynamic';

interface ParsedInputTrack {
  title: string;
  artist: string;
  durationSec?: number | null;
}

async function fetchPublicSpotifyEmbed(url: string): Promise<{ name: string; tracks: ParsedInputTrack[] }> {
  const m = url.match(/open\.spotify\.com\/(playlist|album|track)\/([a-zA-Z0-9]+)/);
  if (!m) return { name: 'Imported Mix', tracks: [] };
  const kind = m[1]!;
  const id = m[2]!;

  try {
    const embedUrl = `https://open.spotify.com/embed/${kind}/${id}`;
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { name: 'Spotify Mix', tracks: [] };
    const html = await res.text();
    const scriptMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!scriptMatch?.[1]) return { name: 'Spotify Mix', tracks: [] };

    const json = JSON.parse(scriptMatch[1]);
    const entity = json?.props?.pageProps?.state?.data?.entity;
    const title = entity?.name || entity?.title || 'Spotify Playlist';
    const rawTracks = Array.isArray(entity?.trackList)
      ? entity.trackList
      : entity?.name
        ? [
            {
              title: entity.name,
              subtitle: Array.isArray(entity.artists)
                ? entity.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
                : entity.subtitle || '',
              duration: entity.duration || 0,
            },
          ]
        : [];

    const parsed: ParsedInputTrack[] = rawTracks
      .map((t: any) => ({
        title: String(t?.title || t?.name || '').trim(),
        artist: String(t?.subtitle || '').trim(),
        durationSec: typeof t?.duration === 'number' && t.duration > 0 ? Math.round(t.duration / 1000) : null,
      }))
      .filter((t: ParsedInputTrack) => Boolean(t.title));

    return { name: title, tracks: parsed };
  } catch {
    return { name: 'Spotify Mix', tracks: [] };
  }
}

function parsePlainTrackList(text: string): ParsedInputTrack[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\d+[.)]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((line) => {
      const parts = line.split(/\s+[-–—]\s+/);
      if (parts.length >= 2) {
        return { title: parts[0]!.trim(), artist: parts.slice(1).join(' ').trim() };
      }
      const byParts = line.split(/\s+by\s+/i);
      if (byParts.length >= 2) {
        return { title: byParts[0]!.trim(), artist: byParts.slice(1).join(' ').trim() };
      }
      return { title: line, artist: '' };
    });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const url = String(body?.url || '').trim();
    const text = String(body?.text || '').trim();

    let playlistName = 'Imported Collection';
    let queries: ParsedInputTrack[] = [];

    if (url.includes('open.spotify.com/')) {
      const extracted = await fetchPublicSpotifyEmbed(url);
      playlistName = extracted.name || playlistName;
      queries = extracted.tracks;
    }

    if (queries.length === 0 && text) {
      queries = parsePlainTrackList(text);
    }

    if (queries.length === 0) {
      return NextResponse.json(
        {
          error:
            'Could not extract tracks from that URL (it may be private). Paste song lines like "Title - Artist" below instead.',
        },
        { status: 400 }
      );
    }

    // Resolve up to 20 tracks via keyless Spotify/iTunes/YouTube catalog search + NeoTunes TrackMatcher
    const resolved: Array<{ query: ParsedInputTrack; matched: Track | null }> = await Promise.all(
      queries.slice(0, 20).map(async (q) => {
        try {
          const searchStr = `${q.title} ${q.artist}`.trim();
          const res = await spotifyProvider.search(searchStr, { limit: 6, offset: 0, market: 'IN' });
          const songList = Array.isArray(res?.songs) ? res.songs : [];
          const candidates = songList.map((trk: Track, idx: number) => ({
            _idx: idx,
            title: trk.title,
            artist: getArtistName(trk.artists || trk.artist),
            album: typeof trk.album === 'object' && trk.album ? trk.album.name || null : trk.album || null,
            durationSec: trk.duration || null,
            explicit: trk.explicit ?? null,
          }));
          const best = pickBestMatch(candidates, {
            title: q.title,
            artist: q.artist,
            durationSec: q.durationSec,
          });
          return { query: q, matched: (best ? songList[best._idx] : songList[0]) || null };
        } catch {
          return { query: q, matched: null };
        }
      })
    );

    return NextResponse.json({
      playlistName,
      totalRequested: queries.length,
      resolved,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Spotify import failed' }, { status: 500 });
  }
}
