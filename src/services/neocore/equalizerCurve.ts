/**
 * 10-slot topology-preserving Equalizer Curve math inspired by NeoTunes's
 * EqualizerCurve.kt & EqualizerPreset.kt:
 * - Slots 0..6: 7-band manual parametric EQ (60Hz lowshelf, 150/400/1k/2.5k/6k peaking, 14kHz highshelf)
 * - Slots 7..9: 2D Tone Pad (250Hz lowshelf, 1kHz peaking, 4kHz highshelf) with Broad/Focused Q
 * - Half-peak automatic preamp trim + 17 curated presets
 */

export type FilterKind = 'lowshelf' | 'peaking' | 'highshelf';

export interface FilterSlot {
  kind: FilterKind;
  frequencyHz: number;
}

export const MANUAL_BANDS_HZ = [60, 150, 400, 1000, 2500, 6000, 14000] as const;
export const MANUAL_Q = 1.0;
export const MANUAL_RANGE_DB = 12;
export const TONE_STEPS = 5;
export const TONE_DB_PER_STEP = 1.2;

export const EQ_SLOTS: FilterSlot[] = [
  { kind: 'lowshelf', frequencyHz: 60 },
  { kind: 'peaking', frequencyHz: 150 },
  { kind: 'peaking', frequencyHz: 400 },
  { kind: 'peaking', frequencyHz: 1000 },
  { kind: 'peaking', frequencyHz: 2500 },
  { kind: 'peaking', frequencyHz: 6000 },
  { kind: 'highshelf', frequencyHz: 14000 },
  { kind: 'lowshelf', frequencyHz: 250 },
  { kind: 'peaking', frequencyHz: 1000 },
  { kind: 'highshelf', frequencyHz: 4000 },
];

export interface EqCurve {
  gainsDb: number[]; // length 10
  qs: number[];      // length 10
  preampDb: number;
}

export interface EqualizerPresetDef {
  id: string;
  label: string;
  bandsDb: [number, number, number, number, number, number, number];
}

export const NEO_EQ_PRESETS: EqualizerPresetDef[] = [
  { id: 'flat', label: 'Flat', bandsDb: [0, 0, 0, 0, 0, 0, 0] },
  { id: 'acoustic', label: 'Acoustic', bandsDb: [3, 1.5, 0, 1.5, 2.5, 2, 1] },
  { id: 'bass_boost', label: 'Bass Boost', bandsDb: [6, 4, 1.5, 0, 0, 0, 0] },
  { id: 'bass_cut', label: 'Bass Cut', bandsDb: [-6, -4, -1.5, 0, 0, 0, 0] },
  { id: 'vocal', label: 'Vocal', bandsDb: [-3, -1.5, 1, 3.5, 3, 1, -1] },
  { id: 'treble_boost', label: 'Treble Boost', bandsDb: [0, 0, 0, 0, 1.5, 3.5, 5] },
  { id: 'treble_cut', label: 'Treble Cut', bandsDb: [0, 0, 0, 0, -1.5, -3.5, -5] },
  { id: 'loudness', label: 'Loudness', bandsDb: [6, 3.5, 0, -1.5, -1, 2, 5] },
  { id: 'spoken_word', label: 'Spoken Word', bandsDb: [-5, -2.5, 1.5, 4, 3.5, 1.5, -2] },
  { id: 'electronic', label: 'Electronic', bandsDb: [5, 3, -1, 0, 1, 3, 4] },
  { id: 'rock', label: 'Rock', bandsDb: [4, 2.5, -1, -1.5, 1, 3, 3.5] },
  { id: 'hip_hop', label: 'Hip Hop', bandsDb: [6, 4, 0.5, -1, 0.5, 2, 2.5] },
  { id: 'jazz', label: 'Jazz', bandsDb: [3, 1.5, 0, 1, 1.5, 2, 2.5] },
  { id: 'classical', label: 'Classical', bandsDb: [3, 2, 0, 0, 1, 2.5, 3] },
  { id: 'small_speakers', label: 'Small Speakers', bandsDb: [5, 4, 2, 0.5, 0, -1, -2] },
  { id: 'late_night', label: 'Late Night', bandsDb: [3, 1, 0, 1.5, 1, -1, -3] },
];

