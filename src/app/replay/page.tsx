'use client';

import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Clock,
  Disc3,
  Download,
  Flame,
  Headphones,
  Play,
  Sparkles,
  Trophy,
  Upload,
  User,
  X,
  ChevronLeft,
  ChevronRight,
  Music,
} from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import {
  listeningStatsService,
  type ReplayPeriod,
  type ReplaySummary,
} from '@/services/neocore/listeningStats';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import type { Track } from '@/types';

function formatHoursMinutes(ms: number): string {
  const totalMin = Math.floor(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatHourLabel(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  if (normalized === 0) return '12 AM';
  if (normalized === 12) return '12 PM';
  return normalized < 12 ? `${normalized} AM` : `${normalized - 12} PM`;
}

export default function ReplayPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [period, setPeriod] = useState<ReplayPeriod>('month');
  const [summary, setSummary] = useState<ReplaySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [storySlide, setStorySlide] = useState(0);

  const loadSummary = React.useCallback(async (targetPeriod: ReplayPeriod) => {
    setLoading(true);
    try {
      const data = await listeningStatsService.getSummary(targetPeriod);
      setSummary(data);
    } catch {
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(period);
  }, [period, loadSummary]);

  const handleExportBackup = async () => {
    try {
      const json = await listeningStatsService.exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `neotunes-replay-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Replay listening history exported as JSON');
    } catch {
      showToast('Could not export listening stats', 'error');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await listeningStatsService.importBackupJson(text);
      showToast(`Imported ${count} monthly Replay bucket${count === 1 ? '' : 's'}`);
      await loadSummary(period);
    } catch {
      showToast('Invalid Replay JSON backup file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadPoster = async () => {
    if (!summary) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Liquid Glass Mesh Gradient Background
      const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
      grad.addColorStop(0, '#160b14');
      grad.addColorStop(0.45, '#1d1b2c');
      grad.addColorStop(1, '#09090d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      const orb1 = ctx.createRadialGradient(220, 220, 20, 220, 220, 480);
      orb1.addColorStop(0, 'rgba(250, 88, 106, 0.45)');
      orb1.addColorStop(1, 'rgba(250, 88, 106, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, 1080, 1350);

      const orb2 = ctx.createRadialGradient(860, 1020, 20, 860, 1020, 520);
      orb2.addColorStop(0, 'rgba(0, 229, 255, 0.30)');
      orb2.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, 1080, 1350);

      // Header
      ctx.fillStyle = '#fa586a';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('NEOTUNES STUDIO REPLAY', 84, 118);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 68px sans-serif';
      const periodTitle =
        period === 'month' ? 'This Month' : period === 'year' ? 'This Year' : 'All Time';
      ctx.fillText(periodTitle, 84, 205);

      // KPI Strip
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(84, 255, 912, 165);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText(formatHoursMinutes(summary.totalMs), 124, 335);
      ctx.fillText(String(summary.totalPlays), 450, 335);
      ctx.fillText(`${summary.streakDays}d`, 730, 335);

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '600 24px sans-serif';
      ctx.fillText('LISTENING TIME', 124, 382);
      ctx.fillText('TOTAL PLAYS', 450, 382);
      ctx.fillText('BEST STREAK', 730, 382);

      // Top Artists
      ctx.fillStyle = '#fa586a';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('TOP ARTISTS', 84, 515);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 34px sans-serif';
      (summary.topArtists.slice(0, 5).length
        ? summary.topArtists.slice(0, 5)
        : [{ name: 'Start listening to populate your chart', plays: 0 }]
      ).forEach((artist, i) => {
        ctx.fillText(`${i + 1}. ${artist.name}`, 84, 575 + i * 54);
      });

      // Top Tracks
      ctx.fillStyle = '#00e5ff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('TOP TRACKS', 84, 900);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 32px sans-serif';
      (summary.topTracks.slice(0, 5).length
        ? summary.topTracks.slice(0, 5)
        : [{ title: 'Play tracks for 30s+ to record plays', artist: 'NeoTunes Engine' }]
      ).forEach((t, i) => {
        ctx.fillText(`${i + 1}. ${t.title} — ${t.artist}`, 84, 960 + i * 54);
      });

      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '500 24px sans-serif';
      ctx.fillText('Generated locally by NeoTunes ListeningStats', 84, 1280);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `neotunes-replay-${period}.png`;
      a.click();
      showToast('Replay Poster PNG downloaded');
    } catch {
      showToast('Failed to render Replay Poster PNG', 'error');
    }
  };

  const playReplayEntry = (entry: NonNullable<ReplaySummary['topTracks']>[number]) => {
    const track: Track = {
      id: entry.id,
      canonicalId: entry.id.includes(':') ? entry.id : `youtube:video:${entry.id}`,
      source: entry.id.startsWith('local') ? 'local' : 'youtube',
      sourceId: entry.id,
      title: entry.title,
      artists: [entry.artist],
      artist: entry.artist,
      album: entry.album || 'Replay Mix',
      artworkUrl: entry.art || undefined,
      coverUrl: entry.art || undefined,
      duration: 0,
      durationMs: 0,
      playable: true,
    };
    playTrack(track);
  };

  const maxHourMs = Math.max(1, ...(summary?.hourlyDistribution || [1]));

  const storySlides = summary
    ? [
        {
          eyebrow: 'YOUR TIME IN SOUND',
          headline: formatHoursMinutes(summary.totalMs),
          sub: `Across ${summary.totalPlays} completed plays and ${summary.uniqueTracks} unique tracks.`,
          accent: '#fa586a',
        },
        {
          eyebrow: 'YOUR PEAK HOUR',
          headline: formatHourLabel(summary.topHour),
          sub: 'This is when your studio headphones stayed locked in the longest.',
          accent: '#00e5ff',
        },
        {
          eyebrow: 'TOP ARTIST',
          headline: summary.topArtists[0]?.name || 'Explore More Music',
          sub: summary.topArtists[0]
            ? `${summary.topArtists[0].plays} plays • ${formatHoursMinutes(summary.topArtists[0].ms)}`
            : 'Play tracks for 30s+ to crown your #1 artist.',
          accent: '#a855f7',
        },
        {
          eyebrow: '#1 OBSESSION',
          headline: summary.topTracks[0]?.title || 'No Top Track Yet',
          sub: summary.topTracks[0]
            ? `by ${summary.topTracks[0].artist} (${summary.topTracks[0].plays} plays)`
            : 'Your anthem will shine here once logged.',
          accent: '#10b981',
        },
        {
          eyebrow: 'STREAK & MILESTONES',
          headline: `${summary.streakDays} Day Streak`,
          sub: summary.milestones.join(' • ') || 'Keep listening daily to unlock milestones!',
          accent: '#f59e0b',
        },
      ]
    : [];

  return (
    <FeatureErrorBoundary featureName="Replay">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-7 max-w-6xl mx-auto font-sans select-none pb-6"
        style={{ color: 'var(--textPrimary)' }}
      >
        {/* Header */}
        <div
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
              <BarChart3 className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
              NeoTunes Replay
            </h1>
            <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
              Privacy-first on-device listening analytics powered by IndexedDB buckets, Stories &amp; shareable posters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NeoButton
              variant="primary"
              size="sm"
              onClick={() => {
                setStorySlide(0);
                setStoriesOpen(true);
              }}
              disabled={!summary}
            >
              <Sparkles className="h-3.5 w-3.5" /> Play Stories
            </NeoButton>
            <NeoButton variant="outline" size="sm" onClick={handleDownloadPoster} disabled={!summary}>
              <Download className="h-3.5 w-3.5" /> Save Poster PNG
            </NeoButton>
            <NeoButton variant="secondary" size="sm" onClick={handleExportBackup}>
              Export JSON
            </NeoButton>
            <NeoButton variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Import JSON
            </NeoButton>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportBackup}
              className="hidden"
            />
          </div>
        </div>

        {/* Period Switcher */}
        <div className="flex items-center gap-2">
          {([
            { id: 'month', label: 'This Month' },
            { id: 'year', label: 'This Year' },
            { id: 'all', label: 'All Time' },
          ] as { id: ReplayPeriod; label: string }[]).map((tab) => {
            const active = period === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className="px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border"
                style={{
                  backgroundColor: active ? 'var(--keyColor)' : 'var(--surface-glass)',
                  color: active ? 'var(--keyOnColor)' : 'var(--textSecondary)',
                  borderColor: active ? 'var(--keyColor)' : 'var(--border-subtle)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading || !summary ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl border animate-pulse"
                style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
              />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <NeoCard className="p-4 sm:p-5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--textSecondary)' }}>
                  <span>Listening Time</span>
                  <Clock className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
                </div>
                <div className="text-2xl sm:text-3xl font-black">{formatHoursMinutes(summary.totalMs)}</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  {summary.uniqueTracks} unique tracks
                </div>
              </NeoCard>

              <NeoCard className="p-4 sm:p-5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--textSecondary)' }}>
                  <span>Completed Plays</span>
                  <Headphones className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
                </div>
                <div className="text-2xl sm:text-3xl font-black">{summary.totalPlays}</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  {summary.uniqueArtists} distinct artists
                </div>
              </NeoCard>

              <NeoCard className="p-4 sm:p-5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--textSecondary)' }}>
                  <span>Longest Streak</span>
                  <Flame className="h-4 w-4 text-amber-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black">{summary.streakDays} Days</div>
                <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                  {summary.biggestDay ? `Peak day: ${summary.biggestDay.date}` : 'Play daily to build streak'}
                </div>
              </NeoCard>

              <NeoCard className="p-4 sm:p-5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--textSecondary)' }}>
                  <span>Prime Listening Hour</span>
                  <Trophy className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black">{formatHourLabel(summary.topHour)}</div>
                <div className="text-[11px] truncate" style={{ color: 'var(--textSecondary)' }}>
                  {summary.milestones[0] || 'Keep exploring!'}
                </div>
              </NeoCard>
            </div>

            {/* Milestones + 24h Clock */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <NeoCard className="lg:col-span-8 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">24-Hour Listening Rhythm</h2>
                  <span className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                    Peak at {formatHourLabel(summary.topHour)}
                  </span>
                </div>
                <div className="grid grid-cols-24 gap-1 items-end h-28 pt-2">
                  {summary.hourlyDistribution.map((ms, hr) => {
                    const pct = Math.max(6, Math.round((ms / maxHourMs) * 100));
                    const isPeak = hr === summary.topHour && ms > 0;
                    return (
                      <div key={hr} className="flex flex-col items-center gap-1 h-full justify-end group" title={`${formatHourLabel(hr)}: ${formatHoursMinutes(ms)}`}>
                        <div
                          className="w-full rounded-t-sm transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: isPeak ? 'var(--keyColor)' : 'rgba(255,255,255,0.22)',
                          }}
                        />
                        {hr % 6 === 0 && (
                          <span className="text-[9px] opacity-55">{hr}h</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </NeoCard>

              <NeoCard className="lg:col-span-4 p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Trophy className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Milestones
                </h2>
                {summary.milestones.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {summary.milestones.map((m) => (
                      <span
                        key={m}
                        className="px-3 py-1.5 rounded-full text-xs font-bold border"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--keyColor) 15%, transparent)',
                          borderColor: 'color-mix(in srgb, var(--keyColor) 40%, transparent)',
                          color: 'var(--keyColor)',
                        }}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--textSecondary)' }}>
                    Listen to tracks for at least 30 seconds each to unlock listening streaks, hourly charts, and milestone badges.
                  </p>
                )}
              </NeoCard>
            </div>

            {/* Top Tracks & Top Artists */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <NeoCard className="p-5 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Music className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Top Tracks
                </h2>
                {summary.topTracks.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
                      No tracks logged in this period yet. Start playing music!
                    </p>
                    <NeoButton variant="outline" size="sm" onClick={() => router.push('/browse')}>
                      Browse Music
                    </NeoButton>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {summary.topTracks.slice(0, 10).map((t, i) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => playReplayEntry(t)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[var(--systemQuinary)] transition-colors text-left cursor-pointer group"
                      >
                        <span className="w-5 text-xs font-mono opacity-60 text-right">{i + 1}</span>
                        {t.art ? (
                          <img src={t.art} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                            <Disc3 className="h-4 w-4 opacity-60" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-bold truncate group-hover:text-[var(--keyColor)] transition-colors">
                            {t.title}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--textSecondary)' }}>
                            {t.artist}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold">{t.plays} {t.plays === 1 ? 'play' : 'plays'}</div>
                          <div className="text-[10px]" style={{ color: 'var(--textSecondary)' }}>
                            {formatHoursMinutes(t.ms)}
                          </div>
                        </div>
                        <Play className="h-4 w-4 opacity-0 group-hover:opacity-100 shrink-0" style={{ color: 'var(--keyColor)' }} />
                      </button>
                    ))}
                  </div>
                )}
              </NeoCard>

              <NeoCard className="p-5 space-y-4">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <User className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Top Artists &amp; Genres
                </h2>
                {summary.topArtists.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
                      Your top artists, albums, and genres will appear automatically as you listen.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      {summary.topArtists.slice(0, 8).map((a, i) => (
                        <button
                          key={a.name}
                          type="button"
                          onClick={() => router.push(`/search?q=${encodeURIComponent(a.name)}`)}
                          className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[var(--systemQuinary)] transition-colors text-left cursor-pointer"
                        >
                          <span className="w-5 text-xs font-mono opacity-60 text-right">{i + 1}</span>
                          {a.art ? (
                            <img src={a.art} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                              <User className="h-4 w-4 opacity-60" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm font-bold truncate">{a.name}</div>
                            <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                              {a.plays} {a.plays === 1 ? 'play' : 'plays'} • {formatHoursMinutes(a.ms)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>

                    {summary.topGenres.length > 0 && (
                      <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--textSecondary)' }}>
                          Top Genres
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {summary.topGenres.map((g) => (
                            <span
                              key={g.name}
                              className="px-3 py-1 rounded-full text-xs font-semibold border"
                              style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
                            >
                              {g.name} ({g.plays})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </NeoCard>
            </div>
          </>
        )}

        {/* Interactive Replay Stories Modal */}
        {storiesOpen && storySlides.length > 0 && typeof document !== 'undefined' &&
          createPortal(
            <div className="fixed inset-0 z-[10060] bg-black/90 backdrop-blur-2xl flex items-center justify-center p-4">
            <div
              className="relative w-full max-w-md aspect-[9/15] max-h-[85vh] rounded-3xl border border-white/20 p-6 flex flex-col justify-between overflow-hidden shadow-2xl"
              style={{
                background: `radial-gradient(circle at top left, ${storySlides[storySlide]?.accent}55, #0f1016 70%)`,
              }}
            >
              {/* Slide Indicators */}
              <div className="space-y-3 z-10">
                <div className="grid grid-cols-5 gap-1.5">
                  {storySlides.map((_, idx) => (
                    <div
                      key={idx}
                      className="h-1 rounded-full transition-all"
                      style={{
                        backgroundColor: idx <= storySlide ? '#ffffff' : 'rgba(255,255,255,0.25)',
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--systemSecondary)]">
                    NeoTunes Replay Story
                  </span>
                  <button
                    type="button"
                    onClick={() => setStoriesOpen(false)}
                    className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--systemPrimary)] cursor-pointer"
                    aria-label="Close Replay Stories"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Slide Content */}
              <div className="space-y-4 text-center z-10 px-2">
                <div
                  className="text-xs font-extrabold uppercase tracking-[0.2em]"
                  style={{ color: storySlides[storySlide]?.accent }}
                >
                  {storySlides[storySlide]?.eyebrow}
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-[var(--systemPrimary)] tracking-tight break-words">
                  {storySlides[storySlide]?.headline}
                </h2>
                <p className="text-sm text-[var(--systemSecondary)] leading-relaxed">
                  {storySlides[storySlide]?.sub}
                </p>
                {storySlide === 3 && summary?.topTracks[0] && (
                  <button
                    type="button"
                    onClick={() => playReplayEntry(summary.topTracks[0]!)}
                    className="mx-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-xs font-bold shadow-lg cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Play #1 Track
                  </button>
                )}
              </div>

              {/* Controls */}
              <div className="flex items-center justify-between z-10">
                <button
                  type="button"
                  onClick={() => setStorySlide((s) => Math.max(0, s - 1))}
                  disabled={storySlide === 0}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 text-[var(--systemPrimary)] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-xs font-mono text-[var(--systemSecondary)]">
                  {storySlide + 1} / {storySlides.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (storySlide >= storySlides.length - 1) setStoriesOpen(false);
                    else setStorySlide((s) => s + 1);
                  }}
                  className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--systemPrimary)] cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>,
            document.body
          )}
      </div>
    </FeatureErrorBoundary>
  );
}
