import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStateStorage } from '@/utils/safePersistStorage';

export type AudioQuality = 'very_high' | 'high' | 'data_saver';
export type SoundstagePreset = 'studio' | 'concert' | 'acoustic' | 'bass';
export type EqualizerPreset = 'flat' | 'bass_boost' | 'vocal' | 'treble' | 'lofi' | 'custom';
export type AccentColor = 'crimson' | 'aurora27' | 'cyan' | 'violet' | 'pink' | 'emerald' | 'lime';
export type ThemeMode = 'dark' | 'light' | 'system';
export type AutomixMode = 'standard' | 'smart_dj' | 'loop_mix';
export type LyricsVisualStyle = 'spotlight' | 'sing' | 'poster' | 'minimal';

export interface UserPreferences {
  audioQuality: AudioQuality;
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  gaplessPlayback: boolean;
  autoplay: boolean;
  soundstagePreset: SoundstagePreset;
  equalizerPreset: EqualizerPreset;
  equalizerBands: number[]; // 60Hz, 150Hz, 400Hz, 1kHz, 2.5kHz, 6kHz, 14kHz
  accentColor: AccentColor;
  themeMode: ThemeMode;
  oledDarkMode: boolean;
  reduceMotion: boolean;
  reduceBlur: boolean;
  compactLayout: boolean;
  downloadWifiOnly: boolean;
  privateSession: boolean;
  personalizedRecs: boolean;

  // NeoTunes DSP & AutoMix Engine Preferences
  automixEnabled: boolean;
  automixMode: AutomixMode;
  silenceSkipEnabled: boolean;
  loudnessNormalization: boolean;
  sleepTimerFadeOut: boolean;
  eqMode: 'tone' | 'manual';
  tonePadX: number; // -5..5 (Warm <-> Bright)
  tonePadY: number; // -5..5 (Scoop <-> Push Mids)
  tonePadFocused: boolean;
  channelBalance: number; // -1..1
  spatialAudioEnabled: boolean;
  spatialWidth: number; // 0..1
  karaokeMode: boolean;

  // NeoTunes Lyrics & Translation Preferences
  lyricsBlurUnfocused: boolean;
  lyricsPrioritizeSyllableSync: boolean;
  lyricsTranslationLang: string; // 'none' | ISO code
  lyricsProviderOrder: string[];
  lyricsDisabledProviders: string[];
  lyricsVisualStyle: LyricsVisualStyle;
  lyricsShowClock: boolean;
  lyricsShowEmojis: boolean;
  lyricsShowWarpFx: boolean;
  lyricsShowEdgeGlow: boolean;

  // NeoTunes Integrations & Telemetry Preferences
  statsForNerdsEnabled: boolean;
  scrobbleEnabled: boolean;
  lastFmUsername: string;
  lastFmSessionKey: string;
  listenBrainzToken: string;
  discordPresenceEnabled: boolean;
  losslessOutputSupported: boolean;
  
  // User Profile Metadata
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;

  // Actions
  setAudioQuality: (quality: AudioQuality) => void;
  setCrossfadeEnabled: (enabled: boolean) => void;
  setCrossfadeDuration: (duration: number) => void;
  setGaplessPlayback: (enabled: boolean) => void;
  setAutoplay: (enabled: boolean) => void;
  setSoundstagePreset: (preset: SoundstagePreset) => void;
  setEqualizerPreset: (preset: EqualizerPreset) => void;
  setEqualizerBands: (bands: number[]) => void;
  setAccentColor: (color: AccentColor) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setOledDarkMode: (enabled: boolean) => void;
  setReduceMotion: (enabled: boolean) => void;
  setReduceBlur: (enabled: boolean) => void;
  setCompactLayout: (enabled: boolean) => void;
  setDownloadWifiOnly: (enabled: boolean) => void;
  setPrivateSession: (enabled: boolean) => void;
  setPersonalizedRecs: (enabled: boolean) => void;
  setAutomixEnabled: (enabled: boolean) => void;
  setAutomixMode: (mode: AutomixMode) => void;
  setSilenceSkipEnabled: (enabled: boolean) => void;
  setLoudnessNormalization: (enabled: boolean) => void;
  setSleepTimerFadeOut: (enabled: boolean) => void;
  setEqMode: (mode: 'tone' | 'manual') => void;
  setTonePad: (x: number, y: number, focused?: boolean) => void;
  setChannelBalance: (balance: number) => void;
  setSpatialAudioEnabled: (enabled: boolean) => void;
  setSpatialWidth: (width: number) => void;
  setKaraokeMode: (enabled: boolean) => void;
  setLyricsBlurUnfocused: (enabled: boolean) => void;
  setLyricsPrioritizeSyllableSync: (enabled: boolean) => void;
  setLyricsTranslationLang: (lang: string) => void;
  setLyricsProviderOrder: (order: string[]) => void;
  toggleLyricsProvider: (id: string) => void;
  setLyricsVisualStyle: (style: LyricsVisualStyle) => void;
  setLyricsShowClock: (show: boolean) => void;
  setLyricsShowEmojis: (show: boolean) => void;
  setLyricsShowWarpFx: (show: boolean) => void;
  setLyricsShowEdgeGlow: (show: boolean) => void;
  setStatsForNerdsEnabled: (enabled: boolean) => void;
  setScrobbleConfig: (patch: { scrobbleEnabled?: boolean; lastFmUsername?: string; lastFmSessionKey?: string; listenBrainzToken?: string }) => void;
  setDiscordPresenceEnabled: (enabled: boolean) => void;
  setLosslessOutputSupported: (enabled: boolean) => void;
  updateProfile: (data: { displayName?: string; username?: string; bio?: string; avatarUrl?: string }) => void;
  resetSettings: () => void;
}

