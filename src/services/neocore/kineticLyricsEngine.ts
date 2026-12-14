import type { LyricsTimingKind, LyricWord, RichLyricLine } from './lyricsParser';

export interface KineticClusterWord {
  index: number;
  text: string;
  glyph: string | null;
  role: 'prev' | 'hero' | 'next';
  recency: number; // 0..1 (1 = just arrived)
  progress: number; // 0..1
  opacity: number;
  scale: number;
  blurPx: number;
  offsetX: number; // subtle horizontal stagger in px
  offsetY: number; // subtle vertical stagger in px
}

export interface KineticFrame {
  hasLyrics: boolean;
  timingKind: LyricsTimingKind;
  activeLineIndex: number;
  activeLine: RichLyricLine | null;
  nextLine: RichLyricLine | null;
  isInstrumentalGap: boolean;
  gapProgress: number; // 0..1
  nextCueInSec: number;
  activeWordIndex: number;
  wordProgress: number; // 0..1
  entranceIntensity: number; // 0..1 (decays right after word onset for motion-blur snap)
  prevWords: KineticClusterWord[];
  heroWord: KineticClusterWord | null;
  nextWords: KineticClusterWord[];
  prevLineText: string | null;
  subtitleText: string | null;
  upcomingLineText: string | null;
  upcomingLines: string[];
}

const WORD_GLYPH_MAP: Record<string, string> = {
  love: '♥',
  loved: '♥',
  loving: '♥',
  lover: '♥',
  heart: '❤️',
  hearts: '❤️',
  heartbeat: '💓',
  broken: '💔',
  heartbreak: '💔',
  home: '🏠',
  house: '🏠',
  tonight: '🌙',
  night: '🌙',
  nights: '🌙',
  midnight: '🌙',
  moon: '🌙',
  moonlight: '🌙',
  up: '↑',
  high: '↑',
  higher: '↑',
  rise: '↑',
  down: '↓',
  fall: '↓',
  falling: '↓',
  free: '🔓',
  freedom: '🔓',
  unlock: '🔓',
  think: '💭',
  thinking: '💭',
  "thinkin'": '💭',
  thinkin: '💭',
  thought: '💭',
  thoughts: '💭',
  mind: '💭',
  won: '🏆',
  win: '🏆',
  winner: '🏆',
  crown: '👑',
  king: '👑',
  queen: '👑',
  fire: '🔥',
  burn: '🔥',
  burning: '🔥',
  flame: '🔥',
  flames: '🔥',
  star: '✦',
  stars: '✦',
  starboy: '✦',
  sun: '✨',
  sunlight: '✨',
  shine: '✨',
  shining: '✨',
  light: '✨',
  lights: '✨',
  glow: '✨',
  rain: '🌧️',
  raining: '🌧️',
  cry: '💧',
  crying: '💧',
  tears: '💧',
  tear: '💧',
  fly: '🕊️',
  flying: '🕊️',
  wings: '🕊️',
  sky: '☁️',
  clouds: '☁️',
  dream: '☁️',
  dreams: '☁️',
  dreaming: '☁️',
  eyes: '👀',
  look: '👀',
  looking: '👀',
  run: '⚡',
  running: '⚡',
  rush: '⚡',
  fast: '⚡',
  lightning: '⚡',
  electric: '⚡',
  time: '⏳',
  wait: '⏳',
  waiting: '⏳',
  forever: '∞',
  always: '∞',
  music: '♪',
  song: '♪',
  sing: '♪',
  singing: '♪',
  dance: '♪',
  dancing: '♪',
  world: '🌍',
  earth: '🌍',
  ocean: '🌊',
  sea: '🌊',
  wave: '🌊',
  waves: '🌊',
  kiss: '💋',
  rose: '🌹',
  angel: '🪽',
  ghost: '👻',
  money: '💸',
  cash: '💸',
  smile: '✨',
  magic: '✨',
  diamond: '💎',
  diamonds: '💎',
  gold: '✦',
  golden: '✦',
  // Hindi & Hinglish expressive glyphs
  dil: '❤️',
  pyar: '♥',
  pyaar: '♥',
  ishq: '♥',
  mohabbat: '♥',
  chaand: '🌙',
  chand: '🌙',
  raat: '🌙',
  sapna: '☁️',
  sapne: '☁️',
  khwab: '☁️',
  aankhon: '👀',
  naina: '👀',
  barish: '🌧️',
  baarish: '🌧️',
  aag: '🔥',
  taare: '✦',
  sitare: '✦',
  roshni: '✨',
  'दिल': '❤️',
  'प्यार': '♥',
  'मोहब्बत': '♥',
  'इश्क़': '♥',
  'चाँद': '🌙',
  'रात': '🌙',
  'सपना': '☁️',
  'सपने': '☁️',
  'आँखें': '👀',
  'बारिश': '🌧️',
  'आग': '🔥',
  'तारे': '✦',
  // Bengali expressive glyphs
  'ভালোবাসা': '♥',
  'প্রেম': '♥',
  'মন': '❤️',
  'হৃদয়': '💓',
  'চাঁদ': '🌙',
  'রাত': '🌙',
  'রাত্রি': '🌙',
  'স্বপ্ন': '☁️',
  'আলো': '✨',
  'বৃষ্টি': '🌧️',
  'তারা': '✦',
  'ফুল': '🌹',
  'আকাশ': '☁️',
  'গান': '♪',
  'সুর': '♪',
  'চোখ': '👀',
  'আগুন': '🔥',
  'কান্না': '💧',
  'অশ্রু': '💧',
};

function normalizeGlyphToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^\p{L}\p{M}\p{N}']+|[^\p{L}\p{M}\p{N}']+$/gu, '');
}

/**
 * Returns an expressive micro-glyph/emoji for select lyric words (like `love ♥`, `home 🏠`, `tonight 🌙`).
 */
export function getWordAccentGlyph(rawWord: string): string | null {
  const clean = normalizeGlyphToken(rawWord);
  if (!clean) return null;
  if (WORD_GLYPH_MAP[clean]) return WORD_GLYPH_MAP[clean]!;
  // Strip trailing apostrophe (`thinkin'` -> `thinkin`)
  const noApos = clean.replace(/'$/g, '');
  return WORD_GLYPH_MAP[noApos] ?? null;
}

function estimateSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z\u00c0-\u024f]/gi, '');
  if (clean.length > 0) {
    const groups = clean.match(/[aeiouy\u00e0-\u00ff]+/gi);
    const count = groups ? groups.length : 1;
    return Math.max(1, Math.min(6, count));
  }
  const indic = word.match(/[\u0980-\u09FF][\u0981-\u09CD]?|[\u0900-\u097F][\u0901-\u094D]?/g);
  if (indic && indic.length > 0) {
    return Math.max(1, Math.min(6, Math.ceil(indic.length * 0.75)));
  }
  return Math.max(1, Math.ceil(word.trim().length / 2.6));
}

