export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface RichLyricLine {
  timeMs: number;
  endMs: number | null;
  text: string;
  words: LyricWord[];
  backgroundText?: string;
  backgroundWords?: LyricWord[];
  alignment: 'start' | 'end';
  isGap?: boolean;
}

export type LyricsTimingKind = 'syllable' | 'line' | 'plain';

export function decodeHtmlEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (e, hex) => {
      const cp = Number.parseInt(hex, 16);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : e;
    })
    .replace(/&#(\d+);/g, (e, dec) => {
      const cp = Number(dec);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : e;
    })
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseClockValue(raw: string | undefined | null): number | null {
  const val = raw?.trim();
  if (!val) return null;
  if (val.endsWith('ms')) {
    const ms = Number(val.slice(0, -2));
    return Number.isFinite(ms) ? Math.trunc(ms) : null;
  }
  const clean = val.replace(/s$/, '');
  const parts = clean.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n)) || parts.length > 3) return null;
  const seconds = parts.reduce((acc, p) => acc * 60 + p, 0);
  return Math.trunc(seconds * 1000);
}

export function withInstrumentalGaps(lines: RichLyricLine[]): RichLyricLine[] {
  if (lines.length === 0) return lines;
  const out: RichLyricLine[] = [];
  if (lines[0]!.timeMs > 4500) {
    out.push({ timeMs: 0, endMs: lines[0]!.timeMs, text: '•••', words: [], alignment: 'start', isGap: true });
  }
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i]!;
    out.push(cur);
    const next = lines[i + 1];
    const finish = cur.endMs ?? cur.timeMs + 2500;
    if (next && next.timeMs - finish > 6500) {
      out.push({
        timeMs: finish + 300,
        endMs: next.timeMs,
        text: '•••',
        words: [],
        alignment: 'start',
        isGap: true,
      });
    }
  }
  return out;
}

