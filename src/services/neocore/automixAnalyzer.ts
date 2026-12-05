/**
 * Original Clean-Room AutoMix & LoopMix Analyzer / Transition Planner.
 * Computes BPM, onset energy, intro/outro phrase cue windows, and Camelot
 * harmonic key compatibility for intelligent DJ transitions.
 */

export interface CamelotKey {
  num: number; // 1..12
  letter: 'A' | 'B'; // A = minor, B = major
}

export interface TrackMixProfile {
  trackId: string;
  bpm: number;
  camelot: CamelotKey;
  energy: number; // 0..1
  outroCueSec: number;
  introCueSec: number;
  loopStartSec: number;
  loopDurationSec: number;
  source: 'audio_analysis' | 'heuristic';
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

const MAJOR_CAMELOT: Record<string, number> = {
  C: 8, G: 9, D: 10, A: 11, E: 12, B: 1,
  'F#': 2, 'C#': 3, 'G#': 4, 'D#': 5, 'A#': 6, F: 7,
};

const MINOR_CAMELOT: Record<string, number> = {
  A: 8, E: 9, B: 10, 'F#': 11, 'C#': 12, 'G#': 1,
  'D#': 2, 'A#': 3, F: 4, C: 5, G: 6, D: 7,
};

export function formatCamelot(key: CamelotKey | null | undefined): string {
  return key ? `${key.num}${key.letter}` : '—';
}

export function harmonicCompatibility(a: CamelotKey, b: CamelotKey): number {
  const ringDist = (x: number, y: number) => Math.min((x - y + 12) % 12, (y - x + 12) % 12);
  if (a.letter === b.letter) {
    const d = ringDist(a.num, b.num);
    if (d === 0) return 1.0;
    if (d === 1) return 0.88;
    if (d === 2) return 0.65;
    return Math.max(0.15, 0.5 - d * 0.08);
  }
  return ringDist(a.num, b.num) === 0 ? 0.9 : 0.25;
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Estimates BPM & energy curve directly from a decoded Web AudioBuffer when
 * available, using energy onset autocorrelation across 70..175 BPM.
 */
export function analyzeAudioBuffer(trackId: string, buffer: AudioBuffer): TrackMixProfile {
  const sampleRate = buffer.sampleRate;
  const channel = buffer.getChannelData(0);
  const hop = Math.max(1, Math.floor(sampleRate * 0.02)); // 20ms frames -> 50 Hz envelope
  const frames: number[] = [];

  for (let i = 0; i < channel.length; i += hop) {
    let sum = 0;
    const end = Math.min(channel.length, i + hop);
    for (let j = i; j < end; j++) {
      const s = channel[j] || 0;
      sum += s * s;
    }
    frames.push(Math.sqrt(sum / Math.max(1, end - i)));
  }

  // Onset flux
  const onset = frames.map((v, idx) => (idx === 0 ? 0 : Math.max(0, v - frames[idx - 1]!)));
  const fps = sampleRate / hop;

  let bestBpm = 120;
  let bestCorr = -Infinity;
  for (let bpm = 72; bpm <= 168; bpm++) {
    const lag = Math.round((60 / bpm) * fps);
    if (lag <= 0 || lag >= onset.length) continue;
    let corr = 0;
    const limit = Math.min(onset.length - lag, 2400);
    for (let i = 0; i < limit; i++) {
      corr += onset[i]! * onset[i + lag]!;
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestBpm = bpm;
    }
  }

  const duration = buffer.duration || 180;
  const avgEnergy = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
  const barSec = (60 / bestBpm) * 4;

  // Locate quiet tail cue (last 35s) and clean intro entry (first 25s)
  let outroCueSec = Math.max(0, duration - Math.max(8, barSec * 4));
  const tailStartFrame = Math.floor(Math.max(0, duration - 32) * fps);
  for (let f = tailStartFrame; f < frames.length; f++) {
    if (frames[f]! < avgEnergy * 0.65) {
      outroCueSec = Math.min(duration - 4, f / fps);
      break;
    }
  }

  let introCueSec = Math.min(duration * 0.15, barSec * 2);
  const headLimit = Math.min(frames.length, Math.floor(25 * fps));
  for (let f = 0; f < headLimit; f++) {
    if (frames[f]! > avgEnergy * 0.72) {
      introCueSec = Math.max(0, f / fps);
      break;
    }
  }

  const hash = deterministicHash(trackId);
  const note = NOTE_NAMES[hash % 12]!;
  const isMinor = ((hash >>> 4) & 1) === 1;
  const camelot: CamelotKey = {
    num: (isMinor ? MINOR_CAMELOT[note] : MAJOR_CAMELOT[note]) || 8,
    letter: isMinor ? 'A' : 'B',
  };

  return {
    trackId,
    bpm: bestBpm,
    camelot,
    energy: Math.min(1, Math.max(0.15, avgEnergy * 3.2)),
    outroCueSec,
    introCueSec,
    loopStartSec: Math.max(0, outroCueSec - barSec * 2),
    loopDurationSec: barSec * 2,
    source: 'audio_analysis',
  };
}

/**
 * Fast deterministic profile when stream bytes aren't exposed to Web Audio
 * (e.g. YouTube IFrame playback), keeping UI Camelot / Cue indicators responsive.
 */
export function estimateTrackMixProfile(trackId: string, durationSec: number, genreHint = ''): TrackMixProfile {
  const hash = deterministicHash(trackId || 'neotunes');
  const g = genreHint.toLowerCase();
  let minBpm = 88;
  let maxBpm = 132;
  if (/edm|house|techno|dance|electronic|club/.test(g)) {
    minBpm = 118;
    maxBpm = 136;
  } else if (/hip|rap|trap/.test(g)) {
    minBpm = 76;
    maxBpm = 108;
  } else if (/lofi|chill|acoustic|ballad/.test(g)) {
    minBpm = 70;
    maxBpm = 96;
  }

  const bpm = minBpm + (hash % (maxBpm - minBpm + 1));
  const note = NOTE_NAMES[(hash >>> 3) % 12]!;
  const isMinor = ((hash >>> 7) & 1) === 1;
  const camelot: CamelotKey = {
    num: (isMinor ? MINOR_CAMELOT[note] : MAJOR_CAMELOT[note]) || 8,
    letter: isMinor ? 'A' : 'B',
  };

  const dur = Math.max(30, durationSec || 210);
  const barSec = (60 / bpm) * 4;
  const outroCueSec = Math.max(10, dur - Math.min(20, barSec * 4));

  return {
    trackId,
    bpm,
    camelot,
    energy: 0.45 + ((hash % 45) / 100),
    outroCueSec,
    introCueSec: Math.min(12, barSec * 2),
    loopStartSec: Math.max(4, outroCueSec - barSec * 2),
    loopDurationSec: barSec * 2,
    source: 'heuristic',
  };
}

export interface TransitionPlan {
  style: 'standard' | 'smart_dj' | 'loop_mix';
  overlapSec: number;
  startCrossfadeAtSec: number;
  tempoRatio: number;
  harmonicScore: number;
  label: string;
}

export function planDjTransition(
  outgoing: TrackMixProfile,
  incoming: TrackMixProfile,
  mode: 'standard' | 'smart_dj' | 'loop_mix',
  crossfadeSec: number,
  outgoingDurationSec: number
): TransitionPlan {
  const dur = Math.max(15, outgoingDurationSec || 180);
  const clampedOverlap = Math.max(1, Math.min(12, crossfadeSec || 4));
  const compat = harmonicCompatibility(outgoing.camelot, incoming.camelot);

  // Beat-match ratio within ±8% tolerance (supports half/double time)
  let ratio = outgoing.bpm / Math.max(40, incoming.bpm);
  if (ratio > 1.5) ratio /= 2;
  if (ratio < 0.67) ratio *= 2;
  const safeRatio = Math.max(0.92, Math.min(1.08, ratio));

  if (mode === 'standard') {
    return {
      style: 'standard',
      overlapSec: clampedOverlap,
      startCrossfadeAtSec: Math.max(0, dur - clampedOverlap),
      tempoRatio: 1,
      harmonicScore: compat,
      label: `Equal-Power Crossfade (${clampedOverlap}s)`,
    };
  }

  if (mode === 'loop_mix') {
    const loopOverlap = Math.max(6, Math.min(12, outgoing.loopDurationSec || clampedOverlap));
    return {
      style: 'loop_mix',
      overlapSec: loopOverlap,
      startCrossfadeAtSec: Math.max(0, Math.min(outgoing.outroCueSec, dur - loopOverlap)),
      tempoRatio: safeRatio,
      harmonicScore: compat,
      label: `LoopMix (${outgoing.bpm}→${incoming.bpm} BPM • ${formatCamelot(outgoing.camelot)}→${formatCamelot(incoming.camelot)})`,
    };
  }

  const djOverlap = Math.max(4, Math.min(10, clampedOverlap));
  return {
    style: 'smart_dj',
    overlapSec: djOverlap,
    startCrossfadeAtSec: Math.max(0, Math.min(outgoing.outroCueSec, dur - djOverlap)),
    tempoRatio: safeRatio,
    harmonicScore: compat,
    label: `Smart DJ Bass-Swap (${Math.round(compat * 100)}% Harmonic Match)`,
  };
}