function sectionGainDb(slot: FilterSlot, gainDb: number, q: number, hz: number): number {
  if (Math.abs(gainDb) < 0.01) return 0;
  const a = Math.pow(10, gainDb / 40);
  const a2 = a * a;
  const x = hz / slot.frequencyHz;
  const x2 = x * x;
  const qq = q * q;

  let mag = 1;
  if (slot.kind === 'peaking') {
    const flat = (1 - x2) * (1 - x2);
    mag = Math.sqrt((flat + (x2 * a2) / qq) / (flat + x2 / (a2 * qq)));
  } else if (slot.kind === 'lowshelf') {
    const common = (x2 * a) / qq;
    mag = a * Math.sqrt(((a - x2) ** 2 + common) / ((1 - a * x2) ** 2 + common));
  } else {
    const common = (x2 * a) / qq;
    mag = a * Math.sqrt(((1 - a * x2) ** 2 + common) / ((a - x2) ** 2 + common));
  }
  return 20 * Math.log10(Math.max(mag, 1e-6));
}

export function computeCurveResponseDb(gainsDb: number[], qs: number[], hz: number): number {
  let sum = 0;
  for (let i = 0; i < EQ_SLOTS.length; i++) {
    sum += sectionGainDb(EQ_SLOTS[i]!, gainsDb[i] ?? 0, qs[i] ?? 0.707, hz);
  }
  return sum;
}

export function preampFor(gainsDb: number[], qs: number[]): number {
  const POINTS = 72;
  let peak = 0;
  for (let p = 0; p < POINTS; p++) {
    const frac = p / (POINTS - 1);
    const hz = 20 * Math.pow(1000, frac);
    const sum = computeCurveResponseDb(gainsDb, qs, hz);
    if (sum > peak) peak = sum;
  }
  return -peak * 0.5;
}

export function buildManualEqCurve(bandsDb: number[]): EqCurve {
  const gainsDb = Array(10).fill(0);
  const qs = Array(10).fill(0.707);
  for (let i = 0; i < 7; i++) {
    gainsDb[i] = Math.max(-MANUAL_RANGE_DB, Math.min(MANUAL_RANGE_DB, bandsDb[i] ?? 0));
    qs[i] = MANUAL_Q;
  }
  return { gainsDb, qs, preampDb: preampFor(gainsDb, qs) };
}

export function buildTonePadEqCurve(x: number, y: number, focused: boolean): EqCurve {
  const gainsDb = Array(10).fill(0);
  const qs = Array(10).fill(0.707);
  const cx = Math.max(-TONE_STEPS, Math.min(TONE_STEPS, Math.round(x)));
  const cy = Math.max(-TONE_STEPS, Math.min(TONE_STEPS, Math.round(y)));

  const tilt = cx * TONE_DB_PER_STEP;
  const contour = cy * TONE_DB_PER_STEP;

  gainsDb[7] = -tilt; // Low shelf 250 Hz (Warm on left = boost lows)
  gainsDb[8] = contour; // Mid contour 1 kHz
  gainsDb[9] = tilt; // High shelf 4 kHz

  const shelfQ = focused ? 0.9 : 0.5;
  const bellQ = focused ? 2.2 : 0.7;
  qs[7] = shelfQ;
  qs[8] = bellQ;
  qs[9] = shelfQ;

  return { gainsDb, qs, preampDb: preampFor(gainsDb, qs) };
}

export function matchEqPreset(bandsDb: number[]): string {
  const match = NEO_EQ_PRESETS.find((preset) =>
    preset.bandsDb.every((g, i) => Math.abs(g - (bandsDb[i] ?? 0)) < 0.08)
  );
  return match ? match.id : 'custom';
}
