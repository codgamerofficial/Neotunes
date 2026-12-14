'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Sparkles, Download, Music2, Check, ChevronDown, Languages, Minus, Plus, Maximize2, Monitor } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { LyricClock } from '@/services/neocore/lyricClock';
import type { LyricsTimingKind, LyricWord, RichLyricLine } from '@/services/neocore/lyricsParser';
import { computeKineticFrame, ensureLineWords } from '@/services/neocore/kineticLyricsEngine';
import { getArtistName, type Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';

const NON_LATIN_SCRIPT_RE = /[^\u0000-\u024F\s\d!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~’‘“”—–♪•]/;

function buildProjectedWords(text: string, baseLine: RichLyricLine): LyricWord[] {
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

interface SyllaSyncLyricsProps {
  track: Track | null;
  compact?: boolean;
  onOpenStage?: () => void;
}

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

export default function SyllaSyncLyrics({ track, compact = false, onOpenStage }: SyllaSyncLyricsProps) {
  const router = useRouter();
  const seekTo = usePlaybackStore((s) => s.seekTo);
  const seekNonce = usePlaybackStore((s) => s.seekNonce);
  const {
    lyricsBlurUnfocused,
    lyricsTranslationLang,
    setLyricsTranslationLang,
    lyricsProviderOrder,
    lyricsDisabledProviders,
    lyricsShowEmojis,
  } = useSettingsStore();

  const [panelMode, setPanelMode] = useState<'sing' | 'kinetic'>('sing');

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

  const [activeIndex, setActiveIndex] = useState(0);
  const [nowMs, setNowMs] = useState(0);

  const clockRef = useRef<LyricClock>(new LyricClock(0));
  const lastSampleRef = useRef<{ ms: number; at: number; key: string }>({ ms: -1, at: 0, key: '' });
  const discCounterRef = useRef<number>(0);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScrollingUntilRef = useRef<number>(0);

  const hasNonLatinScript = useMemo(
    () => lines.some((l) => !l.isGap && NON_LATIN_SCRIPT_RE.test(l.text)),
    [lines]
  );

  const preparedLines = useMemo(
    () => ensureLineWords(lines, timingKind),
    [lines, timingKind]
  );

  const kineticFrame = useMemo(
    () =>
      computeKineticFrame(preparedLines, nowMs, {
        showEmojis: lyricsShowEmojis,
        translatedLines,
        romanMode,
        timingKind,
      }),
    [preparedLines, nowMs, lyricsShowEmojis, translatedLines, romanMode, timingKind]
  );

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
  const trackVideoId = track?.sourceId?.length === 11 ? track.sourceId : '';

  // Fetch multi-provider lyrics whenever track or manually chosen provider changes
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
    });
    if (selectedProvider) qs.set('provider', selectedProvider);

    fetch(`/api/lyrics?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setLines(Array.isArray(data.richLines) ? data.richLines : []);
        setProviderLabel(data.providerLabel || null);
        setProviderId(data.providerId || null);
        setTimingKind(data.timingKind || 'plain');
        if (Array.isArray(data.availableProviders)) setAvailableProviders(data.availableProviders);
      })
      .catch(() => {
        if (!cancelled) setLines([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.title, trackArtist, trackDurationMs, trackVideoId, trackAlbum, selectedProvider, activeOrder]);

  // Reset provider override on track switch
  useEffect(() => {
    setSelectedProvider('');
  }, [track?.id]);

  // On-demand translation OR Romanized (English spelling) fetch when target language or Roman mode changes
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

  // Steered 60fps LyricClock animation loop (sample-accurate timestamps so rate never collapses)
  useEffect(() => {
    if (lines.length === 0 || timingKind === 'plain') {
      setActiveIndex(0);
      return;
    }
    const trackKey = `${track?.id || ''}:${providerId || ''}`;
    if (lastSampleRef.current.key !== trackKey) {
      discCounterRef.current += 1;
      const startReported = (usePlaybackStore.getState().progress || 0) * 1000;
      clockRef.current = new LyricClock(startReported);
      lastSampleRef.current = { ms: startReported, at: performance.now(), key: trackKey };
    }

    let raf = 0;
    let lastSeek = seekNonce;

    const tick = () => {
      const store = usePlaybackStore.getState();
      const nowPerf = performance.now();
      const reportedMs = (store.progress || 0) * 1000;

      if (seekNonce !== lastSeek) {
        lastSeek = seekNonce;
        discCounterRef.current += 1;
        lastSampleRef.current = { ms: reportedMs, at: nowPerf, key: trackKey };
      } else if (
        reportedMs !== lastSampleRef.current.ms ||
        (store.progressUpdatedAt > lastSampleRef.current.at && store.progressUpdatedAt <= nowPerf)
      ) {
        const sampleTime =
          store.progressUpdatedAt > 0 && store.progressUpdatedAt <= nowPerf
            ? store.progressUpdatedAt
            : nowPerf;
        lastSampleRef.current = { ms: reportedMs, at: sampleTime, key: trackKey };
      }

      let rawClockMs = reportedMs;
      if (!store.isPlaying) {
        clockRef.current.hold(reportedMs, nowPerf);
      } else {
        rawClockMs = clockRef.current.frame(
          nowPerf,
          reportedMs,
          lastSampleRef.current.at,
          discCounterRef.current
        );
      }

      const effectiveMs = Math.max(0, rawClockMs + syncOffsetMs);
      setNowMs(effectiveMs);

      let idx = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i]!.timeMs <= effectiveMs + 75) idx = i;
        else break;
      }
      setActiveIndex((prev) => (prev === idx ? prev : idx));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lines, timingKind, seekNonce, syncOffsetMs, track?.id, providerId]);

  // Smooth auto-scroll keeping active line around 25-30% from top
  useEffect(() => {
    if (Date.now() < userScrollingUntilRef.current) return;
    const container = scrollerRef.current;
    const el = lineRefs.current[activeIndex];
    if (!container || !el) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const relativeTop = container.scrollTop + (elRect.top - containerRect.top);
    const targetTop = relativeTop - container.clientHeight * (compact ? 0.24 : 0.32);
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    });
  }, [activeIndex, compact]);

  // Export Lyrics Share Card PNG (Apple Music / NeoTunes share card)
  const handleDownloadShareCard = () => {
    if (!track || lines.length === 0) return;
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

    // Subtle glass card
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(72, 96, 936, 1158, 44);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "DM Sans", system-ui, sans-serif';
    ctx.fillText(track.title.slice(0, 34), 132, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 30px "DM Sans", system-ui, sans-serif';
    ctx.fillText(getArtistName(track.artists || track.artist).slice(0, 40), 132, 250);

    // Selected snippet around active line
    const slice = lines.filter((l) => !l.isGap).slice(Math.max(0, activeIndex - 1), Math.max(0, activeIndex - 1) + 5);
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

    // Footer brand
    ctx.fillStyle = '#fa586a';
    ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
    ctx.fillText('NEOTUNES', 132, 1190);
    if (providerLabel) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
      ctx.fillText(providerLabel, 680, 1190);
    }

    const link = document.createElement('a');
    link.download = `${track.title.replace(/[^a-z0-9]/gi, '_')}_lyrics.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (!track) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-6 text-white/60">
        <Music2 className="h-8 w-8 mb-2 opacity-50" />
        <p className="text-sm font-semibold">No track playing</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 font-sans select-none">
      {/* Compact Floating Toolbar: Provider Badge + Translation + Share (No harsh divider cutting text) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 shrink-0 relative z-20">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowProvidersMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[11px] font-semibold text-white/90 cursor-pointer backdrop-blur-xl transition-colors"
          >
            <span className="truncate max-w-[140px]">
              {providerLabel || (loading ? 'Searching lyrics…' : 'Lyrics')}
            </span>
            {timingKind === 'syllable' && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--keyColorBG,#fa233b)] text-[9px] font-bold tracking-wider text-white">
                WORD SYNC
              </span>
            )}
            {timingKind === 'line' && (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/35 text-[9px] font-bold tracking-wider text-emerald-200">
                SYNCED
              </span>
            )}
            {timingKind === 'plain' && lines.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[9px] font-semibold tracking-wide text-white/75">
                STATIC
              </span>
            )}
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {showProvidersMenu && availableProviders.length > 0 && (
            <div className="absolute left-0 top-full mt-1.5 w-60 rounded-2xl bg-[#1e1e24]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-40">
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

        <div className="flex flex-wrap items-center gap-1.5">
          {timingKind !== 'plain' && lines.length > 0 && (
            <div className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/[0.08] border border-white/10 text-[10px] backdrop-blur-xl">
              <button
                type="button"
                onClick={() => adjustSyncOffset(-250)}
                className="p-1 rounded-full hover:bg-white/15 text-white/75 hover:text-white cursor-pointer"
                title="Delay lyrics (-0.25s)"
                aria-label="Delay lyrics by 0.25 seconds"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => adjustSyncOffset(0)}
                className={`px-1 font-semibold tabular-nums cursor-pointer ${
                  syncOffsetMs !== 0 ? 'text-[var(--keyColor,#fa586a)]' : 'text-white/75'
                }`}
                title="Reset sync offset"
              >
                {syncOffsetMs === 0
                  ? 'Sync'
                  : `${syncOffsetMs > 0 ? '+' : ''}${(syncOffsetMs / 1000).toFixed(2)}s`}
              </button>
              <button
                type="button"
                onClick={() => adjustSyncOffset(250)}
                className="p-1 rounded-full hover:bg-white/15 text-white/75 hover:text-white cursor-pointer"
                title="Advance lyrics (+0.25s)"
                aria-label="Advance lyrics by 0.25 seconds"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          )}

          {hasNonLatinScript && lines.length > 0 && (
            <button
              type="button"
              onClick={() => setRomanMode((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer backdrop-blur-xl transition-colors ${
                romanMode
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/10 text-white/90'
              }`}
              title="Toggle Romanized (English spelling) lyrics"
            >
              <Languages className="h-3 w-3" />
              <span>{translating && romanMode ? '…' : 'Roman (A-Z)'}</span>
            </button>
          )}

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] backdrop-blur-xl">
            <Globe className="h-3 w-3 text-white/75" />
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
                <option key={l.code} value={l.code} className="bg-[#1f1f1f] text-white">
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {lines.length > 0 && (
            <div className="inline-flex items-center p-0.5 rounded-full bg-white/[0.08] border border-white/10 backdrop-blur-xl">
              <button
                type="button"
                onClick={() => setPanelMode('sing')}
                className={`px-2 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                  panelMode === 'sing' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                }`}
                title="Apple Sing Scrolling View"
              >
                Sing
              </button>
              <button
                type="button"
                onClick={() => setPanelMode('kinetic')}
                className={`px-2 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer ${
                  panelMode === 'kinetic' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                }`}
                title="Kinetic Word Spotlight View"
              >
                Kinetic
              </button>
            </div>
          )}

          {lines.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadShareCard}
              className="p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white/80 hover:text-white cursor-pointer backdrop-blur-xl"
              title="Download Lyrics Card PNG"
              aria-label="Export lyrics share card"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (onOpenStage) onOpenStage();
              else router.push('/lyrics');
            }}
            className="p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white/85 hover:text-white cursor-pointer backdrop-blur-xl"
            title="Open Fullscreen Kinetic Stage"
            aria-label="Open Fullscreen Kinetic Stage"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          {!compact && (
            <button
              type="button"
              onClick={() =>
                window.open(
                  '/lyrics/stage',
                  'NeoTunesKineticStage',
                  'width=1120,height=720,menubar=no,toolbar=no,location=no,status=no'
                )
              }
              className="hidden sm:flex p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white/85 hover:text-white cursor-pointer backdrop-blur-xl"
              title="Pop out Synced 2nd Screen Stage"
              aria-label="Open 2nd Screen Stage"
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {panelMode === 'kinetic' && preparedLines.length > 0 ? (
        /* Inline Kinetic Hero Word Spotlight Mode */
        <div className="relative flex-1 flex flex-col items-center justify-center text-center px-3 py-6 overflow-hidden">
          {kineticFrame.isInstrumentalGap ? (
            <div className="w-full max-w-sm px-4 py-3.5 rounded-2xl bg-black/35 border border-white/10 backdrop-blur-xl space-y-2.5">
              <div className="flex items-center justify-center gap-2">
                {[0, 1, 2, 3].map((dot) => (
                  <span
                    key={dot}
                    className="w-1.5 h-4 rounded-full bg-[var(--keyColor,#fa586a)] animate-pulse"
                    style={{ animationDelay: `${dot * 160}ms` }}
                  />
                ))}
              </div>
              {kineticFrame.upcomingLines.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[var(--keyColor,#fa586a)]">
                    Coming Up
                  </div>
                  {kineticFrame.upcomingLines.map((lineTxt, i) => (
                    <p
                      key={i}
                      className={`${i === 0 ? 'text-xs font-bold text-white/90' : 'text-[11px] text-white/50'} line-clamp-1`}
                    >
                      {lineTxt}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center max-w-lg w-full space-y-2">
              <div className="flex flex-wrap items-end justify-center gap-x-2.5 gap-y-1 min-h-[32px]">
                {kineticFrame.prevWords.map((pw) => (
                  <span
                    key={`sprev-${kineticFrame.activeLineIndex}-${pw.index}`}
                    style={{
                      opacity: pw.opacity,
                      filter: pw.blurPx ? `blur(${pw.blurPx}px)` : undefined,
                    }}
                    className={`${compact ? 'text-base' : 'text-xl sm:text-2xl'} font-bold text-white/90`}
                  >
                    {pw.text}
                    {pw.glyph ? ` ${pw.glyph}` : ''}
                  </span>
                ))}
              </div>

              <AnimatePresence mode="popLayout">
                {kineticFrame.heroWord && (
                  <motion.div
                    key={`shero-${kineticFrame.activeLineIndex}-${kineticFrame.activeWordIndex}`}
                    initial={{ opacity: 0.3, scale: 0.84, y: 12, filter: 'blur(8px)' }}
                    animate={{
                      opacity: 1,
                      scale: kineticFrame.heroWord.scale,
                      y: 0,
                      filter: `blur(${(kineticFrame.heroWord.blurPx * 0.3).toFixed(2)}px)`,
                    }}
                    exit={{ opacity: 0, scale: 1.07, y: -12, filter: 'blur(6px)' }}
                    transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                    className={`inline-flex items-center justify-center gap-2 font-black tracking-tight text-white drop-shadow-[0_6px_26px_rgba(255,255,255,0.42)] ${
                      compact ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-6xl'
                    }`}
                  >
                    <span>{kineticFrame.heroWord.text}</span>
                    {kineticFrame.heroWord.glyph && (
                      <span className="text-[0.72em]">{kineticFrame.heroWord.glyph}</span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-wrap items-start justify-center gap-x-2 min-h-[24px]">
                {kineticFrame.nextWords.map((nw) => (
                  <span
                    key={`snext-${kineticFrame.activeLineIndex}-${nw.index}`}
                    style={{
                      opacity: nw.opacity,
                      filter: nw.blurPx ? `blur(${nw.blurPx}px)` : undefined,
                    }}
                    className={`${compact ? 'text-xs' : 'text-base sm:text-lg'} font-semibold text-white/70`}
                  >
                    {nw.text}
                  </span>
                ))}
              </div>

              {kineticFrame.subtitleText && (
                <p className="mt-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/10 text-xs text-white/85">
                  {kineticFrame.subtitleText}
                </p>
              )}

              {kineticFrame.upcomingLineText && (
                <p className="mt-3 text-[11px] text-white/35 truncate max-w-xs">
                  {kineticFrame.upcomingLineText}
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
      /* Scrollable Syllable-Synced Lyrics Stage */
      <div
        ref={scrollerRef}
        onWheel={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        onTouchStart={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        className="relative flex-1 overflow-y-auto scrollbar-none pt-8 pb-24 space-y-5 pr-2"
        style={{
          WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 10%, #000 88%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, transparent 0%, #000 10%, #000 88%, transparent 100%)',
        }}
      >
        {loading && lines.length === 0 && (
          <div className="space-y-4 py-12">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-8 rounded-xl bg-white/10 animate-pulse" style={{ width: `${65 + (n % 3) * 12}%` }} />
            ))}
          </div>
        )}

        {!loading && lines.length === 0 && (
          <div className="flex flex-col items-center justify-center h-48 text-center text-white/60 space-y-2">
            <Sparkles className="h-6 w-6 opacity-50" />
            <p className="text-xs font-semibold">No lyrics available for this track</p>
            <p className="text-[11px] text-white/45">Try switching lyrics provider above</p>
          </div>
        )}

        {preparedLines.map((line, idx) => {
          const dist = Math.abs(idx - activeIndex);
          const isCurrent = timingKind === 'plain' ? false : idx === activeIndex;
          const isPast = timingKind === 'plain' ? false : idx < activeIndex;
          const blurPx =
            lyricsBlurUnfocused && timingKind !== 'plain' && !isCurrent && dist >= 2
              ? Math.min(1.6, (dist - 1) * 0.55)
              : 0;
          const opacity =
            timingKind === 'plain'
              ? 0.92
              : isCurrent
                ? 1
                : isPast
                  ? 0.34
                  : dist === 1
                    ? 0.58
                    : 0.4;

          if (line.isGap) {
            return (
              <div
                key={`${idx}-gap`}
                className={`flex items-center gap-2 py-2 ${isCurrent ? 'opacity-95' : 'opacity-30'}`}
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className={`h-2.5 w-2.5 rounded-full bg-white ${isCurrent ? 'animate-pulse' : ''}`}
                    style={{ animationDelay: `${dot * 180}ms` }}
                  />
                ))}
              </div>
            );
          }

          const translatedLine = translatedLines?.[idx]?.trim() || '';
          const showRomanPrimary =
            Boolean(romanMode && translatedLine && translatedLine.toLowerCase() !== line.text.trim().toLowerCase());
          const primaryText = showRomanPrimary ? translatedLine : line.text;
          const secondaryText = showRomanPrimary
            ? line.text
            : translatedLine && translatedLine.toLowerCase() !== line.text.trim().toLowerCase()
              ? translatedLine
              : null;
          const renderWords =
            timingKind === 'plain'
              ? []
              : showRomanPrimary
                ? buildProjectedWords(primaryText, line)
                : line.words;

          return (
            <button
              type="button"
              key={`${idx}-${line.timeMs}`}
              ref={(el) => {
                lineRefs.current[idx] = el;
              }}
              onClick={() => {
                if (timingKind !== 'plain') {
                  seekTo(line.timeMs / 1000);
                }
              }}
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
              <div
                className={`font-sans font-bold leading-[1.34] py-0.5 tracking-tight ${
                  compact ? 'text-xl sm:text-2xl' : 'text-[26px] sm:text-[32px] lg:text-[36px]'
                }`}
              >
                {renderWords && renderWords.length > 0 ? (
                  <span className="inline-flex flex-wrap gap-x-2.5 gap-y-1">
                    {renderWords.map((w, wi) => {
                      const progress =
                        isPast
                          ? 100
                          : !isCurrent
                            ? 0
                            : nowMs <= w.startMs
                              ? 0
                              : nowMs >= w.endMs
                                ? 100
                                : ((nowMs - w.startMs) / Math.max(1, w.endMs - w.startMs)) * 100;
                      const lit = isCurrent && progress > 0 && progress < 100;
                      return (
                        <span
                          key={wi}
                          style={
                            isCurrent
                              ? {
                                  backgroundImage: `linear-gradient(90deg, #ffffff ${progress}%, rgba(255,255,255,0.48) ${Math.min(100, progress + 10)}%)`,
                                  WebkitBackgroundClip: 'text',
                                  backgroundClip: 'text',
                                  color: 'transparent',
                                  transform: lit ? 'translateY(-1px)' : 'none',
                                  filter: lit ? 'drop-shadow(0 0 12px rgba(255,255,255,0.45))' : undefined,
                                }
                              : {
                                  color: 'rgba(255,255,255,0.92)',
                                }
                          }
                          className="inline-block transition-transform duration-150"
                        >
                          {w.text}
                        </span>
                      );
                    })}
                  </span>
                ) : (
                  <span className={isCurrent ? 'text-white drop-shadow-[0_2px_18px_rgba(255,255,255,0.35)]' : 'text-white'}>
                    {primaryText}
                  </span>
                )}
              </div>

              {line.backgroundText && line.backgroundText.trim().toLowerCase() !== line.text.trim().toLowerCase() && (
                <div className="mt-1 text-sm sm:text-base italic font-medium text-white/60">
                  ({line.backgroundText})
                </div>
              )}

              {secondaryText && (
                <div className="mt-1.5 text-sm sm:text-base font-medium text-white/70">
                  {secondaryText}
                </div>
              )}
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}
