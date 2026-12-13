'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { Track, getArtistName } from '@/types';
import { BottomSheet } from '@/components/ui/BottomSheet';
import SyllaSyncLyrics from '@/components/player/SyllaSyncLyrics';

interface LyricLine {
  time: number;
  text: string;
}

interface MobileLyricsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  track: Track | null;
  lyrics: LyricLine[] | null;
  lyricsLoading: boolean;
  currentTime: number;
  onSeek?: (time: number) => void;
}

export default function MobileLyricsSheet({
  isOpen,
  onClose,
  track,
}: MobileLyricsSheetProps) {
  if (!track) return null;

  const artistName = getArtistName(track.artists || track.artist);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      maxHeight="max-h-[85vh]"
      title={
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[var(--keyColor)]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider">Synchronized Lyrics</span>
          </div>
          <h3 className="text-sm font-extrabold text-white truncate">{track.title}</h3>
          <p className="text-[11px] font-medium text-white/50 truncate">{artistName}</p>
        </div>
      }
    >
      <div className="h-[68vh] min-h-[380px] w-full overflow-hidden">
        <SyllaSyncLyrics track={track} compact />
      </div>
    </BottomSheet>
  );
}
