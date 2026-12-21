'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { useAddonsStore } from '@/store/addons-store';
import { useQueryClient } from '@tanstack/react-query';
import { mediaSession } from '@/player/MediaSession';
import { neoAudioGraph } from '@/services/neocore/audioGraph';
import { resolveTrackFromAddons } from '@/services/neocore/addonClient';
import { estimateTrackMixProfile, planDjTransition } from '@/services/neocore/automixAnalyzer';
import { listeningStatsService } from '@/services/neocore/listeningStats';
import { getArtistName, type Track } from '@/types';
import { getTrackArtwork } from '@/utils/artwork';

function notifyAndroidBackgroundService(
  action: 'start' | 'update' | 'stop',
  payload?: { title?: string; artist?: string; album?: string; artworkUrl?: string; isPlaying?: boolean }
) {
  if (typeof window === 'undefined') return;
  const cap = (window as any).Capacitor;
  const plugin = cap?.Plugins?.AudioDevice;
  if (!plugin) return;
  try {
    if (action === 'start') {
      void plugin.startBackgroundService?.(payload || {});
    } else if (action === 'update') {
      void plugin.updateMediaMetadata?.(payload || {});
    } else if (action === 'stop') {
      void plugin.stopBackgroundService?.();
    }
  } catch { }
}

async function resolveNativeAndroidStream(
  videoId: string
): Promise<{ url: string; mimeType?: string; bitrate?: number } | null> {
  if (typeof window === 'undefined') return null;
  const cap = (window as any).Capacitor;
  const plugin = cap?.Plugins?.AudioDevice;
  if (!plugin || typeof plugin.resolveAudioStream !== 'function') return null;
  try {
    const res = await Promise.race([
      plugin.resolveAudioStream({ videoId }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 7500)),
    ]);
    if (res && typeof res.url === 'string' && res.url.startsWith('https://')) {
      return res;
    }
  } catch { }
  return null;
}

declare global {
  interface Window {
    onYouTubeIframeAPIReady: (() => void) | undefined;
    YT: any;
  }
}

function isDirectAudioTrack(track: Track | null): boolean {
  if (!track) return false;
  if (track.sourceType === 'cloud' || track.sourceType === 'local' || track.sourceType === 'addon' || track.sourceType === 'stream') {
    return true;
  }
  if (track.source === 'local' || track.source === 'cloud' || track.source === 'addon' || track.source === 'audius') {
    return true;
  }
  if (track.streamUrl && /\.(mp3|flac|m4a|ogg|wav|opus|aac)(\?|$)/i.test(track.streamUrl)) {
    return true;
  }
  if (track.streamUrl && (track.streamUrl.startsWith('blob:') || track.streamUrl.startsWith('data:'))) {
    return true;
  }
  return false;
}

