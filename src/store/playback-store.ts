import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Track, getArtistName } from '../types';
import { canonicalSongKey, isSpamOrPromoTitle } from '@/lib/searchEngine/normalizer';
import { safeStateStorage } from '@/utils/safePersistStorage';

function sanitizeQueueTracks(tracks: Track[], alwaysKeepId?: string): Track[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const out: Track[] = [];
  for (const t of tracks) {
    if (!t || !t.id || !t.title) continue;
    const isKeep = t.id === alwaysKeepId || t.canonicalId === alwaysKeepId;
    const artist = getArtistName(t.artists || t.artist);
    if (!isKeep && isSpamOrPromoTitle(t.title, artist)) continue;
    const canonId = t.canonicalId || t.id;
    const songKey = canonicalSongKey(t.title);
    const ver = /\b(acoustic|live|remix|lofi|lo-fi|unplugged)\b/i.exec(t.title)?.[1]?.toLowerCase() || '';
    const dedupKey = songKey ? `${songKey}::${ver}` : '';

    if (seenIds.has(canonId)) continue;
    if (!isKeep && dedupKey && seenKeys.has(dedupKey) && (t.id.startsWith('yt_') || artist === 'YouTube')) {
      continue;
    }
    seenIds.add(canonId);
    if (dedupKey) seenKeys.add(dedupKey);
    out.push(t);
  }
  return out;
}

export type PlaybackStatus =
  | 'idle'
  | 'resolving'
  | 'validating'
  | 'loading'
  | 'preparing'
  | 'connecting'
  | 'buffering'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'seeking'
  | 'ended'
  | 'error';

export type StreamType = 'FULL' | 'PREVIEW' | null;

export interface NerdStatsSnapshot {
  sourceName: string;
  codec: string;
  container: string;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  channels: number;
  isLossless: boolean;
  engineMode: 'webaudio' | 'youtube' | 'idle';
  automixActive: boolean;
  bpm: number | null;
  camelotKey: string | null;
  bufferSec: number;
  latencyMs: number | null;
}

export interface StreamDiagnostics {
  trackId: string | null;
  provider: string;
  sourceId: string | null;
  duration: number;
  currentTime: number;
  playbackState: PlaybackStatus;
  validationResult: string;
  streamType: StreamType;
}

interface PlaybackState {
  isPlaying: boolean;
  isLoadingStream: boolean;
  playbackStatus: PlaybackStatus;
  playbackError: string | null;
  streamType: StreamType;
  diagnostics: StreamDiagnostics;
  currentTrack: Track | null;
  queue: Track[];
  history: Track[];
  volume: number;
  isMuted: boolean;
  progress: number;
  progressUpdatedAt: number;
  buffered: number;
  duration: number;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  playbackRate: number;
  cinemaMode: boolean;
  splitView: boolean;
  miniPlayer: boolean;
  proMode: boolean;
  audioDiagnostics: boolean;
  streamCache: Record<string, string>;
  streamCacheDur: Record<string, number>;
  seekNonce: number;
  nerdStats: NerdStatsSnapshot;

  // Soundstage DSP & Equalizer
  crossfade: number; // 0 to 12 seconds
  eqPreset: string; // 'Flat', 'Bass Boost', 'Vocal Boost', etc.
  eqGains: number[]; // 10 band values in dB [-12 to 12]
  soundstageMode: string;
  sleepTimerEndTime: number | null;
  sleepTimerMinutes: number | null;
  audioQuality: 'auto' | 'normal' | 'high' | 'very_high' | 'lossless';
  activeDeviceId: string;
  smartQueueEnabled: boolean;
  autoplayEnabled: boolean;
  autoplayFilter: string;
  autoplayMode: 'personal_mix' | 'artist_radio' | 'discovery';
  diversityLevel: 'familiar' | 'balanced' | 'discovery';
  isAdvancingTrack: boolean;
  autoplayQueue: Track[];
  lastAutoplayTrackId: string | null;
  sessionPlayedIds: string[];
  sessionSkippedIds: string[];

