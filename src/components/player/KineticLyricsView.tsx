'use client';

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import SynchronizedLyricsView, { type LyricLine } from './SynchronizedLyricsView';
import { ensureLineWords, computeKineticFrame } from '@/services/neocore/kineticLyricsEngine';
import type { RichLyricLine } from '@/services/neocore/lyricsParser';
import { useSettingsStore } from '@/store/settings-store';

export type { LyricLine };
export type LyricMode = 'classic' | 'kinetic';

interface KineticLyricsViewProps {
  lyrics: LyricLine[];
  currentTimeMs: number;
  mode?: LyricMode;
  onModeChange?: (mode: LyricMode) => void;
  onSeek?: (timeSeconds: number) => void;
}

export default function KineticLyricsView({
  lyrics,
  currentTimeMs,
  mode = 'kinetic',
  onModeChange,
  onSeek,
}: KineticLyricsViewProps) {
  const showEmojis = useSettingsStore((s) => s.lyricsShowEmojis);

  const preparedLines: RichLyricLine[] = useMemo(() => {
    if (!lyrics || lyrics.length === 0) return [];
    const base: RichLyricLine[] = lyrics.map((l, idx) => ({
      timeMs: l.timeMs,
      endMs: lyrics[idx + 1]?.timeMs ?? l.timeMs + 3800,
      text: l.text,
      words: [],
      alignment: 'start',
    }));
    return ensureLineWords(base, 'line');
  }, [lyrics]);

  const frame = useMemo(
    () =>
      computeKineticFrame(preparedLines, currentTimeMs, {
        showEmojis,
        timingKind: 'line',
      }),
    [preparedLines, currentTimeMs, showEmojis]
  );

  if (mode === 'classic') {
    return (
      <div className="relative h-full w-full">
        {onModeChange && (
          <button
            type="button"
            onClick={() => onModeChange('kinetic')}
            className="absolute top-3 right-3 z-30 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white cursor-pointer"
          >
            Kinetic Mode
          </button>
        )}
        <SynchronizedLyricsView lyrics={lyrics} currentTimeMs={currentTimeMs} onSeek={onSeek} />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-6 rounded-3xl bg-white/[0.04] border border-white/10 backdrop-blur-2xl overflow-hidden select-none text-center">
      {onModeChange && (
        <button
          type="button"
          onClick={() => onModeChange('classic')}
          className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white/80 cursor-pointer"
        >
          List Mode
        </button>
      )}

      {!frame.hasLyrics ? (
        <p className="text-sm text-white/55 font-medium">Listening to the stream…</p>
      ) : frame.isInstrumentalGap ? (
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2].map((d) => (
              <span
                key={d}
                className="w-2.5 h-2.5 rounded-full bg-white animate-pulse"
                style={{ animationDelay: `${d * 180}ms` }}
              />
            ))}
          </div>
          {frame.upcomingLineText && (
            <p className="text-xs text-white/50 italic max-w-sm">Next: {frame.upcomingLineText}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center space-y-2 max-w-xl">
          <div className="flex flex-wrap items-end justify-center gap-x-2.5 gap-y-1 min-h-[32px]">
            {frame.prevWords.map((pw) => (
              <span
                key={`kprev-${frame.activeLineIndex}-${pw.index}`}
                style={{ opacity: pw.opacity, filter: pw.blurPx ? `blur(${pw.blurPx}px)` : undefined }}
                className="text-base sm:text-xl font-bold text-white/85"
              >
                {pw.text}
                {pw.glyph ? ` ${pw.glyph}` : ''}
              </span>
            ))}
          </div>

          <AnimatePresence mode="popLayout">
            {frame.heroWord && (
              <motion.div
                key={`khero-${frame.activeLineIndex}-${frame.activeWordIndex}`}
                initial={{ opacity: 0.3, scale: 0.85, y: 12, filter: 'blur(7px)' }}
                animate={{ opacity: 1, scale: frame.heroWord.scale, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 1.06, y: -12, filter: 'blur(5px)' }}
                transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                className="inline-flex items-center gap-2 text-4xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_6px_24px_rgba(255,255,255,0.4)]"
              >
                <span>{frame.heroWord.text}</span>
                {frame.heroWord.glyph && <span className="text-[0.75em]">{frame.heroWord.glyph}</span>}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-wrap items-start justify-center gap-x-2 min-h-[24px]">
            {frame.nextWords.map((nw) => (
              <span
                key={`knext-${frame.activeLineIndex}-${nw.index}`}
                style={{ opacity: nw.opacity }}
                className="text-sm sm:text-base font-semibold text-white/60"
              >
                {nw.text}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