export const DEFAULT_LYRICS_PROVIDER_ORDER = [
  'lrc_red',
  'bini_lyrics',
  'lyrics_plus',
  'lrclib',
  'unison',
  'youtube_captions',
  'better_lyrics',
  'better_lyrics_portato',
];

const DEFAULT_PREFERENCES = {
  audioQuality: 'very_high' as AudioQuality,
  crossfadeEnabled: true,
  crossfadeDuration: 4,
  gaplessPlayback: true,
  autoplay: true,
  soundstagePreset: 'concert' as SoundstagePreset,
  equalizerPreset: 'flat' as EqualizerPreset,
  equalizerBands: [0, 0, 0, 0, 0, 0, 0],
  accentColor: 'crimson' as AccentColor,
  themeMode: 'dark' as ThemeMode,
  oledDarkMode: false,
  reduceMotion: false,
  reduceBlur: false,
  compactLayout: false,
  downloadWifiOnly: true,
  privateSession: false,
  personalizedRecs: true,
  automixEnabled: true,
  automixMode: 'smart_dj' as AutomixMode,
  silenceSkipEnabled: false,
  loudnessNormalization: true,
  sleepTimerFadeOut: true,
  eqMode: 'tone' as const,
  tonePadX: 0,
  tonePadY: 0,
  tonePadFocused: false,
  channelBalance: 0,
  spatialAudioEnabled: false,
  spatialWidth: 0.45,
  karaokeMode: false,
  lyricsBlurUnfocused: true,
  lyricsPrioritizeSyllableSync: true,
  lyricsTranslationLang: 'none',
  lyricsProviderOrder: DEFAULT_LYRICS_PROVIDER_ORDER,
  lyricsDisabledProviders: [] as string[],
  lyricsVisualStyle: 'spotlight' as LyricsVisualStyle,
  lyricsShowClock: true,
  lyricsShowEmojis: true,
  lyricsShowWarpFx: true,
  lyricsShowEdgeGlow: true,
  statsForNerdsEnabled: true,
  scrobbleEnabled: false,
  lastFmUsername: '',
  lastFmSessionKey: '',
  listenBrainzToken: '',
  discordPresenceEnabled: false,
  losslessOutputSupported: true,
  displayName: 'Music Listener',
  username: 'listener',
  bio: 'Sound enthusiast & hi-res audio explorer.',
  avatarUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/4a/01/5e/4a015e57-2292-6d2b-5e4d-bf7d1bdfecad/8902894363293.jpg/600x600bb.jpg',
};

