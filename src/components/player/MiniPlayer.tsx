'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import {
  Play,
  Pause,
  SkipForward,
  FastForward,
  SkipBack,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  MessageSquareQuote,
  Heart,
  ListMusic,
  Maximize2,
  Activity,
  Sliders,
  Moon,
  Keyboard,
  CloudRain,
  Sparkles,
} from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { useLayoutStore } from '@/store/layout-store';
import { getArtistName, type Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { Artwork } from '@/components/ui/Artwork';
import { likedSongsService } from '@/services/likedSongsService';
import EqualizerModal from './EqualizerModal';
import SleepTimerModal from './SleepTimerModal';
import AmbientMixerModal from './AmbientMixerModal';
import LyricCardModal from './LyricCardModal';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function MiniPlayer() {
  const pathname = usePathname();
  const {
    currentTrack,
    history,
    isPlaying,
    isLoadingStream,
    progress,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    playbackRate,
    sleepTimerMinutes,
    nerdStats,
    playTrack,
    setPlaying,
    nextTrack,
    prevTrack,
    setVolume,
    toggleMute,
    seekTo,
    setShuffle,
    setRepeatMode,
    setPlaybackRate,
  } = usePlaybackStore();

  const {
    isSidebarOpen,
    neoSidePanel,
    toggleNeoSidePanel,
    setFullScreenPlayerOpen,
  } = useLayoutStore();

  const [isLiked, setIsLiked] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [showEqModal, setShowEqModal] = useState(false);
  const [showSleepModal, setShowSleepModal] = useState(false);
  const [showAmbientModal, setShowAmbientModal] = useState(false);
  const [ambientActive, setAmbientActive] = useState(false);
  const [showLyricCard, setShowLyricCard] = useState(false);

  const activeTrack: Track | null = currentTrack || (history.length > 0 ? history[0] : null);

  useEffect(() => {
    if (!activeTrack?.id) return;
    setIsLiked(likedSongsService.isLiked(activeTrack.id));

    const handleLikedChange = (e: Event) => {
      const ce = e as CustomEvent<{ trackId: string; isLiked: boolean }>;
      if (ce.detail?.trackId === activeTrack.id) {
        setIsLiked(ce.detail.isLiked);
      }
    };
    window.addEventListener('neotunes_liked_change', handleLikedChange);
    return () => window.removeEventListener('neotunes_liked_change', handleLikedChange);
  }, [activeTrack?.id]);

  if (pathname === '/player' || pathname === '/lyrics/stage') return null;

  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;
  const artistName = activeTrack ? getArtistName(activeTrack.artists || activeTrack.artist) : '';
  const albumName = activeTrack
    ? typeof activeTrack.album === 'object'
      ? (activeTrack.album as any)?.name || 'Single'
      : activeTrack.album || 'Single'
    : '';

  const handlePlayToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeTrack) return;
    if (!currentTrack) playTrack(activeTrack);
    else setPlaying(!isPlaying);
  };

  const handleCycleRepeat = (e: React.MouseEvent) => {
    e.stopPropagation();
    const order: Array<'off' | 'all' | 'one'> = ['off', 'all', 'one'];
    const idx = order.indexOf(repeatMode);
    setRepeatMode(order[(idx + 1) % order.length]!);
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(frac * duration);
  };

  const handleLikeClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeTrack) return;
    const next = await likedSongsService.toggleLike(activeTrack);
    setIsLiked(next);
  };

  return (
    <>
      {/* Desktop NeoTunes Obsidian Prism Floating Dock Player */}
      <div
        className={`hidden md:flex pointer-events-none fixed bottom-4 right-0 z-40 justify-center px-6 transition-[left,padding-inline-end] duration-300 ease-[cubic-bezier(0.215,0.61,0.355,1)] ${isSidebarOpen ? 'left-[256px]' : 'left-[84px]'
          } ${neoSidePanel ? 'pr-[340px]' : ''}`}
      >
        <div
          className="neo-prism-surface pointer-events-auto relative grid h-[64px] w-[min(780px,100%)] grid-cols-[168px_minmax(200px,1fr)_auto] items-center rounded-[24px] px-4 text-[var(--systemPrimary)]"
          role="region"
          aria-label="Floating Audio Player"
        >
          {/* Left: Transport Controls */}
          <div className="flex items-center justify-between pr-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShuffle(!shuffle);
              }}
              aria-label="Shuffle"
              aria-pressed={shuffle}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${shuffle ? 'text-[var(--keyColor)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  prevTrack();
                }}
                disabled={!activeTrack}
                aria-label="Previous"
                className="p-1.5 rounded-md text-[var(--systemPrimary)] disabled:opacity-40 hover:opacity-80 cursor-pointer"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                onClick={handlePlayToggle}
                disabled={!activeTrack}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="p-1.5 rounded-full text-[var(--systemPrimary)] disabled:opacity-40 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              >
                {isLoadingStream ? (
                  <span className="block h-5 w-5 rounded-full border-2 border-[var(--keyColor)] border-t-transparent animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="h-5 w-5 fill-current" />
                )}
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  nextTrack();
                }}
                disabled={!activeTrack}
                aria-label="Next"
                className="p-1.5 rounded-md text-[var(--systemPrimary)] disabled:opacity-40 hover:opacity-80 cursor-pointer"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>

            <button
              onClick={handleCycleRepeat}
              aria-label="Repeat"
              aria-pressed={repeatMode !== 'off'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${repeatMode !== 'off' ? 'text-[var(--keyColor)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              {repeatMode === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            </button>
          </div>

          {/* Center: Apple Music LCD */}
          <div className="h-full min-w-0 px-3 flex flex-col justify-center">
            {activeTrack ? (
              <div className="group/lcd flex flex-col justify-center h-full">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => setFullScreenPlayerOpen(true)}
                    className="relative w-9 h-9 rounded-[6px] overflow-hidden shrink-0 ring-1 ring-white/15 cursor-pointer group/art"
                    title="Open Full-Screen Player"
                  >
                    <Artwork
                      source={resolveArtwork(activeTrack)}
                      size="small"
                      className="w-full h-full object-cover"
                      alt={activeTrack.title}
                    />
                    <span className="absolute inset-0 bg-black/50 opacity-0 group-hover/art:opacity-100 flex items-center justify-center transition-opacity">
                      <Maximize2 className="h-3.5 w-3.5 text-white" />
                    </span>
                  </button>

                  <div
                    onClick={() => setFullScreenPlayerOpen(true)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-semibold leading-4 truncate">{activeTrack.title}</span>
                      {nerdStats.isLossless && (
                        <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-white/15 text-[var(--systemPrimary)] shrink-0">
                          LOSSLESS
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-[var(--systemSecondary)] leading-4 truncate">
                      {artistName}{albumName ? ` — ${albumName}` : ''}
                    </div>
                  </div>

                  <span className="hidden lg:inline text-[10px] font-mono text-[var(--systemTertiary)] tabular-nums shrink-0 opacity-80 group-hover/lcd:opacity-100 transition-opacity">
                    {formatTime(progress)} / {formatTime(duration)}
                  </span>
                </div>

                {/* Integrated bottom LCD scrub bar */}
                <div
                  onClick={handleSeekClick}
                  className="mt-1 h-[3px] hover:h-[5px] w-full bg-white/15 rounded-full overflow-hidden cursor-pointer transition-all"
                >
                  <div
                    className="h-full bg-[var(--keyColor)] transition-[width] duration-150"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="text-center text-xs font-medium text-[var(--systemTertiary)]">
                NeoTunes Studio Ready
              </div>
            )}
          </div>

          {/* Right: Actions + Volume Capsule */}
          <div
            className="flex items-center justify-end gap-1 pl-1"
            onPointerLeave={() => setVolumeOpen(false)}
          >
            <button
              onClick={handleLikeClick}
              disabled={!activeTrack}
              aria-label="Favorite"
              className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-40 ${isLiked ? 'text-[var(--keyColor)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
            </button>

            <button
              onClick={() => setShowEqModal(true)}
              aria-label="Equalizer & DSP"
              title="NeoTunes Studio EQ & Tone Pad"
              className="p-1.5 rounded-md text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
            >
              <Sliders className="h-4 w-4" />
            </button>

            <button
              onClick={() => setShowAmbientModal(true)}
              aria-label="Ambient Soundscape Mixer"
              title="Ambient Soundscape Mixer (Rain / Vinyl / Wind)"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                ambientActive
                  ? 'text-sky-400 bg-sky-500/15'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            >
              <CloudRain className="h-4 w-4" />
            </button>

            <button
              onClick={() => setShowLyricCard(true)}
              disabled={!activeTrack}
              aria-label="Create Lyric Moment Card"
              title="Create Shareable Lyric Moment Card"
              className="p-1.5 rounded-md text-[var(--systemSecondary)] hover:text-[#FA586A] cursor-pointer disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
            </button>

            <button
              onClick={() => {
                const speeds = [1, 1.25, 1.5, 0.85];
                const nextRate = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length] ?? 1;
                setPlaybackRate(nextRate);
              }}
              aria-label="Playback speed"
              title="Cycle playback speed"
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                playbackRate !== 1
                  ? 'text-[var(--keyColor)] bg-[var(--keyColor)]/15'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            >
              {playbackRate}×
            </button>

            <button
              onClick={() => setShowSleepModal(true)}
              aria-label="Sleep timer"
              title="Sleep Timer"
              className={`p-1.5 rounded-md flex items-center gap-0.5 transition-colors cursor-pointer ${
                sleepTimerMinutes
                  ? 'text-[var(--keyColor)] bg-white/10'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            >
              <Moon className="h-4 w-4" />
              {sleepTimerMinutes && (
                <span className="text-[9px] font-mono font-bold">
                  {sleepTimerMinutes === -1 ? '1T' : `${sleepTimerMinutes}m`}
                </span>
              )}
            </button>

            <button
              onClick={() => toggleNeoSidePanel('lyrics')}
              aria-label="Lyrics"
              aria-pressed={neoSidePanel === 'lyrics'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${neoSidePanel === 'lyrics'
                  ? 'text-[var(--keyColor)] bg-white/10'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              <MessageSquareQuote className="h-4 w-4" />
            </button>

            <button
              onClick={() => toggleNeoSidePanel('up-next')}
              aria-label="Up Next"
              aria-pressed={neoSidePanel === 'up-next'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${neoSidePanel === 'up-next'
                  ? 'text-[var(--keyColor)] bg-white/10'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              <ListMusic className="h-4 w-4" />
            </button>

            <button
              onClick={() => toggleNeoSidePanel('nerd-stats')}
              aria-label="Stats for Nerds"
              aria-pressed={neoSidePanel === 'nerd-stats'}
              title="Stats for Nerds"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${neoSidePanel === 'nerd-stats'
                  ? 'text-[var(--keyColor)] bg-white/10'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
            >
              <Activity className="h-4 w-4" />
            </button>

            <button
              onClick={() => window.dispatchEvent(new CustomEvent('neotunes:open-shortcuts'))}
              aria-label="Keyboard Shortcuts"
              title="Keyboard Shortcuts (?)"
              className="hidden lg:inline-flex p-1.5 rounded-md text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
            >
              <Keyboard className="h-4 w-4" />
            </button>

            {/* Volume Hover Capsule */}
            <div
              className="relative flex items-center"
              onPointerEnter={() => setVolumeOpen(true)}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.05 : -0.05;
                setVolume(Math.max(0, Math.min(1, Number((volume + delta).toFixed(2)))));
              }}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMute();
                }}
                aria-label="Volume"
                className="p-1.5 rounded-md text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              {volumeOpen && (
                <div className="absolute bottom-full right-0 mb-2 px-3 py-2 rounded-2xl glass-material border border-white/15 shadow-2xl flex items-center gap-2 z-50">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-24 accent-[var(--keyColor)] cursor-pointer h-1"
                    aria-label="Volume Slider"
                  />
                  <span className="text-[10px] font-mono w-7 text-right">
                    {Math.round((isMuted ? 0 : volume) * 100)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Floating iOS Capsule Mini Player */}
      {activeTrack && (
        <motion.div
          initial={{ y: 20, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30, mass: 0.85 }}
          className="md:hidden fixed bottom-[calc(62px+max(env(safe-area-inset-bottom,10px),10px)+10px)] left-3 right-3 z-40 pointer-events-none"
        >
          <div
            onClick={() => setFullScreenPlayerOpen(true)}
            className="ios-glass-capsule pointer-events-auto relative h-[56px] w-full rounded-full pl-2 pr-3 flex items-center gap-2.5 cursor-pointer text-[var(--systemPrimary)] ios-press overflow-hidden"
          >
            <div className="relative w-10 h-10 rounded-full overflow-hidden shrink-0 ring-1 ring-white/15 shadow-md">
              <Artwork
                source={resolveArtwork(activeTrack)}
                size="small"
                className={`w-full h-full object-cover transition-transform duration-500 ${isPlaying ? 'scale-105' : 'scale-100'}`}
                alt={activeTrack.title}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[13px] font-semibold leading-tight truncate">{activeTrack.title}</span>
                {nerdStats.isLossless && (
                  <span className="px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-[rgba(var(--keyColor-rgb),0.18)] text-[var(--keyColor)] shrink-0">
                    HI-RES
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--systemSecondary)] truncate leading-tight mt-0.5">
                {artistName}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <motion.button
                whileTap={{ scale: 0.86 }}
                onClick={handlePlayToggle}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--systemPrimary)] hover:bg-[var(--systemPrimary)]/10 cursor-pointer shrink-0"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isLoadingStream ? (
                  <span className="block h-4 w-4 rounded-full border-2 border-[var(--keyColor)] border-t-transparent animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-[18px] w-[18px] fill-current" />
                ) : (
                  <Play className="h-[18px] w-[18px] fill-current ml-0.5" />
                )}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.86 }}
                onClick={(e) => {
                  e.stopPropagation();
                  nextTrack();
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--systemPrimary)] hover:bg-[var(--systemPrimary)]/10 cursor-pointer shrink-0"
                aria-label="Next track"
              >
                <FastForward className="h-[18px] w-[18px] fill-current" />
              </motion.button>
            </div>

            {/* Ultra-sleek progress underline */}
            <div className="pointer-events-none absolute bottom-0 left-5 right-5 h-[2px] bg-[var(--systemQuaternary)] rounded-full overflow-hidden">
              <div className="h-full bg-[var(--keyColor)] transition-[width] duration-150" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </motion.div>
      )}

      <EqualizerModal isOpen={showEqModal} onClose={() => setShowEqModal(false)} />
      <SleepTimerModal isOpen={showSleepModal} onClose={() => setShowSleepModal(false)} />
      <AmbientMixerModal
        isOpen={showAmbientModal}
        onClose={() => setShowAmbientModal(false)}
        onActiveChange={setAmbientActive}
      />
      <LyricCardModal
        isOpen={showLyricCard}
        onClose={() => setShowLyricCard(false)}
        track={activeTrack}
      />
    </>
  );
}
