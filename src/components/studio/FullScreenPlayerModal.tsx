'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  MessageSquareQuote,
  ListMusic,
  Sliders,
  Moon,
  MicOff,
  Activity,
  Maximize2,
  Minimize2,
  Heart,
  ListPlus,
  Share2,
  Trash2,
  X,
  Sparkles,
} from 'lucide-react';
import { cleanTitle } from '@/lib/searchEngine/normalizer';
import { useLayoutStore } from '@/store/layout-store';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { likedSongsService } from '@/services/likedSongsService';
import { getArtistName } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { Artwork } from '@/components/ui/Artwork';
import { useToast } from '@/components/ui/NeoToast';
import MeshBackdrop from './MeshBackdrop';
import SyllaSyncLyrics from '@/components/player/SyllaSyncLyrics';
import KineticLyricsStage from '@/components/player/KineticLyricsStage';
import StudioEqPanel from '@/components/player/StudioEqPanel';
import SleepTimerModal from '@/components/player/SleepTimerModal';
import AddToPlaylistModal from '@/components/player/AddToPlaylistModal';

function formatSec(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function FullScreenPlayerModal() {
  const open = useLayoutStore((s) => s.fullScreenPlayerOpen);
  const setOpen = useLayoutStore((s) => s.setFullScreenPlayerOpen);
  const { showToast } = useToast();

  const {
    currentTrack,
    isPlaying,
    isLoadingStream,
    setPlaying,
    nextTrack,
    prevTrack,
    progress,
    duration,
    seekTo,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    shuffle,
    setShuffle,
    repeatMode,
    setRepeatMode,
    queue,
    playTrack,
    removeFromQueue,
    clearQueue,
    shuffleQueue,
    nerdStats,
    sleepTimerMinutes,
    playbackRate,
    setPlaybackRate,
  } = usePlaybackStore();

  const { karaokeMode, setKaraokeMode, automixEnabled } = useSettingsStore();

  const [rightColumn, setRightColumn] = useState<'lyrics' | 'queue' | 'eq' | null>('lyrics');
  const [mobileView, setMobileView] = useState<'player' | 'lyrics' | 'queue' | 'eq'>('player');
  const [kineticStageOpen, setKineticStageOpen] = useState(false);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [showAddToPlaylist, setShowAddToPlaylist] = useState(false);
  const [browserFs, setBrowserFs] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState<number | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!currentTrack?.id) return;
    setIsLiked(likedSongsService.isLiked(currentTrack.id));
    const onLiked = (e: Event) => {
      const ce = e as CustomEvent<{ trackId: string; isLiked: boolean }>;
      if (ce.detail?.trackId === currentTrack.id) {
        setIsLiked(ce.detail.isLiked);
      }
    };
    window.addEventListener('neotunes_liked_change', onLiked);
    return () => window.removeEventListener('neotunes_liked_change', onLiked);
  }, [currentTrack?.id]);

  // Keyboard shortcuts while fullscreen player is open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying(!isPlaying);
      } else if (e.key === 'Escape') {
        if (kineticStageOpen) setKineticStageOpen(false);
        else setOpen(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(Math.max(0, progress - 5));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(Math.min(duration || 0, progress + 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isPlaying, progress, duration, kineticStageOpen, setPlaying, setOpen, seekTo]);

  if (!mounted || !open || !currentTrack) return null;

  const artUrl = resolveArtwork(currentTrack);
  const artistName = getArtistName(currentTrack.artists || currentTrack.artist);
  const albumName =
    typeof currentTrack.album === 'object' ? (currentTrack.album as any)?.name || 'Single' : currentTrack.album || 'Single';

  const displayProgress = isScrubbing && scrubTime !== null ? scrubTime : progress;
  const pct = duration > 0 ? Math.min(100, Math.max(0, (displayProgress / duration) * 100)) : 0;

  const toggleRepeat = () => {
    const order: Array<'off' | 'all' | 'one'> = ['off', 'all', 'one'];
    const idx = order.indexOf(repeatMode);
    setRepeatMode(order[(idx + 1) % order.length]!);
  };

  const toggleBrowserFs = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      setBrowserFs(false);
    } else {
      void document.documentElement.requestFullscreen().then(
        () => setBrowserFs(true),
        () => {}
      );
    }
  };

  const handleToggleLike = async () => {
    const next = await likedSongsService.toggleLike(currentTrack);
    setIsLiked(next);
    showToast(next ? `Saved "${currentTrack.title}" to Liked Songs` : 'Removed from Liked Songs');
  };

  const timeFromPointer = (clientX: number) => {
    if (!scrubberRef.current || !duration) return 0;
    const rect = scrubberRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return frac * duration;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10060] flex flex-col font-sans antialiased text-white overflow-hidden select-none animate-in fade-in duration-200"
      role="dialog"
      aria-label="Full Screen Now Playing"
    >
      {/* Dynamic Album-Matched Liquid Mesh Backdrop */}
      <MeshBackdrop artworkUrl={artUrl} playing={isPlaying} />

      {kineticStageOpen ? (
        <div className="relative z-20 w-full h-full">
          <KineticLyricsStage mode="embedded" onClose={() => setKineticStageOpen(false)} />
        </div>
      ) : (
        <>

      {/* Top Chrome Bar */}
      <div className="flex items-center justify-between gap-2 pl-3 sm:pl-8 pr-[calc(0.75rem+var(--desktop-caption-right,0px))] sm:pr-[calc(2rem+var(--desktop-caption-right,0px))] pt-[max(env(safe-area-inset-top,14px),14px,var(--desktop-caption-top,0px))] sm:pt-[max(1.25rem,var(--desktop-caption-top,0px))] pb-2 z-10 shrink-0 desktop-drag-region">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 text-white/90 flex items-center justify-center cursor-pointer transition-colors backdrop-blur-xl shrink-0"
            aria-label="Minimize player"
            title="Minimize (Esc)"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          <span className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-medium text-white/85 backdrop-blur-xl truncate">
            <Activity className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)] shrink-0" />
            <span className="truncate">
              {nerdStats.sourceName.replace(/\s*IFrame\s*/gi, '').trim()} • {nerdStats.isLossless ? 'Lossless FLAC' : nerdStats.codec}
              {nerdStats.bpm ? ` • ${nerdStats.bpm} BPM (${nerdStats.camelotKey})` : ''}
            </span>
          </span>
        </div>

        {/* Mobile Segmented View Switcher (< lg) */}
        <div className="flex lg:hidden items-center gap-0.5 p-1 rounded-full bg-white/[0.08] border border-white/10 backdrop-blur-xl">
          {([
            { id: 'player', label: 'Player' },
            { id: 'lyrics', label: 'Lyrics' },
            { id: 'queue', label: 'Queue' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileView(tab.id)}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                mobileView === tab.id ? 'bg-white text-black shadow-sm' : 'text-white/75 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setKineticStageOpen(true)}
            className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[11px] font-bold text-white cursor-pointer backdrop-blur-xl transition-all"
            title="Open Fullscreen Kinetic Lyrics Stage"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)]" />
            <span className="hidden sm:inline">Kinetic Stage</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setPlaybackRate(
                playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 1.5 : playbackRate === 1.5 ? 0.75 : 1
              )
            }
            className="hidden sm:inline-flex items-center justify-center h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-xs font-semibold tabular-nums cursor-pointer backdrop-blur-xl"
            title="Playback Speed"
          >
            {playbackRate}×
          </button>
          <button
            type="button"
            onClick={() => setKaraokeMode(!karaokeMode)}
            className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xl ${
              karaokeMode
                ? 'bg-[var(--keyColorBG,#fa233b)] border-transparent text-white shadow-md'
                : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/10 text-white/80'
            }`}
            title="Karaoke Vocal Cut"
            aria-label="Karaoke Vocal Cut"
          >
            <MicOff className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSleepTimer(true)}
            className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xl ${
              sleepTimerMinutes
                ? 'bg-[var(--keyColorBG,#fa233b)] border-transparent text-white shadow-md'
                : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/10 text-white/80'
            }`}
            title="Sleep Timer"
            aria-label="Sleep Timer"
          >
            <Moon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setRightColumn((c) => (c === 'eq' ? 'lyrics' : 'eq'));
              setMobileView((m) => (m === 'eq' ? 'player' : 'eq'));
            }}
            className={`hidden lg:flex h-9 w-9 rounded-full border items-center justify-center transition-colors cursor-pointer backdrop-blur-xl ${
              rightColumn === 'eq' || mobileView === 'eq'
                ? 'bg-white border-white text-black shadow-md'
                : 'bg-white/[0.08] hover:bg-white/[0.16] border-white/10 text-white/80'
            }`}
            title="Studio EQ & Tone Pad"
            aria-label="Studio EQ & Tone Pad"
          >
            <Sliders className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={async () => {
              const text = `${currentTrack.title} — ${artistName} on NeoTunes`;
              try {
                if (typeof navigator !== 'undefined' && navigator.share) {
                  await navigator.share({ title: currentTrack.title, text, url: window.location.href });
                } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  await navigator.clipboard.writeText(text);
                  showToast('Track info copied to clipboard');
                }
              } catch {}
            }}
            className="flex lg:hidden h-8 w-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white/80 items-center justify-center cursor-pointer backdrop-blur-xl"
            title="Share track"
            aria-label="Share track"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleBrowserFs}
            className="hidden sm:flex h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white/80 items-center justify-center cursor-pointer backdrop-blur-xl"
            title="Toggle Browser Fullscreen"
            aria-label="Toggle Browser Fullscreen"
          >
            {browserFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div
        className={`flex-1 min-h-0 px-5 sm:px-10 lg:px-20 pb-[max(env(safe-area-inset-bottom,16px),16px)] sm:pb-6 pt-1 sm:pt-2 grid gap-6 lg:gap-16 items-center overflow-y-auto lg:overflow-hidden scrollbar-none ${
          rightColumn
            ? 'grid-cols-1 lg:grid-cols-[minmax(320px,430px)_minmax(360px,1fr)]'
            : 'grid-cols-1 max-w-md mx-auto w-full'
        }`}
      >
        {/* Left: Artwork + Metadata + Scrubber + Transport */}
        <div
          className={`flex-col items-center justify-center w-full max-w-[420px] mx-auto space-y-3.5 sm:space-y-4 ${
            mobileView === 'player' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Mobile Compact Audio Stream & Lossless Badge */}
          <button
            type="button"
            onClick={() => setMobileView('eq')}
            className="flex lg:hidden items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[10px] font-semibold text-white/85 backdrop-blur-xl max-w-full cursor-pointer transition-colors"
            title="Open Audio DSP & Stream Info"
          >
            <Activity className="h-3 w-3 text-[var(--keyColor,#fa586a)] shrink-0" />
            <span className="truncate">
              {nerdStats.sourceName.replace(/\s*IFrame\s*/gi, '').trim()} • {nerdStats.isLossless ? 'Lossless' : nerdStats.codec}
              {nerdStats.bpm ? ` • ${nerdStats.bpm} BPM` : ''}
            </span>
          </button>

          {/* Floating Album Artwork with Radiosity Glow */}
          <div className="relative w-[min(284px,34dvh)] sm:w-[min(350px,42vh)] aspect-square">
            {artUrl && (
              <img
                src={artUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover rounded-3xl blur-[44px] saturate-200 opacity-55 scale-95 pointer-events-none"
              />
            )}
            <div
              className={`relative w-full h-full rounded-[22px] overflow-hidden shadow-[0_28px_68px_rgba(0,0,0,0.65)] ring-1 ring-white/20 transition-transform duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)] ${
                isPlaying ? 'scale-100' : 'scale-[0.93]'
              }`}
            >
              <Artwork source={artUrl} variant="hero" className="w-full h-full object-cover" alt={currentTrack.title} />
            </div>
          </div>

          {/* Track Metadata + Playlist & Like Actions */}
          <div className="w-full flex items-center justify-between gap-2.5 pt-0.5">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg sm:text-[22px] font-bold tracking-tight leading-snug truncate text-white">
                {currentTrack.title}
              </h2>
              <p className="text-xs sm:text-[15px] text-white/70 font-medium truncate mt-0.5">
                {artistName} — {albumName}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddToPlaylist(true)}
                aria-label="Add to Playlist"
                title="Add to Playlist"
                className="h-9 w-9 rounded-full flex items-center justify-center border bg-white/10 hover:bg-white/20 border-white/10 text-white/80 hover:text-white transition-all cursor-pointer shrink-0"
              >
                <ListPlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleLike}
                aria-label={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                className={`h-9 w-9 rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                  isLiked
                    ? 'bg-[var(--keyColorBG,#fa233b)] border-transparent text-white shadow-md scale-105'
                    : 'bg-white/10 hover:bg-white/20 border-white/10 text-white/75 hover:text-white'
                }`}
              >
                <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Interactive Drag Scrubber + AutoMix cue window */}
          <div className="w-full space-y-1.5">
            <div
              ref={scrubberRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsScrubbing(true);
                setScrubTime(timeFromPointer(e.clientX));
              }}
              onPointerMove={(e) => {
                if (!isScrubbing) return;
                setScrubTime(timeFromPointer(e.clientX));
              }}
              onPointerUp={(e) => {
                if (!isScrubbing) return;
                const finalTime = timeFromPointer(e.clientX);
                seekTo(finalTime);
                setIsScrubbing(false);
                setScrubTime(null);
              }}
              role="slider"
              aria-label="Seek track timeline"
              aria-valuemin={0}
              aria-valuemax={duration || 100}
              aria-valuenow={displayProgress}
              className="group relative py-2 cursor-pointer touch-none"
            >
              <div className="relative h-1.5 group-hover:h-2 bg-white/20 rounded-full overflow-hidden transition-all">
                {automixEnabled && duration > 20 && (
                  <div
                    className="absolute top-0 bottom-0 right-0 bg-[var(--keyColor,#fa586a)]/45"
                    style={{ width: `${Math.min(18, (6 / duration) * 100)}%` }}
                    title="AutoMix transition cue window"
                  />
                )}
                <div
                  className="h-full bg-white rounded-full transition-[width] duration-75"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div
                className={`absolute top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white shadow-md pointer-events-none transition-transform ${
                  isScrubbing ? 'scale-125' : 'scale-0 group-hover:scale-100'
                }`}
                style={{ left: `calc(${pct}% - 7px)` }}
              />
            </div>

            <div className="flex justify-between text-xs font-medium text-white/65 tabular-nums">
              <span>{formatSec(displayProgress)}</span>
              <span>-{formatSec(Math.max(0, duration - displayProgress))}</span>
            </div>
          </div>

          {/* Primary Transport Controls */}
          <div className="w-full max-w-[320px] flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={() => setShuffle(!shuffle)}
              className={`p-2 rounded-full cursor-pointer transition-colors ${
                shuffle ? 'text-[var(--keyColor,#fa586a)] bg-white/10' : 'text-white/60 hover:text-white'
              }`}
              aria-label="Shuffle"
            >
              <Shuffle className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={prevTrack}
              className="p-2 text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              aria-label="Previous"
            >
              <SkipBack className="h-7 w-7 fill-white" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying(!isPlaying)}
              className="h-14 w-14 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-2xl"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isLoadingStream ? (
                <span className="h-5 w-5 rounded-full border-2 border-black border-t-transparent animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-7 w-7 fill-black" />
              ) : (
                <Play className="h-7 w-7 fill-black ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={nextTrack}
              className="p-2 text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              aria-label="Next"
            >
              <SkipForward className="h-7 w-7 fill-white" />
            </button>
            <button
              type="button"
              onClick={toggleRepeat}
              className={`p-2 rounded-full cursor-pointer transition-colors ${
                repeatMode !== 'off' ? 'text-[var(--keyColor,#fa586a)] bg-white/10' : 'text-white/60 hover:text-white'
              }`}
              aria-label="Repeat"
            >
              {repeatMode === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
            </button>
          </div>

          {/* Volume + Desktop Column Switchers */}
          <div className="w-full flex items-center justify-between gap-4 pt-1">
            <button
              type="button"
              onClick={() => setRightColumn((c) => (c === 'lyrics' ? null : 'lyrics'))}
              className={`hidden lg:flex h-9 w-9 rounded-full items-center justify-center border transition-colors cursor-pointer ${
                rightColumn === 'lyrics'
                  ? 'bg-white border-white text-black'
                  : 'bg-white/10 border-white/10 text-white/80 hover:text-white'
              }`}
              title="Toggle Lyrics"
              aria-label="Toggle Lyrics"
            >
              <MessageSquareQuote className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 flex-1 max-w-[240px] mx-auto">
              <button
                type="button"
                onClick={toggleMute}
                className="text-white/70 hover:text-white cursor-pointer"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full accent-white cursor-pointer h-1"
                aria-label="Volume"
              />
            </div>

            <button
              type="button"
              onClick={() => setRightColumn((c) => (c === 'queue' ? null : 'queue'))}
              className={`hidden lg:flex h-9 w-9 rounded-full items-center justify-center border transition-colors cursor-pointer ${
                rightColumn === 'queue'
                  ? 'bg-white border-white text-black'
                  : 'bg-white/10 border-white/10 text-white/80 hover:text-white'
              }`}
              title="Toggle Up Next Queue"
              aria-label="Toggle Up Next Queue"
            >
              <ListMusic className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Bottom Utility Dock (< lg) */}
          <div className="flex lg:hidden w-full items-center justify-around pt-1">
            <button
              type="button"
              onClick={() => setMobileView('lyrics')}
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Lyrics"
            >
              <MessageSquareQuote className="h-4 w-4" />
              <span className="text-[10px] font-medium">Lyrics</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPlaybackRate(
                  playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 1.5 : playbackRate === 1.5 ? 0.75 : 1
                )
              }
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Playback Speed"
            >
              <span className="text-xs font-bold tabular-nums leading-4">{playbackRate}×</span>
              <span className="text-[10px] font-medium">Speed</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileView('eq')}
              className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Audio EQ"
            >
              <Sliders className="h-4 w-4" />
              <span className="text-[10px] font-medium">EQ / DSP</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileView('queue')}
              className="relative flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Up Next Queue"
            >
              <ListMusic className="h-4 w-4" />
              <span className="text-[10px] font-medium">
                Queue{queue.length > 0 ? ` (${queue.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Right Stage (Desktop) / Active Panel (Mobile): Lyrics, Up Next Queue, Studio EQ */}
        {(rightColumn || mobileView !== 'player') && (
          <div
            className={`h-full min-h-[280px] max-h-[calc(100dvh-100px)] lg:max-h-[78vh] overflow-hidden flex-col ${
              mobileView !== 'player' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {((rightColumn === 'lyrics' && mobileView === 'player') || mobileView === 'lyrics') && (
              <SyllaSyncLyrics
                track={currentTrack}
                onOpenStage={() => setKineticStageOpen(true)}
              />
            )}
            {((rightColumn === 'eq' && mobileView === 'player') || mobileView === 'eq') && (
              <div className="overflow-y-auto scrollbar-none pr-1">
                <StudioEqPanel className="bg-black/45 backdrop-blur-2xl" />
              </div>
            )}
            {((rightColumn === 'queue' && mobileView === 'player') || mobileView === 'queue') && (
              <div className="flex flex-col h-full min-h-0">
                {/* Pinned Now Playing Card */}
                <div className="p-3 rounded-2xl bg-white/[0.09] border border-white/15 backdrop-blur-xl flex items-center gap-3 mb-4 shrink-0">
                  <div className="relative shrink-0">
                    <Artwork
                      source={artUrl}
                      size="small"
                      className="w-12 h-12 rounded-xl object-cover shadow-md"
                      alt={currentTrack.title}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--keyColor,#fa586a)]">
                      Now Playing
                    </span>
                    <div className="text-sm font-bold text-white truncate">{cleanTitle(currentTrack.title)}</div>
                    <div className="text-xs text-white/65 truncate">{artistName}</div>
                  </div>
                  {isPlaying && (
                    <div className="flex items-end gap-0.5 h-3.5 px-1 shrink-0">
                      <span className="w-0.5 bg-[var(--keyColor,#fa586a)] h-full animate-pulse rounded-full" />
                      <span className="w-0.5 bg-[var(--keyColor,#fa586a)] h-2/3 animate-pulse rounded-full" />
                      <span className="w-0.5 bg-[var(--keyColor,#fa586a)] h-4/5 animate-pulse rounded-full" />
                    </div>
                  )}
                </div>

                {/* Up Next Header + Actions */}
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10 mb-2 shrink-0">
                  <h3 className="text-sm font-bold text-white tracking-tight">
                    Up Next <span className="text-white/50 font-medium">({queue.length})</span>
                  </h3>
                  {queue.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={shuffleQueue}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-[11px] font-semibold text-white/85 cursor-pointer transition-colors"
                        title="Shuffle upcoming queue"
                      >
                        <Shuffle className="h-3 w-3" />
                        <span>Shuffle</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearQueue();
                          showToast('Queue cleared');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/25 text-[11px] font-semibold text-red-200 cursor-pointer transition-colors"
                        title="Clear queue"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Clear</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto scrollbar-none space-y-1 pr-1 pb-8">
                  {queue.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center text-white/55 space-y-1">
                      <ListMusic className="h-6 w-6 opacity-50 mb-1" />
                      <p className="text-xs font-semibold">Up Next queue is empty</p>
                      <p className="text-[11px] text-white/40">Play a song or radio mix to queue tracks</p>
                    </div>
                  ) : (
                    queue.map((t, idx) => {
                      const active = t.id === currentTrack.id;
                      const displayTitle = cleanTitle(t.title);
                      const displayArtist = getArtistName(t.artists || t.artist);
                      const durSec = t.duration || (t.durationMs ? Math.round(t.durationMs / 1000) : 0);
                      return (
                        <div
                          key={`${t.id}_${idx}`}
                          className={`group w-full flex items-center gap-2.5 p-2 rounded-2xl transition-colors ${
                            active ? 'bg-white/[0.16] ring-1 ring-white/15' : 'hover:bg-white/[0.08]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => playTrack(t, queue)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span className="w-5 text-center text-[11px] font-semibold tabular-nums text-white/40 shrink-0">
                              {active ? '▶' : idx + 1}
                            </span>
                            <Artwork
                              source={resolveArtwork(t)}
                              size="small"
                              className="w-10 h-10 rounded-xl object-cover shrink-0"
                              alt={displayTitle}
                            />
                            <div className="min-w-0 flex-1">
                              <div className={`text-sm truncate ${active ? 'font-bold text-white' : 'font-medium text-white/90'}`}>
                                {displayTitle}
                              </div>
                              <div className="text-xs text-white/60 truncate">
                                {displayArtist}
                              </div>
                            </div>
                          </button>

                          {durSec > 0 && (
                            <span className="text-[11px] text-white/45 tabular-nums shrink-0 pr-1">
                              {formatSec(durSec)}
                            </span>
                          )}

                          {!active && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFromQueue(t.id);
                              }}
                              className="p-1.5 rounded-full text-white/40 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                              aria-label={`Remove ${displayTitle} from queue`}
                              title="Remove from queue"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <SleepTimerModal isOpen={showSleepTimer} onClose={() => setShowSleepTimer(false)} />
      <AddToPlaylistModal
        isOpen={showAddToPlaylist}
        onClose={() => setShowAddToPlaylist(false)}
        track={currentTrack}
      />
        </>
      )}
    </div>,
    document.body
  );
}
