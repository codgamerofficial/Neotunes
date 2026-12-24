'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Settings as SettingsIcon,
  Volume2,
  Sliders,
  Download,
  Palette,
  Moon,
  Sun,
  Monitor,
  Shield,
  RotateCcw,
  ChevronRight,
  Check,
  Sparkles,
  FileText,
  Radio,
  Puzzle,
  BarChart3,
  ArrowUp,
  ArrowDown,
  Activity,
  Disc3,
  Upload,
  Keyboard,
} from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import {
  useSettingsStore,
  type AudioQuality,
  type SoundstagePreset,
  type AccentColor,
  type ThemeMode,
  type AutomixMode,
  type LyricsVisualStyle,
} from '@/store/settings-store';
import { useAddonsStore } from '@/store/addons-store';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import EqualizerModal from '@/components/player/EqualizerModal';

const ACCENT_OPTIONS: { id: AccentColor; name: string; hex: string }[] = [
  { id: 'crimson', name: 'Apple Crimson', hex: '#fa586a' },
  { id: 'aurora27', name: "Aurora '27 Gold", hex: '#F5C451' },
  { id: 'lime', name: 'Electric Lime', hex: '#DFFF00' },
  { id: 'cyan', name: 'Cyan Glow', hex: '#00E5FF' },
  { id: 'violet', name: 'Cyber Violet', hex: '#9D4EDD' },
  { id: 'pink', name: 'Neon Rose', hex: '#FF2D95' },
  { id: 'emerald', name: 'Hi-Res Emerald', hex: '#10B981' },
];

const LYRIC_PROVIDER_LABELS: Record<string, { label: string; desc: string }> = {
  lrc_red: { label: 'LRC.red Syllable Sync', desc: 'Word-by-word karaoke & TTML timings' },
  bini_lyrics: { label: 'BiniLyrics Engine', desc: 'High-accuracy syllable & multilingual timing' },
  lyrics_plus: { label: 'LyricsPlus', desc: 'Rich synced global catalog' },
  lrclib: { label: 'LRCLIB Open Database', desc: 'Verified synced LRC timestamps & plain text' },
  unison: { label: 'Unison Synced', desc: 'Line-by-line & chorus timing markers' },
  youtube_captions: { label: 'YouTube Auto-Captions', desc: 'Built-in InnerTube timed subtitle fallback' },
  better_lyrics: { label: 'BetterLyrics', desc: 'Studio-grade TTML phrasing (when key active)' },
  better_lyrics_portato: { label: 'BetterLyrics Portato', desc: 'Extended syllable decay & vocal runs' },
};

