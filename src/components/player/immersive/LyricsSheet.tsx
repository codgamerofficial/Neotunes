'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles } from 'lucide-react';
import { Track, getArtistName } from '@/types';
import OverlayLayer from '@/components/navigation/OverlayLayer';
import SyllaSyncLyrics from '@/components/player/SyllaSyncLyrics';

interface LyricLine {
  time: number;
  text: string;
}

interface LyricsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  track: Track | null;
  lyrics: LyricLine[] | null;
  lyricsLoading: boolean;
  currentTime: number;
  onSeek?: (time: number) => void;
  inline?: boolean;
}

export default function LyricsSheet({
  isOpen,
  onClose,
  track,
  inline = false,
}: LyricsSheetProps) {
  const artistName = track ? getArtistName(track.artists || track.artist) : '';

  if (!isOpen && !inline) return null;

  const sheetBody = (
    <div
      className={`w-full h-full bg-black/50/98 backdrop-blur-2xl text-white flex flex-col overflow-hidden font-sans ${
        inline
          ? 'rounded-3xl border border-white/10 shadow-2xl'
          : 'border-t sm:border-l border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.85)]'
      }`}
    >
      {/* Mobile Top Drag Indicator */}
      {!inline && (
        <div className="w-full pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-12 h-1.5 rounded-full bg-white/25" />
        </div>
      )}

      {/* Header */}
      <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between shrink-0 bg-white/[0.02]">
        <div className="min-w-0 pr-3">
          <div className="flex items-center gap-1.5 text-[var(--keyColor)]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-wider">Synchronized Lyrics</span>
          </div>
          <h3 className="text-sm font-extrabold text-white truncate">{track?.title || 'Track Lyrics'}</h3>
          <p className="text-[11px] text-white/50 truncate">{artistName}</p>
        </div>

        {!inline && (
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
            aria-label="Close lyrics"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Unified SyllaSync & Kinetic Lyrics View */}
      <div className="flex-1 min-h-0 overflow-hidden p-3 sm:p-4">
        <SyllaSyncLyrics track={track} compact />
      </div>
    </div>
  );

  if (inline) return sheetBody;

  return (
    <OverlayLayer>
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[9999] flex flex-col justify-end sm:flex-row sm:justify-end select-none font-sans">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="absolute inset-0 bg-black/75 backdrop-blur-sm cursor-pointer"
            />

            {/* Sheet Panel */}
            <motion.div
              initial={{ y: '100%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-full sm:max-w-md h-[82vh] sm:h-full rounded-t-[28px] sm:rounded-t-none overflow-hidden"
            >
              {sheetBody}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </OverlayLayer>
  );
}
