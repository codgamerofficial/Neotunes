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

  const [apiReady, setApiReady] = useState(false);
  const [isPlayerReady, setIsPlayerReady] = useState(false);

  const cleanTitle = (title: string) => {
    if (!title) return 'NeoTunes Track';
    return title.split('_')[0].split('ft.')[0].split('(Official')[0].split('|')[0].trim();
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
          mediaSession.updatePositionState(dur || 1, cur);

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
        mediaSession.updatePositionState(dur || 1, cur);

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
              if (store.isPlaying) store.setPlaybackStatus('paused');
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
                const query = `${curTrack.title} ${getArtistName(curTrack.artists || curTrack.artist)}`;
                const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
                if (res.ok) {
                  const data = await res.json();
                  const altId = data.videoId;
                  if (altId && altId.length === 11 && altId !== curTrack.sourceId) {
                    store.cacheStreamSource(curTrack.id, altId);
                    playerRef.current?.loadVideoById(altId);
                    return;
                  }
                }
              } catch {}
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
        startProgressLoop();
      };
      const onPause = () => {
        if (!isMine()) return;
        const store = usePlaybackStore.getState();
        if (store.playbackStatus !== 'ended' && store.playbackStatus !== 'idle') {
          store.setPlaybackStatus('paused');
        }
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
        if (!isMine() || !deck.getAttribute('src')) return;
        console.warn('[YouTubePlayer] Direct audio error detected, attempting bypass recovery...');
        const recovered = await neoAudioGraph.fallbackCurrentToBypass();
        if (recovered) return;

        const store = usePlaybackStore.getState();
        const trk = store.currentTrack;
        directAudioModeRef.current = false;
        stopProgressLoop();

        if (trk && trk.source !== 'local' && playerRef.current?.loadVideoById) {
          const ytId =
            (trk.sourceId && trk.sourceId.length === 11 ? trk.sourceId : '') ||
            (trk.id?.startsWith('yt_') && trk.id.replace('yt_', '').length === 11 ? trk.id.replace('yt_', '') : '') ||
            (store.streamCache[trk.id]?.length === 11 ? store.streamCache[trk.id] : '');
          if (ytId) {
            playerRef.current.loadVideoById(ytId);
            return;
          }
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
    listeningStatsService.onTrackChanged(currentTrack);

    const loadTrack = async () => {
      const store = usePlaybackStore.getState();
      const settings = useSettingsStore.getState();
      const addons = useAddonsStore.getState().addons;

      let directUrl: string | null = null;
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
          } catch {}
        }
      }

      // 2. Try enabled NeoTunes HTTP Addons before YouTube (matches NeoTunes SourceRegistry priority!)
      if (!directUrl && addons.some((a) => a.enabled)) {
        const tier = settings.audioQuality === 'very_high' ? 'LOSSLESS' : settings.audioQuality === 'high' ? 'HIGH' : 'LOW';
        const addonHit = await resolveTrackFromAddons(
          addons,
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

      // 3. Play via NeoTunes WebAudio Dual-Deck Graph if direct audio URL resolved
      if (directUrl) {
        directAudioModeRef.current = true;
        try {
          playerRef.current?.pauseVideo?.();
        } catch {}

        const fadeSec = settings.crossfadeEnabled ? store.crossfade || settings.crossfadeDuration : 0;
        const prevMix = estimateTrackMixProfile(currentTrack.id, currentTrack.duration || 200, currentTrack.genre || '');
        const nextPlan = planDjTransition(prevMix, prevMix, settings.automixMode, fadeSec, currentTrack.duration || 200);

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

        const playOutcome = await neoAudioGraph.loadAndPlay(directUrl, {
          crossfadeSec: settings.automixEnabled ? nextPlan.overlapSec : fadeSec,
          playbackRate: store.playbackRate,
          isLocalOrCorsSafe: true,
        });

        if (activeTrackIdRef.current !== requestTrackId) return;

        if (playOutcome.ok) {
          if (!usePlaybackStore.getState().isPlaying) {
            neoAudioGraph.getActiveDeck()?.pause();
          }
          return;
        }

        // If direct/addon stream failed to decode or play, fall back cleanly to YouTube IFrame unless purely local file
        if (currentTrack.source === 'local') {
          usePlaybackStore.getState().setPlaybackStatus('error', playOutcome.error || 'Local audio file could not be played.');
          usePlaybackStore.getState().setIsLoadingStream(false);
          return;
        }
        console.warn('[YouTubePlayer] Direct/addon audio failed, falling back to YouTube IFrame:', playOutcome.error);
        directAudioModeRef.current = false;
      }

      // 4. Otherwise fall back to YouTube IFrame engine
      directAudioModeRef.current = false;
      neoAudioGraph.getDecks().forEach((d) => d?.pause());

      if (!isPlayerReady || !playerRef.current?.loadVideoById) return;

      let targetId: string | undefined;
      if (currentTrack.sourceId && currentTrack.sourceId.length === 11) {
        targetId = currentTrack.sourceId;
      } else if (currentTrack.id?.startsWith('yt_') && currentTrack.id.replace('yt_', '').length === 11) {
        targetId = currentTrack.id.replace('yt_', '');
      } else if (store.streamCache[currentTrack.id]?.length === 11) {
        targetId = store.streamCache[currentTrack.id];
      }

      if (!targetId) {
        if (resolvingIdRef.current === currentTrack.id) return;
        resolvingIdRef.current = currentTrack.id;
        store.setIsLoadingStream(true);
        store.setPlaybackStatus('connecting');

        try {
          const artistName = getArtistName(currentTrack.artists || currentTrack.artist);
          const q = `${currentTrack.title} ${artistName}`.trim();
          const res = await fetch(
            `/api/youtube/search?q=${encodeURIComponent(q)}&title=${encodeURIComponent(currentTrack.title)}&artist=${encodeURIComponent(artistName)}&trackId=${encodeURIComponent(currentTrack.id)}`
          );
          if (activeTrackIdRef.current !== requestTrackId) return;

          const data = await res.json();
          const vid =
            (data.videoId?.length === 11 ? data.videoId : '') ||
            (data.sourceId?.length === 11 ? data.sourceId : '') ||
            (data.track?.sourceId?.length === 11 ? data.track.sourceId : '');

          if (vid) {
            targetId = vid;
            store.cacheStreamSource(currentTrack.id, vid);
          } else {
            const retryRes = await fetch(`/api/youtube/search?q=${encodeURIComponent(cleanTitle(currentTrack.title))}`);
            const retryData = await retryRes.json();
            if (retryData.videoId?.length === 11) {
              targetId = retryData.videoId;
              store.cacheStreamSource(currentTrack.id, retryData.videoId);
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
    if (directAudioModeRef.current) {
      const deck = neoAudioGraph.getActiveDeck();
      if (!deck) return;
      if (isPlaying) {
        void neoAudioGraph.resumeIfNeeded();
        deck.play().catch(() => {});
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
    } catch {}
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
      .catch(() => {});
  }, [currentTrack, isPlaying, queryClient]);

  return (
    <div className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 overflow-hidden opacity-0">
      <div id={iframeContainerId} />
    </div>
  );
}