export const useSettingsStore = create<UserPreferences>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,

      setAudioQuality: (audioQuality) => set({ audioQuality }),
      setCrossfadeEnabled: (crossfadeEnabled) => set({ crossfadeEnabled }),
      setCrossfadeDuration: (crossfadeDuration) => set({ crossfadeDuration }),
      setGaplessPlayback: (gaplessPlayback) => set({ gaplessPlayback }),
      setAutoplay: (autoplay) => set({ autoplay }),
      setSoundstagePreset: (soundstagePreset) => set({ soundstagePreset }),
      setEqualizerPreset: (equalizerPreset) => set({ equalizerPreset }),
      setEqualizerBands: (equalizerBands) => set({ equalizerBands }),
      setAccentColor: (accentColor) => set({ accentColor }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setOledDarkMode: (oledDarkMode) => set({ oledDarkMode }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setReduceBlur: (reduceBlur) => set({ reduceBlur }),
      setCompactLayout: (compactLayout) => set({ compactLayout }),
      setDownloadWifiOnly: (downloadWifiOnly) => set({ downloadWifiOnly }),
      setPrivateSession: (privateSession) => set({ privateSession }),
      setPersonalizedRecs: (personalizedRecs) => set({ personalizedRecs }),
      setAutomixEnabled: (automixEnabled) => set({ automixEnabled }),
      setAutomixMode: (automixMode) => set({ automixMode }),
      setSilenceSkipEnabled: (silenceSkipEnabled) => set({ silenceSkipEnabled }),
      setLoudnessNormalization: (loudnessNormalization) => set({ loudnessNormalization }),
      setSleepTimerFadeOut: (sleepTimerFadeOut) => set({ sleepTimerFadeOut }),
      setEqMode: (eqMode) => set({ eqMode }),
      setTonePad: (tonePadX, tonePadY, focused) =>
        set((s) => ({
          tonePadX,
          tonePadY,
          tonePadFocused: focused !== undefined ? focused : s.tonePadFocused,
        })),
      setChannelBalance: (channelBalance) => set({ channelBalance: Math.max(-1, Math.min(1, channelBalance)) }),
      setSpatialAudioEnabled: (spatialAudioEnabled) => set({ spatialAudioEnabled }),
      setSpatialWidth: (spatialWidth) => set({ spatialWidth: Math.max(0, Math.min(1, spatialWidth)) }),
      setKaraokeMode: (karaokeMode) => set({ karaokeMode }),
      setLyricsBlurUnfocused: (lyricsBlurUnfocused) => set({ lyricsBlurUnfocused }),
      setLyricsPrioritizeSyllableSync: (lyricsPrioritizeSyllableSync) => set({ lyricsPrioritizeSyllableSync }),
      setLyricsTranslationLang: (lyricsTranslationLang) => set({ lyricsTranslationLang }),
      setLyricsProviderOrder: (lyricsProviderOrder) => set({ lyricsProviderOrder }),
      toggleLyricsProvider: (id) =>
        set((s) => {
          const exists = s.lyricsDisabledProviders.includes(id);
          return {
            lyricsDisabledProviders: exists
              ? s.lyricsDisabledProviders.filter((x) => x !== id)
              : [...s.lyricsDisabledProviders, id],
          };
        }),
      setLyricsVisualStyle: (lyricsVisualStyle) => set({ lyricsVisualStyle }),
      setLyricsShowClock: (lyricsShowClock) => set({ lyricsShowClock }),
      setLyricsShowEmojis: (lyricsShowEmojis) => set({ lyricsShowEmojis }),
      setLyricsShowWarpFx: (lyricsShowWarpFx) => set({ lyricsShowWarpFx }),
      setLyricsShowEdgeGlow: (lyricsShowEdgeGlow) => set({ lyricsShowEdgeGlow }),
      setStatsForNerdsEnabled: (statsForNerdsEnabled) => set({ statsForNerdsEnabled }),
      setScrobbleConfig: (patch) => set((s) => ({ ...s, ...patch })),
      setDiscordPresenceEnabled: (discordPresenceEnabled) => set({ discordPresenceEnabled }),
      setLosslessOutputSupported: (losslessOutputSupported) => set({ losslessOutputSupported }),
      
      updateProfile: (data) =>
        set((state) => ({
          displayName: data.displayName !== undefined ? data.displayName : state.displayName,
          username: data.username !== undefined ? data.username : state.username,
          bio: data.bio !== undefined ? data.bio : state.bio,
          avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : state.avatarUrl,
        })),

      resetSettings: () => set(DEFAULT_PREFERENCES),
    }),
    {
      name: 'neotunes_user_preferences',
      storage: createJSONStorage(() => safeStateStorage),
      version: 4,
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState && typeof persistedState === 'object' ? persistedState : {}) as Record<string, unknown>;
        if (version < 2 && state.accentColor === 'lime') {
          state.accentColor = 'crimson';
        }
        if (version < 3 && Array.isArray(state.lyricsProviderOrder)) {
          const validSet = new Set(DEFAULT_LYRICS_PROVIDER_ORDER);
          const cleaned = (state.lyricsProviderOrder as string[]).filter((id) => validSet.has(id));
          state.lyricsProviderOrder = cleaned.length > 0 ? cleaned : DEFAULT_LYRICS_PROVIDER_ORDER;
        }
        if (version < 4) {
          if (!state.lyricsVisualStyle) state.lyricsVisualStyle = 'spotlight';
          if (state.lyricsShowClock === undefined) state.lyricsShowClock = true;
          if (state.lyricsShowEmojis === undefined) state.lyricsShowEmojis = true;
          if (state.lyricsShowWarpFx === undefined) state.lyricsShowWarpFx = true;
          if (state.lyricsShowEdgeGlow === undefined) state.lyricsShowEdgeGlow = true;
        }
        return state;
      },
    }
  )
);