/** Server-safe TTML parser (regex/tag-based so it runs seamlessly in Node & Browser). */
export function parseTtmlLyrics(ttml: string): RichLyricLine[] {
  const lines: RichLyricLine[] = [];

  // Detect secondary agent id (e.g., <ttm:agent type="other" xml:id="v2"/>)
  const secondaryAgents = new Set<string>();
  const agentRegex = /<(?:ttm:)?agent\b([^>]*)>/gi;
  let am: RegExpExecArray | null;
  while ((am = agentRegex.exec(ttml)) !== null) {
    const attrs = am[1] || '';
    const typeMatch = /type\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const idMatch = /(?:xml:)?id\s*=\s*["']([^"']+)["']/i.exec(attrs);
    if (idMatch?.[1] && typeMatch?.[1] && typeMatch[1].toLowerCase() !== 'person') {
      secondaryAgents.add(idMatch[1]);
    }
  }

  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = pRegex.exec(ttml)) !== null) {
    const pAttrs = pm[1] || '';
    const inner = pm[2] || '';
    const pBegin = parseClockValue(/begin\s*=\s*["']([^"']+)["']/i.exec(pAttrs)?.[1]);
    const pEnd = parseClockValue(/end\s*=\s*["']([^"']+)["']/i.exec(pAttrs)?.[1]);
    const agent = /(?:ttm:)?agent\s*=\s*["']([^"']+)["']/i.exec(pAttrs)?.[1] || '';
    const alignment: 'start' | 'end' = secondaryAgents.has(agent) ? 'end' : 'start';

    const words: LyricWord[] = [];
    const bgWords: LyricWord[] = [];

    // Extract spans including x-bg role
    const bgBlockMatch = /<span\b[^>]*role\s*=\s*["']x-bg["'][^>]*>([\s\S]*?)<\/span>/i.exec(inner);
    const mainHtml = bgBlockMatch ? inner.replace(bgBlockMatch[0], '') : inner;

    const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    const extractWords = (html: string, target: LyricWord[]) => {
      let sm: RegExpExecArray | null;
      spanRegex.lastIndex = 0;
      let curText = '';
      let curStart = 0;
      let curEnd = 0;
      let hasActive = false;

      const flush = () => {
        const t = decodeHtmlEntities(curText).trim();
        if (t && hasActive) {
          target.push({ text: t, startMs: curStart, endMs: Math.max(curEnd, curStart + 40) });
        }
        curText = '';
        hasActive = false;
      };

      while ((sm = spanRegex.exec(html)) !== null) {
        const sAttrs = sm[1] || '';
        const role = /role\s*=\s*["']([^"']+)["']/i.exec(sAttrs)?.[1];
        if (role === 'x-translation' || role === 'x-roman') continue;
        const begin = parseClockValue(/begin\s*=\s*["']([^"']+)["']/i.exec(sAttrs)?.[1]);
        const end = parseClockValue(/end\s*=\s*["']([^"']+)["']/i.exec(sAttrs)?.[1]);
        const rawText = sm[2]?.replace(/<[^>]+>/g, '') || '';
        if (begin === null || end === null) continue;
        if (!rawText.trim()) {
          flush();
          continue;
        }
        if (/^\s/.test(rawText)) flush();
        if (!hasActive) curStart = begin;
        curText += rawText.trim();
        curEnd = end;
        hasActive = true;
        if (/\s$/.test(rawText) || html.slice(spanRegex.lastIndex, spanRegex.lastIndex + 1) === ' ') {
          flush();
        }
      }
      flush();
    };

    extractWords(mainHtml, words);
    if (bgBlockMatch?.[1]) {
      extractWords(bgBlockMatch[1], bgWords);
    }

    const strippedText = decodeHtmlEntities(mainHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const lineText = words.length > 0 ? words.map((w) => w.text).join(' ') : strippedText;
    if (!lineText) continue;

    const timeMs = pBegin ?? words[0]?.startMs ?? 0;
    const endMs = pEnd ?? words[words.length - 1]?.endMs ?? null;
    lines.push({
      timeMs,
      endMs,
      text: lineText,
      words,
      backgroundText: bgWords.length > 0 ? bgWords.map((w) => w.text).join(' ') : undefined,
      backgroundWords: bgWords.length > 0 ? bgWords : undefined,
      alignment,
    });
  }

  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

/** Parses Enhanced LRC (`<mm:ss.xx>word`) and Standard LRC (`[mm:ss.xx]line`) including `[offset:ms]`. */
export function parseLrcLyrics(raw: string): RichLyricLine[] {
  const lines: RichLyricLine[] = [];
  const lineTag = /\[(\d+):(\d+)(?:[:.](\d+))?\]/g;
  const wordTag = /<(\d+):(\d+)(?:[:.](\d+))?>/g;
  let offsetMs = 0;

  const toMs = (min: string, sec: string, frac?: string) => {
    const m = parseInt(min, 10);
    const s = parseInt(sec, 10);
    const f = frac || '0';
    const ms = f.length === 3 ? parseInt(f, 10) : Math.round(parseFloat(`0.${f}`) * 1000);
    return (m * 60 + s) * 1000 + ms;
  };

  for (const rawLine of raw.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const offsetMatch = /^\[offset:\s*([+-]?\d+)\s*\]$/i.exec(trimmed);
    if (offsetMatch) {
      const parsedOffset = parseInt(offsetMatch[1]!, 10);
      if (Number.isFinite(parsedOffset)) offsetMs = parsedOffset;
      continue;
    }
    if (/^\[(ar|ti|al|by|length|re|ve):/i.test(trimmed)) continue;

    const lineTimestamps: number[] = [];
    let lm: RegExpExecArray | null;
    lineTag.lastIndex = 0;
    while ((lm = lineTag.exec(trimmed)) !== null) {
      lineTimestamps.push(Math.max(0, toMs(lm[1]!, lm[2]!, lm[3]) - offsetMs));
    }
    if (lineTimestamps.length === 0) continue;

    const body = trimmed.replace(lineTag, '').trim();
    if (!body) continue;

    // Check for Enhanced LRC word tags <mm:ss.xx>
    wordTag.lastIndex = 0;
    const wordMatches = [...body.matchAll(wordTag)];
    if (wordMatches.length > 0) {
      const words: LyricWord[] = [];
      for (let i = 0; i < wordMatches.length; i++) {
        const cur = wordMatches[i]!;
        const startMs = Math.max(0, toMs(cur[1]!, cur[2]!, cur[3]) - offsetMs);
        const nextMatch = wordMatches[i + 1];
        const segStart = (cur.index ?? 0) + cur[0].length;
        const segEnd = nextMatch ? nextMatch.index! : body.length;
        const segText = decodeHtmlEntities(body.slice(segStart, segEnd)).trim();
        if (!segText) continue;
        const endMs = nextMatch
          ? Math.max(0, toMs(nextMatch[1]!, nextMatch[2]!, nextMatch[3]) - offsetMs)
          : startMs + 420;
        words.push({ text: segText, startMs, endMs: Math.max(endMs, startMs + 60) });
      }
      if (words.length > 0) {
        const plain = words.map((w) => w.text).join(' ');
        const baseStart = words[0]!.startMs;
        for (const t of lineTimestamps) {
          const shift = t - baseStart;
          const shiftedWords = words.map((w) => ({
            text: w.text,
            startMs: Math.max(0, w.startMs + shift),
            endMs: Math.max(60, w.endMs + shift),
          }));
          lines.push({
            timeMs: t,
            endMs: shiftedWords[shiftedWords.length - 1]!.endMs,
            text: plain,
            words: shiftedWords,
            alignment: 'start',
          });
        }
        continue;
      }
    }

    const cleanText = decodeHtmlEntities(body.replace(/<\d+:\d+(?:[:.]\d+)?>/g, '').trim());
    if (!cleanText) continue;
    for (const t of lineTimestamps) {
      lines.push({
        timeMs: t,
        endMs: null,
        text: cleanText,
        words: [],
        alignment: 'start',
      });
    }
  }

  lines.sort((a, b) => a.timeMs - b.timeMs);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.endMs === null) {
      lines[i]!.endMs = lines[i + 1]?.timeMs ?? lines[i]!.timeMs + 4500;
    }
  }
  return lines;
}

export function parseLyricsPlusResponse(data: any): RichLyricLine[] {
  if (!Array.isArray(data?.lyrics)) return [];
  const lines: RichLyricLine[] = [];
  for (const item of data.lyrics) {
    const text = decodeHtmlEntities(String(item?.text || '').trim());
    if (!text) continue;
    const startMs = Number(item.time) || 0;
    const dur = Number(item.duration) || 3500;
    const words: LyricWord[] = Array.isArray(item.syllabus)
      ? item.syllabus
          .map((s: any) => ({
            text: decodeHtmlEntities(String(s?.text || '').trim()),
            startMs: Number(s?.time) || startMs,
            endMs: (Number(s?.time) || startMs) + Math.max(80, Number(s?.duration) || 260),
          }))
          .filter((w: LyricWord) => w.text.length > 0)
      : [];

    lines.push({
      timeMs: startMs,
      endMs: startMs + dur,
      text: words.length > 0 ? words.map((w) => w.text).join(' ') : text,
      words,
      alignment: 'start',
    });
  }
  return lines;
}

export function parsePlainLyrics(text: string, durationMs = 210_000): RichLyricLine[] {
  const rows = text
    .split('\n')
    .map((l) => decodeHtmlEntities(l.trim()))
    .filter(Boolean);
  if (rows.length === 0) return [];
  const step = Math.max(2200, Math.floor((durationMs || 210_000) / rows.length));
  return rows.map((row, idx) => ({
    timeMs: idx * step,
    endMs: (idx + 1) * step,
    text: row,
    words: [],
    alignment: 'start',
  }));
}

export function detectTimingKind(lines: RichLyricLine[]): LyricsTimingKind {
  if (lines.some((l) => l.words && l.words.length > 0)) return 'syllable';
  if (lines.some((l) => l.timeMs > 0)) return 'line';
  return 'plain';
}