function tokenWeight(word: string): number {
  const syllables = estimateSyllables(word);
  const len = Math.max(1, word.replace(/[\s.,!?;:"'()[\]—–-]+/g, '').length);
  let pauseBonus = 0;
  if (/[,;:]$/.test(word)) pauseBonus = 0.55;
  else if (/[.!?…—।]$/.test(word)) pauseBonus = 0.9;
  return syllables * 0.85 + Math.min(3.5, len * 0.22) + pauseBonus;
}

/**
 * Ensures every synced line has smooth word-level timings:
 * - Preserves authentic TTML / Enhanced LRC word spans when present.
 * - Synthesizes prosody-weighted word timings for line-synced LRC/Captions so every synced track
 *   animates word-by-word in Kinetic Stage mode.
 */
export function ensureLineWords(lines: RichLyricLine[], timingKind: LyricsTimingKind = 'line'): RichLyricLine[] {
  if (!lines.length || timingKind === 'plain') return lines;

  return lines.map((line, idx) => {
    if (line.isGap || !line.text.trim()) return line;

    if (line.words && line.words.length > 0) {
      let lastEnd = line.timeMs;
      const sanitized: LyricWord[] = line.words.map((w) => {
        const s = Math.max(lastEnd, w.startMs);
        const e = Math.max(s + 60, w.endMs);
        lastEnd = e;
        return { text: w.text, startMs: s, endMs: e };
      });
      return {
        ...line,
        words: sanitized,
        endMs: Math.max(line.endMs ?? lastEnd, lastEnd),
      };
    }

    const tokens = line.text.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return line;

    const nextNonGap = lines.slice(idx + 1).find((l) => !l.isGap);
    const hardLimit = nextNonGap ? Math.max(line.timeMs + 420, nextNonGap.timeMs - 110) : line.timeMs + 4500;
    const rawSpan = Math.max(420, (line.endMs ?? hardLimit) - line.timeMs);

    // Cap overly long pauses so a 4-word line doesn't stretch across an unannotated 12s solo
    const naturalCap = Math.max(1400, tokens.length * 640 + 700);
    const usableSpan = Math.min(rawSpan, hardLimit - line.timeMs, naturalCap);
    const totalSpan = Math.max(420, usableSpan);

    const weights = tokens.map(tokenWeight);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || tokens.length;

    let cursor = line.timeMs;
    const words: LyricWord[] = tokens.map((tok, wi) => {
      const share = (weights[wi]! / totalWeight) * totalSpan;
      const startMs = Math.round(cursor);
      const endMs =
        wi === tokens.length - 1
          ? Math.max(startMs + 80, Math.round(line.timeMs + totalSpan))
          : Math.max(startMs + 70, Math.round(cursor + share));
      cursor += share;
      return { text: tok, startMs, endMs };
    });

    return {
      ...line,
      words,
      endMs: Math.max(line.endMs ?? words[words.length - 1]!.endMs, words[words.length - 1]!.endMs),
    };
  });
}

function deterministicJitter(lineIdx: number, wordIdx: number, salt: number): number {
  const x = Math.sin((lineIdx + 1) * 19.31 + (wordIdx + 1) * 47.17 + salt * 11.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1; // -1..1
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface KineticComputeOptions {
  showEmojis?: boolean;
  translatedLines?: string[] | null;
  romanMode?: boolean;
  timingKind?: LyricsTimingKind;
}

/**
 * Computes the current 60fps kinetic word cluster, motion-blur intensity, contextual glyph,
 * instrumental break state, and caption for a given playhead position.
 */
export function computeKineticFrame(
  lines: RichLyricLine[],
  nowMs: number,
  options: KineticComputeOptions = {}
): KineticFrame {
  const timingKind = options.timingKind ?? 'line';
  const showEmojis = options.showEmojis ?? true;

  if (!lines || lines.length === 0) {
    return {
      hasLyrics: false,
      timingKind,
      activeLineIndex: -1,
      activeLine: null,
      nextLine: null,
      isInstrumentalGap: false,
      gapProgress: 0,
      nextCueInSec: 0,
      activeWordIndex: -1,
      wordProgress: 0,
      entranceIntensity: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      prevLineText: null,
      subtitleText: null,
      upcomingLineText: null,
      upcomingLines: [],
    };
  }

  // Plain / unsynced lyrics fallback: show clean first stanza or scrollable mode
  if (timingKind === 'plain') {
    const first = lines[0] ?? null;
    const tokens = (first?.text || '').split(/\s+/).filter(Boolean);
    const mid = Math.floor(tokens.length / 2);
    const upcomingPlain = lines
      .slice(1)
      .filter((l) => !l.isGap && l.text.trim())
      .slice(0, 2)
      .map((l) => l.text);
    return {
      hasLyrics: true,
      timingKind: 'plain',
      activeLineIndex: 0,
      activeLine: first,
      nextLine: lines[1] ?? null,
      isInstrumentalGap: false,
      gapProgress: 0,
      nextCueInSec: 0,
      activeWordIndex: mid,
      wordProgress: 1,
      entranceIntensity: 0,
      prevWords: tokens.slice(0, mid).map((t, i) => ({
        index: i,
        text: t,
        glyph: null,
        role: 'prev',
        recency: 0,
        progress: 1,
        opacity: 0.65,
        scale: 0.72,
        blurPx: 0,
        offsetX: 0,
        offsetY: 0,
      })),
      heroWord: tokens[mid]
        ? {
            index: mid,
            text: tokens[mid]!,
            glyph: showEmojis ? getWordAccentGlyph(tokens[mid]!) : null,
            role: 'hero',
            recency: 0,
            progress: 1,
            opacity: 1,
            scale: 1,
            blurPx: 0,
            offsetX: 0,
            offsetY: 0,
          }
        : null,
      nextWords: tokens.slice(mid + 1).map((t, i) => ({
        index: mid + 1 + i,
        text: t,
        glyph: null,
        role: 'next',
        recency: 0,
        progress: 0,
        opacity: 0.55,
        scale: 0.72,
        blurPx: 0,
        offsetX: 0,
        offsetY: 0,
      })),
      prevLineText: null,
      subtitleText: options.translatedLines?.[0] || null,
      upcomingLineText: upcomingPlain[0] || null,
      upcomingLines: upcomingPlain,
    };
  }

  // Locate active line index (slightly eager +75ms lead to match human vocal perception)
  const leadMs = nowMs + 75;
  const firstVocalIdx = lines.findIndex((l) => !l.isGap);

  if (firstVocalIdx >= 0 && leadMs < lines[firstVocalIdx]!.timeMs) {
    const firstStart = lines[firstVocalIdx]!.timeMs;
    if (firstStart > 1800) {
      const gapProgress = clamp(nowMs / Math.max(1, firstStart), 0, 1);
      const upcomingIntro = lines
        .slice(firstVocalIdx)
        .filter((l) => !l.isGap && l.text.trim())
        .slice(0, 2)
        .map((l) => l.text);
      return {
        hasLyrics: true,
        timingKind,
        activeLineIndex: -1,
        activeLine: null,
        nextLine: lines[firstVocalIdx]!,
        isInstrumentalGap: true,
        gapProgress,
        nextCueInSec: Math.max(1, Math.ceil((firstStart - nowMs) / 1000)),
        activeWordIndex: -1,
        wordProgress: 0,
        entranceIntensity: 0,
        prevWords: [],
        heroWord: null,
        nextWords: [],
        prevLineText: null,
        subtitleText: null,
        upcomingLineText: upcomingIntro[0] || null,
        upcomingLines: upcomingIntro,
      };
    }
  }

  let activeIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.timeMs <= leadMs) activeIdx = i;
    else break;
  }

  const activeLine = lines[activeIdx] ?? null;
  const prevVocal = [...lines.slice(0, activeIdx)].reverse().find((l) => !l.isGap) ?? null;
  const nextVocals = lines.slice(activeIdx + 1).filter((l) => !l.isGap && l.text.trim());
  const nextVocal = nextVocals[0] ?? null;
  const upcomingLines = nextVocals.slice(0, 2).map((l) => l.text);

  // Explicit instrumental gap line OR natural dead-air instrumental break between sung phrases
  if (activeLine?.isGap) {
    const start = activeLine.timeMs;
    const end = activeLine.endMs ?? nextVocal?.timeMs ?? start + 4000;
    const gapProgress = clamp((nowMs - start) / Math.max(1, end - start), 0, 1);
    return {
      hasLyrics: true,
      timingKind,
      activeLineIndex: activeIdx,
      activeLine,
      nextLine: nextVocal,
      isInstrumentalGap: true,
      gapProgress,
      nextCueInSec: Math.max(1, Math.ceil((end - nowMs) / 1000)),
      activeWordIndex: -1,
      wordProgress: 0,
      entranceIntensity: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      prevLineText: prevVocal?.text || null,
      subtitleText: null,
      upcomingLineText: upcomingLines[0] || null,
      upcomingLines,
    };
  }

  const lineWords = activeLine?.words || [];
  const lastWordEnd = lineWords.length > 0 ? lineWords[lineWords.length - 1]!.endMs : (activeLine?.endMs ?? (activeLine?.timeMs ?? 0) + 3000);
  if (activeLine && nextVocal && nowMs > lastWordEnd + 1150 && nextVocal.timeMs - lastWordEnd > 2800 && nowMs < nextVocal.timeMs - 400) {
    const gapStart = lastWordEnd + 800;
    const gapProgress = clamp((nowMs - gapStart) / Math.max(1, nextVocal.timeMs - gapStart), 0, 1);
    return {
      hasLyrics: true,
      timingKind,
      activeLineIndex: activeIdx,
      activeLine,
      nextLine: nextVocal,
      isInstrumentalGap: true,
      gapProgress,
      nextCueInSec: Math.max(1, Math.ceil((nextVocal.timeMs - nowMs) / 1000)),
      activeWordIndex: -1,
      wordProgress: 0,
      entranceIntensity: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      prevLineText: activeLine.text || prevVocal?.text || null,
      subtitleText: null,
      upcomingLineText: upcomingLines[0] || null,
      upcomingLines,
    };
  }

  // Find active word inside activeLine
  let activeWordIndex = 0;
  if (lineWords.length > 0) {
    for (let i = 0; i < lineWords.length; i++) {
      if (nowMs + 55 >= lineWords[i]!.startMs) activeWordIndex = i;
      else break;
    }
  }

  const activeWord = lineWords[activeWordIndex] ?? null;
  const wordSpan = activeWord ? Math.max(90, activeWord.endMs - activeWord.startMs) : 400;
  const wordProgress = activeWord ? clamp((nowMs - activeWord.startMs) / wordSpan, 0, 1) : 1;
  const msSinceStart = activeWord ? Math.max(0, nowMs - activeWord.startMs) : 300;
  // Crisp directional motion-blur snap right at word onset, settling smoothly to 0px within 210ms
  const entranceIntensity = activeWord ? clamp(1 - msSinceStart / 210, 0, 1) : 0;

  const usedGlyphs = new Set<string>();
  const pickGlyph = (txt: string): string | null => {
    if (!showEmojis) return null;
    const g = getWordAccentGlyph(txt);
    if (!g || usedGlyphs.has(g)) return null;
    usedGlyphs.add(g);
    return g;
  };

  // Build Hero + Prev + Next cluster (like the videos: 1-3 prior words drifting above, focal hero centered, 1-2 upcoming words softly queued)
  const heroGlyph = activeWord ? pickGlyph(activeWord.text) : null;
  const heroWord: KineticClusterWord | null = activeWord
    ? {
        index: activeWordIndex,
        text: activeWord.text,
        glyph: heroGlyph,
        role: 'hero',
        recency: entranceIntensity,
        progress: wordProgress,
        opacity: 1,
        scale: 1 + Math.sin(Math.min(1, wordProgress) * Math.PI) * 0.045,
        blurPx: entranceIntensity * 3.5,
        offsetX: 0,
        offsetY: 0,
      }
    : null;

  const prevStart = Math.max(0, activeWordIndex - 3);
  const prevWords: KineticClusterWord[] = lineWords.slice(prevStart, activeWordIndex).map((w, localIdx) => {
    const absIdx = prevStart + localIdx;
    const stepsBack = activeWordIndex - absIdx; // 1 = immediately prior, 3 = oldest
    const blur = stepsBack === 1 ? 0.5 : stepsBack === 2 ? 1.4 : 2.3;
    const opacity = stepsBack === 1 ? 0.68 : stepsBack === 2 ? 0.44 : 0.26;
    const scale = stepsBack === 1 ? 0.88 : stepsBack === 2 ? 0.76 : 0.66;
    return {
      index: absIdx,
      text: w.text,
      glyph: stepsBack <= 2 ? pickGlyph(w.text) : null,
      role: 'prev',
      recency: 0,
      progress: 1,
      opacity,
      scale,
      blurPx: blur,
      offsetX: deterministicJitter(activeIdx, absIdx, 1) * 18,
      offsetY: deterministicJitter(activeIdx, absIdx, 2) * 5,
    };
  });

  const nextEnd = Math.min(lineWords.length, activeWordIndex + 3);
  const nextWords: KineticClusterWord[] = lineWords.slice(activeWordIndex + 1, nextEnd).map((w, localIdx) => {
    const absIdx = activeWordIndex + 1 + localIdx;
    const stepsAhead = absIdx - activeWordIndex; // 1 or 2
    return {
      index: absIdx,
      text: w.text,
      glyph: null,
      role: 'next',
      recency: 0,
      progress: 0,
      opacity: stepsAhead === 1 ? 0.42 : 0.22,
      scale: stepsAhead === 1 ? 0.82 : 0.7,
      blurPx: stepsAhead === 1 ? 0.8 : 1.8,
      offsetX: deterministicJitter(activeIdx, absIdx, 3) * 12,
      offsetY: 0,
    };
  });

  const rawTranslated = options.translatedLines?.[activeIdx]?.trim() || '';
  const hasDistinctSub =
    rawTranslated.length > 0 &&
    activeLine &&
    rawTranslated.toLowerCase() !== activeLine.text.trim().toLowerCase();

  let subtitleText: string | null = null;
  if (options.romanMode && hasDistinctSub) {
    subtitleText = `${rawTranslated}  •  ${activeLine!.text}`;
  } else if (hasDistinctSub) {
    subtitleText = rawTranslated;
  } else if (activeLine?.backgroundText && activeLine.backgroundText.toLowerCase() !== activeLine.text.toLowerCase()) {
    subtitleText = `(${activeLine.backgroundText})`;
  }

  return {
    hasLyrics: true,
    timingKind,
    activeLineIndex: activeIdx,
    activeLine,
    nextLine: nextVocal,
    isInstrumentalGap: false,
    gapProgress: 0,
    nextCueInSec: 0,
    activeWordIndex,
    wordProgress,
    entranceIntensity,
    prevWords,
    heroWord,
    nextWords,
    prevLineText: prevVocal?.text || null,
    subtitleText,
    upcomingLineText: upcomingLines[0] || null,
    upcomingLines,
  };
}
