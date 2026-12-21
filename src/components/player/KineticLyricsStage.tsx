'use client';

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Clock,
  Sparkles,
  Wand2,
  Languages,
  Globe,
  ChevronDown,
  Check,
  Minus,
  Plus,
  Download,
  Maximize2,
  Minimize2,
  Monitor,
  ArrowLeft,
  Music2,
  SlidersHorizontal,
  Smile,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore, type LyricsVisualStyle } from '@/store/settings-store';
import { LyricClock } from '@/services/neocore/lyricClock';
import type { LyricsTimingKind, LyricWord, RichLyricLine } from '@/services/neocore/lyricsParser';
import {
  computeKineticFrame,
  ensureLineWords,
} from '@/services/neocore/kineticLyricsEngine';
import {
  sendStageCommand,
  type StageSyncSnapshot,
} from '@/services/neocore/stageSyncChannel';
import StageAtmosphereCanvas from '@/components/player/StageAtmosphereCanvas';
import { Artwork } from '@/components/ui/Artwork';
import { resolveArtwork } from '@/utils/artwork';
import { getArtistName, type Track } from '@/types';
import { cleanTitle } from '@/lib/searchEngine/normalizer';

const NON_LATIN_SCRIPT_RE = /[^\u0000-\u024F\s\d!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~’‘“”—–♪•]/;

const STYLE_OPTIONS: { id: LyricsVisualStyle; label: string; hint: string }[] = [
  { id: 'spotlight', label: 'Spotlight', hint: 'Kinetic hero word cluster (1)' },
  { id: 'sing', label: 'Apple Sing', hint: 'Syllable-synced flow (2)' },
  { id: 'poster', label: 'Poster Split', hint: 'Editorial dual-screen art (3)' },
  { id: 'minimal', label: 'Glass Minimal', hint: 'Calm late-night focus (4)' },
];

const LANGUAGES = [
  { code: 'none', label: 'Original' },
  { code: 'en', label: 'English' },
  { code: 'bn', label: 'Bengali' },
  { code: 'hi', label: 'Hindi' },
  { code: 'es', label: 'Spanish' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'fr', label: 'French' },
];

function formatClockParts(date: Date): { dateLabel: string; timeLabel: string } {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dateLabel = `${days[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]}`;
  const hh = date.getHours().toString().padStart(2, '0');
  const mm = date.getMinutes().toString().padStart(2, '0');
  return { dateLabel, timeLabel: `${hh}:${mm}` };
}

