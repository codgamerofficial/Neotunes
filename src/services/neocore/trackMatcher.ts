/**
 * Multi-script TrackMatcher engine inspired by NeoTunes' TrackMatcher.kt.
 * Normalizes titles, isolates take/version markers (live, remix, acoustic,
 * slowed, instrumental, karaoke), evaluates artist overlap, and checks
 * duration parity to match recordings accurately across Spotify, YouTube Music,
 * Addons, and local libraries.
 */

export interface MatchCandidate {
  title: string;
  artist: string;
  durationSec: number | null;
  album: string | null;
  explicit?: boolean | null;
}

export interface MatchTarget {
  title: string;
  artist?: string;
  durationSec?: number | null;
  album?: string | null;
  isExplicit?: boolean | null;
  isVideo?: boolean;
}

interface TitleParts {
  words: string[];
  core: string;
  versions: Set<string>;
}

const BRACKETED = /[([]([^()[\]]*)[)\]]/g;
const DASH = /\s+[-–—|]+\s+/;
const FEATURING = /\b(feat|ft|featuring|with)\b.*/gi;
const NON_ALNUM = /[^\p{L}\p{N}]/gu;
const ARTIST_SEPARATORS = /\s*(?:[,&/;·|、，×]|\band\b|\bx\b|\bvs\.?\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b)\s*/i;

const VERSION_WORDS = new Set([
  'remix', 'remixes', 'rmx', 'refix', 'flip', 'bootleg', 'mashup', 'medley',
  'live', 'concert', 'unplugged', 'acoustic', 'instrumental', 'karaoke',
  'vocals', 'vocal', 'acapella', 'acappella', 'backing', 'stems',
  'cover', 'demo', 'reprise', 'remake', 'rework', 'extended', 'edit',
  'version', 'mix', 'dub', 'vip', 'session', 'sessions',
  'sped', 'slowed', 'reverb', 'nightcore', 'lofi', 'orchestral', 'symphonic',
]);

const NOISE_WORDS = new Set([
  'official', 'video', 'audio', 'lyrics', 'lyric', 'lyrical', 'visualizer',
  'song', 'songs', 'full', 'music', 'the', 'and', 'from', 'feat', 'ft',
  'featuring', 'with', 'new', 'latest', 'free', 'download', 'remaster',
  'remastered', 'explicit', 'clean', 'bonus', 'track', 'deluxe', 'original',
  'album', 'single', 'hd', 'hq', '4k', 'mp3',
]);

const NEUTRAL_BRACKET_PHRASES = new Set([
  'albumversion', 'originalversion', 'originalmix', 'singleversion',
  'radioversion', 'radioedit', 'studioversion', 'fullversion',
  'officialaudio', 'officialvideo', 'officialmusicvideo', 'lyricvideo',
]);

export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/ı/g, 'i');
}

function stripNonAlnum(word: string): string {
  return word.replace(NON_ALNUM, '');
}

function parseTitle(rawTitle: string): TitleParts {
  const normalized = normalizeText(rawTitle);
  const versions = new Set<string>();

  // Extract bracketed tags first
  let stripped = normalized;
  for (let pass = 0; pass < 3; pass++) {
    stripped = stripped.replace(BRACKETED, (_, inner: string) => {
      const compact = stripNonAlnum(inner);
      if (!NEUTRAL_BRACKET_PHRASES.has(compact)) {
        for (const token of inner.split(/\s+/)) {
          const clean = stripNonAlnum(token);
          if (VERSION_WORDS.has(clean)) versions.add(clean);
        }
      }
      return ' ';
    });
  }

  // Handle "Title - Remix" / "Title | Official Audio"
  const dashParts = stripped.split(DASH);
  if (dashParts.length > 1) {
    const tail = dashParts.slice(1).join(' ');
    for (const token of tail.split(/\s+/)) {
      const clean = stripNonAlnum(token);
      if (VERSION_WORDS.has(clean)) versions.add(clean);
    }
    stripped = dashParts[0] || stripped;
  }

  stripped = stripped.replace(FEATURING, ' ').trim();

  const words = stripped
    .split(/\s+/)
    .map(stripNonAlnum)
    .filter((w) => w.length > 0 && !NOISE_WORDS.has(w) && !VERSION_WORDS.has(w));

  // If everything was filtered out (e.g. a title made of stop words), keep base tokens
  const finalWords = words.length > 0
    ? words
    : stripped.split(/\s+/).map(stripNonAlnum).filter(Boolean);

  return {
    words: finalWords,
    core: foldAccents(finalWords.join(' ')),
    versions,
  };
}

