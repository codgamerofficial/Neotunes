import type { LyricLine } from '@/types/music';

export interface ExpoLyricWord {
  startSec: number;
  endSec: number;
  text: string;
}

export interface ExpoPreparedLyricLine {
  timeSec: number;
  endSec: number;
  text: string;
  words: ExpoLyricWord[];
}

export interface ExpoClusterWord {
  index: number;
  text: string;
  glyph: string | null;
  opacity: number;
  scale: number;
  offsetX: number;
}

export interface ExpoKineticFrame {
  hasLyrics: boolean;
  isInstrumentalGap: boolean;
  gapProgress: number;
  activeLineIndex: number;
  activeLine: ExpoPreparedLyricLine | null;
  prevLineText: string | null;
  activeWordIndex: number;
  wordProgress: number;
  prevWords: ExpoClusterWord[];
  heroWord: ExpoClusterWord | null;
  nextWords: ExpoClusterWord[];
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
  broken: '💔',
  home: '🏠',
  house: '🏠',
  tonight: '🌙',
  night: '🌙',
  midnight: '🌙',
  moon: '🌙',
  up: '↑',
  high: '↑',
  rise: '↑',
  down: '↓',
  fall: '↓',
  free: '🔓',
  freedom: '🔓',
  think: '💭',
  thinking: '💭',
  "thinkin'": '💭',
  thinkin: '💭',
  thought: '💭',
  mind: '💭',
  won: '🏆',
  win: '🏆',
  crown: '👑',
  king: '👑',
  queen: '👑',
  fire: '🔥',
  burn: '🔥',
  flame: '🔥',
  star: '✦',
  stars: '✦',
  starboy: '✦',
  light: '✨',
  shine: '✨',
  rain: '🌧️',
  cry: '💧',
  tears: '💧',
  fly: '🕊️',
  dream: '☁️',
  dreams: '☁️',
  eyes: '👀',
  run: '⚡',
  rush: '⚡',
  time: '⏳',
  wait: '⏳',
  forever: '∞',
  music: '♪',
  song: '♪',
  dance: '♪',
  world: '🌍',
  ocean: '🌊',
  kiss: '💋',
  rose: '🌹',
  // Bengali & Hindi lyrical imagery
  ভালোবাসা: '♥',
  ভালবাসা: '♥',
  প্রেম: '♥',
  মন: '💭',
  মনে: '💭',
  হৃদয়: '❤️',
  হৃদয়ে: '❤️',
  চোখ: '👀',
  চোখে: '👀',
  রাত: '🌙',
  রাতে: '🌙',
  চাঁদ: '🌙',
  স্বপ্ন: '☁️',
  আকাশ: '☁️',
  তারা: '✦',
  ফুল: '🌹',
  ফুলে: '🌹',
  বৃষ্টি: '🌧️',
  আগুন: '🔥',
  গান: '♪',
  সময়: '⏳',
  কথা: '💭',
  dil: '❤️',
  pyaar: '♥',
  ishq: '♥',
  mohabbat: '♥',
  raat: '🌙',
  chaand: '🌙',
  khwab: '☁️',
  sapna: '☁️',
  baarish: '🌧️',
  naina: '👀',
  aankhein: '👀',
  aag: '🔥',
  geet: '♪',
};

