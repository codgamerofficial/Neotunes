import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const MANIFEST = {
  id: 'neotunes_open_lossless',
  name: 'NeoTunes Open Lossless (Archive FLAC + Audius)',
  version: '2.0.0',
  resources: ['search', 'stream'],
  allowDownloads: true,
  checkValidLossless: true,
  settings: [
    {
      key: 'quality',
      default: 'LOSSLESS',
      options: [
        { value: 'LOSSLESS', label: 'LOSSLESS (FLAC / PCM)' },
        { value: 'HIGH', label: 'HIGH (320 kbps)' },
        { value: 'LOW', label: 'LOW (Data Saver)' },
      ],
    },
  ],
};

async function getAudiusHost(): Promise<string> {
  try {
    const res = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data) && json.data[0]) return String(json.data[0]);
    }
  } catch {}
  return 'https://discoveryprovider.audius.co';
}

async function searchArchiveFlac(query: string) {
  try {
    const cleanQ = query.replace(/["()]/g, ' ').trim();
    if (!cleanQ) return [];
    const tokens = cleanQ.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    const q = `title:(${cleanQ}) AND mediatype:audio AND format:FLAC`;
    const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,creator,date&rows=6&output=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const data = await res.json();
    const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
    return docs
      .filter((doc: any) => {
        const hay = `${doc.title || ''} ${Array.isArray(doc.creator) ? doc.creator.join(' ') : doc.creator || ''}`.toLowerCase();
        return tokens.length === 0 || tokens.every((tok) => hay.includes(tok));
      })
      .map((doc: any) => {
      const identifier = String(doc.identifier || '');
      const artist = Array.isArray(doc.creator)
        ? String(doc.creator[0] || 'Internet Archive')
        : String(doc.creator || 'Internet Archive');
      return {
        id: `ia:::${identifier}`,
        title: String(doc.title || identifier),
        artist,
        album: 'Internet Archive Lossless',
        duration: 0,
        artworkURL: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        format: 'FLAC',
        audioQuality: 'LOSSLESS',
      };
    });
  } catch {
    return [];
  }
}

async function searchAudius(query: string) {
  try {
    const host = await getAudiusHost();
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=NeoTunes`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.slice(0, 8).map((item: any) => ({
      id: `aud:::${item.id}`,
      title: String(item.title || 'Untitled'),
      artist: String(item.user?.name || item.user?.handle || 'Audius Artist'),
      album: 'Audius Open Network',
      duration: Number(item.duration) || 0,
      artworkURL: item.artwork?.['480x480'] || item.artwork?.['150x150'] || '',
      format: 'MP3 320',
      audioQuality: 'HIGH',
      streamURL: `${host}/v1/tracks/${encodeURIComponent(String(item.id))}/stream?app_name=NeoTunes`,
    }));
  } catch {
    return [];
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug?: string[] }> }
) {
  const { slug = [] } = await context.params;
  const route = slug.join('/');
  const { searchParams } = new URL(request.url);

  if (!route || route === 'manifest.json') {
    return NextResponse.json(MANIFEST, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (route === 'search') {
    const q = (searchParams.get('q') || '').trim();
    if (!q) return NextResponse.json({ tracks: [] });

    const quality = (searchParams.get('quality') || 'LOSSLESS').toUpperCase();
    const [audiusTracks, archiveTracks] = await Promise.all([
      searchAudius(q),
      quality === 'LOSSLESS' ? searchArchiveFlac(q) : Promise.resolve([]),
    ]);

    return NextResponse.json({
      tracks: [...archiveTracks, ...audiusTracks],
    });
  }

  if (route.startsWith('stream/')) {
    const rawId = decodeURIComponent(route.slice('stream/'.length));
    if (rawId.startsWith('aud:::')) {
      const id = rawId.slice('aud:::'.length);
      const host = await getAudiusHost();
      return NextResponse.json({
        url: `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=NeoTunes`,
        format: 'MP3',
        codec: 'MP3 320',
        bitrate: 320,
        sampleRate: 48000,
        bitDepth: 16,
      });
    }

    if (rawId.startsWith('ia:::')) {
      const identifier = rawId.slice('ia:::'.length);
      try {
        const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
          signal: AbortSignal.timeout(5000),
        });
        if (metaRes.ok) {
          const meta = await metaRes.json();
          const files: any[] = Array.isArray(meta?.files) ? meta.files : [];
          const flacFile =
            files.find((f) => /\.flac$/i.test(String(f.name || ''))) ||
            files.find((f) => /\.(wav|aiff)$/i.test(String(f.name || ''))) ||
            files.find((f) => /\.(mp3|ogg)$/i.test(String(f.name || '')));
          if (flacFile?.name) {
            const isFlac = /\.(flac|wav|aiff)$/i.test(String(flacFile.name));
            return NextResponse.json({
              url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(String(flacFile.name))}`,
              format: isFlac ? 'FLAC' : 'MP3',
              codec: isFlac ? 'FLAC 24-Bit' : 'VBR MP3',
              sampleRate: isFlac ? 44100 : 44100,
              bitDepth: isFlac ? 24 : 16,
            });
          }
        }
      } catch {}
    }

    return NextResponse.json({ error: 'Stream could not be resolved' }, { status: 404 });
  }

  return NextResponse.json({ error: 'Unknown endpoint' }, { status: 404 });
}
