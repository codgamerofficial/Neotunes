'use client';

import React from 'react';
import { X, Trash2, Play, Activity, Cpu, Disc3, Sparkles } from 'lucide-react';
import { useLayoutStore } from '@/store/layout-store';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { getArtistName } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { Artwork } from '@/components/ui/Artwork';
import SyllaSyncLyrics from '@/components/player/SyllaSyncLyrics';
import { estimateTrackMixProfile, formatCamelot, planDjTransition } from '@/services/neocore/automixAnalyzer';

export default function RightSidePanel() {
  const sidePanel = useLayoutStore((s) => s.neoSidePanel);
  const setSidePanel = useLayoutStore((s) => s.setNeoSidePanel);

  const {
    currentTrack,
    queue,
    autoplayQueue,
    nerdStats,
    playTrack,
    removeFromQueue,
    clearQueue,
    crossfade,
  } = usePlaybackStore();

  const { automixEnabled, automixMode, eqMode, spatialAudioEnabled, karaokeMode } = useSettingsStore();

  if (!sidePanel) return null;

  const currentIdx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
  const upcoming = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;
  const nextUpTrack = upcoming[0] || autoplayQueue[0] || null;

  const mixInfo =
    currentTrack && nextUpTrack
      ? planDjTransition(
          estimateTrackMixProfile(currentTrack.id, currentTrack.duration || 200),
          estimateTrackMixProfile(nextUpTrack.id, nextUpTrack.duration || 200),
          automixMode,
          crossfade,
          currentTrack.duration || 200
        )
      : null;

  return (
    <aside
      className="fixed top-0 right-0 bottom-0 w-full sm:w-[320px] z-[9920] glass-material border-l border-white/10 shadow-2xl flex flex-col text-[var(--systemPrimary,#fff)] animate-in slide-in-from-right duration-200"
      aria-label="Side Panel"
    >
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1 bg-white/8 p-1 rounded-full">
          {([
            { id: 'lyrics', label: 'Lyrics' },
            { id: 'up-next', label: 'Up Next' },
            { id: 'nerd-stats', label: 'Stats' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSidePanel(tab.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                sidePanel === tab.id
                  ? 'bg-[var(--keyColorBG,#fa233b)] text-[var(--keyColorText,#fff)] shadow-sm'
                  : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setSidePanel(null)}
          className="p-1.5 rounded-full bg-white/8 hover:bg-white/15 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
          aria-label="Close side panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 pb-24">
        {sidePanel === 'lyrics' && <SyllaSyncLyrics track={currentTrack} compact />}

        {sidePanel === 'up-next' && (
          <div className="space-y-4">
            {/* AutoMix Preview Banner */}
            {automixEnabled && mixInfo && (
              <div className="p-3 rounded-2xl bg-[var(--keyColor)]/12 border border-[var(--keyColor)]/30 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[var(--keyColor)]">
                  <span className="flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> AutoMix Ready
                  </span>
                  <span>{Math.round(mixInfo.harmonicScore * 100)}% Match</span>
                </div>
                <p className="text-[11px] text-[var(--systemSecondary)] leading-snug">{mixInfo.label}</p>
              </div>
            )}

            {/* Playing Now */}
            {currentTrack && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--systemTertiary)]">
                  Playing Now
                </div>
                <div className="flex items-center gap-3 p-2 rounded-xl bg-white/8">
                  <Artwork
                    source={resolveArtwork(currentTrack)}
                    size="small"
                    className="w-10 h-10 rounded-[5px] object-cover shrink-0"
                    alt={currentTrack.title}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold truncate">{currentTrack.title}</div>
                    <div className="text-[12px] text-[var(--systemSecondary)] truncate">
                      {getArtistName(currentTrack.artists || currentTrack.artist)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* User / Context Queue */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--systemTertiary)]">
                  Up Next ({upcoming.length})
                </span>
                {queue.length > 0 && (
                  <button
                    onClick={clearQueue}
                    className="text-xs font-semibold text-[var(--keyColor)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {upcoming.length === 0 ? (
                <p className="text-xs text-[var(--systemSecondary)] py-3">No queued tracks — Autoplay will take over.</p>
              ) : (
                <div className="space-y-1">
                  {upcoming.map((t) => (
                    <div
                      key={t.id}
                      className="group flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-[var(--tracklistHoverColor)] transition-colors"
                    >
                      <button
                        onClick={() => playTrack(t, queue)}
                        className="relative w-10 h-10 rounded-[5px] overflow-hidden shrink-0 cursor-pointer"
                      >
                        <Artwork source={resolveArtwork(t)} size="small" className="w-full h-full object-cover" alt={t.title} />
                        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="h-4 w-4 text-white fill-white" />
                        </div>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium truncate">{t.title}</div>
                        <div className="text-[12px] text-[var(--systemSecondary)] truncate">
                          {getArtistName(t.artists || t.artist)}
                        </div>
                      </div>
                      <button
                        onClick={() => removeFromQueue(t.id)}
                        className="p-1.5 rounded-full opacity-0 group-hover:opacity-100 text-[var(--systemSecondary)] hover:text-red-400 cursor-pointer"
                        aria-label="Remove from queue"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Autoplay Radio */}
            {autoplayQueue.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--systemTertiary)]">
                  Autoplay Radio ({autoplayQueue.length})
                </div>
                <div className="space-y-1">
                  {autoplayQueue.slice(0, 8).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => playTrack(t, [...queue, t])}
                      className="w-full flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-[var(--tracklistHoverColor)] text-left cursor-pointer"
                    >
                      <Artwork
                        source={resolveArtwork(t)}
                        size="small"
                        className="w-10 h-10 rounded-[5px] object-cover shrink-0"
                        alt={t.title}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium truncate">{t.title}</div>
                        <div className="text-[12px] text-[var(--systemSecondary)] truncate">
                          {getArtistName(t.artists || t.artist)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {sidePanel === 'nerd-stats' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Activity className="h-4 w-4 text-[var(--keyColor)]" /> Stats for Nerds
            </div>

            <div className="rounded-2xl bg-white/[0.05] border border-white/10 divide-y divide-white/10 text-xs">
              {[
                ['Source', nerdStats.sourceName],
                ['Audio Engine', nerdStats.engineMode === 'webaudio' ? 'NeoTunes Dual-Deck DSP' : nerdStats.engineMode === 'youtube' ? 'YouTube Adaptive IFrame' : 'Idle'],
                ['Codec / Container', `${nerdStats.codec} (${nerdStats.container})`],
                ['Quality Tier', nerdStats.isLossless ? 'Lossless / Hi-Res' : 'High Efficiency'],
                ['Bitrate', nerdStats.bitrateKbps ? `${nerdStats.bitrateKbps} kbps` : 'Adaptive VBR'],
                ['Sample Rate / Depth', `${nerdStats.sampleRateHz || 48000} Hz / ${nerdStats.bitDepth || 16}-bit`],
                ['Channels', `${nerdStats.channels} ch Stereo`],
                ['BPM / Camelot Key', `${nerdStats.bpm || '—'} BPM • ${nerdStats.camelotKey || '—'}`],
                ['Output Latency', nerdStats.latencyMs !== null ? `${nerdStats.latencyMs} ms` : 'Managed'],
                ['Active DSP', [
                  eqMode === 'tone' ? '2D Tone Pad' : '7-Band SVF EQ',
                  spatialAudioEnabled ? 'Spatial Crossfeed' : null,
                  karaokeMode ? 'Karaoke Vocal Cut' : null,
                  automixEnabled ? `AutoMix (${automixMode})` : null,
                ].filter(Boolean).join(' • ')],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="text-[var(--systemSecondary)] flex items-center gap-1.5">
                    {k === 'Audio Engine' ? <Cpu className="h-3 w-3 opacity-60" /> : <Disc3 className="h-3 w-3 opacity-60" />}
                    {k}
                  </span>
                  <span className="font-mono text-right font-semibold">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