export default function YouTubePlayer() {
  const queryClient = useQueryClient();
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const currentTrack = usePlaybackStore((s) => s.currentTrack);
  const volume = usePlaybackStore((s) => s.volume);
  const isMuted = usePlaybackStore((s) => s.isMuted);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const playbackStatus = usePlaybackStore((s) => s.playbackStatus);

  const playerRef = useRef<any>(null);
  const iframeContainerId = 'yt-player-iframe-root';
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const errorCountRef = useRef<number>(0);
  const lastLoggedTrackIdRef = useRef<string | null>(null);
  const activeTrackIdRef = useRef<string | null>(null);
  const resolvingIdRef = useRef<string | null>(null);
  const directAudioModeRef = useRef<boolean>(false);
  const crossfadeTriggeredForTrackRef = useRef<string | null>(null);
  const userPausedRef = useRef<boolean>(false);

  // Unlock AudioContext on first user gesture so background transitions stay permitted
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      neoAudioGraph.unlockContext();
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Register full OS Lockscreen & MediaNotification controls (Play/Pause/Next/Prev/Seek)
  useEffect(() => {
    mediaSession.setupActionHandlers({
      onPlay: () => {
        userPausedRef.current = false;
        const store = usePlaybackStore.getState();
        store.setPlaying(true);
        if (directAudioModeRef.current) {
          void neoAudioGraph.resumeIfNeeded();
          void neoAudioGraph.getActiveDeck()?.play().catch(() => { });
        } else {
          playerRef.current?.playVideo?.();
        }
        mediaSession.updatePlaybackState('playing');
      },
      onPause: () => {
        userPausedRef.current = true;
        usePlaybackStore.getState().setPlaying(false);
        if (directAudioModeRef.current) {
          neoAudioGraph.getActiveDeck()?.pause();
        } else {
          playerRef.current?.pauseVideo?.();
        }
        mediaSession.updatePlaybackState('paused');
      },
      onStop: () => {
        userPausedRef.current = true;
        const store = usePlaybackStore.getState();
        store.setPlaying(false);
        store.seekTo(0);
        if (directAudioModeRef.current) {
          neoAudioGraph.getActiveDeck()?.pause();
        } else {
          playerRef.current?.pauseVideo?.();
        }
        mediaSession.updatePlaybackState('none');
        notifyAndroidBackgroundService('stop');
      },
      onPrev: () => {
        userPausedRef.current = false;
        usePlaybackStore.getState().prevTrack();
      },
      onNext: () => {
        userPausedRef.current = false;
        usePlaybackStore.getState().nextTrack();
      },
      onSeekTo: (details) => {
        if (typeof details?.seekTime === 'number') {
          usePlaybackStore.getState().seekTo(details.seekTime);
        }
      },
    });
  }, []);

  // Keep WebAudio + MediaSession alive across screen lock / tab switch
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      const store = usePlaybackStore.getState();
      if (!store.currentTrack || !store.isPlaying || userPausedRef.current) return;

      void neoAudioGraph.resumeIfNeeded();
      mediaSession.updateMetadata(store.currentTrack);
      mediaSession.updatePlaybackState('playing');

      if (directAudioModeRef.current) {
        const deck = neoAudioGraph.getActiveDeck();
        if (deck && deck.paused && deck.src) {
          setTimeout(() => {
            const latest = usePlaybackStore.getState();
            if (latest.isPlaying && !userPausedRef.current && deck.paused) {
              void neoAudioGraph.resumeIfNeeded();
              void deck.play().catch(() => { });
            }
          }, 120);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, []);

  const [apiReady, setApiReady] = useState(false);
  const [isPlayerReady, setIsPlayerReady] = useState(false);

  const cleanTitle = (title: string) => {
    if (!title) return 'NeoTunes Track';
    return title
      .split(/\s*\|\s*/)[0]!
      .replace(/\s*[([][^)\]]*(official|video|audio|lyric|visualizer)[^)\]]*[)\]]/gi, '')
      .trim() || title.trim();
  };

  // 15-Second Connection Timeout Safeguard
  useEffect(() => {
    if (!['preparing', 'connecting', 'buffering', 'loading'].includes(playbackStatus)) return;
    const timer = setTimeout(() => {
      const store = usePlaybackStore.getState();
      if (['preparing', 'connecting', 'buffering', 'loading'].includes(store.playbackStatus)) {
        console.warn('[UnifiedAudioEngine] Connection timeout (15s limit)');
        store.setPlaybackStatus('error', 'Audio connection timed out. Click Retry or Next.');
        store.setPlaying(false);
      }
    }, 15000);
    return () => clearTimeout(timer);
  }, [playbackStatus]);

  const stopProgressLoop = () => {
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
  };

  const startProgressLoop = () => {
    stopProgressLoop();
    progressIntervalRef.current = setInterval(() => {
      const store = usePlaybackStore.getState();
      const settings = useSettingsStore.getState();
      const activeTrack = store.currentTrack;

      if (directAudioModeRef.current) {
        const deck = neoAudioGraph.getActiveDeck();
        if (deck) {
          const cur = deck.currentTime || 0;
          const dur = Number.isFinite(deck.duration) && deck.duration > 0 ? deck.duration : (store.duration || 0);
          store.setProgress(cur);
          if (dur > 0 && Math.abs(dur - store.duration) > 0.5) {
            store.setDuration(dur);
          }
          if (deck.buffered && deck.buffered.length > 0) {
            store.setBuffered(deck.buffered.end(deck.buffered.length - 1));
          }
          mediaSession.updatePositionState(dur || 1, cur, store.playbackRate || 1);

          // AutoMix / Crossfade pre-trigger before track ends
          if (
            dur > 20 &&
            settings.crossfadeEnabled &&
            (settings.automixEnabled || store.crossfade > 0) &&
            crossfadeTriggeredForTrackRef.current !== activeTrack?.id
          ) {
            const fadeAt = dur - Math.max(2, store.crossfade || settings.crossfadeDuration || 4);
            if (cur >= fadeAt && store.repeatMode !== 'one') {
              crossfadeTriggeredForTrackRef.current = activeTrack?.id || null;
              store.nextTrack();
            }
          }

          if (store.isPlaying && !deck.paused && (store.isLoadingStream || store.playbackStatus !== 'playing')) {
            store.setPlaybackStatus('playing');
          }
          void listeningStatsService.recordTick(activeTrack, !deck.paused, dur, settings.privateSession);
        }
        return;
      }

      const player = playerRef.current;
      if (player && typeof player.getCurrentTime === 'function') {
        const cur = player.getCurrentTime() || 0;
        const dur = typeof player.getDuration === 'function' ? player.getDuration() || 0 : 0;
        const loadedFrac = typeof player.getVideoLoadedFraction === 'function' ? player.getVideoLoadedFraction() : 0;

        store.setProgress(cur);
        if (dur > 0) store.setDuration(dur);
        if (loadedFrac > 0 && dur > 0) store.setBuffered(loadedFrac * dur);
        mediaSession.updatePositionState(dur || 1, cur, store.playbackRate || 1);

        if (store.isLoadingStream || ['buffering', 'connecting', 'preparing'].includes(store.playbackStatus)) {
          store.setPlaybackStatus('playing');
        }
        void listeningStatsService.recordTick(activeTrack, store.isPlaying, dur, settings.privateSession);
      }
    }, 250);
  };

  // Load YouTube IFrame API
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.YT?.Player) {
      setApiReady(true);
      return;
    }

    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) firstScript.parentNode.insertBefore(tag, firstScript);
    else document.head.appendChild(tag);

    window.onYouTubeIframeAPIReady = () => setApiReady(true);
    return () => {
      window.onYouTubeIframeAPIReady = undefined;
    };
  }, []);

  // Initialize single YT.Player with matching origin (fixes postMessage warning)
  useEffect(() => {
    if (!apiReady || playerRef.current || typeof window === 'undefined' || !window.YT?.Player) return;
    const container = document.getElementById(iframeContainerId);
    if (!container) return;

    try {
      playerRef.current = new window.YT.Player(iframeContainerId, {
        height: '0',
        width: '0',
        videoId: '',
        playerVars: {
          autoplay: 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          showinfo: 0,
          iv_load_policy: 3,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            const store = usePlaybackStore.getState();
            event.target.setVolume(store.isMuted ? 0 : store.volume * 100);
            event.target.setPlaybackRate(store.playbackRate);
            setIsPlayerReady(true);
          },
          onStateChange: (event: any) => {
            if (directAudioModeRef.current) return;
            const store = usePlaybackStore.getState();
            const state = event.data;
            const track = store.currentTrack;

            if (state === window.YT.PlayerState.BUFFERING) {
              store.setPlaybackStatus('buffering');
            } else if (state === window.YT.PlayerState.PLAYING) {
              const fullDuration = event.target.getDuration ? event.target.getDuration() : 0;
              if (fullDuration > 0 && fullDuration < 45 && !track?.isFullLength) {
                store.setPlaybackStatus('error', 'Short preview rejected (<45s)');
                store.setStreamType('PREVIEW');
                store.setPlaying(false);
                stopProgressLoop();
                return;
              }
              if (fullDuration > 0) store.setDuration(fullDuration);
              store.setStreamType('FULL');
              store.setPlaybackStatus('playing');
              store.setIsLoadingStream(false);
              errorCountRef.current = 0;

              const mix = estimateTrackMixProfile(track?.id || '', fullDuration || 200, track?.genre || '');
              store.setNerdStats({
                sourceName: 'YouTube Music IFrame',
                codec: 'Opus / AAC (Adaptive)',
                container: 'YouTube DASH',
                bitrateKbps: 160,
                sampleRateHz: 48000,
                bitDepth: 16,
                channels: 2,
                isLossless: false,
                engineMode: 'youtube',
                automixActive: useSettingsStore.getState().automixEnabled,
                bpm: track?.bpm || mix.bpm,
                camelotKey: track?.camelotKey || `${mix.camelot.num}${mix.camelot.letter}`,
              });
              store.setDiagnostics({
                trackId: track?.id || null,
                provider: 'YouTube Music IFrame',
                sourceId: track?.sourceId || null,
                duration: fullDuration,
                currentTime: event.target.getCurrentTime ? event.target.getCurrentTime() : 0,
                playbackState: 'playing',
                validationResult: `VERIFIED (${Math.floor(fullDuration)}s)`,
                streamType: 'FULL',
              });
              startProgressLoop();
            } else if (state === window.YT.PlayerState.PAUSED) {
              if (
                typeof document !== 'undefined' &&
                document.visibilityState === 'hidden' &&
                store.isPlaying &&
                !userPausedRef.current
              ) {
                setTimeout(() => {
                  const latest = usePlaybackStore.getState();
                  if (latest.isPlaying && !userPausedRef.current && !directAudioModeRef.current) {
                    try {
                      event.target?.playVideo?.();
                    } catch { }
                  }
                }, 150);
              } else if (store.isPlaying) {
                store.setPlaybackStatus('paused');
              }
              stopProgressLoop();
            } else if (state === window.YT.PlayerState.CUED) {
              store.setIsLoadingStream(false);
              stopProgressLoop();
            } else if (state === window.YT.PlayerState.ENDED) {
              stopProgressLoop();
              lastLoggedTrackIdRef.current = null;
              if (!store.isAdvancingTrack) store.nextTrack();
            }
          },
          onError: async (event: any) => {
            if (directAudioModeRef.current) return;
            const store = usePlaybackStore.getState();
            const curTrack = store.currentTrack;
            stopProgressLoop();

            if (curTrack && errorCountRef.current === 0) {
              errorCountRef.current += 1;
              store.setPlaybackStatus('loading', `Resolving fallback stream (Code ${event.data})...`);
              try {
                const artistName = getArtistName(curTrack.artists || curTrack.artist);
                const durSec = curTrack.duration || Math.round((curTrack.durationMs || 0) / 1000) || 0;
                const qp = new URLSearchParams({
                  q: `${curTrack.title} ${artistName}`.trim(),
                  title: curTrack.title,
                  artist: artistName,
                  ...(durSec > 0 ? { durationSec: String(Math.round(durSec)) } : {}),
                });
                const res = await fetch(`/api/youtube/search?${qp.toString()}`);
                if (res.ok) {
                  const data = await res.json();
                  const altId = data.videoId;
                  if (altId && altId.length === 11 && altId !== curTrack.sourceId) {
                    store.cacheStreamSource(curTrack.id, altId);
                    playerRef.current?.loadVideoById(altId);
                    return;
                  }
                }
              } catch { }
            }
            store.setPlaybackStatus('error', `Playback error (${event.data}). Click Next or Retry.`);
            store.setIsLoadingStream(false);
            store.setPlaying(false);
          },
        },
      });
    } catch (err) {
      console.warn('[YouTubePlayer] Init failed:', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiReady]);

  // Attach direct Web Audio deck listeners once (covers decks A, B, and unattached bypass fallback deck)
  useEffect(() => {
    neoAudioGraph.ensureInitialized();
    const decks = neoAudioGraph.getDecks();
    const cleanups: Array<() => void> = [];

    decks.forEach((deck) => {
      if (!deck) return;
      const isMine = () => directAudioModeRef.current && neoAudioGraph.getActiveDeck() === deck;

      const onMeta = () => {
        if (!isMine()) return;
        if (Number.isFinite(deck.duration) && deck.duration > 0) {
          usePlaybackStore.getState().setDuration(deck.duration);
        }
      };
      const onPlay = () => {
        if (!isMine()) return;
        const store = usePlaybackStore.getState();
        store.setPlaybackStatus('playing');
        store.setIsLoadingStream(false);
        if (store.currentTrack) {
          mediaSession.updateMetadata(store.currentTrack);
          mediaSession.updatePlaybackState('playing');
          notifyAndroidBackgroundService('start', {
            title: store.currentTrack.title,
            artist: getArtistName(store.currentTrack.artists || store.currentTrack.artist),
            album: typeof store.currentTrack.album === 'object' ? (store.currentTrack.album as any)?.name || 'Single' : store.currentTrack.album || 'Single',
            artworkUrl: getTrackArtwork(store.currentTrack),
            isPlaying: true,
          });
        }
        startProgressLoop();
      };
      const onPause = () => {
        if (!isMine()) return;
        const store = usePlaybackStore.getState();
        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden' &&
          store.isPlaying &&
          !userPausedRef.current &&
          !deck.ended
        ) {
          setTimeout(() => {
            const latest = usePlaybackStore.getState();
            if (latest.isPlaying && !userPausedRef.current && deck.paused && deck.src) {
              void neoAudioGraph.resumeIfNeeded();
              void deck.play().catch(() => { });
            }
          }, 180);
          return;
        }
        if (store.playbackStatus !== 'ended' && store.playbackStatus !== 'idle') {
          store.setPlaybackStatus('paused');
        }
        mediaSession.updatePlaybackState('paused');
        notifyAndroidBackgroundService('update', { isPlaying: false });
        stopProgressLoop();
      };
      const onEnded = () => {
        if (!isMine()) return;
        stopProgressLoop();
        lastLoggedTrackIdRef.current = null;
        const store = usePlaybackStore.getState();
        if (!store.isAdvancingTrack) store.nextTrack();
      };
      const onError = async () => {
        const currentSrc = deck.getAttribute('src') || '';
        if (!isMine() || !currentSrc) return;
        console.warn('[YouTubePlayer] Direct audio error detected:', currentSrc);

        const store = usePlaybackStore.getState();
        const trk = store.currentTrack;
        const ytId = trk
          ? (trk.sourceId && trk.sourceId.length === 11 ? trk.sourceId : '') ||
          (trk.id?.startsWith('yt_') && trk.id.replace('yt_', '').length === 11 ? trk.id.replace('yt_', '') : '') ||
          (trk.id?.startsWith('ytm_') && trk.id.replace('ytm_', '').length === 11 ? trk.id.replace('ytm_', '') : '') ||
          (store.streamCache[trk.id]?.length === 11 ? store.streamCache[trk.id] : '')
          : '';

        // If Android native stream errored, try /api/stream (JioSaavn 320kbps edge fallback) before falling back to IFrame
        if (currentSrc.includes('/_native_audio') && trk && ytId) {
          const proxyUrl = `/api/stream?videoId=${encodeURIComponent(ytId)}&title=${encodeURIComponent(trk.title)}&artist=${encodeURIComponent(getArtistName(trk.artists || trk.artist))}`;
          const proxyOutcome = await neoAudioGraph.loadAndPlay(proxyUrl, {
            playbackRate: store.playbackRate,
            isLocalOrCorsSafe: true,
          });
          if (proxyOutcome.ok) return;
        } else {
          const recovered = await neoAudioGraph.fallbackCurrentToBypass();
          if (recovered) return;
        }

        directAudioModeRef.current = false;
        stopProgressLoop();

        if (trk && trk.source !== 'local' && playerRef.current?.loadVideoById && ytId) {
          playerRef.current.loadVideoById(ytId);
          return;
        }
        store.setPlaybackStatus('error', 'Audio stream failed to play. Click Next or Retry.');
        store.setIsLoadingStream(false);
        store.setPlaying(false);
      };

      deck.addEventListener('loadedmetadata', onMeta);
      deck.addEventListener('play', onPlay);
      deck.addEventListener('pause', onPause);
      deck.addEventListener('ended', onEnded);
      deck.addEventListener('error', onError);

      cleanups.push(() => {
        deck.removeEventListener('loadedmetadata', onMeta);
        deck.removeEventListener('play', onPlay);
        deck.removeEventListener('pause', onPause);
        deck.removeEventListener('ended', onEnded);
        deck.removeEventListener('error', onError);
      });
    });

    return () => cleanups.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Main Track Loader (Addons -> Direct/Cloud/Local WebAudio -> YouTube IFrame)
  useEffect(() => {
    if (!currentTrack) return;
    const requestTrackId = currentTrack.id;
    activeTrackIdRef.current = requestTrackId;
    crossfadeTriggeredForTrackRef.current = null;
    userPausedRef.current = false;
    listeningStatsService.onTrackChanged(currentTrack);
    mediaSession.updateMetadata(currentTrack);

    const loadTrack = async () => {
      const store = usePlaybackStore.getState();
      const settings = useSettingsStore.getState();
      const addons = useAddonsStore.getState().addons;

      let directUrl: string | null = null;
      let resolvedYoutubeId: string | undefined;
      let directSourceName = 'Direct Stream';
      let directCodec = 'AAC / MP3';
      let directContainer = 'Audio';
      let directBitrate: number | null = currentTrack.bitrateKbps ?? 320;
      let directSampleRate: number | null = currentTrack.sampleRateHz ?? neoAudioGraph.getSampleRate() ?? 48000;
      let directBitDepth: number | null = currentTrack.bitDepth ?? 16;
      let directLossless = false;

      // 1. Direct local / cloud / audius / stream URLs
      if (isDirectAudioTrack(currentTrack)) {
        const rawSrc = currentTrack.streamUrl || currentTrack.previewUrl || currentTrack.sourceId || '';
        const src =
          currentTrack.source === 'audius' && rawSrc && !rawSrc.startsWith('http')
            ? `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(rawSrc.replace(/^audius:track:/, ''))}/stream?app_name=NeoTunes`
            : rawSrc;
        if (src.startsWith('blob:') || src.startsWith('data:') || src.startsWith('http://') || src.startsWith('https://')) {
          directUrl = src;
          directSourceName =
            currentTrack.source === 'local'
              ? 'Local File Engine'
              : currentTrack.source === 'audius'
                ? 'Audius Open Lossless / 320k'
                : 'Cloud Audio Locker';
          directCodec = currentTrack.codec || (currentTrack.source === 'audius' ? 'MP3 320' : 'Lossless / PCM');
          directLossless = /\.flac|\.wav|\.alac/i.test(src) || currentTrack.audioQuality === 'FLAC 24-Bit' || currentTrack.audioQuality === 'Hi-Res Lossless';
        } else if (currentTrack.sourceType === 'cloud' && src) {
          try {
            const res = await fetch(`/api/cloud/resolve?filePath=${encodeURIComponent(src)}`);
            if (res.ok) {
              const data = await res.json();
              directUrl = data.url;
              directSourceName = 'Supabase Cloud Locker';
            }
          } catch { }
        }
      }

      // 2. Try user-installed external HTTP Addons before /api/stream
      // (Skip built-in neotunes_open_lossless here because /api/stream already runs strict-verified Archive FLAC + Audius + JioSaavn + SoundCloud in parallel!)
      const externalAddons = addons.filter((a) => a.enabled && a.id !== 'neotunes_open_lossless');
      if (!directUrl && externalAddons.length > 0) {
        const tier = settings.audioQuality === 'very_high' ? 'LOSSLESS' : settings.audioQuality === 'high' ? 'HIGH' : 'LOW';
        const addonHit = await resolveTrackFromAddons(
          externalAddons,
          {
            title: currentTrack.title,
            artist: getArtistName(currentTrack.artists || currentTrack.artist),
            durationSec: currentTrack.duration || Math.round((currentTrack.durationMs || 0) / 1000) || null,
            album: typeof currentTrack.album === 'object' ? (currentTrack.album as any)?.name : currentTrack.album,
          },
          tier
        );
        if (activeTrackIdRef.current !== requestTrackId) return;
        if (addonHit?.stream?.url) {
          directUrl = addonHit.stream.url;
          directSourceName = `Addon: ${addonHit.addon.name}`;
          directCodec = addonHit.stream.codec || addonHit.stream.format || 'FLAC / AAC';
          directContainer = addonHit.stream.format || 'HTTP Stream';
          directBitrate = addonHit.stream.bitrate ?? null;
          directSampleRate = addonHit.stream.sampleRate ?? 44100;
          directBitDepth = addonHit.stream.bitDepth ?? 16;
          directLossless = /flac|alac|wav|lossless/i.test(directCodec);
        }
      }

      // 3. Fast CDN / Stream JSON fast-path + same-origin /api/stream proxy
      let directIsCorsSafe = true;
      let directIsHls = false;
      let directFallbackProxyUrl: string | null = null;
      const targetDurationSec = Math.round(currentTrack.duration || (currentTrack.durationMs || 0) / 1000);
      const isCachedIdDurationCompatible = (cachedId?: string) => {
        if (!cachedId || cachedId.length !== 11) return false;
        if (targetDurationSec <= 0) return true;
        const cachedDur = store.streamCacheDur?.[currentTrack.id] || 0;
        return cachedDur > 0 && Math.abs(cachedDur - targetDurationSec) <= 15;
      };
      if (!directUrl) {
        if (currentTrack.sourceId && currentTrack.sourceId.length === 11) {
          resolvedYoutubeId = currentTrack.sourceId;
        } else if (currentTrack.id?.startsWith('yt_') && currentTrack.id.replace('yt_', '').length === 11) {
          resolvedYoutubeId = currentTrack.id.replace('yt_', '');
        } else if (currentTrack.id?.startsWith('ytm_') && currentTrack.id.replace('ytm_', '').length === 11) {
          resolvedYoutubeId = currentTrack.id.replace('ytm_', '');
        } else if (isCachedIdDurationCompatible(store.streamCache[currentTrack.id])) {
          resolvedYoutubeId = store.streamCache[currentTrack.id];
        }

        const artistForQuery = getArtistName(currentTrack.artists || currentTrack.artist);
        const buildProxyUrl = (vid?: string) => {
          const qp = new URLSearchParams();
          if (vid) qp.set('videoId', vid);
          if (currentTrack.title) qp.set('title', currentTrack.title);
          if (artistForQuery) qp.set('artist', artistForQuery);
          if (targetDurationSec > 0) {
            qp.set('durationSec', String(targetDurationSec));
          }
          return `/api/stream?${qp.toString()}`;
        };

        // Try direct public CDN / Lossless / HLS audio first on non-Android desktop/web so track loads & seeks without serverless proxy overhead
        let serverStreamConfirmedUnavailable = false;
        if (currentTrack.source !== 'local' && !(typeof window !== 'undefined' && (window as any).Capacitor?.Plugins?.AudioDevice)) {
          try {
            const jsonUrl = `${buildProxyUrl(resolvedYoutubeId)}&mode=json`;
            const jsonRes = await fetch(jsonUrl, { signal: AbortSignal.timeout(3400) });
            if (activeTrackIdRef.current !== requestTrackId) return;
            if (jsonRes.ok) {
              const meta = await jsonRes.json();
              if (meta?.url && meta?.directSafe) {
                directUrl = meta.url;
                directIsHls = Boolean(meta.isHls) || /\.m3u8(\?|$)/i.test(String(meta.url));
                directFallbackProxyUrl = directIsHls ? null : buildProxyUrl(resolvedYoutubeId);
                // SoundCloud HLS CDN sends Access-Control-Allow-Origin: *, allowing full WebAudio 10-band EQ & Spatial DSP!
                directIsCorsSafe = directIsHls || Boolean(meta.isLossless);
                directSourceName = meta.qualityLabel || (meta.isLossless ? 'NeoTunes FLAC Lossless' : 'NeoTunes 320k CDN');
                directCodec = meta.isLossless
                  ? 'FLAC 24-bit • Lossless'
                  : directIsHls
                    ? 'AAC 160 • WebAudio HLS'
                    : meta.mimeType?.includes('mp4')
                      ? 'AAC 320 • Direct CDN'
                      : 'MP3 / AAC • Direct CDN';
                directContainer = meta.isLossless ? 'FLAC Audio' : directIsHls ? 'fMP4 HLS Stream' : 'High-Speed Audio CDN';
                directBitrate = Number(meta.bitrateKbps) || (meta.isLossless ? 1100 : directIsHls ? 160 : 320);
                directSampleRate = neoAudioGraph.getSampleRate() ?? 48000;
                directBitDepth = meta.isLossless ? 24 : 16;
                directLossless = Boolean(meta.isLossless);
              }
            } else if (jsonRes.status === 404 && resolvedYoutubeId) {
              serverStreamConfirmedUnavailable = true;
            }
          } catch { }
        }

        if (!directUrl && !resolvedYoutubeId && currentTrack.source !== 'local') {
          if (resolvingIdRef.current !== currentTrack.id) {
            resolvingIdRef.current = currentTrack.id;
            store.setIsLoadingStream(true);
            store.setPlaybackStatus('connecting');
            try {
              const durSec = currentTrack.duration || Math.round((currentTrack.durationMs || 0) / 1000) || 0;
              const q = `${currentTrack.title} ${artistForQuery}`.trim();
              const qp = new URLSearchParams({
                q,
                title: currentTrack.title,
                artist: artistForQuery,
                trackId: currentTrack.id,
                ...(durSec > 0 ? { durationSec: String(Math.round(durSec)) } : {}),
              });
              const res = await fetch(`/api/youtube/search?${qp.toString()}`);
              if (activeTrackIdRef.current !== requestTrackId) return;
              const data = await res.json();
              const vid =
                (data.videoId?.length === 11 ? data.videoId : '') ||
                (data.sourceId?.length === 11 ? data.sourceId : '') ||
                (data.track?.sourceId?.length === 11 ? data.track.sourceId : '');
              if (vid) {
                resolvedYoutubeId = vid;
                store.cacheStreamSource(currentTrack.id, vid, targetDurationSec);
              }
            } catch { }
            resolvingIdRef.current = null;
          }
        }

        if (activeTrackIdRef.current !== requestTrackId) return;

        if (!directUrl && !serverStreamConfirmedUnavailable && currentTrack.source !== 'local' && (resolvedYoutubeId || currentTrack.title.trim())) {
          const nativeHit = resolvedYoutubeId ? await resolveNativeAndroidStream(resolvedYoutubeId) : null;
          if (activeTrackIdRef.current !== requestTrackId) return;
          if (nativeHit?.url && resolvedYoutubeId) {
            directUrl = `/_native_audio?videoId=${encodeURIComponent(resolvedYoutubeId)}`;
            directSourceName = 'NeoTunes Native Audio';
            directCodec = 'AAC-LC • Lock-Screen Safe';
            directContainer = 'MP4 Audio Stream';
            directBitrate = nativeHit.bitrate ? Math.round(nativeHit.bitrate / 1000) : 131;
            directSampleRate = neoAudioGraph.getSampleRate() ?? 48000;
            directBitDepth = 16;
            directLossless = false;
          } else {
            // Also reaches /api/stream for metadata-only tracks (open-provider matches) when YouTube search finds no match
            directUrl = buildProxyUrl(resolvedYoutubeId);
            directSourceName = 'NeoTunes Direct Audio';
            directCodec = 'AAC-LC • Background Safe';
            directContainer = 'MP4 Audio Stream';
            directBitrate = 160;
            directSampleRate = neoAudioGraph.getSampleRate() ?? 48000;
            directBitDepth = 16;
            directLossless = false;
          }
        }
      }

      // 4. Play via NeoTunes WebAudio Dual-Deck Graph (native HTML5 <audio> — keeps playing on screen off!)
      if (directUrl) {
        directAudioModeRef.current = true;
        try {
          playerRef.current?.pauseVideo?.();
        } catch { }

        const fadeSec = settings.crossfadeEnabled ? store.crossfade || settings.crossfadeDuration : 0;
        const prevMix = estimateTrackMixProfile(currentTrack.id, currentTrack.duration || 200, currentTrack.genre || '');
        const nextPlan = planDjTransition(prevMix, prevMix, settings.automixMode, fadeSec, currentTrack.duration || 200);
        const isCorsSafe = directIsCorsSafe;

        store.setNerdStats({
          sourceName: directSourceName,
          codec: directCodec,
          container: directContainer,
          bitrateKbps: directBitrate,
          sampleRateHz: directSampleRate,
          bitDepth: directBitDepth,
          channels: 2,
          isLossless: directLossless,
          engineMode: 'webaudio',
          automixActive: settings.automixEnabled,
          bpm: currentTrack.bpm || prevMix.bpm,
          camelotKey: currentTrack.camelotKey || `${prevMix.camelot.num}${prevMix.camelot.letter}`,
          latencyMs: neoAudioGraph.getLatencyMs(),
        });

        let playOutcome = await neoAudioGraph.loadAndPlay(directUrl, {
          crossfadeSec: settings.automixEnabled ? nextPlan.overlapSec : fadeSec,
          playbackRate: store.playbackRate,
          isLocalOrCorsSafe: isCorsSafe,
          isHls: directIsHls,
        });

        if (activeTrackIdRef.current !== requestTrackId) return;

        // If CDN direct stream or Android /_native_audio proxy failed during load, cascade cleanly to /api/stream
        if (!playOutcome.ok && (directFallbackProxyUrl || (directUrl.includes('/_native_audio') && resolvedYoutubeId))) {
          const durSec = currentTrack.duration || Math.round((currentTrack.durationMs || 0) / 1000) || 0;
          const fallbackProxyUrl =
            directFallbackProxyUrl ||
            `/api/stream?videoId=${encodeURIComponent(resolvedYoutubeId || '')}&title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(getArtistName(currentTrack.artists || currentTrack.artist))}${durSec > 0 ? `&durationSec=${Math.round(durSec)}` : ''}`;
          playOutcome = await neoAudioGraph.loadAndPlay(fallbackProxyUrl, {
            crossfadeSec: fadeSec,
            playbackRate: store.playbackRate,
            isLocalOrCorsSafe: true,
          });
          if (activeTrackIdRef.current !== requestTrackId) return;
          if (playOutcome.ok) {
            store.setNerdStats({
              sourceName: 'NeoTunes Direct Audio',
              codec: 'AAC-LC • Background Safe',
              container: 'MP4 Audio Stream',
              bitrateKbps: 160,
              sampleRateHz: neoAudioGraph.getSampleRate() ?? 48000,
              bitDepth: 16,
              channels: 2,
              isLossless: false,
              engineMode: 'webaudio',
            });
          }
        }

        if (activeTrackIdRef.current !== requestTrackId) return;

        if (playOutcome.ok) {
          if (!usePlaybackStore.getState().isPlaying) {
            neoAudioGraph.getActiveDeck()?.pause();
          }
          return;
        }

        if (currentTrack.source === 'local') {
          usePlaybackStore.getState().setPlaybackStatus('error', playOutcome.error || 'Local audio file could not be played.');
          usePlaybackStore.getState().setIsLoadingStream(false);
          return;
        }
        console.warn('[YouTubePlayer] Direct audio stream failed, falling back to YouTube IFrame:', playOutcome.error);
        directAudioModeRef.current = false;
      }

      // 5. Fallback to YouTube IFrame engine if direct stream unavailable
      directAudioModeRef.current = false;
      neoAudioGraph.getDecks().forEach((d) => d?.pause());

      if (!isPlayerReady || !playerRef.current?.loadVideoById) return;

      let targetId: string | undefined = resolvedYoutubeId;
      if (!targetId) {
        if (currentTrack.sourceId && currentTrack.sourceId.length === 11) {
          targetId = currentTrack.sourceId;
        } else if (currentTrack.id?.startsWith('yt_') && currentTrack.id.replace('yt_', '').length === 11) {
          targetId = currentTrack.id.replace('yt_', '');
        } else if (isCachedIdDurationCompatible(store.streamCache[currentTrack.id])) {
          targetId = store.streamCache[currentTrack.id];
        }
      }

      if (!targetId) {
        if (resolvingIdRef.current === currentTrack.id) return;
        resolvingIdRef.current = currentTrack.id;
        store.setIsLoadingStream(true);
        store.setPlaybackStatus('connecting');

        try {
          const artistName = getArtistName(currentTrack.artists || currentTrack.artist);
          const durSec = currentTrack.duration || Math.round((currentTrack.durationMs || 0) / 1000) || 0;
          const q = `${currentTrack.title} ${artistName}`.trim();
          const qp = new URLSearchParams({
            q,
            title: currentTrack.title,
            artist: artistName,
            trackId: currentTrack.id,
            ...(durSec > 0 ? { durationSec: String(Math.round(durSec)) } : {}),
          });
          const res = await fetch(`/api/youtube/search?${qp.toString()}`);
          if (activeTrackIdRef.current !== requestTrackId) return;

          const data = await res.json();
          const vid =
            (data.videoId?.length === 11 ? data.videoId : '') ||
            (data.sourceId?.length === 11 ? data.sourceId : '') ||
            (data.track?.sourceId?.length === 11 ? data.track.sourceId : '');

          if (vid) {
            targetId = vid;
            store.cacheStreamSource(currentTrack.id, vid, targetDurationSec);
          } else {
            const retryQp = new URLSearchParams({
              q: cleanTitle(currentTrack.title),
              title: cleanTitle(currentTrack.title),
              artist: artistName,
              ...(targetDurationSec > 0 ? { durationSec: String(targetDurationSec) } : {}),
            });
            const retryRes = await fetch(`/api/youtube/search?${retryQp.toString()}`);
            const retryData = await retryRes.json();
            if (retryData.videoId?.length === 11) {
              targetId = retryData.videoId;
              store.cacheStreamSource(currentTrack.id, retryData.videoId, targetDurationSec);
            } else {
              throw new Error('No playable stream matched');
            }
          }
        } catch {
          if (activeTrackIdRef.current !== requestTrackId) return;
          resolvingIdRef.current = null;
          store.setPlaybackStatus('error', 'Unable to resolve audio stream for this track.');
          store.setIsLoadingStream(false);
          return;
        }
        resolvingIdRef.current = null;
      }

      if (activeTrackIdRef.current !== requestTrackId || !targetId) return;

      const currentData = playerRef.current.getVideoData ? playerRef.current.getVideoData() : null;
      const loadedVid = currentData?.video_id;

      if (loadedVid !== targetId) {
        if (usePlaybackStore.getState().isPlaying) {
          playerRef.current.loadVideoById(targetId);
        } else {
          playerRef.current.cueVideoById(targetId);
        }
      } else {
        const ytState = playerRef.current.getPlayerState?.() ?? -1;
        if (usePlaybackStore.getState().isPlaying && ytState !== 1 && ytState !== 3) {
          playerRef.current.playVideo();
        } else if (!usePlaybackStore.getState().isPlaying && ytState === 1) {
          playerRef.current.pauseVideo();
        }
      }
    };

    void loadTrack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, isPlayerReady]);

  // Unified Play/Pause toggle for BOTH WebAudio direct deck AND YouTube IFrame
  useEffect(() => {
    if (!currentTrack) return;
    if (!isPlaying) {
      userPausedRef.current = true;
      mediaSession.updatePlaybackState('paused');
      notifyAndroidBackgroundService('update', { isPlaying: false });
    } else {
      userPausedRef.current = false;
      mediaSession.updateMetadata(currentTrack);
      mediaSession.updatePlaybackState('playing');
      notifyAndroidBackgroundService('start', {
        title: currentTrack.title,
        artist: getArtistName(currentTrack.artists || currentTrack.artist),
        album: typeof currentTrack.album === 'object' ? (currentTrack.album as any)?.name || 'Single' : currentTrack.album || 'Single',
        artworkUrl: getTrackArtwork(currentTrack),
        isPlaying: true,
      });
    }

    if (directAudioModeRef.current) {
      const deck = neoAudioGraph.getActiveDeck();
      if (!deck) return;
      if (isPlaying) {
        void neoAudioGraph.resumeIfNeeded();
        deck.play().catch(() => { });
        startProgressLoop();
      } else {
        deck.pause();
        stopProgressLoop();
      }
      return;
    }

    const player = playerRef.current;
    if (!player || typeof player.playVideo !== 'function') return;
    try {
      if (isPlaying) {
        player.playVideo();
        startProgressLoop();
      } else {
        player.pauseVideo();
        stopProgressLoop();
      }
    } catch { }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  // Volume & Rate sync to YT player
  useEffect(() => {
    const player = playerRef.current;
    if (player?.setVolume) player.setVolume(isMuted ? 0 : volume * 100);
  }, [volume, isMuted]);

  useEffect(() => {
    const player = playerRef.current;
    if (player?.setPlaybackRate) player.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  // Unified Seek Handler (called by store.seekTo & ProgressBar)
  useEffect(() => {
    const onSeek = (e: Event) => {
      const time = (e as CustomEvent<{ time: number }>).detail?.time;
      if (typeof time !== 'number' || Number.isNaN(time)) return;

      if (directAudioModeRef.current) {
        const deck = neoAudioGraph.getActiveDeck();
        if (deck) deck.currentTime = time;
      } else if (playerRef.current?.seekTo) {
        playerRef.current.seekTo(time, true);
      }
    };
    window.addEventListener('seek-track', onSeek);
    return () => window.removeEventListener('seek-track', onSeek);
  }, []);

  // History logging (honors Private Session & passes safe object format)
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (useSettingsStore.getState().privateSession) return;
    if (lastLoggedTrackIdRef.current === currentTrack.id) return;
    lastLoggedTrackIdRef.current = currentTrack.id;

    fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId: currentTrack.id, track: currentTrack }),
    })
      .then((res) => {
        if (res.ok) queryClient.invalidateQueries({ queryKey: ['history'] });
      })
      .catch(() => { });
  }, [currentTrack, isPlaying, queryClient]);

  return (
    <div className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 overflow-hidden opacity-0">
      <div id={iframeContainerId} />
    </div>
  );
}
