'use client';

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Disc3,
  Sliders,
  Sparkles,
  Volume2,
  Stethoscope,
  ArrowRight,
  Radio,
} from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import StudioEqPanel from '@/components/player/StudioEqPanel';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import {
  estimateTrackMixProfile,
  formatCamelot,
  planDjTransition,
} from '@/services/neocore/automixAnalyzer';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { getArtistName } from '@/types';

export default function StudioAudioLabPage() {
  const router = useRouter();
  const { currentTrack, duration, queue, autoplayQueue, nerdStats } = usePlaybackStore();
  const { automixEnabled, automixMode, crossfadeDuration, loudnessNormalization } = useSettingsStore();

  const nextTrack = queue[0] || autoplayQueue[0] || null;

  const mixPreview = useMemo(() => {
    const outDur = duration || currentTrack?.duration || 200;
    const outProfile = estimateTrackMixProfile(
      currentTrack?.id || 'deck_a_preview',
      outDur,
      currentTrack?.genre || ''
    );
    const inProfile = estimateTrackMixProfile(
      nextTrack?.id || 'deck_b_preview',
      nextTrack?.duration || 210,
      nextTrack?.genre || ''
    );
    const plan = planDjTransition(outProfile, inProfile, automixMode, crossfadeDuration, outDur);
    return { outProfile, inProfile, plan };
  }, [currentTrack, nextTrack, duration, automixMode, crossfadeDuration]);

  return (
    <FeatureErrorBoundary featureName="Studio Audio Lab">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-6 max-w-6xl mx-auto min-h-screen font-sans select-none pb-48 md:pb-32"
        style={{ color: 'var(--textPrimary)' }}
      >
        {/* Header */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
              <Sliders className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
              Studio Audio Lab &amp; Dual-Deck DSP
            </h1>
            <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
              NeoTunes real-time 2D Tone Pad, 7-Band SVF Equalizer, Vocal Karaoke Suppressor, Spatial Haas Stage &amp; AutoMix Harmonic Planner.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <NeoButton variant="outline" size="sm" onClick={() => router.push('/audio/diagnostics')}>
              <Stethoscope className="h-4 w-4" /> Engine Diagnostics
            </NeoButton>
            <NeoButton variant="secondary" size="sm" onClick={() => router.push('/settings')}>
              Audio Settings
            </NeoButton>
          </div>
        </div>

        {/* Live Telemetry Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <NeoCard className="p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
              Active Signal Path
            </div>
            <div className="text-sm font-extrabold truncate">
              {nerdStats?.sourceName || 'Unified Audio Engine'}
            </div>
          </NeoCard>
          <NeoCard className="p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
              Format / Sample Rate
            </div>
            <div className="text-sm font-extrabold font-mono">
              {nerdStats?.codec || 'AUTO'} {nerdStats?.sampleRateHz ? `@ ${Math.round(nerdStats.sampleRateHz / 100) / 10}kHz` : ''}
            </div>
          </NeoCard>
          <NeoCard className="p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
              AutoMix Status
            </div>
            <div className="text-sm font-extrabold" style={{ color: 'var(--keyColor)' }}>
              {automixEnabled ? `${automixMode.toUpperCase()} (${crossfadeDuration}s)` : 'Disabled'}
            </div>
          </NeoCard>
          <NeoCard className="p-4 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
              Loudness Norm
            </div>
            <div className="text-sm font-extrabold flex items-center gap-1.5">
              <Volume2 className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
              {loudnessNormalization ? '-14 LUFS Soft Limiter' : 'Raw Gain (Bypassed)'}
            </div>
          </NeoCard>
        </div>

        {/* Dual-Deck Studio EQ Panel */}
        <StudioEqPanel />

        {/* AutoMix Harmonic & Tempo Transition Preview */}
        <NeoCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Disc3 className="h-5 w-5" style={{ color: 'var(--keyColor)' }} />
              <h2 className="text-sm sm:text-base font-bold">AutoMix Harmonic Cue &amp; Transition Planner</h2>
            </div>
            <span
              className="px-3 py-1 rounded-full text-xs font-bold border"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--keyColor) 14%, transparent)',
                borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
                color: 'var(--keyColor)',
              }}
            >
              {mixPreview.plan.label}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            {/* Deck A (Outgoing) */}
            <div className="p-4 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-60">Deck A • Outgoing</div>
              <div className="text-sm font-bold truncate">
                {currentTrack?.title || 'No Active Track (Preview)'}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--textSecondary)' }}>
                {currentTrack ? getArtistName(currentTrack.artists || currentTrack.artist) : 'Play any song to sync live'}
              </div>
              <div className="flex items-center gap-2 pt-1 text-xs font-mono">
                <span className="px-2 py-0.5 rounded bg-white/10">{mixPreview.outProfile.bpm} BPM</span>
                <span className="px-2 py-0.5 rounded bg-white/10">
                  Key {formatCamelot(mixPreview.outProfile.camelot)}
                </span>
              </div>
            </div>

            {/* Center Transition Bridge */}
            <div className="flex flex-col items-center justify-center text-center space-y-2 py-2">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Radio className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
                <span>Harmonic Match: {Math.round(mixPreview.plan.harmonicScore * 100)}%</span>
                <ArrowRight className="h-4 w-4 opacity-60" />
              </div>
              <div className="text-xs font-mono opacity-80">
                Cue @ {Math.round(mixPreview.plan.startCrossfadeAtSec)}s • Overlap {mixPreview.plan.overlapSec}s
              </div>
              <div className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
                Tempo stretch factor: {mixPreview.plan.tempoRatio.toFixed(2)}x
              </div>
            </div>

            {/* Deck B (Incoming) */}
            <div className="p-4 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-60">Deck B • Up Next</div>
              <div className="text-sm font-bold truncate">
                {nextTrack?.title || 'Autoplay Discovery Candidate'}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--textSecondary)' }}>
                {nextTrack ? getArtistName(nextTrack.artists || nextTrack.artist) : 'Seeded via YouTube Music Radio'}
              </div>
              <div className="flex items-center gap-2 pt-1 text-xs font-mono">
                <span className="px-2 py-0.5 rounded bg-white/10">{mixPreview.inProfile.bpm} BPM</span>
                <span className="px-2 py-0.5 rounded bg-white/10">
                  Key {formatCamelot(mixPreview.inProfile.camelot)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--textSecondary)' }}>
            <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--keyColor)' }} />
            <span>
              When playing Addon, Cloud, or Offline Vault streams, Dual-Deck AudioGraph performs Web Audio RMS &amp; phrase analysis automatically on the decoded audio buffer.
            </span>
          </div>
        </NeoCard>
      </div>
    </FeatureErrorBoundary>
  );
}
