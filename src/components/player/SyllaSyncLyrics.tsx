'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Sparkles, Download, Music2, Check, ChevronDown } from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { LyricClock } from '@/services/neocore/lyricClock';
import type { LyricsTimingKind, RichLyricLine } from '@/services/neocore/lyricsParser';
import { getArtistName, type Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';

interface SyllaSyncLyricsProps {
  track: Track | null;
  compact?: boolean;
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

export default function SyllaSyncLyrics({ track, compact = false }: SyllaSyncLyricsProps) {
  const seekTo = usePlaybackStore((s) => s.seekTo);
  const seekNonce = usePlaybackStore((s) => s.seekNonce);
  const {
    lyricsBlurUnfocused,
    lyricsTranslationLang,
    setLyricsTranslationLang,
    lyricsProviderOrder,
    lyricsDisabledProviders,
  } = useSettingsStore();

  const [lines, setLines] = useState<RichLyricLine[]>([]);
  const [translatedLines, setTranslatedLines] = useState<string[] | null>(null);
  const [translationMode, setTranslationMode] = useState<'translate' | 'romanize'>('translate');
  const [translating, setTranslating] = useState(false);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [availableProviders, setAvailableProviders] = useState<{ id: string; label: string }[]>([]);
  const [timingKind, setTimingKind] = useState<LyricsTimingKind>('plain');
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [showProvidersMenu, setShowProvidersMenu] = useState(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [nowMs, setNowMs] = useState(0);

  const clockRef = useRef<LyricClock>(new LyricClock(0));
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const userScrollingUntilRef = useRef<number>(0);

  const activeOrder = useMemo(
    () => lyricsProviderOrder.filter((id) => !lyricsDisabledProviders.includes(id)).join(','),
    [lyricsProviderOrder, lyricsDisabledProviders]
  );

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

    const artist = getArtistName(track.artists || track.artist);
    const album = typeof track.album === 'object' ? (track.album as any)?.name || '' : track.album || '';
    const durMs = track.durationMs || (track.duration ? track.duration * 1000 : 0);
    const videoId = track.sourceId?.length === 11 ? track.sourceId : '';

    const qs = new URLSearchParams({
      title: track.title,
      artist,
      durationMs: String(durMs),
      videoId,
      album,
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
  }, [track?.id, track?.title, selectedProvider, activeOrder]);

  // Reset provider override on track switch
  useEffect(() => {
    setSelectedProvider('');
  }, [track?.id]);

  // On-demand translation when target language changes
  useEffect(() => {
    if (!lines.length || lyricsTranslationLang === 'none') {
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
        targetLang: lyricsTranslationLang,
        mode: translationMode,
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
  }, [lines, lyricsTranslationLang, translationMode]);

  // Steered 60fps LyricClock animation loop
  useEffect(() => {
    if (lines.length === 0 || timingKind === 'plain') return;
    let raf = 0;

    const tick = () => {
      const store = usePlaybackStore.getState();
      const nowPerf = performance.now();
      const reportedMs = (store.progress || 0) * 1000;

      let effectiveMs = reportedMs;
      if (!store.isPlaying) {
        clockRef.current.hold(reportedMs, nowPerf);
      } else {
        effectiveMs = clockRef.current.frame(nowPerf, reportedMs, nowPerf, seekNonce);
      }
      setNowMs(effectiveMs);
      let idx = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i]!.timeMs <= effectiveMs + 90) idx = i;
        else break;
      }
      setActiveIndex((prev) => (prev === idx ? prev : idx));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lines, timingKind, seekNonce]);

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
            onClick={() => setShowProvidersMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[11px] font-semibold text-white/90 cursor-pointer backdrop-blur-xl transition-colors"
          >
            <span>{providerLabel || (loading ? 'Searching lyrics…' : 'Lyrics')}</span>
            {timingKind === 'syllable' && (
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--keyColorBG,#fa233b)] text-[9px] font-bold tracking-wider text-white">
                WORD SYNC
              </span>
            )}
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>

          {showProvidersMenu && availableProviders.length > 0 && (
            <div className="absolute left-0 top-full mt-1.5 w-56 rounded-2xl bg-[#1e1e24]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 z-40">
              {availableProviders.map((p) => (
                <button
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

        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] backdrop-blur-xl">
            <Globe className="h-3 w-3 text-white/75" />
            <select
              value={lyricsTranslationLang}
              onChange={(e) => setLyricsTranslationLang(e.target.value)}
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

          {lyricsTranslationLang !== 'none' && (
            <button
              onClick={() => setTranslationMode((m) => (m === 'translate' ? 'romanize' : 'translate'))}
              className="px-2.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-[11px] font-semibold text-white/90 cursor-pointer backdrop-blur-xl"
              title="Switch Translate / Romanize"
            >
              {translating ? '…' : translationMode === 'translate' ? 'Trans' : 'Roman'}
            </button>
          )}

          {lines.length > 0 && (
            <button
              onClick={handleDownloadShareCard}
              className="p-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-white/80 hover:text-white cursor-pointer backdrop-blur-xl"
              title="Download Lyrics Card PNG"
              aria-label="Export lyrics share card"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Syllable-Synced Lyrics Stage */}
      <div
        ref={scrollerRef}
        onWheel={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        onTouchStart={() => {
          userScrollingUntilRef.current = Date.now() + 3500;
        }}
        className="relative flex-1 overflow-y-auto scrollbar-none pt-12 pb-28 space-y-6 pr-3"
        style={{
          WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, transparent 0%, #000 13%, #000 84%, transparent 100%)',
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

        {lines.map((line, idx) => {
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

          return (
            <button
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
                className={`font-sans font-bold leading-[1.2] tracking-tight ${
                  compact ? 'text-xl sm:text-2xl' : 'text-[26px] sm:text-[32px] lg:text-[36px]'
                }`}
              >
                {line.words && line.words.length > 0 ? (
                  <span className="inline-flex flex-wrap gap-x-2.5 gap-y-1">
                    {line.words.map((w, wi) => {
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
                    {line.text}
                  </span>
                )}
              </div>

              {line.backgroundText && line.backgroundText.trim().toLowerCase() !== line.text.trim().toLowerCase() && (
                <div className="mt-1 text-sm sm:text-base italic font-medium text-white/60">
                  ({line.backgroundText})
                </div>
              )}

              {translatedLines?.[idx] &&
                translatedLines[idx].trim().toLowerCase() !== line.text.trim().toLowerCase() && (
                  <div className="mt-1.5 text-sm sm:text-base font-medium text-white/75">
                    {translatedLines[idx]}
                  </div>
                )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
