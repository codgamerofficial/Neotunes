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
  'remake',
  'cover',
  'ai cover',
  'karaoke',
  'instrumental',
  '8d',
  'acoustic',
  'unplugged',
  'sped up',
  'nightcore',
  'live',
  'concert',
  'flip',
  'bootleg',
  'mashup',
  'rework',
  'tribute',
  'parody',
  'type beat',
  'phonk',
];

function stripPipeTitle(s: string): string {
  return String(s || '').split(/\s*\|\s*/)[0]?.trim() || String(s || '').trim();
}

function compactArtistName(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\btopic\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasBoundedVariantFlag(text: string, flag: string): boolean {
  const lower = String(text || '').toLowerCase();
  const check = (term: string) =>
    new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}(?:[^a-z0-9]|$)`, 'i').test(lower);
  if (check(flag)) return true;
  if (flag === 'lo-fi') return check('lofi');
  if (flag === 'lofi') return check('lo-fi');
  return false;
}

const OPEN_ARTIST_SEP = /\s*(?:,|&|\/|\||•|\band\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b|\bx\b)\s*/i;
const OPEN_GENERIC_ARTISTS = new Set(['youtube', 'various artists', 'unknown artist', 'artist']);

function splitOpenArtists(raw: string): string[] {
  return String(raw || '')
    .split(OPEN_ARTIST_SEP)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !OPEN_GENERIC_ARTISTS.has(s.toLowerCase()));
}

function hasStrictOpenArtistMatch(queryArtist: string, candUser: string, candTitle: string): boolean {
  const qList = splitOpenArtists(queryArtist);
  if (qList.length === 0) return false;

  const candArtistList = splitOpenArtists(candUser);
  const candTitleParts = candTitle
    ? candTitle.split(/\s*(?:[-–—|•,/&]|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i).map((s) => s.trim()).filter(Boolean)
    : [];
  const exactCompacts = new Set([...candArtistList, ...candTitleParts].map(compactArtistName).filter(Boolean));
  const candCompact = compactArtistName(`${candUser} ${candTitle}`);
  const candWords = new Set(normalizeMatchText(`${candUser} ${candTitle}`).split(' ').filter(Boolean));

  for (const qArt of qList) {
    const qCompact = compactArtistName(qArt);
    const qWords = normalizeMatchText(qArt).split(' ').filter((w) => w.length >= 2);
    if (!qCompact) continue;
    // Exact boundary-aware comparison accepts identical short artist names (e.g. Sia, U2, BTS, NF)
    if (exactCompacts.has(qCompact)) return true;
    if (qCompact.length >= 4 && candCompact.includes(qCompact)) return true;
    if (qWords.length >= 2 && qWords.every((w) => candWords.has(w))) return true;
  }
  return false;
}

export function checkCleanTrackMatch(
  queryTitle: string,
  queryArtist: string,
  candTitle: string,
  candUser: string,
  options: { candDurationSec?: number; expectedDurationSec?: number; maxDurationDiffSec?: number } = {}
): number {
  const fullQueryTitle = String(queryTitle || '');
  const fullCandTitle = String(candTitle || '');
  const qBase = stripPipeTitle(fullQueryTitle);
  const cBase = stripPipeTitle(fullCandTitle);
  const normQ = normalizeMatchText(qBase);
  const normC = normalizeMatchText(cBase);
  if (!normQ || !normC) return -1;

  // Check full titles with bounded token matching so pipe metadata keeps version labels
  // while artist substrings (e.g. Olivia, Oliver, Flipp) never trigger false rejections
  for (const flag of VARIANT_FLAGS) {
    const qHas = hasBoundedVariantFlag(fullQueryTitle, flag);
    const cHas = hasBoundedVariantFlag(fullCandTitle, flag);
    if (cHas && !qHas) return -1;
    if (
      qHas &&
      !cHas &&
      ['slowed', 'lofi', 'lo-fi', 'remix', 'instrumental', 'acoustic', 'sped up', 'phonk', 'live'].includes(flag)
    ) {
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
  else if (ratio >= 0.85) score += Math.round(48 * ratio);
  else return -1;

  // Always verify strict full artist identity (blocks surname-only & wrong-artist uploads!)
  if (!hasStrictOpenArtistMatch(queryArtist, candUser, candTitle)) {
    return -1;
  }
  score += 35;

  const maxDiff = options.maxDurationDiffSec ?? 18;
  if (options.expectedDurationSec && options.expectedDurationSec > 20 && options.candDurationSec) {
    const diff = Math.abs(options.expectedDurationSec - options.candDurationSec);
    if (diff > maxDiff) return -1;
    if (diff <= 5) score += 25;
    else if (diff <= 12) score += 12;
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
      .filter((item: any) => item?.duration > 40_000 && item?.policy !== 'BLOCK' && item?.policy !== 'SNIPPET' && item?.policy !== 'SNIP')
      .map((item: any) => ({
        item,
        score: checkCleanTrackMatch(
          title,
          artist,
          String(item.title || ''),
          String(item.user?.username || item.user?.full_name || ''),
          {
            candDurationSec: Math.round((item.duration || 0) / 1000),
            expectedDurationSec,
            maxDurationDiffSec: 18,
          }
        ) + (item.policy === 'ALLOW' ? 12 : 0),
      }))
      .filter((x: any) => x.score >= 85)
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
          candDurationSec: Number(item?.duration) || undefined,
          expectedDurationSec,
          maxDurationDiffSec: 18,
        }
      );
      if (score >= 95 && item?.id) {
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
        maxDurationDiffSec: 18,
      });
      if (score < 95 || !doc.identifier) continue;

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
