import { NextResponse } from 'next/server';

const DELIM = '\n\uE000\n';

/**
 * Batched on-demand Lyrics Translation & Romanization endpoint (NeoTunes LyricsTranslation.kt parity).
 * Preserves exact line mapping using private-use Unicode boundaries so timestamps and
 * word-sweep timing projection stay 100% synchronized.
 */
export async function POST(request: Request) {
  try {
    const { lines, targetLang = 'en', mode = 'translate' } = await request.json();
    if (!Array.isArray(lines) || lines.length === 0) {
      return NextResponse.json({ error: 'lines array required' }, { status: 400 });
    }

    const joined = lines.map((l: string) => String(l || '').trim() || '♪').join(DELIM);

    if (mode === 'romanize') {
      // Translate endpoint with dt=rm returns transliteration/romanization segments cleanly
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=rm&dt=t&q=${encodeURIComponent(joined)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`Translation HTTP ${res.status}`);
      const data = await res.json();
      const romanFull = Array.isArray(data?.[0])
        ? data[0].map((seg: any) => seg?.[3] || seg?.[2] || seg?.[0] || '').join('')
        : joined;
      const mapped = romanFull.split(/\n?\uE000\n?/);
      return NextResponse.json({
        translatedLines: lines.map((orig: string, idx: number) => mapped[idx]?.trim() || orig),
        detectedLang: data?.[2] || 'auto',
        mode,
      });
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Translation HTTP ${res.status}`);
    const data = await res.json();

    const translatedFull = Array.isArray(data?.[0])
      ? data[0].map((seg: any) => seg?.[0] || '').join('')
      : '';

    const parts = translatedFull.split(/\n?\uE000\n?/);
    if (parts.length < lines.length * 0.6) {
      // Fallback per-line batching if delimiters got stripped on rare script pairs
      const cleanTranslated = await Promise.all(
        lines.slice(0, 60).map(async (line: string) => {
          if (!line.trim() || line === '•••') return line;
          try {
            const r = await fetch(
              `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(line)}`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (!r.ok) return line;
            const j = await r.json();
            return Array.isArray(j?.[0]) ? j[0].map((s: any) => s?.[0] || '').join('') : line;
          } catch {
            return line;
          }
        })
      );
      return NextResponse.json({
        translatedLines: cleanTranslated,
        detectedLang: data?.[2] || 'auto',
        mode,
      });
    }

    return NextResponse.json({
      translatedLines: lines.map((orig: string, idx: number) => parts[idx]?.trim() || orig),
      detectedLang: data?.[2] || 'auto',
      mode,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Translation failed' }, { status: 502 });
  }
}
