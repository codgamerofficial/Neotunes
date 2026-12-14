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
import {
  fetchJioSaavnAlbum,
  fetchJioSaavnArtist,
  fetchJioSaavnPlaylist,
} from '@/services/jiosaavn';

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
        if (!q.trim()) return NextResponse.json({ queries: [], suggestions: [], items: [] });
        const data = await fetchYtmSuggestions(q.trim());
        const suggestions = Array.isArray(data?.queries)
          ? data.queries.map((x) => (typeof x === 'string' ? x : x?.text || '')).filter(Boolean)
          : [];
        return NextResponse.json({ ...data, suggestions });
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
      case 'catalog_artist': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        if (id.startsWith('jio_')) {
          const jio = await fetchJioSaavnArtist(id);
          return NextResponse.json(jio || { artist: null, tracks: [], albums: [] });
        }
        if (id.startsWith('itunes_')) {
          const cleanId = id.replace(/^itunes_/, '');
          const [songsRes, albumsRes] = await Promise.allSettled([
            fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(cleanId)}&entity=song&limit=25`, {
              signal: AbortSignal.timeout(4000),
            }),
            fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(cleanId)}&entity=album&limit=12`, {
              signal: AbortSignal.timeout(4000),
            }),
          ]);
          const data = songsRes.status === 'fulfilled' && songsRes.value.ok ? await songsRes.value.json() : { results: [] };
          const albData = albumsRes.status === 'fulfilled' && albumsRes.value.ok ? await albumsRes.value.json() : { results: [] };
          const list = Array.isArray(data?.results) ? data.results : [];
          const artistEntry = list.find((r: any) => r.wrapperType === 'artist');
          const trackEntries = list.filter((r: any) => r.wrapperType === 'track');
          const albEntries = (Array.isArray(albData?.results) ? albData.results : []).filter(
            (r: any) => r.wrapperType === 'collection' || r.collectionType === 'Album'
          );
          const heroImg = trackEntries[0]?.artworkUrl100?.replace('100x100bb', '600x600bb') || '';
          return NextResponse.json({
            artist: artistEntry
              ? {
                  id,
                  name: artistEntry.artistName,
                  imageUrl: heroImg,
                  avatarUrl: heroImg,
                  genres: artistEntry.primaryGenreName ? [artistEntry.primaryGenreName] : [],
                }
              : trackEntries[0]
                ? {
                    id,
                    name: trackEntries[0].artistName,
                    imageUrl: heroImg,
                    avatarUrl: heroImg,
                    genres: trackEntries[0].primaryGenreName ? [trackEntries[0].primaryGenreName] : [],
                  }
                : null,
            tracks: trackEntries.map((t: any) => ({
              id: `itunes_${t.trackId}`,
              canonicalId: `itunes_${t.trackId}`,
              source: 'itunes',
              title: t.trackName,
              artists: [t.artistName],
              artist: t.artistName,
              album: t.collectionName || 'Single',
              artworkUrl: (t.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
              coverUrl: (t.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
              duration: Math.floor((t.trackTimeMillis || 200000) / 1000),
              durationMs: t.trackTimeMillis || 200000,
              playable: true,
            })),
            albums: albEntries.map((al: any) => ({
              id: `itunes_alb_${al.collectionId}`,
              title: al.collectionName,
              subtitle: al.releaseDate ? String(al.releaseDate).slice(0, 4) : 'Album',
              thumbnail: (al.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
            })),
          });
        }
        if (id.startsWith('dz_')) {
          const cleanId = id.replace(/^dz_/, '');
          const [artRes, topRes, albRes] = await Promise.allSettled([
            fetch(`https://api.deezer.com/artist/${encodeURIComponent(cleanId)}`, { signal: AbortSignal.timeout(4000) }),
            fetch(`https://api.deezer.com/artist/${encodeURIComponent(cleanId)}/top?limit=25`, { signal: AbortSignal.timeout(4000) }),
            fetch(`https://api.deezer.com/artist/${encodeURIComponent(cleanId)}/albums?limit=12`, { signal: AbortSignal.timeout(4000) }),
          ]);
          const art = artRes.status === 'fulfilled' && artRes.value.ok ? await artRes.value.json() : null;
          const top = topRes.status === 'fulfilled' && topRes.value.ok ? await topRes.value.json() : { data: [] };
          const albs = albRes.status === 'fulfilled' && albRes.value.ok ? await albRes.value.json() : { data: [] };
          const tracks = (top.data || []).map((t: any) => ({
            id: `dz_${t.id}`,
            canonicalId: `dz_${t.id}`,
            source: 'deezer',
            title: t.title,
            artists: [t.artist?.name || art?.name || 'Artist'],
            artist: t.artist?.name || art?.name || 'Artist',
            album: t.album?.title || 'Single',
            artworkUrl: t.album?.cover_xl || t.album?.cover_big || '',
            coverUrl: t.album?.cover_xl || t.album?.cover_big || '',
            duration: t.duration || 200,
            durationMs: (t.duration || 200) * 1000,
            playable: true,
          }));
          const albums = (albs.data || []).map((al: any) => ({
            id: `dz_${al.id}`,
            title: al.title,
            subtitle: al.release_date ? String(al.release_date).slice(0, 4) : 'Album',
            thumbnail: al.cover_xl || al.cover_big || al.cover_medium || '',
          }));
          return NextResponse.json({
            artist: art?.name
              ? {
                  id,
                  name: art.name,
                  imageUrl: art.picture_xl || art.picture_big || '',
                  avatarUrl: art.picture_xl || art.picture_big || '',
                  followers: art.nb_fan || 0,
                  genres: ['Music'],
                }
              : null,
            tracks,
            albums,
          });
        }
        return NextResponse.json({ artist: null, tracks: [], albums: [] });
      }
      case 'catalog_album': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        if (id.startsWith('jio_alb_') || id.startsWith('jio_')) {
          const jioAlb = await fetchJioSaavnAlbum(id);
          return NextResponse.json(jioAlb || { album: null, tracks: [] });
        }
        if (id.startsWith('itunes_alb_')) {
          const cleanId = id.replace(/^itunes_alb_/, '');
          const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(cleanId)}&entity=song`, {
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return NextResponse.json({ album: null, tracks: [] });
          const data = await res.json();
          const list = Array.isArray(data?.results) ? data.results : [];
          const col = list.find((r: any) => r.collectionType === 'Album' || r.wrapperType === 'collection');
          const trackEntries = list.filter((r: any) => r.wrapperType === 'track');
          const cover = (col?.artworkUrl100 || trackEntries[0]?.artworkUrl100 || '').replace('100x100bb', '600x600bb');
          return NextResponse.json({
            album: col
              ? {
                  id,
                  title: col.collectionName,
                  name: col.collectionName,
                  artists: [col.artistName],
                  artistName: col.artistName,
                  artworkUrl: cover,
                  coverUrl: cover,
                  releaseDate: col.releaseDate ? col.releaseDate.slice(0, 4) : '',
                  totalTracks: trackEntries.length || col.trackCount || 0,
                }
              : null,
            tracks: trackEntries.map((t: any) => ({
              id: `itunes_${t.trackId}`,
              canonicalId: `itunes_${t.trackId}`,
              source: 'itunes',
              title: t.trackName,
              artists: [t.artistName],
              artist: t.artistName,
              album: col?.collectionName || t.collectionName || 'Album',
              artworkUrl: cover,
              coverUrl: cover,
              duration: Math.floor((t.trackTimeMillis || 200000) / 1000),
              durationMs: t.trackTimeMillis || 200000,
              playable: true,
            })),
          });
        }
        if (/^\d+$/.test(id) || id.startsWith('dz_')) {
          const cleanId = id.replace(/^dz_/, '');
          const res = await fetch(`https://api.deezer.com/album/${encodeURIComponent(cleanId)}`, {
            signal: AbortSignal.timeout(4500),
          });
          if (!res.ok) return NextResponse.json({ album: null, tracks: [] });
          const alb = await res.json();
          const cover = alb.cover_xl || alb.cover_big || '';
          return NextResponse.json({
            album: alb?.title
              ? {
                  id,
                  title: alb.title,
                  name: alb.title,
                  artists: [alb.artist?.name || 'Artist'],
                  artistName: alb.artist?.name || 'Artist',
                  artworkUrl: cover,
                  coverUrl: cover,
                  releaseDate: alb.release_date ? String(alb.release_date).slice(0, 4) : '',
                  totalTracks: alb.nb_tracks || alb.tracks?.data?.length || 0,
                }
              : null,
            tracks: (alb.tracks?.data || []).map((t: any) => ({
              id: `dz_${t.id}`,
              canonicalId: `dz_${t.id}`,
              source: 'deezer',
              title: t.title,
              artists: [t.artist?.name || alb.artist?.name || 'Artist'],
              artist: t.artist?.name || alb.artist?.name || 'Artist',
              album: alb.title,
              artworkUrl: cover,
              coverUrl: cover,
              duration: t.duration || 200,
              durationMs: (t.duration || 200) * 1000,
              playable: true,
            })),
          });
        }
        return NextResponse.json({ album: null, tracks: [] });
      }
      case 'catalog_playlist': {
        if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
        if (id.startsWith('jio_pl_') || id.startsWith('jio_')) {
          const jioPl = await fetchJioSaavnPlaylist(id);
          return NextResponse.json(jioPl || { playlist: null, tracks: [] });
        }
        if (id.startsWith('dz_pl_') || /^\d+$/.test(id)) {
          const cleanId = id.replace(/^dz_pl_/, '');
          const res = await fetch(`https://api.deezer.com/playlist/${encodeURIComponent(cleanId)}`, {
            signal: AbortSignal.timeout(4000),
          });
          if (!res.ok) return NextResponse.json({ playlist: null, tracks: [] });
          const pl = await res.json();
          const cover = pl.picture_xl || pl.picture_big || '';
          return NextResponse.json({
            playlist: pl?.title
              ? {
                  id,
                  title: pl.title,
                  name: pl.title,
                  owner: pl.creator?.name || 'Deezer',
                  artworkUrl: cover,
                  coverUrl: cover,
                  totalTracks: pl.nb_tracks || pl.tracks?.data?.length || 0,
                }
              : null,
            tracks: (pl.tracks?.data || []).map((t: any) => ({
              id: `dz_${t.id}`,
              canonicalId: `dz_${t.id}`,
              source: 'deezer',
              title: t.title,
              artists: [t.artist?.name || 'Artist'],
              artist: t.artist?.name || 'Artist',
              album: t.album?.title || 'Single',
              artworkUrl: t.album?.cover_xl || t.album?.cover_big || cover,
              coverUrl: t.album?.cover_xl || t.album?.cover_big || cover,
              duration: t.duration || 200,
              durationMs: (t.duration || 200) * 1000,
              playable: true,
            })),
          });
        }
        return NextResponse.json({ playlist: null, tracks: [] });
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
