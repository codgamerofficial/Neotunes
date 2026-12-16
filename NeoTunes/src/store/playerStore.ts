import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  fetchSongRadio,
  fetchTrackLyrics,
  fetchUpNextTracks,
  invalidateTrackStreamCache,
  prefetchTrackStreamUrl,
  resolveTrackStreamUrl,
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
  lyrics: LyricLine[];
  lyricsProvider: string | null;
  lyricsSynced: boolean;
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
const proxyFallbackAttempted = new Set<string>();

function persistSlice(state: PlayerState) {
  if (persistTimeoutId) clearTimeout(persistTimeoutId);
  persistTimeoutId = setTimeout(() => {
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
      profile: state.profile,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, 180);
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const ensureAudioEvents = () => {
    if (engineSubscribed) return;
    engineSubscribed = true;

    nativeAudioEngine.subscribe((status) => {
      const s = get();
      const nextDuration = status.duration > 0 ? status.duration : s.currentTrack?.durationSec || 0;
      if (status.error && s.currentTrack && !proxyFallbackAttempted.has(s.currentTrack.id)) {
        const failedTrack = s.currentTrack;
        proxyFallbackAttempted.add(failedTrack.id);
        invalidateTrackStreamCache(failedTrack.id);
        resolveTrackStreamUrl(failedTrack, { forceProxyFallback: true })
          .then((fallbackUrl) => {
            if (fallbackUrl && get().currentTrack?.id === failedTrack.id) {
              return nativeAudioEngine.loadAndPlay(failedTrack, fallbackUrl, get().playbackRate, get().volume);
            }
          })
          .catch(() => {});
      }

      set({
        isPlaying: status.playing,
        isBuffering: status.isBuffering,
        progressSec: Number.isFinite(status.currentTime) ? status.currentTime : s.progressSec,
        durationSec: nextDuration,
        ...(status.error ? { streamError: status.error } : {}),
      });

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
    lyrics: [],
    lyricsProvider: null,
    lyricsSynced: false,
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
            lyricsOffsetMs: typeof parsed.lyricsOffsetMs === 'number' ? parsed.lyricsOffsetMs : 0,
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
      const prev = get();
      const baseQueue = contextQueue && contextQueue.length > 0
        ? contextQueue
        : prev.queue.some((t) => t.id === track.id)
          ? prev.queue
          : [track, ...prev.queue.slice(0, 29)];
      const idx = Math.max(0, baseQueue.findIndex((t) => t.id === track.id));
      const nextHistory = [track, ...prev.history.filter((t) => t.id !== track.id)].slice(0, 40);

      set({
        currentTrack: track,
        queue: baseQueue,
        queueIndex: idx,
        history: nextHistory,
        isLoadingStream: true,
        streamError: null,
        progressSec: 0,
        durationSec: track.durationSec || 210,
        lyrics: [],
        lyricsLoading: true,
      });
      persistSlice(get());

      // Fetch lyrics concurrently
      fetchTrackLyrics(track)
        .then((res) => {
          if (get().currentTrack?.id === track.id) {
            set({
              lyrics: res.lines,
              lyricsProvider: res.providerLabel,
              lyricsSynced: res.isSynced,
              lyricsLoading: false,
            });
          }
        })
        .catch(() => {
          if (get().currentTrack?.id === track.id) {
            set({ lyricsLoading: false });
          }
        });

      try {
        const streamUrl = await resolveTrackStreamUrl(track);
        if (get().currentTrack?.id !== track.id) return;
        if (!streamUrl) {
          set({
            isLoadingStream: false,
            isPlaying: false,
            streamError: 'Unable to resolve direct audio stream for this track.',
          });
          return;
        }

        await nativeAudioEngine.loadAndPlay(track, streamUrl, get().playbackRate, get().volume);
        set({ isLoadingStream: false, isPlaying: true, streamError: null });

        // Warm upcoming 2 queue tracks cleanly in background so Next transitions instantaneously
        const upcoming1 = get().queue[get().queueIndex + 1];
        const upcoming2 = get().queue[get().queueIndex + 2];
        if (upcoming1 && upcoming1.id !== track.id) prefetchTrackStreamUrl(upcoming1);
        if (upcoming2 && upcoming2.id !== track.id) prefetchTrackStreamUrl(upcoming2);

        // Top up up-next radio recommendations if playing a single track
        if (baseQueue.length <= 2 && get().autoplay && track.youtubeId) {
          fetchUpNextTracks(track.youtubeId).then((upNext) => {
            const cur = get();
            if (cur.currentTrack?.id !== track.id || upNext.length === 0) return;
            const existingIds = new Set(cur.queue.map((t) => t.id));
            const merged = [...cur.queue, ...upNext.filter((t) => !existingIds.has(t.id)).slice(0, 12)];
            set({ queue: merged });
          });
        }
      } catch (err: any) {
        if (get().currentTrack?.id === track.id) {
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

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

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
      set((s) => ({
        lyricsOffsetMs: Math.max(-5000, Math.min(5000, s.lyricsOffsetMs + deltaMs)),
      }));
      persistSlice(get());
    },

    resetLyricsOffset: () => {
      set({ lyricsOffsetMs: 0 });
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