export function getWordAccentGlyph(rawWord: string): string | null {
  const clean = rawWord
    .toLowerCase()
    .replace(/^[\s.,!?;:"'“”‘’()[\]—–-]+|[\s.,!?;:"'“”‘’()[\]—–-]+$/g, '');
  if (!clean) return null;
  return WORD_GLYPH_MAP[clean] ?? WORD_GLYPH_MAP[clean.replace(/'$/g, '')] ?? null;
}

function estimateSyllables(word: string): number {
  const latin = word.toLowerCase().replace(/[^a-z\u00c0-\u024f]/gi, '');
  if (latin.length > 0) {
    const groups = latin.match(/[aeiouy\u00e0-\u00ff]+/gi);
    return Math.max(1, Math.min(6, groups ? groups.length : 1));
  }
  const indic = word.match(/[\u0980-\u09FF][\u0981-\u09CD]?|[\u0900-\u097F][\u0901-\u094D]?/g);
  if (indic && indic.length > 0) {
    return Math.max(1, Math.min(6, Math.ceil(indic.length * 0.75)));
  }
  return Math.max(1, Math.ceil(word.trim().length / 2.6));
}

function tokenWeight(word: string): number {
  const syl = estimateSyllables(word);
  const len = Math.max(1, word.replace(/[\s.,!?;:"'()[\]—–-]+/g, '').length);
  const pause = /[,;:]$/.test(word) ? 0.55 : /[.!?…—।]$/.test(word) ? 0.9 : 0;
  return syl * 0.85 + Math.min(3.5, len * 0.22) + pause;
}

export function prepareExpoLyricLines(
  lines: LyricLine[],
  synced: boolean
): ExpoPreparedLyricLine[] {
  if (!lines || lines.length === 0) return [];
  const cleanLines = lines
    .map((l) => ({ ...l, text: String(l.text || '').trim() }))
    .filter((l) => l.text.length > 0);
  if (cleanLines.length === 0) return [];

  if (!synced) {
    return cleanLines.map((l, idx) => ({
      timeSec: l.timeSec,
      endSec: cleanLines[idx + 1]?.timeSec ?? l.timeSec + 3.5,
      text: l.text,
      words: l.text.split(/\s+/).filter(Boolean).map((tok, wi, arr) => ({
        text: tok,
        startSec: l.timeSec + (wi / Math.max(1, arr.length)) * 3.0,
        endSec: l.timeSec + ((wi + 1) / Math.max(1, arr.length)) * 3.0,
      })),
    }));
  }

  const sorted = [...cleanLines].sort((a, b) => a.timeSec - b.timeSec);
  return sorted.map((line, idx) => {
    const nextStart = sorted[idx + 1]?.timeSec ?? line.timeSec + 4.2;
    if (line.words && line.words.length > 0) {
      let lastEnd = line.timeSec;
      const cleanWords = line.words.map((w) => {
        const s = Math.max(lastEnd, w.startSec);
        const e = Math.max(s + 0.06, w.endSec);
        lastEnd = e;
        return { text: w.text, startSec: s, endSec: e };
      });
      return {
        timeSec: line.timeSec,
        endSec: Math.max(lastEnd, Math.min(nextStart, lastEnd + 0.4)),
        text: line.text,
        words: cleanWords,
      };
    }

    const tokens = line.text.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return { timeSec: line.timeSec, endSec: nextStart, text: line.text, words: [] };
    }

    const hardLimit = Math.max(line.timeSec + 0.42, nextStart - 0.11);
    const naturalCap = Math.max(1.5, tokens.length * 0.68 + 0.75);
    const span = Math.max(0.42, Math.min(hardLimit - line.timeSec, naturalCap));
    const weights = tokens.map(tokenWeight);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || tokens.length;

    let cursor = line.timeSec;
    const words: ExpoLyricWord[] = tokens.map((tok, wi) => {
      const share = (weights[wi]! / totalWeight) * span;
      const startSec = cursor;
      const endSec =
        wi === tokens.length - 1
          ? Math.max(startSec + 0.08, line.timeSec + span)
          : Math.max(startSec + 0.07, cursor + share);
      cursor += share;
      return { text: tok, startSec, endSec };
    });

    return {
      timeSec: line.timeSec,
      endSec: words[words.length - 1]?.endSec ?? line.timeSec + span,
      text: line.text,
      words,
    };
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function staggerOffset(lineIdx: number, wordIdx: number): number {
  const x = Math.sin((lineIdx + 1) * 19.31 + (wordIdx + 1) * 47.17) * 43758.5453;
  return ((x - Math.floor(x)) * 2 - 1) * 16;
}

export function computeExpoKineticFrame(
  lines: ExpoPreparedLyricLine[],
  nowSec: number,
  options: {
    synced: boolean;
    showEmojis: boolean;
    timingKind?: 'syllable' | 'line' | 'plain';
    durationSec?: number;
  }
): ExpoKineticFrame {
  if (!lines || lines.length === 0) {
    return {
      hasLyrics: false,
      isInstrumentalGap: false,
      gapProgress: 0,
      activeLineIndex: -1,
      activeLine: null,
      prevLineText: null,
      activeWordIndex: -1,
      wordProgress: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      upcomingLineText: null,
      upcomingLines: [],
    };
  }

  if (!options.synced) {
    const dur = Math.max(30, options.durationSec || lines.length * 3.5);
    const estIdx = clamp(Math.floor((nowSec / dur) * lines.length), 0, lines.length - 1);
    const active = lines[estIdx]!;
    const prevLineText = estIdx > 0 ? lines[estIdx - 1]?.text || null : null;
    const tokens = active.text.split(/\s+/).filter(Boolean);
    const lineDur = dur / Math.max(1, lines.length);
    const fracInLine = clamp((nowSec - estIdx * lineDur) / Math.max(0.2, lineDur), 0, 0.999);
    const activeWordIdx = clamp(Math.floor(fracInLine * tokens.length), 0, Math.max(0, tokens.length - 1));
    const prevStart = Math.max(0, activeWordIdx - 3);
    return {
      hasLyrics: true,
      isInstrumentalGap: false,
      gapProgress: 0,
      activeLineIndex: estIdx,
      activeLine: active,
      prevLineText,
      activeWordIndex: activeWordIdx,
      wordProgress: 1,
      prevWords: tokens.slice(prevStart, activeWordIdx).map((t, i) => ({
        index: prevStart + i,
        text: t,
        glyph: null,
        opacity: 0.72,
        scale: 0.88,
        offsetX: 0,
      })),
      heroWord: tokens[activeWordIdx]
        ? {
            index: activeWordIdx,
            text: tokens[activeWordIdx]!,
            glyph: options.showEmojis ? getWordAccentGlyph(tokens[activeWordIdx]!) : null,
            opacity: 1,
            scale: 1,
            offsetX: 0,
          }
        : null,
      nextWords: tokens.slice(activeWordIdx + 1, activeWordIdx + 3).map((t, i) => ({
        index: activeWordIdx + 1 + i,
        text: t,
        glyph: null,
        opacity: 0.5,
        scale: 0.85,
        offsetX: 0,
      })),
      upcomingLineText: lines[estIdx + 1]?.text || null,
      upcomingLines: lines.slice(estIdx + 1, estIdx + 3).map((l) => l.text).filter(Boolean),
    };
  }

  // Tighter vocal-attack lead when real syllable/word stamps are present
  const leadSec = nowSec + (options.timingKind === 'syllable' ? 0.045 : 0.065);
  if (leadSec < lines[0]!.timeSec && lines[0]!.timeSec > 1.8) {
    return {
      hasLyrics: true,
      isInstrumentalGap: true,
      gapProgress: clamp(nowSec / Math.max(0.1, lines[0]!.timeSec), 0, 1),
      activeLineIndex: -1,
      activeLine: null,
      prevLineText: null,
      activeWordIndex: -1,
      wordProgress: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      upcomingLineText: lines[0]!.text,
      upcomingLines: lines.slice(0, 2).map((l) => l.text).filter(Boolean),
    };
  }

  let activeIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.timeSec <= leadSec) activeIdx = i;
    else break;
  }

  const prevLineText = activeIdx > 0 ? lines[activeIdx - 1]?.text || null : null;
  const activeLine = lines[activeIdx] ?? null;
  const nextLine = lines[activeIdx + 1] ?? null;
  const upcomingLines = lines
    .slice(activeIdx + 1, activeIdx + 3)
    .map((l) => l.text)
    .filter(Boolean);

  const lastEnd =
    activeLine?.words.length
      ? activeLine.words[activeLine.words.length - 1]!.endSec
      : activeLine?.endSec ?? 0;

  if (
    activeLine &&
    nextLine &&
    nowSec > lastEnd + 1.25 &&
    nextLine.timeSec - lastEnd > 3.0 &&
    nowSec < nextLine.timeSec - 0.45
  ) {
    const gapStart = lastEnd + 0.85;
    return {
      hasLyrics: true,
      isInstrumentalGap: true,
      gapProgress: clamp((nowSec - gapStart) / Math.max(0.1, nextLine.timeSec - gapStart), 0, 1),
      activeLineIndex: activeIdx,
      activeLine,
      prevLineText,
      activeWordIndex: -1,
      wordProgress: 0,
      prevWords: [],
      heroWord: null,
      nextWords: [],
      upcomingLineText: nextLine.text,
      upcomingLines,
    };
  }

  const words = activeLine?.words || [];
  let activeWordIndex = 0;
  for (let i = 0; i < words.length; i++) {
    if (nowSec + 0.055 >= words[i]!.startSec) activeWordIndex = i;
    else break;
  }

  const activeWord = words[activeWordIndex] ?? null;
  const span = activeWord ? Math.max(0.09, activeWord.endSec - activeWord.startSec) : 0.4;
  const wordProgress = activeWord ? clamp((nowSec - activeWord.startSec) / span, 0, 1) : 1;

  const used = new Set<string>();
  const pickGlyph = (txt: string): string | null => {
    if (!options.showEmojis) return null;
    const g = getWordAccentGlyph(txt);
    if (!g || used.has(g)) return null;
    used.add(g);
    return g;
  };

  const heroWord: ExpoClusterWord | null = activeWord
    ? {
        index: activeWordIndex,
        text: activeWord.text,
        glyph: pickGlyph(activeWord.text),
        opacity: 1,
        scale: 1 + Math.sin(wordProgress * Math.PI) * 0.04,
        offsetX: 0,
      }
    : null;

  const prevStart = Math.max(0, activeWordIndex - 3);
  const prevWords: ExpoClusterWord[] = words.slice(prevStart, activeWordIndex).map((w, li) => {
    const abs = prevStart + li;
    const stepsBack = activeWordIndex - abs;
    return {
      index: abs,
      text: w.text,
      glyph: stepsBack <= 2 ? pickGlyph(w.text) : null,
      opacity: stepsBack === 1 ? 0.68 : stepsBack === 2 ? 0.42 : 0.24,
      scale: stepsBack === 1 ? 0.94 : stepsBack === 2 ? 0.82 : 0.72,
      offsetX: staggerOffset(activeIdx, abs),
    };
  });

  const nextEnd = Math.min(words.length, activeWordIndex + 3);
  const nextWords: ExpoClusterWord[] = words.slice(activeWordIndex + 1, nextEnd).map((w, li) => {
    const abs = activeWordIndex + 1 + li;
    const stepsAhead = abs - activeWordIndex;
    return {
      index: abs,
      text: w.text,
      glyph: null,
      opacity: stepsAhead === 1 ? 0.48 : 0.26,
      scale: stepsAhead === 1 ? 0.9 : 0.8,
      offsetX: 0,
    };
  });

  return {
    hasLyrics: true,
    isInstrumentalGap: false,
    gapProgress: 0,
    activeLineIndex: activeIdx,
    activeLine,
    prevLineText,
    activeWordIndex,
    wordProgress,
    prevWords,
    heroWord,
    nextWords,
    upcomingLineText: nextLine?.text || null,
    upcomingLines,
  };
}
