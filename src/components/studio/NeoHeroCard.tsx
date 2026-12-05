'use client';

import React, { useState, useEffect } from 'react';
import { Play, Pause, Check, Plus, Sparkles } from 'lucide-react';
import { Track, getArtistName } from '@/types';
import { Artwork } from '@/components/ui/Artwork';
import { resolveArtwork } from '@/utils/artwork';
import { usePlaybackStore } from '@/store/playback-store';
import { likedSongsService } from '@/services/likedSongsService';
import { useToast } from '@/components/ui/NeoToast';

interface NeoHeroCardProps {
  track: Track | null;
  isSaved?: boolean;
  onSaveToggle?: () => void;
  className?: string;
}

export function NeoHeroCard({ track, isSaved = false, onSaveToggle, className = '' }: NeoHeroCardProps) {
  const { currentTrack, isPlaying, playTrack, setPlaying } = usePlaybackStore();
  const { showToast } = useToast();
  const [isSavedHero, setIsSavedHero] = useState(isSaved);

  const isCurrentTrack = currentTrack?.id === track?.id;

  const handlePlay = () => {
    if (!track) return;
    if (isCurrentTrack) {
      setPlaying(!isPlaying);
    } else {
      playTrack(track);
    }
  };

  const handleSave = async () => {
    if (!track) return;
    const next = await likedSongsService.toggleLike(track);
    setIsSavedHero(next);
    showToast(next ? `Added "${track.title}" to Liked Songs` : 'Removed from Liked Songs');
    onSaveToggle?.();
  };

  useEffect(() => {
    setIsSavedHero(isSaved);
  }, [isSaved]);

  if (!track) return null;

  const artistName = getArtistName(track.artists || track.artist);
  const albumName =
    typeof track.album === 'object' ? (track.album as { name?: string })?.name || 'Single' : track.album || 'Single';

  return (
    <section
      className={`relative w-full rounded-3xl overflow-hidden apple-glass-card shadow-2xl group transition-all duration-300 ${className}`}
    >
      <div
        className="absolute inset-0 -z-10 opacity-45 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, color-mix(in srgb, var(--keyColor) 22%, transparent) 0%, transparent 55%), radial-gradient(circle at 85% 85%, color-mix(in srgb, var(--keyColor) 12%, transparent) 0%, transparent 50%)',
        }}
      />

      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] items-stretch">
        <div className="relative h-56 sm:h-64 md:h-auto md:min-h-[260px] flex-shrink-0 overflow-hidden">
          <Artwork
            track={track}
            source={resolveArtwork(track) || undefined}
            variant="hero"
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            alt={track.title}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent pointer-events-none" />

          <div className="artwork-play-overlay absolute inset-0">
            <button
              onClick={handlePlay}
              className="artwork-play-btn w-14 h-14 text-[var(--keyColorText)] flex items-center justify-center"
              aria-label={isCurrentTrack && isPlaying ? 'Pause' : 'Play Now'}
            >
              {isCurrentTrack && isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="h-7 w-7 fill-current ml-0.5" />
              )}
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--keyColor)]" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--keyColor)]">
                Featured for you
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-[var(--systemPrimary)] leading-[1.12] line-clamp-2">
              {track.title}
            </h2>

            <p className="text-sm text-[var(--systemSecondary)] truncate">
              {artistName} • {albumName}
            </p>

            <div className="flex items-center gap-2 pt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--keyColor)] animate-pulse" />
              <span className="text-xs font-medium text-[var(--systemTertiary)]">
                Lossless Audio • Spatial DSP • Zero Ads
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handlePlay}
              className="flex-1 sm:flex-none min-w-[170px] inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs sm:text-sm font-bold tracking-wide hover:scale-[1.02] active:scale-95 transition-all duration-200 shadow-lg cursor-pointer"
            >
              {isCurrentTrack && isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>{isCurrentTrack && isPlaying ? 'Pause' : 'Play Now'}</span>
            </button>

            <button
              onClick={handleSave}
              aria-label={isSavedHero ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              className="w-12 h-12 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] flex items-center justify-center transition-all duration-200 artwork-press cursor-pointer"
            >
              {isSavedHero ? (
                <Check className="h-5 w-5 text-[var(--keyColor)]" />
              ) : (
                <Plus className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default NeoHeroCard;