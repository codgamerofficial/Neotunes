'use client';

import React from 'react';
import Link from 'next/link';
import { Play, Pause } from 'lucide-react';
import { Track, getArtistName } from '@/types';
import { Artwork } from '@/components/ui/Artwork';
import { usePlaybackStore } from '@/store/playback-store';

interface NeoTrackShelfProps {
  title?: string;
  subtitle?: string;
  tracks: Track[];
  seeAllHref?: string;
  showArtwork?: boolean;
  showDuration?: boolean;
  showLike?: boolean;
  className?: string;
}

export function NeoTrackShelf({
  title,
  subtitle,
  tracks,
  seeAllHref,
  showArtwork = true,
  showDuration = true,
  className = '',
}: NeoTrackShelfProps) {
  const { currentTrack, isPlaying, playTrack, setPlaying } = usePlaybackStore();

  const isCurrent = (t: Track) => currentTrack?.id === t.id;
  const isPlayingNow = (t: Track) => isCurrent(t) && isPlaying;

  const handleRowClick = (track: Track) => {
    if (isCurrent(track)) {
      setPlaying(!isPlaying);
    } else {
      playTrack(track, tracks);
    }
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds || isNaN(seconds) || seconds <= 0) return '3:20';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <section className={`space-y-4 ${className}`}>
      {title && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--systemPrimary)]">
              {title}
            </h2>
            {subtitle && (
              <span className="text-xs text-[var(--systemSecondary)] font-medium">
                • {subtitle}
              </span>
            )}
          </div>
          {seeAllHref && (
            <Link
              href={seeAllHref}
              className="text-xs font-bold text-[var(--keyColor)] hover:underline flex items-center gap-1 transition-colors"
            >
              See All <span aria-hidden>›</span>
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3.5 sm:gap-4 stagger-children">
        {tracks.map((track) => {
          const playing = isPlayingNow(track);
          const artistName = getArtistName(track.artists || track.artist);

          return (
            <div
              key={track.id}
              onClick={() => handleRowClick(track)}
              className="group cursor-pointer select-none min-w-0"
            >
              <div className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--surface-glass)] border border-[var(--border-subtle)] hover-lift artwork-press transition-all duration-200 shadow-sm">
                {showArtwork && (
                  <Artwork
                    track={track}
                    variant="card"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    alt={track.title}
                  />
                )}
                <div className="artwork-play-overlay absolute inset-0 rounded-2xl">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRowClick(track);
                    }}
                    aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}
                    className="artwork-play-btn w-10 h-10 text-[var(--keyColorText)] flex items-center justify-center"
                  >
                    {playing ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </button>
                </div>
                {playing && (
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                    <span className="h-3 w-3 rounded-full bg-[var(--keyColor)] shadow-lg animate-pulse" />
                  </div>
                )}
              </div>
              <div className="mt-2 space-y-0.5">
                <h3 className="text-[13px] font-semibold truncate text-[var(--systemPrimary)] group-hover:text-[var(--keyColor)] transition-colors">
                  {track.title}
                </h3>
                <p className="text-xs text-[var(--systemSecondary)] truncate leading-tight">
                  {artistName}
                </p>
                {showDuration && (
                  <span className="text-[10px] font-mono text-[var(--systemTertiary)]">
                    {formatDuration(track.duration)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default NeoTrackShelf;