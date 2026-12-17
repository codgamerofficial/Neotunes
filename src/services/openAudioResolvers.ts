const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

export interface OpenAudioResolution {
  url: string;
  mimeType: string;
  contentLength: number | null;
  userAgent: string;
  directSafe: boolean;
  isHls: boolean;
  isLossless: boolean;
  qualityLabel: string;
  bitrateKbps: number;
  provider: 'archive_flac' | 'audius' | 'soundcloud';
}

interface GlobalSoundCloudCache {
  clientId: string;
  expiresAt: number;
}

const scCacheGlobal: { val?: GlobalSoundCloudCache } =
  (globalThis as any).__neotunes_sc_cid_cache__ || ((globalThis as any).__neotunes_sc_cid_cache__ = {});

function normalizeMatchText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*(official|video|audio|lyric|lyrics|status|full|hd|4k|visualizer)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s\u0900-\u09ff\u0a00-\u0a7f]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VARIANT_FLAGS = [
  'slowed',
  'reverb',
  'lofi',
  'lo-fi',
  'remix',
  'cover',
  'karaoke',
  'instrumental',
  '8d',
  'acoustic',
  'unplugged',
  'sped up',
  'nightcore',
  'live',
];

function checkCleanTrackMatch(
  queryTitle: string,
  queryArtist: string,
  candTitle: string,
  candUser: string,
  options: { requireArtistOnShortTitle?: boolean; candDurationSec?: number; expectedDurationSec?: number } = {}
): number {
  const normQ = normalizeMatchText(queryTitle);
  const normC = normalizeMatchText(candTitle);
  if (!normQ || !normC) return -1;

  const qLower = queryTitle.toLowerCase();
  const cLower = `${candTitle} ${candUser}`.toLowerCase();

  for (const flag of VARIANT_FLAGS) {
    const qHas = qLower.includes(flag) || (flag === 'lo-fi' && qLower.includes('lofi')) || (flag === 'lofi' && qLower.includes('lo-fi'));
    const cHas = cLower.includes(flag);
    if (cHas && !qHas) return -1;
    if (qHas && !cHas && ['slowed', 'lofi', 'lo-fi', 'remix', 'instrumental', 'acoustic', 'sped up'].includes(flag)) {
      return -1;
    }
  }

  const qTokens = normQ.split(' ').filter((w) => w.length >= 2);
  const cTokens = new Set(normC.split(' ').filter((w) => w.length >= 2));
  const matched = qTokens.filter((t) => cTokens.has(t)).length;
  const ratio = qTokens.length > 0 ? matched / qTokens.length : 0;

  let score = 0;
  if (normC === normQ) score += 70;
  else if (normC.includes(normQ)) score += 52;
  else if (ratio >= 0.78) score += Math.round(45 * ratio);
  else return -1;

  const cleanArt = normalizeMatchText(queryArtist.split(/[,&]|feat\.|ft\.|\|/i)[0] || '');
  const candArt = normalizeMatchText(`${candUser} ${candTitle}`);
  if (cleanArt && !['youtube', 'various artists', 'unknown artist', 'artist'].includes(cleanArt)) {
    const aTokens = cleanArt.split(' ').filter((w) => w.length >= 3);
    const artHit = aTokens.some((w) => candArt.includes(w));
    if (artHit) score += 30;
    else if (options.requireArtistOnShortTitle && qTokens.length <= 2) return -1;
  }

  if (options.expectedDurationSec && options.expectedDurationSec > 20 && options.candDurationSec) {
    const diff = Math.abs(options.expectedDurationSec - options.candDurationSec);
    if (diff > 65) return -1;
    if (diff <= 10) score += 25;
    else if (diff <= 25) score += 10;
  }

  return score;
}

