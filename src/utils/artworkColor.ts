'use client';

import { useEffect, useState } from 'react';

const tintCache = new Map<string, { color: string; mode: 'dark' | 'light' }>();

export function useArtworkTint(url: string | null | undefined): {
  tintColor: string | null;
  tintMode: 'dark' | 'light';
} {
  const [state, setState] = useState<{ color: string | null; mode: 'dark' | 'light' }>({
    color: null,
    mode: 'dark',
  });

  useEffect(() => {
    if (!url || typeof window === 'undefined') {
      setState({ color: null, mode: 'dark' });
      return;
    }

    const cached = tintCache.get(url);
    if (cached) {
      setState({ color: cached.color, mode: cached.mode });
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';
    img.src = url;

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 8;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 8, 8);
        const { data } = ctx.getImageData(0, 0, 8, 8);
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i] || 0;
          g += data[i + 1] || 0;
          b += data[i + 2] || 0;
        }
        const count = data.length / 4;
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);

        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        // Clamp extreme bright sleeves so headers retain clean Apple Music contrast
        const clampScale = lum > 0.48 ? 0.42 / lum : 1;
        const sr = Math.round(r * clampScale);
        const sg = Math.round(g * clampScale);
        const sb = Math.round(b * clampScale);
        const color = `rgb(${sr}, ${sg}, ${sb})`;
        const mode: 'dark' | 'light' = (0.2126 * sr + 0.7152 * sg + 0.0722 * sb) / 255 > 0.55 ? 'light' : 'dark';
        tintCache.set(url, { color, mode });
        setState({ color, mode });
      } catch {
        // Cross-origin image blocked from pixel read; keep fallback neutral tint
      }
    };

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { tintColor: state.color, tintMode: state.mode };
}
