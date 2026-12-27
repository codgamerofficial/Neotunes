import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  clearTrackFailureHistory,
  fetchSongRadio,
  fetchTrackLyrics,
  fetchUpNextTracks,
  invalidateTrackStreamCache,
  prefetchTrackStreamUrl,
  resolveTrackStream,
} from '@/services/api';
import { refreshSupabaseSession, signOutSupabase } from '@/services/auth';
import { nativeAudioEngine } from '@/services/audioEngine';
import type {
  AccentThemeKey,
  AudioQuality,
  LyricLine,
  RepeatMode,
  SoundPresetKey,
  Track,
  UserPlaylist,
  UserProfile,
} from '@/types/music';

const STORAGE_KEY = 'neotunes_mobile_state_v1';

interface PersistedSlice {
  history: Track[];
  likedTracks: Track[];
  playlists: UserPlaylist[];
  recentSearches: string[];
  accentKey: AccentThemeKey;
  audioQuality: AudioQuality;
  soundPreset: SoundPresetKey;
  spatialMode: boolean;
  autoplay: boolean;
  volume: number;
  lyricsOffsetMs: number;
  lyricsOffsetsByTrack: Record<string, number>;
  profile: UserProfile;
}

interface PlayerState extends PersistedSlice {
  hydrated: boolean;
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  isLoadingStream: boolean;
  isBuffering: boolean;
  progressSec: number;
  durationSec: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackRate: number;
  streamError: string | null;
  streamQualityLabel: string | null;
  lyrics: LyricLine[];
  lyricsProvider: string | null;
  lyricsSynced: boolean;
  lyricsTimingKind: 'syllable' | 'line' | 'plain';
  lyricsLoading: boolean;
  sleepTimerEndAt: number | null;
  sleepEndOfTrack: boolean;
  toastMessage: string | null;
  actionTrack: Track | null;

  hydrate: () => Promise<void>;
  playTrack: (track: Track, contextQueue?: Track[]) => Promise<void>;
  startTrackRadio: (track: Track) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  retryLyrics: () => Promise<void>;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: number) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleLike: (track: Track) => void;
  isLiked: (trackId: string) => boolean;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  clearHistory: () => void;
  addSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  createPlaylist: (name: string, description?: string) => UserPlaylist;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  adjustLyricsOffset: (deltaMs: number) => void;
  resetLyricsOffset: () => void;
  setSleepTimer: (minutes: number | null) => void;
  showToast: (msg: string) => void;
  openTrackActions: (track: Track) => void;
  closeTrackActions: () => void;
  setAccentKey: (key: AccentThemeKey) => void;
  setAudioQuality: (q: AudioQuality) => void;
  setSoundPreset: (preset: SoundPresetKey) => void;
  setSpatialMode: (enabled: boolean) => void;
  setAutoplay: (enabled: boolean) => void;
  updateProfile: (partial: Partial<UserProfile>) => void;
  signOut: () => void;
}

const DEFAULT_PROFILE: UserProfile = {
  name: 'Guest Listener',
  handle: 'guest',
  email: '',
  bio: 'Sign in to sync across Android, Windows, iOS & Web',
  provider: 'guest',
  signedIn: false,
};

let engineSubscribed = false;
let sleepTimeoutId: ReturnType<typeof setTimeout> | null = null;
let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
let persistTimeoutId: ReturnType<typeof setTimeout> | null = null;
let activePlaySession = 0;
const recoveryCountByTrack = new Map<string, number>();
const lastUrlByTrack = new Map<string, string>();
const lyricsDurationRetried = new Set<string>();

