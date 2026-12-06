import { NextResponse } from 'next/server';

const CHUNK_SIZE = 22;
const NON_LATIN_RE = /[^\u0000-\u024F\s\d!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~’‘“”—–♪•]/;

function stripMacronDiacritics(text: string): string {
  // Turn scholarly transliteration marks (kēsariyā -> kesariya) into crisp everyday English spelling
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim();
}

async function fetchGoogleChunk(
  chunkLines: string[],
  targetLang: string,
  mode: 'translate' | 'romanize'
): Promise<{ out: string[]; detectedLang: string }> {
  const joined = chunkLines.join('\n');
  const tl = mode === 'romanize' ? 'en' : targetLang;
  const dtParams = mode === 'romanize' ? 'dt=rm&dt=t' : 'dt=t';
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(tl)}&${dtParams}&q=${encodeURIComponent(joined)}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`Translation HTTP ${res.status}`);
  const data = await res.json();
  const detectedLang = data?.[2] || 'auto';
  const segs: any[] = Array.isArray(data?.[0]) ? data[0] : [];

  if (mode === 'romanize') {
    // Google returns source transliteration exclusively inside seg[3]
    const rmFull = segs
      .map((s) => (typeof s?.[3] === 'string' ? s[3] : ''))
      .filter(Boolean)
      .join('\n')
      .trim();

    if (rmFull) {
      const splitRm = rmFull.split('\n').map((l) => stripMacronDiacritics(l));
      if (splitRm.length === chunkLines.length) {
        return {
          out: chunkLines.map((orig, idx) =>
            NON_LATIN_RE.test(orig) ? splitRm[idx] || orig : orig
          ),
          detectedLang,
        };
      }
    }

    // Per-line fallback when Google strips/collapses newlines inside dt=rm
    const perLine = await Promise.all(
      chunkLines.map(async (orig) => {
        if (!NON_LATIN_RE.test(orig) || orig === '•••' || !orig.trim()) return orig;
        try {
          const r = await fetch(
            `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=rm&q=${encodeURIComponent(orig)}`,
            { signal: AbortSignal.timeout(5000) }
          );
          if (!r.ok) return orig;
          const j = await r.json();
          const rm = Array.isArray(j?.[0])
            ? stripMacronDiacritics(j[0].map((s: any) => s?.[3] || '').filter(Boolean).join(' '))
            : '';
          return rm || orig;
        } catch {
          return orig;
        }
      })
    );
    return { out: perLine, detectedLang };
  }

  const translatedFull = segs.map((s) => (typeof s?.[0] === 'string' ? s[0] : '')).join('');
  const parts = translatedFull.split('\n').map((l) => l.trim());

  if (parts.length === chunkLines.length) {
    return {
      out: chunkLines.map((orig, idx) => parts[idx] || orig),
      detectedLang,
    };
  }

  // Exact per-line fallback so timestamps NEVER drift out of alignment
  const cleanTranslated = await Promise.all(
    chunkLines.map(async (orig) => {
      if (!orig.trim() || orig === '•••') return orig;
      try {
        const r = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(orig)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!r.ok) return orig;
        const j = await r.json();
        const t = Array.isArray(j?.[0]) ? j[0].map((s: any) => s?.[0] || '').join('').trim() : '';
        return t || orig;
      } catch {
        return orig;
      }
    })
  );
  return { out: cleanTranslated, detectedLang };
}

/**
 * Batched on-demand Lyrics Translation & Romanization endpoint.
 * Preserves exact 1-to-1 line count so synced timestamps & word sweeps stay 100% locked.
 */
export async function POST(request: Request) {
  try {
    const { lines, targetLang = 'en', mode = 'translate' } = await request.json();
    if (!Array.isArray(lines) || lines.length === 0) {
      return NextResponse.json({ error: 'lines array required' }, { status: 400 });
    }

    const safeMode: 'translate' | 'romanize' = mode === 'romanize' ? 'romanize' : 'translate';
    const rawLines = lines.map((l: unknown) => String(l || '').replace(/\n+/g, ' ').trim());

    // Keep blank / instrumental markers untouched at their exact indices
    const activeIndices: number[] = [];
    const activeTexts: string[] = [];
    rawLines.forEach((txt, i) => {
      if (txt && txt !== '•••' && txt !== '♪') {
        activeIndices.push(i);
        activeTexts.push(txt);
      }
    });

    if (activeTexts.length === 0) {
      return NextResponse.json({ translatedLines: rawLines, detectedLang: 'en', mode: safeMode });
    }

    const out = [...rawLines];
    let detectedLang = 'auto';

    // Process in aligned batches to preserve newline 1:1 fidelity
    const chunkPromises: Promise<void>[] = [];
    for (let start = 0; start < activeTexts.length; start += CHUNK_SIZE) {
      const slice = activeTexts.slice(start, start + CHUNK_SIZE);
      chunkPromises.push(
        fetchGoogleChunk(slice, targetLang, safeMode).then((res) => {
          if (res.detectedLang !== 'auto') detectedLang = res.detectedLang;
          res.out.forEach((val, offset) => {
            const origIdx = activeIndices[start + offset]!;
            out[origIdx] = val;
          });
        })
      );
    }

    await Promise.all(chunkPromises);

    return NextResponse.json({
      translatedLines: out,
      detectedLang,
      mode: safeMode,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Translation failed' }, { status: 502 });
  }
}
