'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Sliders, RotateCcw, Sparkles, Radio, MicOff, Waves, Activity } from 'lucide-react';
import { useSettingsStore } from '@/store/settings-store';
import {
  NEO_EQ_PRESETS,
  MANUAL_BANDS_HZ,
  TONE_STEPS,
  buildManualEqCurve,
  buildTonePadEqCurve,
  computeCurveResponseDb,
  matchEqPreset,
} from '@/services/neocore/equalizerCurve';
import { neoAudioGraph } from '@/services/neocore/audioGraph';

const FREQ_LABELS = ['60Hz', '150Hz', '400Hz', '1kHz', '2.5kHz', '6kHz', '14kHz'];

export default function StudioEqPanel({ className = '' }: { className?: string }) {
  const gradientId = useId();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spectrumOn, setSpectrumOn] = useState(true);

  const {
    eqMode,
    setEqMode,
    tonePadX,
    tonePadY,
    tonePadFocused,
    setTonePad,
    equalizerBands,
    setEqualizerBands,
    equalizerPreset,
    setEqualizerPreset,
    channelBalance,
    setChannelBalance,
    spatialAudioEnabled,
    setSpatialAudioEnabled,
    spatialWidth,
    setSpatialWidth,
    karaokeMode,
    setKaraokeMode,
    loudnessNormalization,
    setLoudnessNormalization,
    automixEnabled,
    setAutomixEnabled,
    automixMode,
    setAutomixMode,
  } = useSettingsStore();

  const bands = equalizerBands.length === 7 ? equalizerBands : [0, 0, 0, 0, 0, 0, 0];

  const activeCurve =
    eqMode === 'tone'
      ? buildTonePadEqCurve(tonePadX, tonePadY, tonePadFocused)
      : buildManualEqCurve(bands);

  // Live FFT visualizer animation when direct Web Audio graph is playing
  useEffect(() => {
    if (!spectrumOn) return;
    let raf = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const bins = neoAudioGraph.getSpectrumData();
          const bars = Math.min(48, bins.length);
          const barW = w / bars;
          for (let i = 0; i < bars; i++) {
            const val = (bins[i] || 0) / 255;
            const barH = Math.max(2, val * h * 0.85);
            ctx.fillStyle = `rgba(250, 88, 106, ${0.22 + val * 0.65})`;
            ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2), barH);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [spectrumOn]);

  // Compute SVG frequency curve across 20Hz..20kHz
  const svgW = 600;
  const svgH = 92;
  const zeroY = svgH / 2;
  const pts: { x: number; y: number }[] = [];
  const SAMPLES = 48;
  for (let i = 0; i < SAMPLES; i++) {
    const frac = i / (SAMPLES - 1);
    const hz = 20 * Math.pow(1000, frac);
    const db = computeCurveResponseDb(activeCurve.gainsDb, activeCurve.qs, hz);
    const clampedDb = Math.max(-13, Math.min(13, db));
    pts.push({
      x: (frac * (svgW - 32)) + 16,
      y: zeroY - (clampedDb / 13) * 36,
    });
  }
  const pathD = pts
    .map((p, idx) => (idx === 0 ? `M ${p.x.toFixed(1)},${p.y.toFixed(1)}` : `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`))
    .join(' ');
  const areaD = `${pathD} L ${pts[pts.length - 1]!.x.toFixed(1)},${svgH} L ${pts[0]!.x.toFixed(1)},${svgH} Z`;

  const handleTonePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1; // -1..1
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2; // -1..1
    const gx = Math.max(-TONE_STEPS, Math.min(TONE_STEPS, Math.round(nx * TONE_STEPS)));
    const gy = Math.max(-TONE_STEPS, Math.min(TONE_STEPS, Math.round(ny * TONE_STEPS)));
    setTonePad(gx, gy);
  };

  const handleBandChange = (index: number, raw: number) => {
    const snapped = Math.abs(raw) < 0.6 ? 0 : Math.round(raw * 2) / 2;
    const next = [...bands];
    next[index] = snapped;
    setEqualizerBands(next);
    setEqualizerPreset(matchEqPreset(next) as any);
  };

  const handlePresetPick = (presetId: string) => {
    const found = NEO_EQ_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setEqMode('manual');
    setEqualizerBands([...found.bandsDb]);
    setEqualizerPreset(found.id as any);
  };

  const handleReset = () => {
    setTonePad(0, 0, false);
    setEqualizerBands([0, 0, 0, 0, 0, 0, 0]);
    setEqualizerPreset('flat');
    setChannelBalance(0);
    setSpatialAudioEnabled(false);
    setKaraokeMode(false);
  };

  return (
    <div
      className={`flex flex-col w-full p-5 sm:p-7 rounded-3xl border border-white/10 bg-[#1c1c1e]/95 text-white select-none space-y-6 font-sans ${className}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-[var(--keyColor,#fa586a)] text-white shadow-lg">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold tracking-tight">NeoTunes Studio Equalizer &amp; DSP</h3>
            <p className="text-xs text-white/60">
              10-slot topology-preserving SVF • Auto-preamp {activeCurve.preampDb.toFixed(1)} dB
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full p-0.5 bg-white/10 text-xs font-semibold">
            <button
              onClick={() => setEqMode('tone')}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                eqMode === 'tone' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
              }`}
            >
              Dynamic Tone Pad
            </button>
            <button
              onClick={() => setEqMode('manual')}
              className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                eqMode === 'manual' ? 'bg-white text-black' : 'text-white/70 hover:text-white'
              }`}
            >
              7-Band Manual
            </button>
          </div>
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Live Frequency Curve + Spectrum */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-white/60">
          <span className="flex items-center gap-1.5 text-[var(--keyColor,#fa586a)] font-semibold">
            <Activity className="h-3.5 w-3.5" /> Live Transfer Response (20Hz – 20kHz)
          </span>
          <button
            onClick={() => setSpectrumOn((v) => !v)}
            className="hover:text-white cursor-pointer"
          >
            {spectrumOn ? 'Spectrum On' : 'Spectrum Off'}
          </button>
        </div>

        <div className="relative h-24 rounded-2xl bg-black/40 border border-white/10 overflow-hidden">
          {spectrumOn && (
            <canvas
              ref={canvasRef}
              width={600}
              height={92}
              className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
            />
          )}
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="relative w-full h-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fa586a" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#fa586a" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line x1="0" y1={zeroY} x2={svgW} y2={zeroY} stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
            <path d={areaD} fill={`url(#${gradientId})`} />
            <path d={pathD} fill="none" stroke="var(--keyColor, #fa586a)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* Mode 1: NeoTunes 11x11 2D Dynamic Tone Pad */}
      {eqMode === 'tone' ? (
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 items-center">
          <div
            onPointerDown={handleTonePointer}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleTonePointer(e);
            }}
            className="relative aspect-square w-full max-w-[240px] mx-auto rounded-2xl bg-black/45 border border-white/10 p-4 cursor-crosshair touch-none"
          >
            {/* 11x11 dot matrix */}
            <div className="grid grid-cols-11 grid-rows-11 w-full h-full place-items-center">
              {Array.from({ length: 121 }, (_, i) => {
                const col = (i % 11) - TONE_STEPS;
                const row = TONE_STEPS - Math.floor(i / 11);
                const selected = col === tonePadX && row === tonePadY;
                const center = col === 0 && row === 0;
                return (
                  <span
                    key={i}
                    className={`rounded-full transition-all ${
                      selected
                        ? 'h-4 w-4 bg-[var(--keyColor,#fa586a)] shadow-[0_0_16px_rgba(250,88,106,0.8)] scale-110'
                        : center
                          ? 'h-1.5 w-1.5 bg-white/55'
                          : 'h-1 w-1 bg-white/20'
                    }`}
                  />
                );
              })}
            </div>
            <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] text-white/50 font-semibold">
              Vocal Push
            </span>
            <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] text-white/50 font-semibold">
              V-Scoop
            </span>
            <span className="absolute left-2 top-1/2 -translate-y-1/2 -rotate-90 text-[10px] text-white/50 font-semibold">
              Warm
            </span>
            <span className="absolute right-2 top-1/2 -translate-y-1/2 rotate-90 text-[10px] text-white/50 font-semibold">
              Bright
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="text-sm font-bold text-white">2D Acoustic Tilt &amp; Contour</div>
              <p className="text-xs text-white/60 mt-1">
                Horizontal axis tilts 250Hz Low Shelf vs 4kHz High Shelf equally in opposite directions to keep overall volume balanced. Vertical axis shapes 1kHz mids.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-white/60">Bandwidth Q:</span>
              <button
                onClick={() => setTonePad(tonePadX, tonePadY, false)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  !tonePadFocused ? 'bg-white text-black' : 'bg-white/10 text-white/70 hover:text-white'
                }`}
              >
                Broad (Rich)
              </button>
              <button
                onClick={() => setTonePad(tonePadX, tonePadY, true)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  tonePadFocused ? 'bg-white text-black' : 'bg-white/10 text-white/70 hover:text-white'
                }`}
              >
                Focused (Surgical)
              </button>
            </div>
            <div className="text-xs font-mono text-white/65 bg-white/5 rounded-xl px-3 py-2 border border-white/10">
              Tilt: {tonePadX > 0 ? `+${(tonePadX * 1.2).toFixed(1)}dB Bright` : tonePadX < 0 ? `${Math.abs(tonePadX * 1.2).toFixed(1)}dB Warm` : 'Neutral'} • Mids: {(tonePadY * 1.2).toFixed(1)} dB
            </div>
          </div>
        </div>
      ) : (
        /* Mode 2: 7-Band Manual Sliders + 17 NeoTunes Presets */
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {NEO_EQ_PRESETS.map((preset) => {
              const active = equalizerPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => handlePresetPick(preset.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--keyColor,#fa586a)] text-white shadow'
                      : 'bg-white/8 text-white/70 hover:text-white hover:bg-white/15'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-4 pt-2">
            {MANUAL_BANDS_HZ.map((hz, i) => {
              const val = bands[i] ?? 0;
              return (
                <div key={hz} className="flex flex-col items-center gap-2">
                  <span className="text-[11px] font-mono text-white/70">
                    {val > 0 ? `+${val}` : val}dB
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => handleBandChange(i, Number(e.target.value))}
                    className="h-28 accent-[var(--keyColor,#fa586a)] cursor-pointer"
                    style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    aria-label={`${FREQ_LABELS[i]} band`}
                  />
                  <span className="text-[11px] font-semibold text-white/60">{FREQ_LABELS[i]}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DSP Modules: Balance, Spatial, Karaoke, AutoMix, Loudness */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
        {/* L/R Balance */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Channel Balance (L / R)</span>
            <span className="font-mono text-white/60">
              {Math.abs(channelBalance) < 0.04 ? 'Center' : channelBalance < 0 ? `L ${Math.round(-channelBalance * 100)}%` : `R ${Math.round(channelBalance * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.02}
            value={channelBalance}
            onChange={(e) => {
              const v = Number(e.target.value);
              setChannelBalance(Math.abs(v) < 0.04 ? 0 : v);
            }}
            className="w-full accent-[var(--keyColor,#fa586a)] cursor-pointer"
          />
        </div>

        {/* Spatial Crossfeed */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <Waves className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)]" /> Spatial Headphone Stage
            </span>
            <button
              onClick={() => setSpatialAudioEnabled(!spatialAudioEnabled)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer ${
                spatialAudioEnabled ? 'bg-[var(--keyColor,#fa586a)] text-white' : 'bg-white/10 text-white/60'
              }`}
            >
              {spatialAudioEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            disabled={!spatialAudioEnabled}
            value={spatialWidth}
            onChange={(e) => setSpatialWidth(Number(e.target.value))}
            className="w-full accent-[var(--keyColor,#fa586a)] cursor-pointer disabled:opacity-40"
          />
        </div>

        {/* AutoMix DJ Transition Mode */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[var(--keyColor,#fa586a)]" /> AutoMix DJ Engine
            </div>
            <div className="text-[11px] text-white/55">BPM &amp; Camelot harmonic transitions</div>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={automixMode}
              onChange={(e) => setAutomixMode(e.target.value as any)}
              className="bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-xs text-white"
            >
              <option value="standard">Crossfade</option>
              <option value="smart_dj">Smart DJ</option>
              <option value="loop_mix">LoopMix</option>
            </select>
            <button
              onClick={() => setAutomixEnabled(!automixEnabled)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                automixEnabled ? 'bg-[var(--keyColor,#fa586a)] text-white' : 'bg-white/10 text-white/60'
              }`}
            >
              {automixEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Karaoke Vocal Reducer + Loudness */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2">
          <button
            onClick={() => setKaraokeMode(!karaokeMode)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              karaokeMode
                ? 'bg-[var(--keyColor,#fa586a)]/20 border-[var(--keyColor,#fa586a)] text-white'
                : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <MicOff className="h-3.5 w-3.5" /> Karaoke Vocal Cut
          </button>
          <button
            onClick={() => setLoudnessNormalization(!loudnessNormalization)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              loudnessNormalization
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Loudness Norm
          </button>
        </div>
      </div>
    </div>
  );
}