function formatSec(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function projectWordsOntoText(text: string, baseLine: RichLyricLine): LyricWord[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const start = baseLine.words?.[0]?.startMs ?? baseLine.timeMs;
  const rawEnd = baseLine.words?.[baseLine.words.length - 1]?.endMs ?? baseLine.endMs ?? baseLine.timeMs + 3200;
  const totalSpan = Math.max(400, rawEnd - start);
  const totalChars = tokens.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = start;
  return tokens.map((tok, i) => {
    const share = (Math.max(1, tok.length) / totalChars) * totalSpan;
    const wStart = Math.round(cursor);
    const wEnd = i === tokens.length - 1 ? Math.round(start + totalSpan) : Math.round(cursor + share);
    cursor += share;
    return { text: tok, startMs: wStart, endMs: Math.max(wStart + 50, wEnd) };
  });
}

export interface KineticLyricsStageProps {
  mode?: 'standalone' | 'embedded' | 'second-screen';
  onClose?: () => void;
  syncedSnapshot?: StageSyncSnapshot | null;
}

export default function KineticLyricsStage({
  mode = 'standalone',
  onClose,
  syncedSnapshot = null,
}: KineticLyricsStageProps) {
  const router = useRouter();
  const isSecondScreen = mode === 'second-screen';

  const storeState = usePlaybackStore();
  const track: Track | null = isSecondScreen
    ? syncedSnapshot?.track ?? null
    : storeState.currentTrack || storeState.history[0] || null;
  const isPlaying = isSecondScreen ? Boolean(syncedSnapshot?.isPlaying) : storeState.isPlaying;
  const duration = isSecondScreen ? (syncedSnapshot?.duration ?? 0) : storeState.duration;
  const seekNonce = isSecondScreen ? (syncedSnapshot?.seekNonce ?? 0) : storeState.seekNonce;
  const bpm = isSecondScreen ? (syncedSnapshot?.bpm ?? null) : storeState.nerdStats.bpm;

  const {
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
    lyricsBlurUnfocused,
    lyricsPrioritizeSyllableSync,
    lyricsTranslationLang,
    setLyricsTranslationLang,
    lyricsProviderOrder,
    lyricsDisabledProviders,
  } = useSettingsStore();

  const [lines, setLines] = useState<RichLyricLine[]>([]);
  const [translatedLines, setTranslatedLines] = useState<string[] | null>(null);
  const [romanMode, setRomanMode] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [availableProviders, setAvailableProviders] = useState<{ id: string; label: string }[]>([]);
  const [timingKind, setTimingKind] = useState<LyricsTimingKind>('plain');
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [syncOffsetMs, setSyncOffsetMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [showProvidersMenu, setShowProvidersMenu] = useState(false);
  const [showToolsTray, setShowToolsTray] = useState(false);
  const [browserFs, setBrowserFs] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [clockDate, setClockDate] = useState<Date>(() => new Date());
  const [nowMs, setNowMs] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const singScrollerRef = useRef<HTMLDivElement | null>(null);
  const singLineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScrollingUntilRef = useRef<number>(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clockRef = useRef<LyricClock>(new LyricClock(0));
  const lastSampleRef = useRef<{ ms: number; at: number; key: string }>({ ms: -1, at: 0, key: '' });
  const discCounterRef = useRef<number>(0);
  const syncedSnapshotRef = useRef<StageSyncSnapshot | null>(syncedSnapshot);
  syncedSnapshotRef.current = syncedSnapshot;

  // Update real-time Lock Screen clock
  useEffect(() => {
    const id = setInterval(() => setClockDate(new Date()), 5000);
    return () => clearInterval(id);
  }, []);

  // Auto-hide cinema HUD after 3.2s of pointer inactivity while playing
  const bumpHud = useCallback(() => {
    setHudVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (isPlaying) {
      idleTimerRef.current = setTimeout(() => {
        setHudVisible(false);
        setShowProvidersMenu(false);
      }, 3200);
    }
  }, [isPlaying]);

  useEffect(() => {
    bumpHud();
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [bumpHud]);

  // Persist fine sync offset per track
  useEffect(() => {
    if (!track?.id) {
      setSyncOffsetMs(0);
      return;
    }
    try {
      const raw = localStorage.getItem('neotunes_lyric_offsets');
      const map = raw ? JSON.parse(raw) : {};
      setSyncOffsetMs(Number(map[track.id]) || 0);
    } catch {
      setSyncOffsetMs(0);
    }
  }, [track?.id]);

  const adjustSyncOffset = (deltaMs: number) => {
    const next = deltaMs === 0 ? 0 : Math.max(-6000, Math.min(6000, syncOffsetMs + deltaMs));
    setSyncOffsetMs(next);
    if (!track?.id) return;
    try {
      const raw = localStorage.getItem('neotunes_lyric_offsets');
      const map = raw ? JSON.parse(raw) : {};
      if (next === 0) delete map[track.id];
      else map[track.id] = next;
      localStorage.setItem('neotunes_lyric_offsets', JSON.stringify(map));
    } catch {}
  };

  const activeOrder = useMemo(
    () => lyricsProviderOrder.filter((id) => !lyricsDisabledProviders.includes(id)).join(','),
    [lyricsProviderOrder, lyricsDisabledProviders]
  );

  const trackArtist = track ? getArtistName(track.artists || track.artist) : '';
  const trackAlbum = track
    ? typeof track.album === 'object'
      ? (track.album as any)?.name || ''
      : track.album || ''
    : '';
  const trackDurationMs = track ? track.durationMs || (track.duration ? track.duration * 1000 : 0) : 0;
  const trackVideoId =
    track?.sourceId?.length === 11
      ? track.sourceId
      : track?.youtubeVideoId?.length === 11
        ? track.youtubeVideoId
        : '';
  const artUrl = track ? resolveArtwork(track) : null;

  useEffect(() => {
    setSelectedProvider('');
  }, [track?.id]);

  // Fetch multi-provider lyrics
  useEffect(() => {
    setTranslatedLines(null);
    if (!track?.title) {
      setLines([]);
      setProviderLabel(null);
      return;
    }
    let cancelled = false;
    setLoading(true);

    const qs = new URLSearchParams({
      title: track.title,
      artist: trackArtist,
      durationMs: String(trackDurationMs),
      videoId: trackVideoId,
      album: trackAlbum,
      order: activeOrder,
      preferSyllable: lyricsPrioritizeSyllableSync ? '1' : '0',
    });
    if (selectedProvider) qs.set('provider', selectedProvider);

    const controller = new AbortController();
    fetch(`/api/lyrics?${qs.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setLines([]);
          setProviderLabel(null);
          setTimingKind('plain');
          return;
        }
        setLines(Array.isArray(data.richLines) ? data.richLines : []);
        setProviderLabel(data.providerLabel || null);
        setProviderId(data.providerId || null);
        setTimingKind(data.timingKind || 'plain');
        if (Array.isArray(data.availableProviders)) setAvailableProviders(data.availableProviders);
      })
      .catch((err) => {
        if (!cancelled && err?.name !== 'AbortError') setLines([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    track?.id,
    track?.title,
    trackArtist,
    trackDurationMs,
    trackVideoId,
    trackAlbum,
    selectedProvider,
    activeOrder,
    lyricsPrioritizeSyllableSync,
  ]);

  const hasNonLatinScript = useMemo(
    () => lines.some((l) => !l.isGap && NON_LATIN_SCRIPT_RE.test(l.text)),
    [lines]
  );

  // Translation & Romanization fetch
  useEffect(() => {
    if (!lines.length || (!romanMode && lyricsTranslationLang === 'none')) {
      setTranslatedLines(null);
      return;
    }
    const effectiveMode: 'translate' | 'romanize' = romanMode ? 'romanize' : 'translate';
    if (effectiveMode === 'romanize' && !hasNonLatinScript) {
      setTranslatedLines(null);
      return;
    }
    let cancelled = false;
    setTranslating(true);
    fetch('/api/lyrics/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lines: lines.map((l) => l.text),
        targetLang: romanMode ? 'en' : lyricsTranslationLang,
        mode: effectiveMode,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.translatedLines)) {
          setTranslatedLines(data.translatedLines);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lines, lyricsTranslationLang, romanMode, hasNonLatinScript]);

  // Synthesize prosody-weighted word timings for line-synced tracks & project Romanized words
  const preparedLines = useMemo(() => {
    const withWords = ensureLineWords(lines, timingKind);
    if (!romanMode || !translatedLines) return withWords;
    return withWords.map((line, idx) => {
      const roman = translatedLines[idx]?.trim();
      if (!roman || roman.toLowerCase() === line.text.trim().toLowerCase() || line.isGap) return line;
      return {
        ...line,
        words: projectWordsOntoText(roman, line),
      };
    });
  }, [lines, timingKind, romanMode, translatedLines]);

  // Steered 60/120fps LyricClock animation loop (works identically in master tab AND BroadcastChannel 2nd screen!)
  useEffect(() => {
    const trackKey = `${track?.id || ''}:${providerId || ''}:${isSecondScreen ? '2nd' : 'main'}`;
    if (lastSampleRef.current.key !== trackKey) {
      discCounterRef.current += 1;
      const startPos = isSecondScreen
        ? (syncedSnapshotRef.current?.progress ?? 0) * 1000
        : (usePlaybackStore.getState().progress || 0) * 1000;
      clockRef.current = new LyricClock(startPos);
      lastSampleRef.current = { ms: startPos, at: performance.now(), key: trackKey };
    }

    let raf = 0;
    let lastSeek = seekNonce;

    const tick = () => {
      const nowPerf = performance.now();
      let reportedMs = 0;
      let playingNow = false;
      let sampleUpdatedAt = nowPerf;

      if (isSecondScreen) {
        const snap = syncedSnapshotRef.current;
        playingNow = Boolean(snap?.isPlaying);
        const ageSec = playingNow && snap?.sentAt ? Math.max(0, (Date.now() - snap.sentAt) / 1000) : 0;
        reportedMs = ((snap?.progress ?? 0) + ageSec * (snap?.playbackRate ?? 1)) * 1000;
        sampleUpdatedAt = nowPerf;
      } else {
        const store = usePlaybackStore.getState();
        playingNow = store.isPlaying;
        reportedMs = (store.progress || 0) * 1000;
        sampleUpdatedAt =
          store.progressUpdatedAt > 0 && store.progressUpdatedAt <= nowPerf
            ? store.progressUpdatedAt
            : nowPerf;
      }

      if (seekNonce !== lastSeek) {
        lastSeek = seekNonce;
        discCounterRef.current += 1;
        lastSampleRef.current = { ms: reportedMs, at: nowPerf, key: trackKey };
      } else if (
        reportedMs !== lastSampleRef.current.ms ||
        (sampleUpdatedAt > lastSampleRef.current.at && sampleUpdatedAt <= nowPerf)
      ) {
        lastSampleRef.current = { ms: reportedMs, at: sampleUpdatedAt, key: trackKey };
      }

      let rawClockMs = reportedMs;
      if (!playingNow) {
        clockRef.current.hold(reportedMs, nowPerf);
      } else {
        rawClockMs = clockRef.current.frame(
          nowPerf,
          reportedMs,
          lastSampleRef.current.at,
          discCounterRef.current
        );
      }

      setNowMs(Math.max(0, rawClockMs + syncOffsetMs));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seekNonce, syncOffsetMs, track?.id, providerId, isSecondScreen]);

  const frame = useMemo(
    () =>
      computeKineticFrame(preparedLines, nowMs, {
        showEmojis: lyricsShowEmojis,
        translatedLines,
        romanMode,
        timingKind,
      }),
    [preparedLines, nowMs, lyricsShowEmojis, translatedLines, romanMode, timingKind]
  );

  // Smooth auto-scroll in Apple Sing mode
  useEffect(() => {
    if (lyricsVisualStyle !== 'sing' || Date.now() < userScrollingUntilRef.current) return;
    const container = singScrollerRef.current;
    const el = singLineRefs.current[frame.activeLineIndex];
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const relTop = container.scrollTop + (eRect.top - cRect.top);
    container.scrollTo({
      top: Math.max(0, relTop - cRect.height * 0.34),
      behavior: 'smooth',
    });
  }, [frame.activeLineIndex, lyricsVisualStyle]);

  // Transport actions (direct or remote-controlled via BroadcastChannel)
  const handleTogglePlay = useCallback(() => {
    if (isSecondScreen) {
      sendStageCommand({ command: 'TOGGLE_PLAY' });
    } else {
      storeState.setPlaying(!storeState.isPlaying);
    }
  }, [isSecondScreen, storeState]);

  const handleNext = useCallback(() => {
    if (isSecondScreen) sendStageCommand({ command: 'NEXT' });
    else storeState.nextTrack();
  }, [isSecondScreen, storeState]);

  const handlePrev = useCallback(() => {
    if (isSecondScreen) sendStageCommand({ command: 'PREV' });
    else storeState.prevTrack();
  }, [isSecondScreen, storeState]);

  const handleSeek = useCallback(
    (sec: number) => {
      if (isSecondScreen) sendStageCommand({ command: 'SEEK', seekTime: sec });
      else storeState.seekTo(sec);
    },
    [isSecondScreen, storeState]
  );

  const toggleBrowserFs = useCallback(() => {
    const target = stageRef.current || document.documentElement;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void target.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setBrowserFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handlePopOutSecondScreen = () => {
    const w = Math.min(1280, window.screen?.availWidth ? Math.round(window.screen.availWidth * 0.72) : 1120);
    const h = Math.min(820, window.screen?.availHeight ? Math.round(window.screen.availHeight * 0.78) : 720);
    window.open(
      '/lyrics/stage',
      'NeoTunesKineticStage',
      `width=${w},height=${h},menubar=no,toolbar=no,location=no,status=no`
    );
  };

  // Keyboard shortcuts on Stage
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      bumpHud();
      if (e.key === '1') setLyricsVisualStyle('spotlight');
      else if (e.key === '2') setLyricsVisualStyle('sing');
      else if (e.key === '3') setLyricsVisualStyle('poster');
      else if (e.key === '4') setLyricsVisualStyle('minimal');
      else if (e.key === 'c' || e.key === 'C') setLyricsShowClock(!lyricsShowClock);
      else if (e.key === 'e' || e.key === 'E') setLyricsShowEmojis(!lyricsShowEmojis);
      else if (e.key === 'g' || e.key === 'G') {
        const next = !(lyricsShowWarpFx && lyricsShowEdgeGlow);
        setLyricsShowWarpFx(next);
        setLyricsShowEdgeGlow(next);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleBrowserFs();
      } else if (e.key === 'Escape' && onClose && !document.fullscreenElement) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    bumpHud,
    lyricsShowClock,
    lyricsShowEmojis,
    lyricsShowWarpFx,
    lyricsShowEdgeGlow,
    setLyricsVisualStyle,
    setLyricsShowClock,
    setLyricsShowEmojis,
    setLyricsShowWarpFx,
    setLyricsShowEdgeGlow,
    toggleBrowserFs,
    onClose,
  ]);

  const handleDownloadShareCard = () => {
    if (!track || preparedLines.length === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#2a121b');
    grad.addColorStop(0.5, '#191922');
    grad.addColorStop(1, '#0c0c10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(72, 96, 936, 1158, 44);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "DM Sans", system-ui, sans-serif';
    ctx.fillText(cleanTitle(track.title).slice(0, 34), 132, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 30px "DM Sans", system-ui, sans-serif';
    ctx.fillText(trackArtist.slice(0, 40), 132, 250);

    const startIdx = Math.max(0, frame.activeLineIndex - 1);
    const slice = preparedLines.filter((l) => !l.isGap).slice(startIdx, startIdx + 5);
    let y = 410;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 54px "DM Sans", system-ui, sans-serif';
    for (const l of slice) {
      const words = l.text.split(' ');
      let curLine = '';
      for (const w of words) {
        const test = curLine ? `${curLine} ${w}` : w;
        if (ctx.measureText(test).width > 810) {
          ctx.fillText(curLine, 132, y);
          y += 72;
          curLine = w;
        } else {
          curLine = test;
        }
      }
      if (curLine) {
        ctx.fillText(curLine, 132, y);
        y += 96;
      }
      if (y > 1080) break;
    }

    ctx.fillStyle = '#fa586a';
    ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
    ctx.fillText('NEOTUNES KINETIC STAGE', 132, 1190);

    const link = document.createElement('a');
    link.download = `${track.title.replace(/[^a-z0-9]/gi, '_')}_kinetic_lyrics.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const { dateLabel, timeLabel } = formatClockParts(clockDate);
  const progressSec = Math.max(0, nowMs / 1000);
  const pct = duration > 0 ? Math.min(100, (progressSec / duration) * 100) : 0;

  if (!track) {
    return (
      <div
        ref={stageRef}
        className="relative w-full h-full min-h-[75vh] flex flex-col items-center justify-center p-6 text-center text-white overflow-hidden select-none bg-[#06070a]"
      >
        <StageAtmosphereCanvas
          artworkUrl={null}
          isPlaying={false}
          stylePreset={lyricsVisualStyle}
          showWarpFx={lyricsShowWarpFx}
          showEdgeGlow={lyricsShowEdgeGlow}
        />
        <div className="relative z-10 max-w-sm w-full p-8 rounded-3xl bg-white/[0.06] border border-white/15 backdrop-blur-2xl space-y-4 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-[var(--keyColor)]/20 border border-[var(--keyColor)]/35 flex items-center justify-center mx-auto text-[var(--keyColor)]">
            <Music2 className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight">
            {isSecondScreen ? 'Waiting for NeoTunes Playback' : 'Kinetic Lyrics Stage Ready'}
          </h2>
          <p className="text-xs text-white/65 leading-relaxed">
            {isSecondScreen
              ? 'Keep this window open on your second monitor. As soon as you play a song in your main NeoTunes tab, lyrics sync here automatically.'
              : 'Play any song to launch the live word-by-word Kinetic Spotlight stage, ambient clock, and dual-screen sync.'}
          </p>
          {!isSecondScreen && (
            <button
              type="button"
              onClick={() => router.push('/browse')}
              className="w-full py-2.5 px-4 rounded-full bg-[var(--keyColorBG,#fa233b)] text-white text-xs font-bold hover:brightness-110 transition-all cursor-pointer"
            >
              Browse Music
            </button>
          )}
        </div>
      </div>
    );
  }

  const displayTitle = cleanTitle(track.title);
  const heroKey = `${frame.activeLineIndex}:${frame.activeWordIndex}:${frame.heroWord?.text || ''}`;

  return (
    <div
      ref={stageRef}
      onPointerMove={bumpHud}
      onClick={bumpHud}
      onTouchStart={bumpHud}
      className="relative w-full h-full min-h-0 flex flex-col justify-between overflow-hidden select-none text-white bg-[#05060a] font-sans"
    >
      {/* Dynamic Multi-Layer Atmosphere + Audio-Reactive Particles & Warp Streaks */}
      <StageAtmosphereCanvas
        artworkUrl={artUrl}
        isPlaying={isPlaying}
        bpm={bpm}
        isInstrumentalGap={frame.isInstrumentalGap}
        wordImpactPulse={frame.entranceIntensity}
        stylePreset={lyricsVisualStyle}
        showWarpFx={lyricsShowWarpFx}
        showEdgeGlow={lyricsShowEdgeGlow}
      />

      {/* Poster Split Giant Editorial Watermark */}
      {lyricsVisualStyle === 'poster' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-14 sm:top-16 flex justify-center overflow-hidden z-[1] opacity-28"
        >
          <span className="text-[12vw] sm:text-[9.5vw] font-black uppercase tracking-tighter leading-none text-transparent bg-clip-text bg-gradient-to-b from-amber-300/75 via-rose-400/50 to-transparent whitespace-nowrap">
            {displayTitle}
          </span>
        </div>
      )}

      {/* Auto-Hiding Top Bar (reserves space for Windows Desktop titleBarOverlay caption controls) */}
      <header
        className={`relative z-30 flex items-center justify-between gap-3 pl-4 sm:pl-8 pr-[calc(1rem+var(--desktop-caption-right,0px))] sm:pr-[calc(2rem+var(--desktop-caption-right,0px))] pt-[max(env(safe-area-inset-top,14px),14px,var(--desktop-caption-top,0px))] sm:pt-[max(1.25rem,var(--desktop-caption-top,0px))] transition-opacity duration-500 desktop-drag-region ${
          hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {mode === 'embedded' && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xl cursor-pointer transition-colors"
              title="Exit Kinetic Stage"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Exit Stage</span>
            </button>
          ) : !isSecondScreen ? (
            <button
              type="button"
              onClick={() => router.back()}
              className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center backdrop-blur-xl cursor-pointer transition-colors"
              aria-label="Go back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}

          <div className="flex items-center gap-2.5 min-w-0 px-2.5 py-1 rounded-full bg-black/30 border border-white/10 backdrop-blur-xl">
            <Artwork
              source={artUrl || undefined}
              size="small"
              className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-white/20"
              alt={displayTitle}
            />
            <div className="min-w-0 pr-1">
              <div className="text-xs font-bold truncate max-w-[160px] sm:max-w-[260px]">{displayTitle}</div>
              <div className="text-[10px] text-white/65 truncate max-w-[160px] sm:max-w-[260px]">{trackArtist}</div>
            </div>
          </div>
        </div>

        {/* Center Style Switcher Pills */}
        <div className="hidden md:flex items-center gap-1 p-1 rounded-full bg-black/35 border border-white/12 backdrop-blur-2xl">
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLyricsVisualStyle(opt.id)}
              title={opt.hint}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                lyricsVisualStyle === opt.id
                  ? 'bg-white/95 text-black shadow-md'
                  : 'text-white/75 hover:text-white hover:bg-white/10'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Right Quick Stage Controls */}
        <div className="flex items-center gap-1.5 shrink-0 desktop-no-drag">
          {!isSecondScreen && (
            <button
              type="button"
              onClick={handlePopOutSecondScreen}
              className="h-9 px-3 rounded-full bg-black/40 hover:bg-white/15 border border-white/15 text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-xl cursor-pointer transition-colors"
              title="Open Synced Second-Screen Stage"
            >
              <Monitor className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)]" />
              <span className="hidden sm:inline">2nd Screen</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowToolsTray((v) => !v)}
            className={`h-9 w-9 rounded-full border flex items-center justify-center backdrop-blur-xl cursor-pointer transition-colors ${
              showToolsTray
                ? 'bg-[var(--keyColorBG,#fa233b)] text-white border-[var(--keyColor,#fa586a)] shadow-[0_0_16px_rgba(var(--keyColor-rgb),0.45)]'
                : 'bg-black/40 hover:bg-white/15 border-white/15 text-white'
            }`}
            title="Lyrics & Stage Settings"
            aria-label="Lyrics and Stage Settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleBrowserFs}
            className="h-9 w-9 rounded-full bg-black/40 hover:bg-white/15 border border-white/15 flex items-center justify-center backdrop-blur-xl cursor-pointer transition-colors"
            title="Toggle Fullscreen (F)"
            aria-label="Toggle Fullscreen"
          >
            {browserFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Expandable Stage Settings & Provider Tray */}
      <AnimatePresence>
        {showToolsTray && hudVisible && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="relative z-40 mx-auto mt-2 px-4 max-w-4xl w-full"
          >
            <div className="p-3 rounded-2xl bg-black/65 border border-white/15 backdrop-blur-2xl shadow-2xl flex flex-wrap items-center justify-between gap-2.5 text-xs">
              {/* Mobile style selector */}
              <div className="flex md:hidden items-center gap-1 bg-white/10 p-1 rounded-full w-full justify-between">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLyricsVisualStyle(opt.id)}
                    className={`flex-1 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      lyricsVisualStyle === opt.id ? 'bg-white text-black' : 'text-white/75'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Provider Selector */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProvidersMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-semibold cursor-pointer"
                >
                  <span>{providerLabel || (loading ? 'Searching…' : 'Provider')}</span>
                  {timingKind === 'syllable' && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--keyColorBG,#fa233b)] text-[9px] font-bold">
                      WORD
                    </span>
                  )}
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                {showProvidersMenu && availableProviders.length > 0 && (
                  <div className="absolute left-0 top-full mt-1.5 w-60 rounded-2xl bg-[#16171d]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-50">
                    {availableProviders.map((p) => (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => {
                          setSelectedProvider(p.id);
                          setShowProvidersMenu(false);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs text-left text-white/85 hover:bg-white/10 cursor-pointer"
                      >
                        <span>{p.label}</span>
                        {providerId === p.id && <Check className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Visual toggles */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLyricsShowClock(!lyricsShowClock)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    lyricsShowClock ? 'bg-white text-black border-white' : 'bg-white/10 text-white/80 border-white/10'
                  }`}
                >
                  <Clock className="h-3 w-3" /> Clock
                </button>

                <button
                  type="button"
                  onClick={() => setLyricsShowEmojis(!lyricsShowEmojis)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    lyricsShowEmojis ? 'bg-white text-black border-white' : 'bg-white/10 text-white/80 border-white/10'
                  }`}
                >
                  <Smile className="h-3 w-3" /> Emojis
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !(lyricsShowWarpFx && lyricsShowEdgeGlow);
                    setLyricsShowWarpFx(next);
                    setLyricsShowEdgeGlow(next);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                    lyricsShowWarpFx ? 'bg-white text-black border-white' : 'bg-white/10 text-white/80 border-white/10'
                  }`}
                >
                  <Wand2 className="h-3 w-3" /> Warp &amp; Glow
                </button>

                {hasNonLatinScript && (
                  <button
                    type="button"
                    onClick={() => setRomanMode((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                      romanMode ? 'bg-white text-black border-white' : 'bg-white/10 text-white/80 border-white/10'
                    }`}
                  >
                    <Languages className="h-3 w-3" /> {translating && romanMode ? '…' : 'Roman (A-Z)'}
                  </button>
                )}

                <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/10 border border-white/10 text-[11px]">
                  <Globe className="h-3 w-3 opacity-75" />
                  <select
                    value={lyricsTranslationLang}
                    onChange={(e) => {
                      setRomanMode(false);
                      setLyricsTranslationLang(e.target.value);
                    }}
                    className="bg-transparent text-white text-[11px] font-medium focus:outline-none cursor-pointer"
                    aria-label="Translate lyrics"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#18181f] text-white">
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                {timingKind !== 'plain' && (
                  <div className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/10 border border-white/10 text-[11px]">
                    <button type="button" onClick={() => adjustSyncOffset(-250)} className="p-0.5 hover:text-[var(--keyColor)] cursor-pointer">
                      <Minus className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => adjustSyncOffset(0)} className="px-1 font-semibold tabular-nums cursor-pointer">
                      {syncOffsetMs === 0 ? 'Sync' : `${syncOffsetMs > 0 ? '+' : ''}${(syncOffsetMs / 1000).toFixed(2)}s`}
                    </button>
                    <button type="button" onClick={() => adjustSyncOffset(250)} className="p-0.5 hover:text-[var(--keyColor)] cursor-pointer">
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleDownloadShareCard}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/10 cursor-pointer"
                  title="Download Lyrics Card PNG"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ambient Lock-Screen Date & Clock */}
      {lyricsShowClock && lyricsVisualStyle !== 'sing' && lyricsVisualStyle !== 'poster' && (
        <div className="relative z-10 flex flex-col items-center justify-center pt-1.5 sm:pt-3 pointer-events-none select-none shrink-0">
          <span className="text-[11px] sm:text-xs font-semibold tracking-wider text-white/70 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            {dateLabel}
          </span>
          <span
            className="text-[36px] sm:text-[48px] lg:text-[58px] font-bold leading-none tracking-tight text-white/80 tabular-nums drop-shadow-[0_6px_28px_rgba(0,0,0,0.45)]"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {timeLabel}
          </span>
        </div>
      )}

      {/* MAIN LYRICS STAGE */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-5 sm:px-12 overflow-hidden">
        {loading && preparedLines.length === 0 ? (
          <div className="flex flex-col items-center gap-3 text-white/70">
            <Sparkles className="h-7 w-7 animate-spin text-[var(--keyColor,#fa586a)]" />
            <p className="text-sm font-semibold tracking-wide">Syncing Kinetic Lyrics…</p>
          </div>
        ) : preparedLines.length === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center text-white/65 max-w-md">
            <Music2 className="h-9 w-9 opacity-55 mb-1" />
            <p className="text-lg font-bold text-white/90">{displayTitle}</p>
            <p className="text-xs text-white/55">Lyrics unavailable for this track — enjoy the ambient stage.</p>
          </div>
        ) : lyricsVisualStyle === 'sing' ? (
          /* STYLE 2: APPLE SING FLUID SCROLLING WATERFALL */
          <div
            ref={singScrollerRef}
            onWheel={() => {
              userScrollingUntilRef.current = Date.now() + 3500;
            }}
            onTouchStart={() => {
              userScrollingUntilRef.current = Date.now() + 3500;
            }}
            className="w-full max-w-4xl h-full overflow-y-auto scrollbar-none py-16 space-y-6 px-2 sm:px-6"
            style={{
              WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 12%, #000 86%, transparent 100%)',
              maskImage: 'linear-gradient(180deg, transparent 0%, #000 12%, #000 86%, transparent 100%)',
            }}
          >
            {preparedLines.map((line, idx) => {
              const dist = Math.abs(idx - frame.activeLineIndex);
              const isCurrent = timingKind !== 'plain' && idx === frame.activeLineIndex;
              const isPast = timingKind !== 'plain' && idx < frame.activeLineIndex;
              const blurPx =
                lyricsBlurUnfocused && timingKind !== 'plain' && !isCurrent && dist >= 2
                  ? Math.min(2.2, (dist - 1) * 0.65)
                  : 0;
              const opacity =
                timingKind === 'plain' ? 0.9 : isCurrent ? 1 : isPast ? 0.34 : dist === 1 ? 0.62 : 0.38;

              if (line.isGap) {
                return (
                  <div key={`${idx}-gap`} className={`flex items-center gap-2.5 py-2 ${isCurrent ? 'opacity-95' : 'opacity-25'}`}>
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className={`h-3 w-3 rounded-full bg-white ${isCurrent ? 'animate-pulse' : ''}`}
                        style={{ animationDelay: `${d * 180}ms` }}
                      />
                    ))}
                  </div>
                );
              }

              const sub = translatedLines?.[idx]?.trim();
              const showRomanPrimary = Boolean(romanMode && sub && sub.toLowerCase() !== line.text.trim().toLowerCase());
              const displaySub = showRomanPrimary
                ? line.text
                : sub && sub.toLowerCase() !== line.text.trim().toLowerCase()
                  ? sub
                  : null;

              return (
                <button
                  key={`${idx}-${line.timeMs}`}
                  type="button"
                  ref={(el) => {
                    singLineRefs.current[idx] = el;
                  }}
                  onClick={() => timingKind !== 'plain' && handleSeek(line.timeMs / 1000)}
                  style={{
                    opacity,
                    filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                    transform: isCurrent ? 'scale(1.03)' : 'scale(1)',
                    transformOrigin: line.alignment === 'end' ? 'right center' : 'left center',
                  }}
                  className={`block w-full transition-[opacity,filter,transform] duration-300 ease-out cursor-pointer ${
                    line.alignment === 'end' ? 'text-right' : 'text-left'
                  }`}
                >
                  <div className="font-bold leading-[1.35] py-0.5 tracking-tight text-2xl sm:text-4xl lg:text-[44px]">
                    {timingKind !== 'plain' && line.words.length > 0 ? (
                      <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
                        {line.words.map((w, wi) => {
                          const p = isPast
                            ? 100
                            : !isCurrent
                              ? 0
                              : nowMs <= w.startMs
                                ? 0
                                : nowMs >= w.endMs
                                  ? 100
                                  : ((nowMs - w.startMs) / Math.max(1, w.endMs - w.startMs)) * 100;
                          const lit = isCurrent && p > 0 && p < 100;
                          return (
                            <span
                              key={wi}
                              style={
                                isCurrent
                                  ? {
                                      backgroundImage: `linear-gradient(90deg, #ffffff ${p}%, rgba(255,255,255,0.42) ${Math.min(100, p + 12)}%)`,
                                      WebkitBackgroundClip: 'text',
                                      backgroundClip: 'text',
                                      color: 'transparent',
                                      transform: lit ? 'translateY(-1.5px)' : 'none',
                                      filter: lit ? 'drop-shadow(0 0 14px rgba(255,255,255,0.5))' : undefined,
                                    }
                                  : { color: 'rgba(255,255,255,0.94)' }
                              }
                              className="inline-block transition-transform duration-150"
                            >
                              {w.text}
                            </span>
                          );
                        })}
                      </span>
                    ) : (
                      <span>{showRomanPrimary ? sub : line.text}</span>
                    )}
                  </div>
                  {displaySub && (
                    <div className="mt-1.5 text-sm sm:text-lg font-medium text-white/68">{displaySub}</div>
                  )}
                </button>
              );
            })}
          </div>
        ) : frame.isInstrumentalGap ? (
          /* INSTRUMENTAL INTERLUDE / INTRO SHOWCASE */
          <div className="w-full max-w-xl flex flex-col items-center justify-center text-center gap-4 px-4">
            <motion.div
              animate={{ scale: isPlaying ? [1, 1.03, 1] : 0.96 }}
              transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
              className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/25"
            >
              <Artwork source={artUrl || undefined} variant="hero" className="w-full h-full object-cover" alt={displayTitle} />
            </motion.div>

            <div className="space-y-0.5 max-w-md">
              <p className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">{displayTitle}</p>
              <p className="text-xs sm:text-sm font-medium text-white/65 truncate">{trackArtist}</p>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              {[0, 1, 2, 3].map((dot) => (
                <motion.span
                  key={dot}
                  animate={
                    isPlaying
                      ? { scaleY: [0.45, 1.25, 0.55], opacity: [0.55, 1, 0.55] }
                      : { scaleY: 0.5, opacity: 0.45 }
                  }
                  transition={{ repeat: Infinity, duration: 1.15, delay: dot * 0.16 }}
                  className="w-1.5 h-5 rounded-full bg-[var(--keyColor,#fa586a)] shadow-[0_0_14px_rgba(var(--keyColor-rgb),0.75)]"
                />
              ))}
              <span className="ml-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/65">
                {frame.nextCueInSec > 1 ? `Vocals in ${frame.nextCueInSec}s` : 'Instrumental'}
              </span>
            </div>

            <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[var(--keyColor,#fa586a)] rounded-full transition-all duration-150"
                style={{ width: `${Math.round(frame.gapProgress * 100)}%` }}
              />
            </div>

            {frame.upcomingLines.length > 0 && (
              <div className="w-full max-w-lg px-5 py-3.5 rounded-2xl bg-black/40 border border-white/12 backdrop-blur-2xl shadow-xl space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[var(--keyColor,#fa586a)]">
                  Coming Up
                </div>
                {frame.upcomingLines.map((lineTxt, idx) => (
                  <p
                    key={idx}
                    className={`${
                      idx === 0 ? 'text-sm sm:text-base font-bold text-white/92' : 'text-xs sm:text-sm font-medium text-white/55'
                    } line-clamp-2 leading-relaxed`}
                  >
                    {lineTxt}
                  </p>
                ))}
              </div>
            )}
          </div>
        ) : lyricsVisualStyle === 'minimal' ? (
          /* STYLE 4: GLASS MINIMAL */
          <div className="max-w-3xl w-full flex flex-col items-center text-center space-y-4">
            <div className="px-6 py-7 sm:px-10 sm:py-9 rounded-[32px] bg-white/[0.06] border border-white/12 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.45)] space-y-3">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.35] py-0.5">
                {(frame.activeLine?.words || []).map((w, wi) => {
                  const isActive = wi === frame.activeWordIndex;
                  const isDone = wi < frame.activeWordIndex;
                  return (
                    <span
                      key={wi}
                      className="transition-all duration-200"
                      style={{
                        color: isActive ? '#ffffff' : isDone ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.38)',
                        textShadow: isActive ? '0 0 24px rgba(255,255,255,0.65)' : undefined,
                        transform: isActive ? 'scale(1.06)' : 'scale(1)',
                      }}
                    >
                      {w.text}
                    </span>
                  );
                })}
              </div>
              {frame.subtitleText && (
                <p className="text-sm sm:text-base font-medium text-white/65">{frame.subtitleText}</p>
              )}
            </div>
            {frame.upcomingLineText && (
              <p className="text-xs sm:text-sm font-medium text-white/40 truncate max-w-xl">
                {frame.upcomingLineText}
              </p>
            )}
          </div>
        ) : lyricsVisualStyle === 'poster' ? (
          /* STYLE 3: EDITORIAL POSTER SPLIT (Cohesive Phrase-Sync beside Floating Artwork Card) */
          <div className="w-full max-w-5xl flex flex-col lg:flex-row items-center justify-center gap-7 lg:gap-14">
            <div className="flex flex-col items-center text-center gap-3 shrink-0">
              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: isPlaying ? 1 : 0.96 }}
                transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                className="relative w-40 h-40 sm:w-52 sm:h-52 lg:w-64 lg:h-64 rounded-3xl overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.75)] ring-1 ring-white/25"
              >
                <Artwork source={artUrl || undefined} variant="hero" className="w-full h-full object-cover" alt={displayTitle} />
              </motion.div>
              <div className="max-w-[260px]">
                <p className="text-sm sm:text-base font-extrabold text-white truncate">{displayTitle}</p>
                <p className="text-xs text-white/60 truncate">{trackArtist}</p>
              </div>
            </div>

            <div className="flex-1 min-w-0 max-w-2xl flex flex-col items-center lg:items-start text-center lg:text-left gap-3.5 px-2">
              {frame.prevLineText && (
                <p className="text-sm sm:text-base font-semibold text-white/35 line-clamp-1 leading-relaxed">
                  {frame.prevLineText}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1.5 text-2xl sm:text-4xl lg:text-[42px] font-black tracking-tight leading-[1.36] py-0.5">
                {frame.activeLine?.words?.length ? (
                  frame.activeLine.words.map((w, wi) => {
                    const isActive = wi === frame.activeWordIndex;
                    const isDone = wi < frame.activeWordIndex;
                    return (
                      <span
                        key={`${frame.activeLineIndex}-${wi}`}
                        className="transition-all duration-150 inline-block"
                        style={{
                          color: isActive ? '#ffffff' : isDone ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.36)',
                          textShadow: isActive ? '0 0 28px rgba(255,255,255,0.75)' : undefined,
                          transform: isActive ? 'scale(1.06) translateY(-1px)' : 'scale(1)',
                        }}
                      >
                        {w.text}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-white drop-shadow-[0_4px_24px_rgba(255,255,255,0.35)]">
                    {frame.activeLine?.text || ''}
                  </span>
                )}
              </div>

              {frame.subtitleText && (
                <p className="px-3.5 py-1 rounded-full bg-white/[0.08] border border-white/12 backdrop-blur-md text-xs sm:text-sm font-medium text-white/85 max-w-xl">
                  {frame.subtitleText}
                </p>
              )}

              {frame.upcomingLines.length > 0 && (
                <div className="pt-1 space-y-1 max-w-xl">
                  {frame.upcomingLines.map((nextTxt, idx) => (
                    <p
                      key={idx}
                      className={`${
                        idx === 0 ? 'text-sm sm:text-base font-semibold text-white/50' : 'text-xs sm:text-sm font-medium text-white/28'
                      } line-clamp-1 leading-relaxed`}
                    >
                      {nextTxt}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* STYLE 1: SPOTLIGHT KINETIC WORD CLUSTER */
          <div className="w-full max-w-5xl flex flex-col items-center justify-center">
            <div className="flex flex-col items-center justify-center text-center min-h-[210px] sm:min-h-[260px] max-w-4xl w-full">
              {/* Preceding phrase words tightly cascading upward */}
              <div className="min-h-[44px] sm:min-h-[58px] flex flex-wrap items-end justify-center gap-x-3 gap-y-1 mb-2 px-2">
                {frame.prevWords.map((pw) => (
                  <motion.span
                    key={`prev-${frame.activeLineIndex}-${pw.index}`}
                    initial={{ opacity: 0, y: 12, scale: 0.92 }}
                    animate={{
                      opacity: pw.opacity,
                      y: pw.offsetY,
                      x: pw.offsetX * 0.4,
                      scale: pw.scale,
                    }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    style={{
                      filter: pw.blurPx > 0 ? `blur(${pw.blurPx}px)` : undefined,
                    }}
                    className="inline-flex items-center gap-1 text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight text-white/90 leading-[1.3]"
                  >
                    <span>{pw.text}</span>
                    {pw.glyph && <span className="text-[0.8em]">{pw.glyph}</span>}
                  </motion.span>
                ))}
              </div>

              {/* HERO ACTIVE WORD with Length-Adaptive Scale + Motion-Blur Snap */}
              <div className="relative flex items-center justify-center py-1 sm:py-2 min-h-[76px] sm:min-h-[112px] w-full">
                <AnimatePresence mode="popLayout">
                  {frame.heroWord && (() => {
                    const charLen = frame.heroWord.text.length;
                    const heroSize =
                      charLen > 13
                        ? 'clamp(1.85rem, 5.2vw, 3.85rem)'
                        : charLen > 8
                          ? 'clamp(2.3rem, 6.8vw, 5.15rem)'
                          : 'clamp(2.85rem, 9vw, 6.75rem)';
                    return (
                      <motion.div
                        key={heroKey}
                        initial={{ opacity: 0.25, scale: 0.82, y: 16, filter: 'blur(9px)' }}
                        animate={{
                          opacity: 1,
                          scale: frame.heroWord.scale,
                          y: 0,
                          filter: `blur(${(frame.heroWord.blurPx * 0.35).toFixed(2)}px)`,
                        }}
                        exit={{ opacity: 0, scale: 1.08, y: -18, filter: 'blur(7px)' }}
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 26,
                          mass: 0.72,
                        }}
                        className="inline-flex items-center justify-center gap-2.5 sm:gap-4 px-3 max-w-full"
                      >
                        <span
                          className="font-black tracking-tight leading-[1.2] py-0.5 text-white text-center max-w-full break-words"
                          style={{
                            fontSize: heroSize,
                            textShadow:
                              '0 10px 42px rgba(255,255,255,0.42), 0 4px 18px rgba(0,0,0,0.55)',
                          }}
                        >
                          {frame.heroWord.text}
                        </span>
                        {frame.heroWord.glyph && (
                          <motion.span
                            initial={{ scale: 0.5, rotate: -14, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                            style={{ fontSize: 'clamp(1.85rem, 5.8vw, 4rem)' }}
                            className="drop-shadow-[0_6px_22px_rgba(255,255,255,0.45)]"
                          >
                            {frame.heroWord.glyph}
                          </motion.span>
                        )}
                      </motion.div>
                    );
                  })()}
                </AnimatePresence>
              </div>

              {/* Active Line Context Capsule (keeps full multi-word Hindi/Bengali meaning clear) */}
              {frame.activeLine && frame.activeLine.words.length > 1 && (
                <div className="mt-2 px-4 py-1.5 rounded-full bg-white/[0.06] border border-white/10 backdrop-blur-md flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 max-w-2xl">
                  {frame.activeLine.words.map((w, wi) => (
                    <span
                      key={`ctx-${frame.activeLineIndex}-${wi}`}
                      className={`text-xs sm:text-sm leading-relaxed transition-colors ${
                        wi === frame.activeWordIndex
                          ? 'font-bold text-white'
                          : wi < frame.activeWordIndex
                            ? 'font-medium text-white/65'
                            : 'font-medium text-white/35'
                      }`}
                    >
                      {w.text}
                    </span>
                  ))}
                </div>
              )}

              {/* Translation / Romanization / Backing Vocal Subtitle */}
              {frame.subtitleText && (
                <motion.p
                  key={frame.subtitleText}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 0.86, y: 0 }}
                  className="mt-3 px-4 py-1.5 rounded-full bg-white/[0.08] border border-white/12 backdrop-blur-md text-xs sm:text-sm font-medium text-white/90 max-w-2xl"
                >
                  {frame.subtitleText}
                </motion.p>
              )}

              {/* Subtle Next-Line Preview */}
              {frame.upcomingLineText && (
                <p className="mt-3 text-xs sm:text-sm font-medium text-white/38 truncate max-w-xl px-4">
                  {frame.upcomingLineText}
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Minimalist Corner Indicator when HUD fades (just like Video 1 bottom-right icon) */}
      <div
        className={`fixed bottom-4 right-5 z-20 transition-opacity duration-500 ${
          hudVisible ? 'opacity-0 pointer-events-none' : 'opacity-85'
        }`}
      >
        <button
          type="button"
          onClick={bumpHud}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-xl shadow-lg cursor-pointer"
          title="Show stage controls"
        >
          <Artwork source={artUrl || undefined} size="small" className="w-5 h-5 rounded-full object-cover" alt={displayTitle} />
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--keyColor,#fa586a)] animate-pulse" />
        </button>
      </div>

      {/* Auto-Hiding Bottom Transport & Scrubber Capsule */}
      <footer
        className={`relative z-30 px-4 sm:px-8 pb-[max(env(safe-area-inset-bottom,16px),16px)] pt-2 transition-opacity duration-500 ${
          hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="max-w-2xl mx-auto px-4 py-2.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-2xl shadow-2xl flex items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Previous track"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-md"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Next track"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>

          <span className="text-[11px] font-mono text-white/65 tabular-nums shrink-0">
            {formatSec(progressSec)}
          </span>

          <div
            onClick={(e) => {
              if (!duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              handleSeek(frac * duration);
            }}
            role="slider"
            aria-label="Seek stage timeline"
            aria-valuemin={0}
            aria-valuemax={duration || 100}
            aria-valuenow={progressSec}
            className="flex-1 py-2 cursor-pointer group"
          >
            <div className="h-1.5 group-hover:h-2 rounded-full bg-white/20 overflow-hidden transition-all">
              <div
                className="h-full bg-white rounded-full transition-[width] duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <span className="text-[11px] font-mono text-white/55 tabular-nums shrink-0">
            {formatSec(duration)}
          </span>
        </div>
      </footer>
    </div>
  );
}