function artistTokens(artist: string): string[] {
  return normalizeText(artist)
    .split(ARTIST_SEPARATORS)
    .map((a) => foldAccents(stripNonAlnum(a)))
    .filter((a) => a.length > 0);
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

export function buildMatchQueries(target: MatchTarget): string[] {
  const parsed = parseTitle(target.title);
  const cleanTitle = [...parsed.words, ...parsed.versions].join(' ') || target.title.trim();
  const primary = artistTokens(target.artist || '')[0] || '';
  const list = primary ? [`${cleanTitle} ${primary}`, cleanTitle] : [cleanTitle];
  return Array.from(new Set(list.filter(Boolean)));
}

export function scoreCandidate(candidate: MatchCandidate, target: MatchTarget): number | null {
  const wanted = parseTitle(target.title);
  const got = parseTitle(candidate.title);

  if (!wanted.core || !got.core) return null;

  const exactCore = wanted.core === got.core;
  const fuzzyCore =
    exactCore ||
    wanted.core.includes(got.core) ||
    got.core.includes(wanted.core);

  if (!fuzzyCore) {
    const wantedSet = new Set(wanted.words.map(foldAccents));
    const gotSet = new Set(got.words.map(foldAccents));
    let overlap = 0;
    for (const w of wantedSet) if (gotSet.has(w)) overlap++;
    const ratio = overlap / Math.max(wantedSet.size, gotSet.size, 1);
    if (ratio < 0.65) return null;
  }

  // Version markers must match (don't serve a slowed/live/karaoke version for original)
  if (!sameSet(wanted.versions, got.versions)) {
    return null;
  }

  let total = exactCore ? 100 : 80;

  // Artist verification: never let an unrelated uploader overwrite an official artist track
  const wantArtists = artistTokens(target.artist || '');
  const gotArtists = artistTokens(candidate.artist || '');
  if (wantArtists.length > 0 && gotArtists.length > 0) {
    const exactMatch = wantArtists[0] === gotArtists[0];
    const shared = wantArtists.some((w) => gotArtists.some((g) => g.includes(w) || w.includes(g)));
    const gotCompact = got.core.replace(/\s+/g, '');
    const titleMentionsArtist = wantArtists.some((w) => w.length >= 4 && gotCompact.includes(w));
    const isArchiveCatalog = gotArtists.some((g) => g.includes('internetarchive') || g.includes('various'));
    if (exactMatch) total += 25;
    else if (shared) total += 12;
    else if (isArchiveCatalog && titleMentionsArtist) total += 0;
    else if (!titleMentionsArtist) return null;
    else total -= 45;
  }

  // Duration tolerance
  if (target.durationSec && candidate.durationSec) {
    const diff = Math.abs(target.durationSec - candidate.durationSec);
    const limit = target.isVideo ? 90 : 30;
    if (diff > limit) return null;
    if (diff <= 3) total += 40;
    else if (diff <= 8) total += 15;
  }

  // Album bonus
  if (target.album && candidate.album) {
    if (foldAccents(normalizeText(target.album)) === foldAccents(normalizeText(candidate.album))) {
      total += 30;
    }
  }

  // Explicit match bonus
  if (typeof target.isExplicit === 'boolean' && typeof candidate.explicit === 'boolean') {
    if (target.isExplicit === candidate.explicit) total += 15;
  }

  return total;
}

export function pickBestMatch<T extends MatchCandidate>(candidates: T[], target: MatchTarget): T | null {
  let bestItem: T | null = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const score = scoreCandidate(candidate, target);
    if (score !== null && score > bestScore) {
      bestScore = score;
      bestItem = candidate;
    }
  }
  return bestItem;
}