const TRANSLATION_LANGUAGES = [
  { code: 'none', label: 'Off (Original Only)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi / Romanized' },
  { code: 'bn', label: 'Bengali (বাংলা)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'ja', label: 'Japanese (日本語 / Romaji)' },
  { code: 'ko', label: 'Korean (한국어 / Romanized)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
];

export default function SettingsPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const addons = useAddonsStore((s) => s.addons);
  const sleepTimerMinutes = usePlaybackStore((s) => s.sleepTimerMinutes);
  const setSleepTimer = usePlaybackStore((s) => s.setSleepTimer);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const {
    audioQuality,
    setAudioQuality,
    autoplay,
    setAutoplay,
    crossfadeDuration,
    setCrossfadeDuration,
    gaplessPlayback,
    setGaplessPlayback,
    soundstagePreset,
    setSoundstagePreset,
    accentColor,
    setAccentColor,
    themeMode,
    setThemeMode,
    oledDarkMode,
    setOledDarkMode,
    reduceMotion,
    setReduceMotion,
    reduceBlur,
    setReduceBlur,
    downloadWifiOnly,
    setDownloadWifiOnly,
    privateSession,
    setPrivateSession,
    automixEnabled,
    setAutomixEnabled,
    automixMode,
    setAutomixMode,
    silenceSkipEnabled,
    setSilenceSkipEnabled,
    loudnessNormalization,
    setLoudnessNormalization,
    sleepTimerFadeOut,
    setSleepTimerFadeOut,
    lyricsBlurUnfocused,
    setLyricsBlurUnfocused,
    lyricsPrioritizeSyllableSync,
    setLyricsPrioritizeSyllableSync,
    lyricsTranslationLang,
    setLyricsTranslationLang,
    lyricsProviderOrder,
    setLyricsProviderOrder,
    lyricsDisabledProviders,
    toggleLyricsProvider,
    lyricsVisualStyle,
    setLyricsVisualStyle,
    lyricsShowClock,
    setLyricsShowClock,
    lyricsShowEmojis,
    setLyricsShowEmojis,
    lyricsShowWarpFx,
    setLyricsShowWarpFx,
    lyricsShowEdgeGlow,
    setLyricsShowEdgeGlow,
    statsForNerdsEnabled,
    setStatsForNerdsEnabled,
    scrobbleEnabled,
    lastFmUsername,
    lastFmSessionKey,
    listenBrainzToken,
    setScrobbleConfig,
    discordPresenceEnabled,
    setDiscordPresenceEnabled,
    resetSettings,
  } = useSettingsStore();

  const [showEqModal, setShowEqModal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const qualityLabels: Record<AudioQuality, string> = {
    very_high: 'Hi-Res Lossless / 320 kbps',
    high: 'High (256 kbps AAC)',
    data_saver: 'Data Saver (128 kbps Opus)',
  };

  const soundstageLabels: Record<SoundstagePreset, string> = {
    studio: 'Studio Monitor',
    concert: 'Concert Hall',
    acoustic: 'Acoustic Room',
    bass: 'Bass Arena',
  };

  const automixOptions: { id: AutomixMode; title: string; desc: string }[] = [
    { id: 'standard', title: 'Standard Crossfade', desc: 'Smooth equal-power linear blend between tracks' },
    { id: 'smart_dj', title: 'Smart DJ (Harmonic)', desc: 'Camelot key + BPM beat-matched phrasing' },
    { id: 'loop_mix', title: 'LoopMix Club', desc: 'High-pass bass swap with energetic phrase entry' },
  ];

  const moveProvider = (idx: number, dir: -1 | 1) => {
    const next = [...lyricsProviderOrder];
    const swap = idx + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setLyricsProviderOrder(next);
  };

  const handleClearCache = () => {
    try {
      localStorage.removeItem('neotunes_recent_searches');
      showToast('Temporary search and artwork caches cleared');
    } catch {
      showToast('Error clearing cache', 'error');
    }
  };

  const handleConfirmReset = () => {
    resetSettings();
    setShowResetConfirm(false);
    showToast('All settings restored to factory defaults');
  };

  const handleExportSettings = () => {
    try {
      const snapshot = useSettingsStore.getState();
      const exportData: Record<string, unknown> = {};
      Object.entries(snapshot).forEach(([k, v]) => {
        if (typeof v !== 'function') exportData[k] = v;
      });
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `neotunes-preferences-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Preferences JSON exported');
    } catch {
      showToast('Failed to export preferences', 'error');
    }
  };

  const handleImportSettings = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        showToast('Invalid preferences JSON file', 'error');
        return;
      }
      const allowedKeys = new Set([
        'audioQuality', 'crossfadeEnabled', 'crossfadeDuration', 'gaplessPlayback', 'autoplay',
        'soundstagePreset', 'equalizerPreset', 'equalizerBands', 'accentColor', 'themeMode',
        'oledDarkMode', 'reduceMotion', 'reduceBlur', 'compactLayout', 'downloadWifiOnly',
        'privateSession', 'personalizedRecs', 'automixEnabled', 'automixMode', 'silenceSkipEnabled',
        'loudnessNormalization', 'sleepTimerFadeOut', 'eqMode', 'tonePadX', 'tonePadY',
        'channelBalance', 'spatialAudioEnabled', 'spatialWidth', 'karaokeMode',
        'lyricsBlurUnfocused', 'lyricsPrioritizeSyllableSync', 'lyricsTranslationLang',
        'lyricsProviderOrder', 'lyricsDisabledProviders', 'lyricsVisualStyle',
        'lyricsShowClock', 'lyricsShowEmojis', 'lyricsShowWarpFx', 'lyricsShowEdgeGlow',
        'statsForNerdsEnabled', 'discordPresenceEnabled', 'displayName', 'username', 'bio',
      ]);
      const sanitized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (allowedKeys.has(k)) sanitized[k] = v;
      }
      if (Object.keys(sanitized).length === 0) {
        showToast('No compatible NeoTunes preferences found in file', 'error');
        return;
      }
      useSettingsStore.setState(sanitized as any);
      showToast(`Imported ${Object.keys(sanitized).length} preferences`);
    } catch {
      showToast('Could not parse preferences JSON', 'error');
    }
  };

  return (
    <FeatureErrorBoundary featureName="Settings">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-7 font-sans select-none max-w-4xl mx-auto pb-6"
        style={{ color: 'var(--textPrimary)' }}
      >
        {/* Header */}
        <div
          className="pb-5 space-y-2 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <SettingsIcon className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
            Settings &amp; NeoTunes Engine
          </h1>
          <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
            Configure Apple Liquid Glass appearance, Dual-Deck DSP, AutoMix transitions, Addon sources, Lyrics providers, and Scrobbling.
          </p>
        </div>

        {/* Quick Links to Studio Modules */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => router.push('/addons')}
            className="p-4 rounded-2xl border text-left transition-all hover:scale-[1.01] cursor-pointer flex items-center justify-between"
            style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'color-mix(in srgb, var(--keyColor) 16%, transparent)', color: 'var(--keyColor)' }}
              >
                <Puzzle className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold">Content Addons</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  {addons.filter((a) => a.enabled).length} active extensions
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => router.push('/replay')}
            className="p-4 rounded-2xl border text-left transition-all hover:scale-[1.01] cursor-pointer flex items-center justify-between"
            style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'color-mix(in srgb, var(--keyColor) 16%, transparent)', color: 'var(--keyColor)' }}
              >
                <BarChart3 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold">NeoTunes Replay</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Stories, Posters &amp; Backup
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 opacity-50" />
          </button>

          <button
            type="button"
            onClick={() => router.push('/audio')}
            className="p-4 rounded-2xl border text-left transition-all hover:scale-[1.01] cursor-pointer flex items-center justify-between"
            style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: 'color-mix(in srgb, var(--keyColor) 16%, transparent)', color: 'var(--keyColor)' }}
              >
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold">Studio Audio Lab</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Tone Pad, FFT &amp; DJ Cues
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 opacity-50" />
          </button>
        </div>

        {/* ── 1. APPEARANCE & APPLE LIQUID GLASS ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Palette className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Appearance &amp; Liquid Glass
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-5 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {/* Theme Mode */}
            <div className="space-y-2.5">
              <div>
                <div className="text-xs sm:text-sm font-bold">Theme Mode</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Switch between NeoTunes OLED Dark Glass, Light Glass, or OS System preference
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'dark', label: 'Dark Glass', icon: Moon },
                  { id: 'light', label: 'Light Glass', icon: Sun },
                  { id: 'system', label: 'System Auto', icon: Monitor },
                ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]).map((opt) => {
                  const Icon = opt.icon;
                  const active = themeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setThemeMode(opt.id)}
                      className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5"
                      style={{
                        borderColor: active ? 'var(--keyColor)' : 'var(--border-subtle)',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--keyColor) 14%, transparent)'
                          : 'var(--surface-glass)',
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-bold">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accent Color */}
            <div className="space-y-2.5 pt-4">
              <div>
                <div className="text-xs sm:text-sm font-bold">Dynamic Accent Color</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Applies across active controls, play buttons, lyric highlights, and sliders
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ACCENT_OPTIONS.map((c) => {
                  const active = accentColor === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAccentColor(c.id)}
                      className="p-2.5 rounded-xl border flex items-center gap-2.5 transition-all cursor-pointer"
                      style={{
                        borderColor: active ? c.hex : 'var(--border-subtle)',
                        backgroundColor: active ? `${c.hex}1A` : 'var(--surface-glass)',
                      }}
                    >
                      <span
                        className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="text-xs font-bold truncate">{c.name}</span>
                      {active && <Check className="h-3.5 w-3.5 ml-auto shrink-0" style={{ color: c.hex }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* OLED / Reduce Blur / Reduce Motion / Stats for Nerds */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Pure OLED Black Canvas</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>True #000 background in Dark mode</div>
                </div>
                <input
                  type="checkbox"
                  checked={oledDarkMode}
                  onChange={(e) => setOledDarkMode(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Stats for Nerds Telemetry</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Codec, bitrate, BPM, Camelot key, DSP meters</div>
                </div>
                <input
                  type="checkbox"
                  checked={statsForNerdsEnabled}
                  onChange={(e) => setStatsForNerdsEnabled(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Reduce Glass Blur</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Boosts GPU frame rate on low-power devices</div>
                </div>
                <input
                  type="checkbox"
                  checked={reduceBlur}
                  onChange={(e) => setReduceBlur(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Reduce Motion</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Freeze WebGL mesh animation &amp; transitions</div>
                </div>
                <input
                  type="checkbox"
                  checked={reduceMotion}
                  onChange={(e) => setReduceMotion(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>
            </div>
          </NeoCard>
        </div>

        {/* ── 2. PLAYBACK, AUTOMIX & LOUDNESS ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Volume2 className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Playback, AutoMix &amp; Audio Engine
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-5 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {/* Streaming Quality */}
            <div className="space-y-2.5">
              <div>
                <div className="text-xs sm:text-sm font-bold">Streaming Audio Quality</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Preferred tier requested from Addon providers and InnerTube streams
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['very_high', 'high', 'data_saver'] as AudioQuality[]).map((q) => {
                  const isSelected = audioQuality === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setAudioQuality(q)}
                      className="p-3 rounded-xl border text-left transition-all cursor-pointer"
                      style={{
                        borderColor: isSelected ? 'var(--keyColor)' : 'var(--border-subtle)',
                        backgroundColor: isSelected
                          ? 'color-mix(in srgb, var(--keyColor) 14%, transparent)'
                          : 'var(--surface-glass)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{qualityLabels[q].split(' ')[0]}</span>
                        {isSelected && <Check className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />}
                      </div>
                      <div className="text-[10px] mt-1" style={{ color: 'var(--textSecondary)' }}>
                        {qualityLabels[q]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AutoMix Transition Mode */}
            <div className="space-y-3 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs sm:text-sm font-bold flex items-center gap-1.5">
                    <Disc3 className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> NeoTunes AutoMix Transitions
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    Real-time Web Audio phrase analysis, Camelot key matching, and high-pass EQ transitions
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={automixEnabled}
                  onChange={(e) => setAutomixEnabled(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </div>

              {automixEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {automixOptions.map((mode) => {
                    const active = automixMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setAutomixMode(mode.id)}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer"
                        style={{
                          borderColor: active ? 'var(--keyColor)' : 'var(--border-subtle)',
                          backgroundColor: active
                            ? 'color-mix(in srgb, var(--keyColor) 14%, transparent)'
                            : 'var(--surface-glass)',
                        }}
                      >
                        <div className="text-xs font-bold">{mode.title}</div>
                        <div className="text-[10px] mt-1" style={{ color: 'var(--textSecondary)' }}>
                          {mode.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Crossfade Slider */}
            <div className="space-y-2 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs sm:text-sm font-bold">Crossfade Overlap Duration</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    Seconds of Dual-Deck overlap between outgoing and incoming tracks
                  </div>
                </div>
                <span className="text-xs font-mono font-bold" style={{ color: 'var(--keyColor)' }}>
                  {crossfadeDuration}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={crossfadeDuration}
                onChange={(e) => setCrossfadeDuration(parseInt(e.target.value, 10))}
                className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer"
                style={{ accentColor: 'var(--keyColor)' }}
              />
            </div>

            {/* Toggles Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Gapless Playback</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Eliminate gaps on live/continuous albums</div>
                </div>
                <input
                  type="checkbox"
                  checked={gaplessPlayback}
                  onChange={(e) => setGaplessPlayback(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Autoplay Endless Queue</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Queue InnerTube Up-Next tracks automatically</div>
                </div>
                <input
                  type="checkbox"
                  checked={autoplay}
                  onChange={(e) => setAutoplay(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Loudness Normalization (-14 LUFS)</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Dynamic soft limiter to match volume across tracks</div>
                </div>
                <input
                  type="checkbox"
                  checked={loudnessNormalization}
                  onChange={(e) => setLoudnessNormalization(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Sleep Timer Exponential Fade</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Gently fade out volume over final 15s</div>
                </div>
                <input
                  type="checkbox"
                  checked={sleepTimerFadeOut}
                  onChange={(e) => setSleepTimerFadeOut(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--textSecondary)' }}>
                  Quick Sleep Timer {sleepTimerMinutes ? `(${sleepTimerMinutes === -1 ? 'End of Track' : `${sleepTimerMinutes}m active`})` : ''}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Off', val: null },
                    { label: '15m', val: 15 },
                    { label: '30m', val: 30 },
                    { label: '60m', val: 60 },
                    { label: '1 Track', val: -1 },
                  ].map((opt) => {
                    const active = sleepTimerMinutes === opt.val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setSleepTimer(opt.val);
                          showToast(opt.val === null ? 'Sleep timer turned off' : `Sleep timer: ${opt.label}`);
                        }}
                        className="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer"
                        style={{
                          borderColor: active ? 'var(--keyColor)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'color-mix(in srgb, var(--keyColor) 16%, transparent)' : 'var(--surface-glass)',
                          color: active ? 'var(--keyColor)' : 'var(--textPrimary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Skip Track Silence</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Trim silent outro tails before advancing</div>
                </div>
                <input
                  type="checkbox"
                  checked={silenceSkipEnabled}
                  onChange={(e) => setSilenceSkipEnabled(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>
            </div>
          </NeoCard>
        </div>

        {/* ── 3. EQUALIZER & SOUNDSTAGE ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Sliders className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Studio DSP, Tone Pad &amp; Soundstage
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-bold">NeoTunes Dual-Deck DSP &amp; 2D Tone Pad</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  7-band SVF parametric EQ, Karaoke vocal suppressor, Spatial Haas width &amp; live FFT
                </div>
              </div>
              <div className="flex items-center gap-2">
                <NeoButton variant="outline" size="sm" onClick={() => router.push('/audio')}>
                  Studio Lab
                </NeoButton>
                <NeoButton variant="primary" size="sm" onClick={() => setShowEqModal(true)}>
                  Open EQ &amp; Tone Pad
                </NeoButton>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {(['studio', 'concert', 'acoustic', 'bass'] as SoundstagePreset[]).map((preset) => {
                const isSelected = soundstagePreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSoundstagePreset(preset)}
                    className="p-3 rounded-xl border text-left transition-all cursor-pointer"
                    style={{
                      borderColor: isSelected ? 'var(--keyColor)' : 'var(--border-subtle)',
                      backgroundColor: isSelected
                        ? 'color-mix(in srgb, var(--keyColor) 14%, transparent)'
                        : 'var(--surface-glass)',
                    }}
                  >
                    <div className="text-xs font-bold">{soundstageLabels[preset]}</div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--textSecondary)' }}>
                      {isSelected ? 'Active' : 'Preset'}
                    </div>
                  </button>
                );
              })}
            </div>
          </NeoCard>
        </div>

        {/* ── 4. SYLLASYNC LYRICS & TRANSLATION WATERFALL ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <FileText className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Lyrics, Syllable Sync &amp; Translation
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-5 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Depth-Blur Inactive Lines</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Liquid Glass depth blur on unfocused lines</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsBlurUnfocused}
                  onChange={(e) => setLyricsBlurUnfocused(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Prioritize Word-Level Karaoke Sync</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Prefer TTML/LRC.red syllable timings over line-sync</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsPrioritizeSyllableSync}
                  onChange={(e) => setLyricsPrioritizeSyllableSync(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Ambient Lock-Screen Clock</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Display crisp date &amp; time over Kinetic Lyrics Stage</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsShowClock}
                  onChange={(e) => setLyricsShowClock(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Contextual Lyric Emojis</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Attach subtle expressive icons to focal lyric words</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsShowEmojis}
                  onChange={(e) => setLyricsShowEmojis(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Beat-Reactive Warp &amp; Bokeh</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Particle drift and radial warp streaks synced to beat energy</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsShowWarpFx}
                  onChange={(e) => setLyricsShowWarpFx(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-xs font-bold">Liquid Edge Rim Glow</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>Ambient luminous edge aura framing fullscreen stage</div>
                </div>
                <input
                  type="checkbox"
                  checked={lyricsShowEdgeGlow}
                  onChange={(e) => setLyricsShowEdgeGlow(e.target.checked)}
                  className="w-5 h-5 cursor-pointer rounded"
                  style={{ accentColor: 'var(--keyColor)' }}
                />
              </label>
            </div>

            <div className="pt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-bold">Kinetic Lyrics Stage Style</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    Choose default stage preset for Lyrics &amp; Second Screen
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <NeoButton variant="outline" size="sm" onClick={() => router.push('/lyrics')}>
                    Open Stage
                  </NeoButton>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {([
                  { id: 'spotlight', label: 'Spotlight' },
                  { id: 'sing', label: 'Apple Sing' },
                  { id: 'poster', label: 'Poster Split' },
                  { id: 'minimal', label: 'Glass Minimal' },
                ] as { id: LyricsVisualStyle; label: string }[]).map((opt) => {
                  const active = lyricsVisualStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLyricsVisualStyle(opt.id)}
                      className="px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--keyColor)' : 'var(--border-subtle)',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--keyColor) 14%, transparent)'
                          : 'var(--surface-glass)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-bold">Default Lyric Translation Language</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Inline bilingual translation beneath active synced lyrics
                </div>
              </div>
              <select
                value={lyricsTranslationLang}
                onChange={(e) => setLyricsTranslationLang(e.target.value)}
                className="px-3 py-2 rounded-xl border text-xs font-semibold outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--textPrimary)',
                }}
              >
                {TRANSLATION_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Provider Waterfall Priority */}
            <div className="pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs sm:text-sm font-bold">Lyrics Waterfall Priority</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    Reorder or disable providers tried when fetching lyrics
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {lyricsProviderOrder.map((id, idx) => {
                  const meta = LYRIC_PROVIDER_LABELS[id] || { label: id, desc: 'Lyric provider' };
                  const enabled = !lyricsDisabledProviders.includes(id);
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                      style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleLyricsProvider(id)}
                          className="w-4 h-4 rounded cursor-pointer"
                          style={{ accentColor: 'var(--keyColor)' }}
                        />
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${enabled ? '' : 'opacity-45 line-through'}`}>
                            {idx + 1}. {meta.label}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--textSecondary)' }}>
                            {meta.desc}
                          </div>
                        </div>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveProvider(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded-lg hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveProvider(idx, 1)}
                          disabled={idx === lyricsProviderOrder.length - 1}
                          className="p-1 rounded-lg hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </NeoCard>
        </div>

        {/* ── 5. SCROBBLING & INTEGRATIONS ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Radio className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Scrobbling &amp; Presence
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-4 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs sm:text-sm font-bold">Enable Automatic Scrobbling</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Submit played tracks (&ge; 30s) to Last.fm / ListenBrainz alongside local Replay stats
                </div>
              </div>
              <input
                type="checkbox"
                checked={scrobbleEnabled}
                onChange={(e) => setScrobbleConfig({ scrobbleEnabled: e.target.checked })}
                className="w-5 h-5 cursor-pointer rounded"
                style={{ accentColor: 'var(--keyColor)' }}
              />
            </div>

            <form onSubmit={(e) => e.preventDefault()} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
              <div className="space-y-1">
                <label htmlFor="lastfm-username" className="text-[11px] font-bold" style={{ color: 'var(--textSecondary)' }}>
                  Last.fm Username
                </label>
                <input
                  id="lastfm-username"
                  name="lastfm-username"
                  type="text"
                  autoComplete="off"
                  value={lastFmUsername}
                  onChange={(e) => setScrobbleConfig({ lastFmUsername: e.target.value })}
                  placeholder="your-lastfm-handle"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--surface-glass)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--textPrimary)',
                  }}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="lastfm-session-key" className="text-[11px] font-bold" style={{ color: 'var(--textSecondary)' }}>
                  Last.fm Session Key (Optional)
                </label>
                <input
                  id="lastfm-session-key"
                  name="lastfm-session-key"
                  type="password"
                  autoComplete="off"
                  value={lastFmSessionKey}
                  onChange={(e) => setScrobbleConfig({ lastFmSessionKey: e.target.value })}
                  placeholder="Session token"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--surface-glass)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--textPrimary)',
                  }}
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="listenbrainz-token" className="text-[11px] font-bold" style={{ color: 'var(--textSecondary)' }}>
                  ListenBrainz User Token
                </label>
                <input
                  id="listenbrainz-token"
                  name="listenbrainz-token"
                  type="password"
                  autoComplete="off"
                  value={listenBrainzToken}
                  onChange={(e) => setScrobbleConfig({ listenBrainzToken: e.target.value })}
                  placeholder="Paste your ListenBrainz token for direct client scrobbling"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--surface-glass)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--textPrimary)',
                  }}
                />
              </div>
            </form>

            <label className="flex items-center justify-between gap-3 pt-4 cursor-pointer">
              <div>
                <div className="text-xs sm:text-sm font-bold">Rich Presence Broadcast</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Expose Now Playing metadata over MediaSession &amp; BroadcastChannel listeners
                </div>
              </div>
              <input
                type="checkbox"
                checked={discordPresenceEnabled}
                onChange={(e) => setDiscordPresenceEnabled(e.target.checked)}
                className="w-5 h-5 cursor-pointer rounded"
                style={{ accentColor: 'var(--keyColor)' }}
              />
            </label>
          </NeoCard>
        </div>

        {/* ── 6. DOWNLOADS & STORAGE ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Download className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Offline Vault &amp; Storage
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-4 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="text-xs sm:text-sm font-bold">Download Over Wi-Fi Only</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Prevent cellular data usage when saving offline lossless audio
                </div>
              </div>
              <input
                type="checkbox"
                checked={downloadWifiOnly}
                onChange={(e) => setDownloadWifiOnly(e.target.checked)}
                className="w-5 h-5 cursor-pointer rounded"
                style={{ accentColor: 'var(--keyColor)' }}
              />
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <div className="text-xs sm:text-sm font-bold">Offline Vault &amp; Local Audio Importer</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Manage IndexedDB cached audio and import local FLAC / MP3 / WAV files
                </div>
              </div>
              <NeoButton variant="outline" size="sm" onClick={() => router.push('/downloads')}>
                Open Vault
              </NeoButton>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <div className="text-xs sm:text-sm font-bold">Clear Temporary Cache</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Clear recent searches and ephemeral artwork lookup entries
                </div>
              </div>
              <NeoButton variant="secondary" size="sm" onClick={handleClearCache}>
                Clear Cache
              </NeoButton>
            </div>
          </NeoCard>
        </div>

        {/* ── 7. PRIVACY & RESET ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <Shield className="h-4 w-4 text-emerald-400" /> Privacy &amp; Reset
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-4 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between pt-1">
              <div>
                <div className="text-xs sm:text-sm font-bold">Private Session</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Pause listening history, Replay logging, and scrobbling
                </div>
              </div>
              <input
                type="checkbox"
                checked={privateSession}
                onChange={(e) => setPrivateSession(e.target.checked)}
                className="w-5 h-5 accent-emerald-400 cursor-pointer rounded"
              />
            </div>

            <div className="flex items-center justify-between pt-4 gap-3 flex-wrap">
              <div>
                <div className="text-xs sm:text-sm font-bold">Preferences Backup (Export / Import JSON)</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Save or restore theme, EQ, lyrics, AutoMix, and privacy preferences across browsers
                </div>
              </div>
              <div className="flex items-center gap-2">
                <NeoButton variant="outline" size="sm" onClick={handleExportSettings}>
                  <Download className="h-3.5 w-3.5" /> Export
                </NeoButton>
                <NeoButton variant="secondary" size="sm" onClick={() => importFileRef.current?.click()}>
                  <Upload className="h-3.5 w-3.5" /> Import
                </NeoButton>
                <input
                  id="import-settings-file"
                  name="import-settings-file"
                  aria-label="Import settings JSON file"
                  ref={importFileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportSettings}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <div className="text-xs sm:text-sm font-bold">Keyboard Shortcuts Reference</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  View all playback, search, and Lyrics Stage hotkeys (press ? anytime)
                </div>
              </div>
              <NeoButton
                variant="outline"
                size="sm"
                onClick={() => window.dispatchEvent(new CustomEvent('neotunes:open-shortcuts'))}
              >
                <Keyboard className="h-3.5 w-3.5" /> Shortcuts
              </NeoButton>
            </div>

            <div className="flex items-center justify-between pt-4">
              <div>
                <div className="text-xs sm:text-sm font-bold">Reset All Settings</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  Restore NeoTunes Apple Glass, DSP, lyrics, and playback settings to defaults
                </div>
              </div>
              <NeoButton variant="danger" size="sm" onClick={() => setShowResetConfirm(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </NeoButton>
            </div>
          </NeoCard>
        </div>

        {/* ── 8. BRAND, LEGAL & PLAY STORE COMPLIANCE ── */}
        <div className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
            <FileText className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Brand, Legal &amp; Open Source
          </h2>

          <NeoCard className="p-4 sm:p-5 space-y-1 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {[
              { label: 'About NeoTunes Studio', sub: 'Brand identity, v1.1.2 & com.neotunes.app', href: '/about' },
              { label: 'Downloads & Updates', sub: 'Get latest Android APK, Windows & QR (/get)', href: '/get' },
              { label: 'Privacy Policy', sub: 'Data safety, permissions & ad-free guarantee', href: '/privacy' },
              { label: 'Terms & Conditions / DMCA', sub: 'Usage terms, third-party trademarks & copyright', href: '/terms' },
              { label: 'MIT License & Attributions', sub: 'Open-source license & library credits', href: '/licenses' },
              { label: 'Delete Account & Data', sub: 'Purge local Vault/Replay or signed-in records', href: '/delete-account' },
              { label: 'Help & Support', sub: 'FAQs & support@neotunes.app', href: '/help' },
            ].map((item) => (
              <button
                key={item.href}
                type="button"
                onClick={() => router.push(item.href)}
                className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between text-left hover:opacity-85 transition-opacity cursor-pointer"
              >
                <div>
                  <div className="text-xs sm:text-sm font-bold">{item.label}</div>
                  <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    {item.sub}
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 opacity-50 shrink-0" />
              </button>
            ))}
          </NeoCard>
        </div>

        {/* Equalizer Modal */}
        <EqualizerModal isOpen={showEqModal} onClose={() => setShowEqModal(false)} />

        {/* Reset Confirmation Dialog */}
        {showResetConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md select-none">
            <div
              className="w-full max-w-sm p-6 rounded-3xl border shadow-2xl space-y-4 text-center"
              style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <Sparkles className="h-6 w-6 mx-auto" style={{ color: 'var(--keyColor)' }} />
              <h3 className="text-base font-bold">Reset All Preferences?</h3>
              <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
                This will restore all theme, DSP, AutoMix, lyrics, and playback settings to defaults.
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <NeoButton variant="ghost" size="sm" onClick={() => setShowResetConfirm(false)}>
                  Cancel
                </NeoButton>
                <NeoButton variant="danger" size="sm" onClick={handleConfirmReset}>
                  Confirm Reset
                </NeoButton>
              </div>
            </div>
          </div>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