  // Actions
  setPlaybackStatus: (status: PlaybackStatus, error?: string | null) => void;
  setStreamType: (type: StreamType) => void;
  setDiagnostics: (diag: Partial<StreamDiagnostics>) => void;
  setPlaying: (playing: boolean) => void;
  setIsLoadingStream: (loading: boolean) => void;
  setCurrentTrack: (track: Track | null) => void;
  setQueue: (tracks: Track[]) => void;
  addToQueue: (track: Track) => void;
  addNext: (track: Track) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (trackId: string) => void;
  shuffleQueue: () => void;
  clearQueue: () => void;
  clearHistory: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setProgress: (progress: number) => void;
  seekTo: (seconds: number) => void;
  setBuffered: (buffered: number) => void;
  setDuration: (duration: number) => void;
  setShuffle: (shuffle: boolean) => void;
  setRepeatMode: (mode: 'off' | 'all' | 'one') => void;
  setPlaybackRate: (rate: number) => void;
  setNerdStats: (patch: Partial<NerdStatsSnapshot>) => void;
  setCrossfade: (seconds: number) => void;
  setEqPreset: (presetName: string, gains: number[]) => void;
  setEqGain: (bandIndex: number, dB: number) => void;
  setSoundstageMode: (mode: string) => void;
  setSleepTimer: (minutes: number | null) => void;
  setAudioQuality: (quality: 'auto' | 'normal' | 'high' | 'very_high' | 'lossless') => void;
  setActiveDeviceId: (id: string) => void;
  setSmartQueueEnabled: (enabled: boolean) => void;
  setAutoplayEnabled: (enabled: boolean) => void;
  setAutoplayFilter: (filter: string) => void;
  setAutoplayMode: (mode: 'personal_mix' | 'artist_radio' | 'discovery') => void;
  setDiversityLevel: (level: 'familiar' | 'balanced' | 'discovery') => void;
  setIsAdvancingTrack: (advancing: boolean) => void;
  setAutoplayQueue: (tracks: Track[]) => void;
  addToAutoplayQueue: (track: Track) => void;
  removeFromAutoplayQueue: (trackId: string) => void;
  recordSessionPlayed: (trackId: string) => void;
  recordSessionSkipped: (trackId: string) => void;
  playTrack: (track: Track, newQueue?: Track[]) => void;
  prefetchStream: (track: Track) => Promise<void>;
  cacheStreamSource: (trackId: string, sourceId: string, durationSec?: number) => void;
  setCinemaMode: (cinema: boolean) => void;
  setSplitView: (split: boolean) => void;
  setMiniPlayer: (mini: boolean) => void;
  setProMode: (pro: boolean) => void;
  setAudioDiagnostics: (diag: boolean) => void;
}

