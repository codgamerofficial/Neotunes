'use client';

import React, { useEffect } from 'react';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { mediaSession } from './MediaSession';
import { neoAudioGraph } from '@/services/neocore/audioGraph';
import { AutoplayCoordinator } from '@/services/AutoplayCoordinator';

interface PlayerProviderProps {
  children: React.ReactNode;
}

/**
 * Single authoritative global coordinator for:
 * - OS MediaSession metadata & transport buttons
 * - Single global keyboard shortcut listener (Apple Music / NeoTunes bindings)
 * - Web Audio DSP Graph settings synchronization
 * - Real Sleep Timer countdown + optional smooth exponential fade-out
 */
export default function PlayerProvider({ children }: PlayerProviderProps) {
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const currentTrack = usePlaybackStore((s) => s.currentTrack);
  const volume = usePlaybackStore((s) => s.volume);
  const isMuted = usePlaybackStore((s) => s.isMuted);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const setPlaying = usePlaybackStore((s) => s.setPlaying);
  const nextTrack = usePlaybackStore((s) => s.nextTrack);
  const prevTrack = usePlaybackStore((s) => s.prevTrack);
  const seekTo = usePlaybackStore((s) => s.seekTo);

  const eqMode = useSettingsStore((s) => s.eqMode);
  const equalizerBands = useSettingsStore((s) => s.equalizerBands);
  const tonePadX = useSettingsStore((s) => s.tonePadX);
  const tonePadY = useSettingsStore((s) => s.tonePadY);
  const tonePadFocused = useSettingsStore((s) => s.tonePadFocused);
  const channelBalance = useSettingsStore((s) => s.channelBalance);
  const spatialAudioEnabled = useSettingsStore((s) => s.spatialAudioEnabled);
  const spatialWidth = useSettingsStore((s) => s.spatialWidth);
  const karaokeMode = useSettingsStore((s) => s.karaokeMode);
  const loudnessNormalization = useSettingsStore((s) => s.loudnessNormalization);

  // Register ad-free offline/background PWA Service Worker & keep Web Audio alive
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const unlock = () => {
      neoAudioGraph.unlockContext();
    };
    const onVisibility = () => {
      if (usePlaybackStore.getState().isPlaying) {
        neoAudioGraph.unlockContext();
      }
    };

    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Optional Screen Wake Lock during active playback (graceful no-op if unsupported)
  useEffect(() => {
    if (typeof window === 'undefined' || !('wakeLock' in navigator)) return;
    let sentinel: any = null;
    let active = true;

    if (isPlaying) {
      (navigator as any).wakeLock
        .request('screen')
        .then((s: any) => {
          if (active) sentinel = s;
          else s?.release?.().catch(() => {});
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      sentinel?.release?.().catch(() => {});
    };
  }, [isPlaying]);

  // Sync NeoTunes Web Audio DSP settings whenever EQ / volume / spatial / karaoke change
  useEffect(() => {
    neoAudioGraph.applySettings({
      volume,
      muted: isMuted,
      playbackRate,
      eqMode,
      manualBandsDb: equalizerBands,
      tonePadX,
      tonePadY,
      tonePadFocused,
      channelBalance,
      spatialEnabled: spatialAudioEnabled,
      spatialWidth,
      karaokeMode,
      loudnessNormalization,
    });
  }, [
    volume,
    isMuted,
    playbackRate,
    eqMode,
    equalizerBands,
    tonePadX,
    tonePadY,
    tonePadFocused,
    channelBalance,
    spatialAudioEnabled,
    spatialWidth,
    karaokeMode,
    loudnessNormalization,
  ]);

  // Single authoritative MediaSession action bindings
  useEffect(() => {
    mediaSession.setupActionHandlers({
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onStop: () => {
        setPlaying(false);
        seekTo(0);
      },
      onNext: () => {
        const store = usePlaybackStore.getState();
        if (store.currentTrack?.id) {
          AutoplayCoordinator.recordManualSkip(store.currentTrack.id, store.progress);
        }
        nextTrack();
      },
      onPrev: () => prevTrack(),
      onSeekTo: ({ seekTime }) => seekTo(seekTime),
    });
  }, [setPlaying, nextTrack, prevTrack, seekTo]);

  // Single global keyboard shortcut handler (no competing listeners)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        Boolean(target) &&
        (target!.tagName === 'INPUT' ||
          target!.tagName === 'TEXTAREA' ||
          target!.tagName === 'SELECT' ||
          target!.isContentEditable);

      if (e.code === 'MediaPlayPause') {
        e.preventDefault();
        setPlaying(!usePlaybackStore.getState().isPlaying);
        return;
      }
      if (e.code === 'MediaTrackNext') {
        e.preventDefault();
        nextTrack();
        return;
      }
      if (e.code === 'MediaTrackPrevious') {
        e.preventDefault();
        prevTrack();
        return;
      }

      if (isInput) return;

      const store = usePlaybackStore.getState();

      if (e.code === 'Space') {
        // Don't hijack focused buttons/links
        if (target && ['BUTTON', 'A'].includes(target.tagName)) return;
        e.preventDefault();
        store.setPlaying(!store.isPlaying);
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowRight') {
        e.preventDefault();
        if (store.currentTrack?.id) {
          AutoplayCoordinator.recordManualSkip(store.currentTrack.id, store.progress);
        }
        store.nextTrack();
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowLeft') {
        e.preventDefault();
        store.prevTrack();
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowUp') {
        e.preventDefault();
        store.setVolume(Math.min(1, Number((store.volume + 0.08).toFixed(2))));
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'ArrowDown') {
        e.preventDefault();
        store.setVolume(Math.max(0, Number((store.volume - 0.08).toFixed(2))));
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.code === 'ArrowRight') {
          e.preventDefault();
          store.seekTo(store.progress + 10);
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          store.seekTo(Math.max(0, store.progress - 10));
        } else if (e.key === 'n' || e.key === 'N') {
          if (store.currentTrack?.id) {
            AutoplayCoordinator.recordManualSkip(store.currentTrack.id, store.progress);
          }
          store.nextTrack();
        } else if (e.key === 'p' || e.key === 'P') {
          store.prevTrack();
        } else if (e.key === 'm' || e.key === 'M') {
          store.toggleMute();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setPlaying, nextTrack, prevTrack]);

  // Real Sleep Timer enforcement + NeoTunes smooth fade-out
  useEffect(() => {
    const interval = setInterval(() => {
      const store = usePlaybackStore.getState();
      const { sleepTimerEndTime, isPlaying: playing, volume: curVol } = store;
      if (!sleepTimerEndTime) return;

      const remainingMs = sleepTimerEndTime - Date.now();
      if (remainingMs <= 0) {
        store.setPlaying(false);
        store.setSleepTimer(null);
        // Restore user's volume cleanly after fade-out pause
        if (curVol < 0.05) store.setVolume(0.8);
      } else if (remainingMs <= 5000 && playing && useSettingsStore.getState().sleepTimerFadeOut) {
        const factor = Math.max(0.05, remainingMs / 5000);
        neoAudioGraph.applySettings({
          volume: curVol * factor,
          muted: store.isMuted,
          playbackRate: store.playbackRate,
          eqMode: useSettingsStore.getState().eqMode,
          manualBandsDb: useSettingsStore.getState().equalizerBands,
          tonePadX: useSettingsStore.getState().tonePadX,
          tonePadY: useSettingsStore.getState().tonePadY,
          tonePadFocused: useSettingsStore.getState().tonePadFocused,
          channelBalance: useSettingsStore.getState().channelBalance,
          spatialEnabled: useSettingsStore.getState().spatialAudioEnabled,
          spatialWidth: useSettingsStore.getState().spatialWidth,
          karaokeMode: useSettingsStore.getState().karaokeMode,
          loudnessNormalization: useSettingsStore.getState().loudnessNormalization,
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Sync MediaSession metadata whenever track/play state changes
  useEffect(() => {
    mediaSession.updateMetadata(currentTrack);
    if (currentTrack) {
      mediaSession.updatePlaybackState(isPlaying ? 'playing' : 'paused');
    }
  }, [currentTrack, isPlaying]);

  return <>{children}</>;
}