async function getSoundCloudClientId(): Promise<string | null> {
  if (scCacheGlobal.val && scCacheGlobal.val.expiresAt > Date.now()) {
    return scCacheGlobal.val.clientId;
  }

  try {
    const html = await fetch('https://soundcloud.com/discover', {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(3500),
    }).then((r) => (r.ok ? r.text() : ''));

    if (!html) return null;
    const scripts = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map((m) => m[0]);
    for (const scriptUrl of scripts.slice(-5).reverse()) {
      const js = await fetch(scriptUrl, {
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(3500),
      }).then((r) => (r.ok ? r.text() : ''));
      const m = js.match(/client_id\s*[:=]\s*"([a-zA-Z0-9]{20,40})"/);
      if (m?.[1]) {
        scCacheGlobal.val = { clientId: m[1], expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
        return m[1];
      }
    }
  } catch {
    // SoundCloud client extraction unavailable
  }
  return null;
}

export async function resolveSoundCloudStreamByMeta(
  title: string,
  artist: string,
  expectedDurationSec?: number
): Promise<OpenAudioResolution | null> {
  const clientId = await getSoundCloudClientId();
  if (!clientId || !title.trim()) return null;

  const cleanArt = artist.split(/[,&]|feat\.|ft\./i)[0]?.trim() || '';
  const query = `${title.replace(/\([^)]*official[^)]*\)/gi, '').trim()} ${cleanArt}`.trim();

  try {
    const sr = await fetch(
      `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(clientId)}&limit=8`,
      { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(3200) }
    );
    if (!sr.ok) return null;
    const json = await sr.json();
    const candidates = Array.isArray(json?.collection) ? json.collection : [];

    const scored = candidates
      .filter((item: any) => item?.duration > 40_000 && item?.policy !== 'BLOCK' && item?.policy !== 'SNIPPET')
      .map((item: any) => ({
        item,
        score: checkCleanTrackMatch(
          title,
          artist,
          String(item.title || ''),
          String(item.user?.username || item.user?.full_name || ''),
          {
            requireArtistOnShortTitle: false,
            candDurationSec: Math.round((item.duration || 0) / 1000),
            expectedDurationSec,
          }
        ) + (item.policy === 'ALLOW' ? 12 : 0),
      }))
      .filter((x: any) => x.score >= 45)
      .sort((a: any, b: any) => b.score - a.score);

    for (const { item } of scored.slice(0, 2)) {
      const transcodings: any[] = Array.isArray(item?.media?.transcodings) ? item.media.transcodings : [];
      // Prefer progressive MP3 when available, else high-quality fMP4 AAC HLS (.m3u8)
      const sorted = [
        ...transcodings.filter((t) => t?.format?.protocol === 'progressive'),
        ...transcodings.filter((t) => t?.format?.protocol === 'hls' && String(t?.format?.mime_type || '').includes('mp4')),
        ...transcodings.filter((t) => t?.format?.protocol === 'hls'),
      ];

      for (const tr of sorted) {
        if (!tr?.url) continue;
        const linkRes = await fetch(`${tr.url}${tr.url.includes('?') ? '&' : '?'}client_id=${encodeURIComponent(clientId)}`, {
          headers: { 'User-Agent': BROWSER_UA },
          signal: AbortSignal.timeout(2500),
        });
        if (!linkRes.ok) continue;
        const linkJson = await linkRes.json();
        const streamUrl = String(linkJson?.url || '');
        if (!streamUrl) continue;

        const isHls = tr.format?.protocol === 'hls' || streamUrl.includes('.m3u8');
        const check = await fetch(streamUrl, {
          headers: isHls ? { 'User-Agent': BROWSER_UA } : { 'User-Agent': BROWSER_UA, Range: 'bytes=0-1023' },
          signal: AbortSignal.timeout(2500),
        });
        if (check.ok || check.status === 206) {
          const isAac = String(tr.format?.mime_type || '').includes('mp4');
          return {
            url: streamUrl,
            mimeType: isHls ? 'application/vnd.apple.mpegurl' : String(tr.format?.mime_type || 'audio/mpeg').split(';')[0]!,
            contentLength: null,
            userAgent: BROWSER_UA,
            directSafe: true,
            isHls,
            isLossless: false,
            qualityLabel: isHls ? (isAac ? '160k AAC • Direct HLS' : 'Opus/MP3 • Direct HLS') : 'MP3 HQ • SoundCloud',
            bitrateKbps: isHls && isAac ? 160 : 128,
            provider: 'soundcloud',
          };
        }
      }
    }
  } catch {
    // SoundCloud fallback miss
  }
  return null;
}

export async function resolveAudiusStreamByMeta(
  title: string,
  artist: string,
  expectedDurationSec?: number
): Promise<OpenAudioResolution | null> {
  if (!title.trim()) return null;
  try {
    let host = 'https://discoveryprovider.audius.co';
    try {
      const hRes = await fetch('https://api.audius.co', { signal: AbortSignal.timeout(1800) });
      if (hRes.ok) {
        const hJson = await hRes.json();
        if (Array.isArray(hJson?.data) && hJson.data[0]) host = String(hJson.data[0]);
      }
    } catch {}

    const q = `${title} ${artist.split(',')[0] || ''}`.trim();
    const res = await fetch(`${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=NeoTunes`, {
      signal: AbortSignal.timeout(2800),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    for (const item of list.slice(0, 5)) {
      const score = checkCleanTrackMatch(
        title,
        artist,
        String(item?.title || ''),
        String(item?.user?.name || item?.user?.handle || ''),
        {
          requireArtistOnShortTitle: true,
          candDurationSec: Number(item?.duration) || undefined,
          expectedDurationSec,
        }
      );
      if (score >= 70 && item?.id) {
        const streamUrl = `${host}/v1/tracks/${encodeURIComponent(String(item.id))}/stream?app_name=NeoTunes`;
        return {
          url: streamUrl,
          mimeType: 'audio/mpeg',
          contentLength: null,
          userAgent: BROWSER_UA,
          directSafe: true,
          isHls: false,
          isLossless: false,
          qualityLabel: '320k MP3 • Audius',
          bitrateKbps: 320,
          provider: 'audius',
        };
      }
    }
  } catch {
    // Audius miss
  }
  return null;
}

export async function resolveArchiveFlacByMeta(
  title: string,
  artist: string
): Promise<OpenAudioResolution | null> {
  const cleanTitle = normalizeMatchText(title);
  const cleanArtist = normalizeMatchText(artist.split(/[,&]|feat\.|ft\./i)[0] || '');
  if (!cleanTitle || cleanTitle.split(' ').length < 2) return null;

  try {
    const q = cleanArtist
      ? `title:("${cleanTitle}") AND creator:("${cleanArtist}") AND mediatype:audio AND format:FLAC`
      : `title:("${cleanTitle}") AND mediatype:audio AND format:FLAC`;
    const res = await fetch(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,creator&rows=3&output=json`,
      { signal: AbortSignal.timeout(2600) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];

    for (const doc of docs) {
      const creator = Array.isArray(doc.creator) ? doc.creator.join(', ') : String(doc.creator || '');
      const score = checkCleanTrackMatch(title, artist, String(doc.title || ''), creator, {
        requireArtistOnShortTitle: true,
      });
      if (score < 70 || !doc.identifier) continue;

      const meta = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`, {
        signal: AbortSignal.timeout(2600),
      }).then((r) => (r.ok ? r.json() : null));
      const files: any[] = Array.isArray(meta?.result) ? meta.result : [];
      const flac = files.find(
        (f) =>
          typeof f?.name === 'string' &&
          /\.flac$/i.test(f.name) &&
          Number(f.size || 0) > 2_000_000 &&
          Number(f.size || 0) < 95_000_000
      );
      if (flac?.name) {
        const flacUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(flac.name)}`;
        return {
          url: flacUrl,
          mimeType: 'audio/flac',
          contentLength: Number(flac.size) || null,
          userAgent: BROWSER_UA,
          directSafe: true,
          isHls: false,
          isLossless: true,
          qualityLabel: '24-Bit FLAC • Lossless',
          bitrateKbps: 1100,
          provider: 'archive_flac',
        };
      }
    }
  } catch {
    // Archive FLAC miss
  }
  return null;
}
