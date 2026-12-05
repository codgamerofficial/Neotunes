import { NextResponse } from 'next/server';
import {
  fetchYtmHome,
  fetchYtmExplore,
  fetchYtmCategories,
  fetchYtmSuggestions,
  fetchYtmUpNext,
  fetchYtmAlbum,
  fetchYtmArtist,
  fetchYtmPlaylist,
  fetchYtmBrowse,
  getInnertube,
} from '@/services/ytmusic/innertubeService';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'home';
  const q = searchParams.get('q') || '';
  const id = searchParams.get('id') || '';
  const browseId = searchParams.get('browseId') || id;
  const params = searchParams.get('params');

  try {
    switch (action) {
      case 'home': {
        const shelves = await fetchYtmHome();
        return NextResponse.json({ shelves });
      }
      case 'explore': {
        const [shelves, categories] = await Promise.all([
          fetchYtmExplore(),
          fetchYtmCategories().catch(() => []),
        ]);
        return NextResponse.json({ shelves, categories });
      }
      case 'categories': {
        const categories = await fetchYtmCategories();
        return NextResponse.json({ categories });
      }
      case 'suggestions': {
        if (!q.trim()) return NextResponse.json({ queries: [], items: [] });
        const data = await fetchYtmSuggestions(q.trim());
        return NextResponse.json(data);
      }
      case 'upnext': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        const tracks = await fetchYtmUpNext(id);
        return NextResponse.json({ tracks });
      }
      case 'album': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        const album = await fetchYtmAlbum(id);
        return NextResponse.json({ album });
      }
      case 'artist': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        const artist = await fetchYtmArtist(id);
        return NextResponse.json({ artist });
      }
      case 'playlist': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        const playlist = await fetchYtmPlaylist(id);
        return NextResponse.json({ playlist });
      }
      case 'browse': {
        if (!browseId) return NextResponse.json({ error: 'Missing browseId' }, { status: 400 });
        const page = await fetchYtmBrowse(browseId, params);
        return NextResponse.json({ page });
      }
      case 'captions': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        const yt = await getInnertube();
        const info = await yt.getBasicInfo(id);
        const tracks = (info.captions as any)?.caption_tracks || [];
        const preferred =
          tracks.find((t: any) => /^en/i.test(t.language_code)) ||
          tracks[0];
        if (!preferred?.base_url) {
          return NextResponse.json({ captions: null });
        }
        const res = await fetch(`${preferred.base_url}&fmt=json3`);
        if (!res.ok) return NextResponse.json({ captions: null });
        const json3 = await res.json();
        return NextResponse.json({
          captions: json3,
          language: preferred.language_code || 'en',
        });
      }
      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err: any) {
    console.warn(`[API /ytmusic?action=${action}] fallback error:`, err?.message || err);
    return NextResponse.json(
      { error: err?.message || 'YouTube Music lookup failed', shelves: [], tracks: [] },
      { status: 502 }
    );
  }
}
