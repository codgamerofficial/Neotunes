'use client';

import React, { useEffect } from 'react';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { mediaSession } from './MediaSession';
import { getArtistName } from '@/types';
import { neoAudioGraph } from '@/services/neocore/audioGraph';
import { AutoplayCoordinator } from '@/services/AutoplayCoordinator';
import {
  publishStageSnapshot,
  subscribeStageSync,
} from '@/services/neocore/stageSyncChannel';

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
      navigator.serviceWorker.register('/sw.js').catch(() => { });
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
          else s?.release?.().catch(() => { });
        })
        .catch(() => { });
    }

    return () => {
      active = false;
      sentinel?.release?.().catch(() => { });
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
        // Restore audio graph volume cleanly after fade-out pause so next play isn't attenuated
        const restoredVol = curVol < 0.05 ? 0.8 : curVol;
        if (curVol < 0.05) store.setVolume(restoredVol);
        const s = useSettingsStore.getState();
        neoAudioGraph.applySettings({
          volume: restoredVol,
          muted: store.isMuted,
          playbackRate: store.playbackRate,
          eqMode: s.eqMode,
          manualBandsDb: s.equalizerBands,
          tonePadX: s.tonePadX,
          tonePadY: s.tonePadY,
          tonePadFocused: s.tonePadFocused,
          channelBalance: s.channelBalance,
          spatialEnabled: s.spatialAudioEnabled,
          spatialWidth: s.spatialWidth,
          karaokeMode: s.karaokeMode,
          loudnessNormalization: s.loudnessNormalization,
        });
      } else if (remainingMs <= 15000 && playing && useSettingsStore.getState().sleepTimerFadeOut) {
        const factor = Math.max(0.05, remainingMs / 15000);
        const s = useSettingsStore.getState();
        neoAudioGraph.applySettings({
          volume: curVol * factor,
          muted: store.isMuted,
          playbackRate: store.playbackRate,
          eqMode: s.eqMode,
          manualBandsDb: s.equalizerBands,
          tonePadX: s.tonePadX,
          tonePadY: s.tonePadY,
          tonePadFocused: s.tonePadFocused,
          channelBalance: s.channelBalance,
          spatialEnabled: s.spatialAudioEnabled,
          spatialWidth: s.spatialWidth,
          karaokeMode: s.karaokeMode,
          loudnessNormalization: s.loudnessNormalization,
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Sync MediaSession metadata & Windows Desktop bridge whenever track/play state changes
  useEffect(() => {
    mediaSession.updateMetadata(currentTrack);
    if (currentTrack) {
      mediaSession.updatePlaybackState(isPlaying ? 'playing' : 'paused');
    }

    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const title = currentTrack?.title || '';
    const artist = currentTrack ? getArtistName(currentTrack.artists || currentTrack.artist) : '';
    if (currentTrack && title) {
      document.title = isPlaying
        ? `${title}${artist ? ` — ${artist}` : ''} · NeoTunes`
        : `${title}${artist ? ` — ${artist}` : ''} (Paused) · NeoTunes`;
    } else {
      document.title = 'NeoTunes — Liquid Glass Music Universe';
    }

    const desktopPayload = { isPlaying, title, artist };
    const win = window as Window & {
      neotunesDesktop?: {
        notifyPlaybackState?: (payload: { isPlaying: boolean; title: string; artist: string }) => void;
      };
    };
    win.neotunesDesktop?.notifyPlaybackState?.(desktopPayload);
    window.dispatchEvent(new CustomEvent('neotunes:desktop-playback', { detail: desktopPayload }));
  }, [currentTrack, isPlaying]);

  // Broadcast live playback state to any popped-out /lyrics/stage Second-Screen windows
  useEffect(() => {
    const pushSnapshot = () => {
      const s = usePlaybackStore.getState();
      publishStageSnapshot({
        track: s.currentTrack,
        isPlaying: s.isPlaying,
        progress: s.progress,
        progressUpdatedAt: s.progressUpdatedAt,
        duration: s.duration,
        playbackRate: s.playbackRate,
        seekNonce: s.seekNonce,
        bpm: s.nerdStats.bpm,
        sourceName: s.nerdStats.sourceName,
      });
    };

    pushSnapshot();
    const unsubCmd = subscribeStageSync({
      onCommand: (cmd) => {
        const s = usePlaybackStore.getState();
        if (cmd.command === 'REQUEST_SNAPSHOT') pushSnapshot();
        else if (cmd.command === 'TOGGLE_PLAY') s.setPlaying(!s.isPlaying);
        else if (cmd.command === 'NEXT') s.nextTrack();
        else if (cmd.command === 'PREV') s.prevTrack();
        else if (cmd.command === 'SEEK') s.seekTo(cmd.seekTime);
      },
    });

    const interval = isPlaying ? setInterval(pushSnapshot, 250) : null;
    return () => {
      unsubCmd();
      if (interval) clearInterval(interval);
    };
  }, [currentTrack, isPlaying, playbackRate]);

  return <>{children}</>;
}