function persistSlice(state: PlayerState) {
  if (persistTimeoutId) clearTimeout(persistTimeoutId);
  persistTimeoutId = setTimeout(() => {
    // Cap per-track sync offsets to last 80 entries
    const offsetEntries = Object.entries(state.lyricsOffsetsByTrack || {}).slice(-80);
    const payload: PersistedSlice = {
      history: state.history.slice(0, 40),
      likedTracks: state.likedTracks,
      playlists: state.playlists,
      recentSearches: state.recentSearches.slice(0, 12),
      accentKey: state.accentKey,
      audioQuality: state.audioQuality,
      soundPreset: state.soundPreset,
      spatialMode: state.spatialMode,
      autoplay: state.autoplay,
      volume: state.volume,
      lyricsOffsetMs: state.lyricsOffsetMs,
      lyricsOffsetsByTrack: Object.fromEntries(offsetEntries),
      profile: state.profile,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, 180);
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const ensureAudioEvents = () => {
    if (engineSubscribed) return;
    engineSubscribed = true;

    nativeAudioEngine.setActionHandler((action) => {
      const s = get();
      if (action === 'next') {
        s.nextTrack();
      } else if (action === 'previous') {
        s.prevTrack();
      } else if (action === 'favorite' && s.currentTrack) {
        s.toggleLike(s.currentTrack);
      } else if (action === 'shuffle') {
        s.toggleShuffle();
      }
    });

    nativeAudioEngine.subscribe((status) => {
      const s = get();
      const nextDuration = status.duration > 0 ? status.duration : s.currentTrack?.durationSec || 0;
      if (status.error && s.currentTrack) {
        const failedTrack = s.currentTrack;
        const attempts = recoveryCountByTrack.get(failedTrack.id) ?? 0;
        if (attempts < 3) {
          const nextAttempt = attempts + 1;
          const sessionAtError = activePlaySession;
          const badUrl = lastUrlByTrack.get(failedTrack.id);
          recoveryCountByTrack.set(failedTrack.id, nextAttempt);
          invalidateTrackStreamCache(failedTrack.id, badUrl);
          set({ isLoadingStream: true, isPlaying: false, streamError: null });
          resolveTrackStream(failedTrack, {
            forceProxyFallback: nextAttempt >= 2,
            failedUrl: badUrl,
          })
            .then(async (fallback) => {
              if (activePlaySession !== sessionAtError || get().currentTrack?.id !== failedTrack.id) return;
              if (!fallback) {
                set({
                  isLoadingStream: false,
                  isPlaying: false,
                  streamError: status.error || 'Audio stream unavailable',
                });
                return;
              }
              lastUrlByTrack.set(failedTrack.id, fallback.url);
              await nativeAudioEngine.loadAndPlay(
                failedTrack,
                fallback.url,
                get().playbackRate,
                get().volume,
                fallback.headers,
                {
                  isFavorite: get().likedTracks.some((t) => t.id === failedTrack.id),
                  isShuffled: get().shuffle,
                }
              );
              if (activePlaySession === sessionAtError && get().currentTrack?.id === failedTrack.id) {
                set({
                  isLoadingStream: false,
                  isPlaying: true,
                  streamError: null,
                  streamQualityLabel: fallback.qualityLabel,
                });
              }
            })
            .catch(() => {
              if (activePlaySession === sessionAtError && get().currentTrack?.id === failedTrack.id) {
                set({
                  isLoadingStream: false,
                  isPlaying: false,
                  streamError: status.error || 'Audio playback failed',
                });
              }
            });
          return;
        }
      }

      set({
        isPlaying: status.error ? false : status.playing,
        isBuffering: status.error ? false : status.isBuffering,
        progressSec: Number.isFinite(status.currentTime) ? status.currentTime : s.progressSec,
        durationSec: nextDuration,
        ...(status.error ? { streamError: status.error, isLoadingStream: false } : {}),
      });

      // If real audio duration differs meaningfully from catalog metadata and lyrics are missing/plain, re-fetch once
      if (
        s.currentTrack &&
        status.duration > 10 &&
        !s.lyricsLoading &&
        (!s.lyricsSynced || s.lyrics.length === 0) &&
        !lyricsDurationRetried.has(s.currentTrack.id) &&
        Math.abs(status.duration - (s.currentTrack.durationSec || 0)) > 10
      ) {
        const retriedTrack = { ...s.currentTrack, durationSec: Math.round(status.duration) };
        const sessionAtRetry = activePlaySession;
        lyricsDurationRetried.add(retriedTrack.id);
        fetchTrackLyrics(retriedTrack, true)
          .then((res) => {
            if (
              get().currentTrack?.id === retriedTrack.id &&
              activePlaySession === sessionAtRetry &&
              res.lines.length > 0 &&
              (res.isSynced || get().lyrics.length === 0)
            ) {
              set({
                lyrics: res.lines,
                lyricsProvider: res.providerLabel,
                lyricsSynced: res.isSynced,
                lyricsTimingKind: res.timingKind,
              });
            }
          })
          .catch(() => {});
      }

      if (status.didJustFinish) {
        if (s.sleepEndOfTrack) {
          nativeAudioEngine.pause();
          set({ isPlaying: false, sleepEndOfTrack: false, sleepTimerEndAt: null });
          get().showToast('Sleep timer ended after track');
          return;
        }
        if (s.repeatMode === 'one') {
          nativeAudioEngine.seekTo(0).then(() => nativeAudioEngine.play()).catch(() => {});
        } else {
          get().nextTrack();
        }
      }
    });
  };

  return {
    hydrated: false,
    history: [],
    likedTracks: [],
    playlists: [],
    recentSearches: [],
    accentKey: 'crimson',
    audioQuality: 'lossless',
    soundPreset: 'studio',
    spatialMode: true,
    autoplay: true,
    volume: 1.0,
    lyricsOffsetMs: 0,
    lyricsOffsetsByTrack: {},
    profile: DEFAULT_PROFILE,

    currentTrack: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    isLoadingStream: false,
    isBuffering: false,
    progressSec: 0,
    durationSec: 0,
    shuffle: false,
    repeatMode: 'off',
    playbackRate: 1.0,
    streamError: null,
    streamQualityLabel: null,
    lyrics: [],
    lyricsProvider: null,
    lyricsSynced: false,
    lyricsTimingKind: 'plain',
    lyricsLoading: false,
    sleepTimerEndAt: null,
    sleepEndOfTrack: false,
    toastMessage: null,
    actionTrack: null,

    hydrate: async () => {
      ensureAudioEvents();
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedSlice>;
          const mergedProfile = parsed.profile
            ? { ...DEFAULT_PROFILE, ...parsed.profile }
            : DEFAULT_PROFILE;
          const isLegacyFakeProfile =
            mergedProfile.email === 'listener@neotunes.app' && !mergedProfile.accessToken;
          const restoredProfile = isLegacyFakeProfile ? DEFAULT_PROFILE : mergedProfile;

          set({
            history: Array.isArray(parsed.history) ? parsed.history : [],
            likedTracks: Array.isArray(parsed.likedTracks) ? parsed.likedTracks : [],
            playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
            recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : [],
            accentKey: parsed.accentKey || 'crimson',
            audioQuality: parsed.audioQuality || 'lossless',
            soundPreset: parsed.soundPreset || 'studio',
            spatialMode: parsed.spatialMode ?? true,
            autoplay: parsed.autoplay ?? true,
            volume: typeof parsed.volume === 'number' ? parsed.volume : 1.0,
            lyricsOffsetMs: 0,
            lyricsOffsetsByTrack:
              parsed.lyricsOffsetsByTrack && typeof parsed.lyricsOffsetsByTrack === 'object'
                ? parsed.lyricsOffsetsByTrack
                : {},
            profile: restoredProfile,
            hydrated: true,
          });

          if (restoredProfile.signedIn && restoredProfile.refreshToken) {
            const authProvider =
              restoredProfile.provider === 'google' ? 'google' : 'email';
            refreshSupabaseSession(restoredProfile.refreshToken, authProvider)
              .then((refreshed) => {
                if (refreshed) {
                  set({ profile: refreshed });
                  persistSlice(get());
                }
              })
              .catch(() => {});
          }
          return;
        }
      } catch {
        // Ignore storage hydration errors
      }
      set({ hydrated: true });
    },

    playTrack: async (track, contextQueue) => {
      ensureAudioEvents();
      const mySession = ++activePlaySession;
      recoveryCountByTrack.delete(track.id);
      clearTrackFailureHistory(track.id);

      const prev = get();
      const baseQueue = contextQueue && contextQueue.length > 0
        ? contextQueue
        : prev.queue.some((t) => t.id === track.id)
          ? prev.queue
          : [track, ...prev.queue.slice(0, 29)];
      const idx = Math.max(0, baseQueue.findIndex((t) => t.id === track.id));
      const nextHistory = [track, ...prev.history.filter((t) => t.id !== track.id)].slice(0, 40);
      const trackSavedOffset = prev.lyricsOffsetsByTrack[track.id] ?? 0;

      set({
        currentTrack: track,
        queue: baseQueue,
        queueIndex: idx,
        history: nextHistory,
        isPlaying: false,
        isLoadingStream: true,
        streamError: null,
        streamQualityLabel: null,
        progressSec: 0,
        durationSec: track.durationSec || 210,
        lyrics: [],
        lyricsProvider: null,
        lyricsSynced: false,
        lyricsTimingKind: 'plain',
        lyricsOffsetMs: trackSavedOffset,
        lyricsLoading: true,
      });
      persistSlice(get());

      // Fetch lyrics concurrently
      fetchTrackLyrics(track)
        .then((res) => {
          if (get().currentTrack?.id === track.id && activePlaySession === mySession) {
            set({
              lyrics: res.lines,
              lyricsProvider: res.providerLabel,
              lyricsSynced: res.isSynced,
              lyricsTimingKind: res.timingKind,
              lyricsLoading: false,
            });
          }
        })
        .catch(() => {
          if (get().currentTrack?.id === track.id && activePlaySession === mySession) {
            set({ lyricsLoading: false });
          }
        });

      try {
        const resolved = await resolveTrackStream(track);
        if (get().currentTrack?.id !== track.id || activePlaySession !== mySession) return;
        if (!resolved?.url) {
          set({
            isLoadingStream: false,
            isPlaying: false,
            streamError: 'Unable to resolve direct audio stream for this track.',
          });
          return;
        }

        lastUrlByTrack.set(track.id, resolved.url);
        await nativeAudioEngine.loadAndPlay(
          track,
          resolved.url,
          get().playbackRate,
          get().volume,
          resolved.headers,
          {
            isFavorite: get().likedTracks.some((t) => t.id === track.id),
            isShuffled: get().shuffle,
          }
        );
        if (get().currentTrack?.id !== track.id || activePlaySession !== mySession) return;
        set({
          isLoadingStream: false,
          isPlaying: true,
          streamError: null,
          streamQualityLabel: resolved.qualityLabel,
        });

        // Warm adjacent queue tracks cleanly in background for zero-lag skips
        const q = get().queue;
        const qi = get().queueIndex;
        const upcoming1 = q[qi + 1];
        const upcoming2 = q[qi + 2];
        const prevT = qi > 0 ? q[qi - 1] : undefined;
        if (upcoming1 && upcoming1.id !== track.id) prefetchTrackStreamUrl(upcoming1);
        if (upcoming2 && upcoming2.id !== track.id) prefetchTrackStreamUrl(upcoming2);
        if (prevT && prevT.id !== track.id) prefetchTrackStreamUrl(prevT);

        // Top up up-next radio recommendations automatically across all catalog sources
        if (baseQueue.length <= 2 && get().autoplay) {
          const recPromise = track.youtubeId
            ? fetchUpNextTracks(track.youtubeId)
            : fetchSongRadio(track);
          recPromise
            .then((upNext) => {
              const cur = get();
              if (cur.currentTrack?.id !== track.id || upNext.length === 0) return;
              const existingIds = new Set(cur.queue.map((t) => t.id));
              const merged = [...cur.queue, ...upNext.filter((t) => !existingIds.has(t.id)).slice(0, 12)];
              set({ queue: merged });
              const firstAdded = merged[cur.queue.length];
              if (firstAdded) prefetchTrackStreamUrl(firstAdded);
            })
            .catch(() => {});
        }
      } catch (err: any) {
        if (get().currentTrack?.id === track.id && activePlaySession === mySession) {
          set({
            isLoadingStream: false,
            isPlaying: false,
            streamError: err?.message || 'Audio playback failed',
          });
        }
      }
    },

    startTrackRadio: async (track) => {
      get().showToast(`Starting radio from "${track.title}"...`);
      try {
        const similar = await fetchSongRadio(track);
        const queueTracks = [track, ...similar.filter((t) => t.id !== track.id)];
        await get().playTrack(track, queueTracks);
        if (similar.length > 0) {
          get().showToast(`Radio ready • ${queueTracks.length} tracks`);
        }
      } catch {
        get().showToast('Could not build song radio right now');
      }
    },

    togglePlayPause: async () => {
      const s = get();
      if (!s.currentTrack) return;
      if (s.streamError && !s.isLoadingStream) {
        await s.playTrack(s.currentTrack, s.queue);
        return;
      }
      if (s.isPlaying) {
        nativeAudioEngine.pause();
        set({ isPlaying: false });
      } else {
        nativeAudioEngine.play();
        set({ isPlaying: true });
      }
    },

    nextTrack: async () => {
      const s = get();
      if (s.queue.length === 0) return;
      let nextIdx = s.queueIndex + 1;
      if (s.shuffle && s.queue.length > 1) {
        do {
          nextIdx = Math.floor(Math.random() * s.queue.length);
        } while (nextIdx === s.queueIndex);
      } else if (nextIdx >= s.queue.length) {
        if (s.repeatMode === 'all') nextIdx = 0;
        else {
          nativeAudioEngine.pause();
          set({ isPlaying: false });
          return;
        }
      }
      const next = s.queue[nextIdx];
      if (next) await s.playTrack(next, s.queue);
    },

    prevTrack: async () => {
      const s = get();
      if (!s.currentTrack) return;
      if (s.progressSec > 4) {
        await s.seekTo(0);
        return;
      }
      if (s.queue.length === 0) return;
      const prevIdx = s.queueIndex > 0 ? s.queueIndex - 1 : s.repeatMode === 'all' ? s.queue.length - 1 : 0;
      const target = s.queue[prevIdx];
      if (target) await s.playTrack(target, s.queue);
    },

    seekTo: async (seconds) => {
      await nativeAudioEngine.seekTo(seconds);
      set({ progressSec: Math.max(0, seconds) });
    },

    retryLyrics: async () => {
      const s = get();
      const track = s.currentTrack;
      if (!track) return;
      const mySession = activePlaySession;
      set({ lyricsLoading: true });
      try {
        const res = await fetchTrackLyrics(track, true);
        if (get().currentTrack?.id === track.id && activePlaySession === mySession) {
          set({
            lyrics: res.lines,
            lyricsProvider: res.providerLabel,
            lyricsSynced: res.isSynced,
            lyricsTimingKind: res.timingKind,
            lyricsLoading: false,
          });
          if (res.lines.length === 0) {
            get().showToast('No lyrics found for this version');
          }
        }
      } catch {
        if (get().currentTrack?.id === track.id && activePlaySession === mySession) {
          set({ lyricsLoading: false });
        }
      }
    },

    setVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      nativeAudioEngine.setVolume(clamped);
      set({ volume: clamped });
      persistSlice(get());
    },

    setPlaybackRate: (rate) => {
      nativeAudioEngine.setPlaybackRate(rate);
      set({ playbackRate: rate });
    },

    toggleShuffle: () =>
      set((s) => {
        const nextShuffle = !s.shuffle;
        if (s.currentTrack) {
          nativeAudioEngine.syncLockScreenControls(
            s.likedTracks.some((t) => t.id === s.currentTrack?.id),
            nextShuffle
          );
        }
        return { shuffle: nextShuffle };
      }),

    cycleRepeatMode: () =>
      set((s) => ({
        repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
      })),

    toggleLike: (track) => {
      const s = get();
      const exists = s.likedTracks.some((t) => t.id === track.id);
      const nextLiked = exists
        ? s.likedTracks.filter((t) => t.id !== track.id)
        : [track, ...s.likedTracks];
      set({ likedTracks: nextLiked });
      if (s.currentTrack?.id === track.id) {
        nativeAudioEngine.syncLockScreenControls(!exists, s.shuffle);
      }
      persistSlice(get());
      get().showToast(exists ? 'Removed from Liked Songs' : 'Saved to Liked Songs');
    },

    isLiked: (trackId) => get().likedTracks.some((t) => t.id === trackId),

    playNext: (track) => {
      const s = get();
      const filtered = s.queue.filter((t) => t.id !== track.id);
      const curIdx = s.currentTrack
        ? filtered.findIndex((t) => t.id === s.currentTrack?.id)
        : s.queueIndex;
      const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
      const nextQueue = [...filtered];
      nextQueue.splice(insertAt, 0, track);
      set({
        queue: nextQueue,
        queueIndex: curIdx >= 0 ? curIdx : s.queueIndex,
      });
      get().showToast(`Playing "${track.title}" next`);
    },

    addToQueue: (track) => {
      const s = get();
      if (s.queue.some((t) => t.id === track.id)) {
        s.showToast(`"${track.title}" is already in queue`);
        return;
      }
      set({ queue: [...s.queue, track] });
      s.showToast(`Added "${track.title}" to queue`);
    },

    removeFromQueue: (index) => {
      set((s) => {
        if (index < 0 || index >= s.queue.length) return s;
        const copy = [...s.queue];
        copy.splice(index, 1);
        const adjustedIdx = index < s.queueIndex ? s.queueIndex - 1 : s.queueIndex;
        return { queue: copy, queueIndex: adjustedIdx };
      });
    },

    reorderQueueItem: (fromIndex, toIndex) => {
      set((s) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= s.queue.length ||
          toIndex >= s.queue.length ||
          fromIndex === toIndex
        ) {
          return s;
        }
        const copy = [...s.queue];
        const [moved] = copy.splice(fromIndex, 1);
        copy.splice(toIndex, 0, moved);
        const curId = s.currentTrack?.id;
        const newIdx = curId ? copy.findIndex((t) => t.id === curId) : s.queueIndex;
        return { queue: copy, queueIndex: newIdx };
      });
    },

    clearQueue: () => {
      const cur = get().currentTrack;
      set({
        queue: cur ? [cur] : [],
        queueIndex: cur ? 0 : -1,
      });
      get().showToast('Queue cleared');
    },

    clearHistory: () => {
      set({ history: [] });
      persistSlice(get());
      get().showToast('Listening history cleared');
    },

    addSearchHistory: (query) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      set((s) => ({
        recentSearches: [trimmed, ...s.recentSearches.filter((q) => q !== trimmed)].slice(0, 12),
      }));
      persistSlice(get());
    },

    clearSearchHistory: () => {
      set({ recentSearches: [] });
      persistSlice(get());
    },

    createPlaylist: (name, description) => {
      const created: UserPlaylist = {
        id: `pl_${Date.now()}`,
        name: name.trim() || 'Untitled Mix',
        description: description?.trim(),
        tracks: [],
        createdAt: new Date().toISOString(),
      };
      set((s) => ({ playlists: [created, ...s.playlists] }));
      persistSlice(get());
      get().showToast(`Created "${created.name}"`);
      return created;
    },

    renamePlaylist: (playlistId, name) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      set((s) => ({
        playlists: s.playlists.map((pl) =>
          pl.id === playlistId ? { ...pl, name: trimmed } : pl
        ),
      }));
      persistSlice(get());
      get().showToast(`Renamed to "${trimmed}"`);
    },

    deletePlaylist: (playlistId) => {
      set((s) => ({
        playlists: s.playlists.filter((pl) => pl.id !== playlistId),
      }));
      persistSlice(get());
      get().showToast('Playlist deleted');
    },

    addTrackToPlaylist: (playlistId, track) => {
      const target = get().playlists.find((p) => p.id === playlistId);
      if (target?.tracks.some((t) => t.id === track.id)) {
        get().showToast(`Already in "${target.name}"`);
        return;
      }
      set((s) => ({
        playlists: s.playlists.map((pl) =>
          pl.id === playlistId && !pl.tracks.some((t) => t.id === track.id)
            ? { ...pl, tracks: [...pl.tracks, track] }
            : pl
        ),
      }));
      persistSlice(get());
      if (target) get().showToast(`Saved to "${target.name}"`);
    },

    removeTrackFromPlaylist: (playlistId, trackId) => {
      set((s) => ({
        playlists: s.playlists.map((pl) =>
          pl.id === playlistId
            ? { ...pl, tracks: pl.tracks.filter((t) => t.id !== trackId) }
            : pl
        ),
      }));
      persistSlice(get());
      get().showToast('Removed track from playlist');
    },

    adjustLyricsOffset: (deltaMs) => {
      set((s) => {
        const nextOffset = Math.max(-5000, Math.min(5000, s.lyricsOffsetMs + deltaMs));
        const trackId = s.currentTrack?.id;
        return {
          lyricsOffsetMs: nextOffset,
          lyricsOffsetsByTrack: trackId
            ? { ...s.lyricsOffsetsByTrack, [trackId]: nextOffset }
            : s.lyricsOffsetsByTrack,
        };
      });
      persistSlice(get());
    },

    resetLyricsOffset: () => {
      set((s) => {
        const trackId = s.currentTrack?.id;
        if (!trackId) return { lyricsOffsetMs: 0 };
        const copy = { ...s.lyricsOffsetsByTrack };
        delete copy[trackId];
        return { lyricsOffsetMs: 0, lyricsOffsetsByTrack: copy };
      });
      persistSlice(get());
    },

    setSleepTimer: (minutes) => {
      if (sleepTimeoutId) {
        clearTimeout(sleepTimeoutId);
        sleepTimeoutId = null;
      }
      if (minutes === -1) {
        set({ sleepEndOfTrack: true, sleepTimerEndAt: null });
        get().showToast('Playback will pause after this track');
        return;
      }
      if (!minutes || minutes <= 0) {
        set({ sleepTimerEndAt: null, sleepEndOfTrack: false });
        get().showToast('Sleep timer cancelled');
        return;
      }
      const endAt = Date.now() + minutes * 60_000;
      set({ sleepTimerEndAt: endAt, sleepEndOfTrack: false });
      sleepTimeoutId = setTimeout(() => {
        sleepTimeoutId = null;
        nativeAudioEngine.pause();
        set({ isPlaying: false, sleepTimerEndAt: null, sleepEndOfTrack: false });
        get().showToast('Sleep timer ended — playback paused');
      }, minutes * 60_000);
      get().showToast(`Sleep timer set for ${minutes} min`);
    },

    showToast: (msg) => {
      if (toastTimeoutId) clearTimeout(toastTimeoutId);
      set({ toastMessage: msg });
      toastTimeoutId = setTimeout(() => {
        toastTimeoutId = null;
        set({ toastMessage: null });
      }, 2400);
    },

    openTrackActions: (track) => set({ actionTrack: track }),

    closeTrackActions: () => set({ actionTrack: null }),

    setAccentKey: (accentKey) => {
      set({ accentKey });
      persistSlice(get());
    },

    setAudioQuality: (audioQuality) => {
      set({ audioQuality });
      persistSlice(get());
    },

    setSoundPreset: (soundPreset) => {
      set({ soundPreset });
      persistSlice(get());
      get().showToast(`Sound profile: ${soundPreset.toUpperCase()}`);
    },

    setSpatialMode: (spatialMode) => {
      set({ spatialMode });
      persistSlice(get());
    },

    setAutoplay: (autoplay) => {
      set({ autoplay });
      persistSlice(get());
    },

    updateProfile: (partial) => {
      set((s) => ({ profile: { ...s.profile, ...partial } }));
      persistSlice(get());
    },

    signOut: () => {
      const accessToken = get().profile.accessToken;
      if (accessToken) {
        signOutSupabase(accessToken).catch(() => {});
      }
      nativeAudioEngine.stopAndClear();
      set({
        isPlaying: false,
        profile: DEFAULT_PROFILE,
      });
      persistSlice(get());
    },
  };
});