export const usePlaybackStore = create<PlaybackState>()(
  persist(
    (set, get) => ({
      isPlaying: false,
      isLoadingStream: false,
      playbackStatus: 'idle',
      playbackError: null,
      currentTrack: null,
      queue: [],
      history: [],
      volume: 1,
      isMuted: false,
      progress: 0,
      progressUpdatedAt: 0,
      buffered: 0,
      duration: 0,
      shuffle: false,
      repeatMode: 'off',
      playbackRate: 1,
      cinemaMode: false,
      splitView: false,
      miniPlayer: false,
      proMode: true,
      audioDiagnostics: false,
      streamCache: {},
      streamCacheDur: {},
      streamType: 'FULL',
      seekNonce: 0,
      nerdStats: {
        sourceName: 'YouTube Music',
        codec: 'Opus',
        container: 'WebM / IFrame',
        bitrateKbps: 160,
        sampleRateHz: 48000,
        bitDepth: 16,
        channels: 2,
        isLossless: false,
        engineMode: 'idle',
        automixActive: false,
        bpm: null,
        camelotKey: null,
        bufferSec: 0,
        latencyMs: null,
      },

      // Enterprise Defaults
      crossfade: 3,
      eqPreset: 'Flat',
      eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      soundstageMode: 'Concert Hall',
      sleepTimerEndTime: null,
      sleepTimerMinutes: null,
      audioQuality: 'very_high',
      activeDeviceId: 'local',
      smartQueueEnabled: true,
      autoplayEnabled: true,
      autoplayFilter: 'All',
      autoplayMode: 'personal_mix',
      diversityLevel: 'balanced',
      isAdvancingTrack: false,
      autoplayQueue: [],
      lastAutoplayTrackId: null,
      sessionPlayedIds: [],
      sessionSkippedIds: [],

      diagnostics: {
        trackId: null,
        provider: 'YouTube Embedded Player',
        sourceId: null,
        duration: 0,
        currentTime: 0,
        playbackState: 'idle',
        validationResult: 'PASSED (Full Stream >= 60s)',
        streamType: 'FULL',
      },

      setStreamType: (streamType) => set({ streamType }),
      setDiagnostics: (diag) => set((state) => ({ diagnostics: { ...state.diagnostics, ...diag } })),
      setCinemaMode: (cinemaMode) => set({ cinemaMode }),
      setSplitView: (splitView) => set({ splitView }),
      setMiniPlayer: (miniPlayer) => set({ miniPlayer }),
      setProMode: (proMode) => set({ proMode }),
      setAudioDiagnostics: (audioDiagnostics) => set({ audioDiagnostics }),
      setCrossfade: (crossfade) => set({ crossfade }),
      setAudioQuality: (audioQuality) => set({ audioQuality }),
      setActiveDeviceId: (activeDeviceId) => set({ activeDeviceId }),
      setSmartQueueEnabled: (smartQueueEnabled) => set({ smartQueueEnabled }),
      setAutoplayEnabled: (autoplayEnabled) => set({ autoplayEnabled }),
      setAutoplayFilter: (autoplayFilter) => set({ autoplayFilter }),
      setAutoplayMode: (autoplayMode) => set({ autoplayMode }),
      setDiversityLevel: (diversityLevel) => set({ diversityLevel }),
      setIsAdvancingTrack: (isAdvancingTrack) => set({ isAdvancingTrack }),
      setAutoplayQueue: (autoplayQueue) => set({ autoplayQueue }),
      addToAutoplayQueue: (track) => {
        const current = get().autoplayQueue;
        if (!current.some((t) => t.id === track.id)) {
          set({ autoplayQueue: [...current, track] });
        }
      },
      removeFromAutoplayQueue: (trackId) => {
        set({ autoplayQueue: get().autoplayQueue.filter((t) => t.id !== trackId) });
      },
      recordSessionPlayed: (trackId) => {
        if (!trackId) return;
        const current = get().sessionPlayedIds;
        if (!current.includes(trackId)) {
          set({ sessionPlayedIds: [...current, trackId].slice(-60) });
        }
      },
      recordSessionSkipped: (trackId) => {
        if (!trackId) return;
        const current = get().sessionSkippedIds;
        if (!current.includes(trackId)) {
          set({ sessionSkippedIds: [...current, trackId].slice(-60) });
        }
      },
      setSoundstageMode: (soundstageMode) => set({ soundstageMode }),

      setEqPreset: (presetName, gains) => set({ eqPreset: presetName, eqGains: gains }),
      setEqGain: (bandIndex, dB) => {
        const gains = [...get().eqGains];
        gains[bandIndex] = dB;
        set({ eqPreset: 'Custom', eqGains: gains });
      },

      setSleepTimer: (minutes) => {
        if (minutes === -1) {
          set({ sleepTimerMinutes: -1, sleepTimerEndTime: null });
        } else if (!minutes || minutes <= 0) {
          set({ sleepTimerMinutes: null, sleepTimerEndTime: null });
        } else {
          const endTime = Date.now() + minutes * 60 * 1000;
          set({ sleepTimerMinutes: minutes, sleepTimerEndTime: endTime });
        }
      },

      setNerdStats: (patch) =>
        set((state) => ({ nerdStats: { ...state.nerdStats, ...patch } })),

      setPlaybackStatus: (status, error = null) => {
        const isPlaying = status === 'playing' ? true : (['paused', 'ended', 'idle', 'error'].includes(status) ? false : get().isPlaying);
        const isLoadingStream = ['loading', 'preparing', 'connecting', 'buffering'].includes(status);
        set({
          playbackStatus: status,
          isPlaying,
          isLoadingStream,
          playbackError: error,
        });
      },

      setPlaying: (playing) => {
        const status = playing ? 'playing' : 'paused';
        get().setPlaybackStatus(status);
      },

      setIsLoadingStream: (isLoadingStream) => {
        set({ isLoadingStream });
        if (isLoadingStream && get().playbackStatus !== 'loading' && get().playbackStatus !== 'preparing') {
          set({ playbackStatus: 'buffering' });
        }
      },

      setCurrentTrack: (track) => {
        if (!track) {
          set({
            currentTrack: null,
            progress: 0,
            progressUpdatedAt: typeof performance !== 'undefined' ? performance.now() : 0,
            buffered: 0,
          });
          return;
        }

        const canonicalId = track.canonicalId || track.id;
        const albumObj =
          track.album && typeof track.album === 'object'
            ? (track.album as { name?: string; coverUrl?: string })
            : null;
        const artworkUrl = track.artworkUrl || track.coverUrl || albumObj?.coverUrl || '';
        const artistName = Array.isArray(track.artists)
          ? track.artists.join(', ')
          : typeof track.artist === 'object' && track.artist !== null
            ? track.artist.name || 'Artist'
            : track.artist || 'Artist';
        const albumName =
          typeof track.album === 'object' && track.album !== null
            ? track.album.name || 'NeoTunes Single'
            : track.album || 'NeoTunes Single';

        const normalized: Track = {
          ...track,
          id: canonicalId,
          canonicalId,
          artworkUrl,
          coverUrl: artworkUrl,
          artist: artistName,
          artists: Array.isArray(track.artists) && track.artists.length > 0 ? track.artists : [artistName],
          album: albumName,
        };

        set({
          currentTrack: normalized,
          progress: 0,
          progressUpdatedAt: typeof performance !== 'undefined' ? performance.now() : 0,
          buffered: 0,
          playbackError: null,
        });

        const currentHistory = get().history.filter((t) => (t.canonicalId || t.id) !== canonicalId);
        set({ history: [normalized, ...currentHistory].slice(0, 50) });

        if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
          try {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: normalized.title,
              artist: artistName,
              album: albumName,
              artwork: artworkUrl ? [{ src: artworkUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
            });
          } catch { }
        }
      },

      setQueue: (queue) => set({ queue: sanitizeQueueTracks(queue) }),

      addToQueue: (track) => {
        const queue = get().queue;
        if (!queue.find((t) => t.id === track.id)) {
          set({ queue: [...queue, track] });
        }
      },

      addNext: (track) => {
        const { queue, currentTrack } = get();
        if (!currentTrack) {
          set({ queue: [track] });
          return;
        }
        const currentIndex = queue.findIndex((t) => t.id === currentTrack.id);
        const filteredQueue = queue.filter((t) => t.id !== track.id);
        const insertIndex = currentIndex >= 0 ? currentIndex + 1 : filteredQueue.length;
        filteredQueue.splice(insertIndex, 0, track);
        set({ queue: filteredQueue });
      },

      reorderQueue: (fromIndex, toIndex) => {
        const queue = [...get().queue];
        if (fromIndex < 0 || fromIndex >= queue.length || toIndex < 0 || toIndex >= queue.length) return;
        const [moved] = queue.splice(fromIndex, 1);
        if (!moved) return;
        queue.splice(toIndex, 0, moved);
        set({ queue });
      },

      removeFromQueue: (trackId) => {
        set({ queue: get().queue.filter((t) => t.id !== trackId) });
      },

      shuffleQueue: () => {
        const { queue, currentTrack } = get();
        if (queue.length <= 1) return;
        const head = currentTrack ? queue.filter((t) => t.id === currentTrack.id) : [];
        const rest = queue.filter((t) => t.id !== currentTrack?.id);
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const current = rest[i];
          const swap = rest[j];
          if (current !== undefined && swap !== undefined) {
            rest[i] = swap;
            rest[j] = current;
          }
        }
        set({ queue: [...head, ...rest] });
      },

      clearQueue: () => set({ queue: [] }),
      clearHistory: () => set({ history: [] }),

      nextTrack: () => {
        const state = get();
        if (state.isAdvancingTrack) return;
        set({ isAdvancingTrack: true });

        try {
          const { queue, history, currentTrack, repeatMode, shuffle, autoplayEnabled, autoplayQueue, sleepTimerMinutes } = get();

          if (sleepTimerMinutes === -1) {
            set({ sleepTimerMinutes: null, sleepTimerEndTime: null, progress: 0 });
            get().setPlaybackStatus('paused');
            return;
          }

          if (repeatMode === 'one' && currentTrack) {
            get().seekTo(0);
            get().setPlaying(true);
            get().setPlaybackStatus('playing');
            return;
          }

          const activeQueue = queue.length > 0 ? queue : history;

          const currentIndex = currentTrack
            ? activeQueue.findIndex((t) => t.id === currentTrack.id)
            : -1;

          let nextIndex = currentIndex + 1;

          if (shuffle && activeQueue.length > 1) {
            const candidates = activeQueue
              .map((_, i) => i)
              .filter((i) => i !== currentIndex);
            nextIndex = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
          } else if (shuffle && activeQueue.length === 1) {
            nextIndex = 0;
          }

          // Case A: Next track exists in activeQueue
          if (activeQueue.length > 0 && nextIndex < activeQueue.length) {
            const target = activeQueue[nextIndex];
            if (target) {
              get().playTrack(target, activeQueue);
              return;
            }
          }

          // Case B: Queue exhausted and repeatMode === 'all'
          if (repeatMode === 'all' && activeQueue.length > 0) {
            const target = activeQueue[0];
            if (target) {
              get().playTrack(target, activeQueue);
              return;
            }
          }

          // Case C: Queue exhausted and pre-fetched autoplay tracks exist
          const [nextAutoplayTrack, ...remainingAutoplay] = autoplayQueue;
          if (autoplayEnabled && nextAutoplayTrack) {
            set({ autoplayQueue: remainingAutoplay, lastAutoplayTrackId: nextAutoplayTrack.id });
            const newQueue = [...queue, nextAutoplayTrack];
            set({ queue: newQueue });
            get().playTrack(nextAutoplayTrack, newQueue);
            return;
          }

          // Case D: Queue is exhausted — trigger 'ended' status for AutoplayCoordinator to fetch smart next track
          set({ progress: 0 });
          get().setPlaybackStatus('ended');
        } finally {
          setTimeout(() => {
            set({ isAdvancingTrack: false });
          }, 350);
        }
      },

      prevTrack: () => {
        const { queue, history, currentTrack, repeatMode, progress } = get();

        // If playing for > 3 seconds, restart current track cleanly
        if (progress > 3) {
          get().seekTo(0);
          return;
        }

        const activeQueue = queue.length > 0 ? queue : history;
        if (activeQueue.length === 0) return;

        const currentIndex = currentTrack
          ? activeQueue.findIndex((t) => t.id === currentTrack.id)
          : -1;

        let prevIndex = currentIndex - 1;

        if (prevIndex < 0) {
          if (repeatMode === 'all') {
            prevIndex = activeQueue.length - 1;
          } else {
            get().seekTo(0);
            return;
          }
        }

        const target = activeQueue[prevIndex];
        if (target) {
          get().playTrack(target, activeQueue);
        }
      },

      setVolume: (volume) => set({ volume }),
      toggleMute: () => set({ isMuted: !get().isMuted }),
      setProgress: (progress) =>
        set({
          progress,
          progressUpdatedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
        }),
      seekTo: (seconds) => {
        const dur = get().duration || 0;
        const clamped = dur > 0 ? Math.max(0, Math.min(seconds, dur)) : Math.max(0, seconds);
        const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        set((s) => ({ progress: clamped, progressUpdatedAt: nowTs, seekNonce: s.seekNonce + 1 }));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('seek-track', { detail: { time: clamped } }));
        }
      },
      setBuffered: (buffered) => set({ buffered }),
      setDuration: (duration) => set({ duration }),
      setShuffle: (shuffle) => set({ shuffle }),
      setRepeatMode: (repeatMode) => set({ repeatMode }),
      setPlaybackRate: (playbackRate) => set({ playbackRate }),

      cacheStreamSource: (trackId, sourceId, durationSec) => {
        set((state) => ({
          streamCache: { ...state.streamCache, [trackId]: sourceId },
          streamCacheDur: {
            ...state.streamCacheDur,
            [trackId]: durationSec && durationSec > 0 ? Math.round(durationSec) : 0,
          },
        }));
      },

      prefetchStream: async (track) => {
        if (!track || !track.id) return;
        const state = get();
        const durSec = Math.round(track.duration || (track.durationMs || 0) / 1000) || 0;
        const cachedId = state.streamCache[track.id];
        const cachedDur = state.streamCacheDur?.[track.id] || 0;
        const cacheValid =
          Boolean(cachedId) &&
          (durSec <= 0 || (cachedDur > 0 && Math.abs(cachedDur - durSec) <= 15));
        if (track.sourceId || cacheValid) return;

        const artistStr =
          typeof track.artist === 'object' && track.artist !== null
            ? track.artist.name
            : track.artist || '';

        try {
          const qp = new URLSearchParams({
            q: `${track.title} ${artistStr}`.trim(),
            title: track.title,
            artist: artistStr,
            trackId: track.id,
            ...(durSec > 0 ? { durationSec: String(durSec) } : {}),
          });
          const res = await fetch(`/api/youtube/search?${qp.toString()}`);
          const data = await res.json();
          const vid =
            data.videoId ||
            data.sourceId ||
            data.track?.sourceId ||
            (Array.isArray(data) && data[0]?.id) ||
            data.items?.[0]?.id?.videoId;
          if (vid) {
            get().cacheStreamSource(track.id, vid, durSec);
          }
        } catch { }
      },

      playTrack: (track, newQueue) => {
        const state = get();
        let targetTrack = { ...track };
        const durSec = Math.round(targetTrack.duration || (targetTrack.durationMs || 0) / 1000) || 0;
        const cachedSourceId = state.streamCache[track.id];
        const cachedDur = state.streamCacheDur?.[track.id] || 0;
        const cacheMatchesDuration =
          Boolean(cachedSourceId) &&
          (durSec <= 0 || (cachedDur > 0 && Math.abs(cachedDur - durSec) <= 15));

        if (!targetTrack.sourceId && cachedSourceId && cacheMatchesDuration) {
          targetTrack.sourceId = cachedSourceId;
        }

        if (newQueue && newQueue.length > 0) {
          const cleaned = sanitizeQueueTracks(newQueue, targetTrack.canonicalId || targetTrack.id);
          set({ queue: cleaned.length > 0 ? cleaned : [targetTrack] });
        } else {
          const existingQueue = state.queue;
          if (!existingQueue.find((t) => t.id === targetTrack.id)) {
            set({ queue: [...existingQueue, targetTrack] });
          }
        }

        get().setCurrentTrack(targetTrack);
        if (targetTrack.id) get().recordSessionPlayed(targetTrack.id);
        if (targetTrack.canonicalId) get().recordSessionPlayed(targetTrack.canonicalId);

        set({ isPlaying: true });
        get().setPlaybackStatus('preparing');

        const activeQueue = newQueue || state.queue;
        const currentIndex = activeQueue.findIndex((t) => t.id === targetTrack.id);
        const nextCandidate = currentIndex >= 0 ? activeQueue[currentIndex + 1] : undefined;
        if (nextCandidate) {
          get().prefetchStream(nextCandidate);
        }
      },
    }),
    {
      name: 'neotunes-playback-storage',
      version: 3,
      storage: createJSONStorage(() => safeStateStorage),
      migrate: (persistedState: unknown, version: number) => {
        if (persistedState && typeof persistedState === 'object' && version < 3) {
          const persisted = persistedState as {
            streamCache?: Record<string, string>;
            queue?: unknown;
            history?: unknown;
            [key: string]: unknown;
          };
          const staleDerivedIds = new Set<string>(Object.keys(persisted.streamCache || {}));
          const stripStaleDerivedSourceId = (t: Track): Track => {
            if (!t || typeof t !== 'object') return t;
            const id = String(t.id || '');
            const isNativeYouTube =
              t.source === 'youtube' ||
              id.startsWith('yt_') ||
              id.startsWith('ytm_') ||
              id.startsWith('yt-');
            const isDirectProvider =
              t.source === 'local' ||
              t.source === 'cloud' ||
              t.source === 'addon' ||
              t.source === 'audius';
            if (isNativeYouTube || isDirectProvider) return t;
            const hasElevenCharYtSource =
              typeof t.sourceId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(t.sourceId);
            const isCatalogTrack =
              ['spotify', 'jiosaavn', 'deezer', 'itunes', 'musicbrainz', 'stream', 'other'].includes(
                String(t.source || '')
              ) ||
              id.startsWith('jio_') ||
              id.startsWith('dz_') ||
              id.startsWith('itunes_') ||
              id.startsWith('spotify:');
            // playTrack bakes streamCache[track.id] into track.sourceId, so catalog tracks
            // (and any cached trackId) holding an 11-char YT ID must be cleared to safely revalidate
            if (hasElevenCharYtSource && (isCatalogTrack || staleDerivedIds.has(id))) {
              return { ...t, sourceId: '' };
            }
            return t;
          };
          return {
            ...persisted,
            streamCache: {},
            streamCacheDur: {},
            queue: Array.isArray(persisted.queue)
              ? (persisted.queue as Track[]).map(stripStaleDerivedSourceId)
              : [],
            history: Array.isArray(persisted.history)
              ? (persisted.history as Track[]).map(stripStaleDerivedSourceId)
              : [],
          };
        }
        return persistedState as PlaybackState;
      },
      partialize: (state) => ({
        queue: state.queue,
        history: state.history,
        volume: state.volume,
        repeatMode: state.repeatMode,
        shuffle: state.shuffle,
        streamCache: state.streamCache,
        streamCacheDur: state.streamCacheDur,
        crossfade: state.crossfade,
        eqPreset: state.eqPreset,
        eqGains: state.eqGains,
        soundstageMode: state.soundstageMode,
        audioQuality: state.audioQuality,
        smartQueueEnabled: state.smartQueueEnabled,
        autoplayEnabled: state.autoplayEnabled,
        autoplayMode: state.autoplayMode,
        diversityLevel: state.diversityLevel,
      }),
    }
  )
);
