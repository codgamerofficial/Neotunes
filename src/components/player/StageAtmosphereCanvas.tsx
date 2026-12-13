'use client';

import React, { useEffect, useRef } from 'react';
import MeshBackdrop from '@/components/studio/MeshBackdrop';
import { neoAudioGraph } from '@/services/neocore/audioGraph';
import { useSettingsStore, type LyricsVisualStyle } from '@/store/settings-store';

interface StageAtmosphereCanvasProps {
  artworkUrl: string | null;
  isPlaying: boolean;
  bpm?: number | null;
  isInstrumentalGap?: boolean;
  wordImpactPulse?: number; // 0..1 on fresh word change
  stylePreset: LyricsVisualStyle;
  showWarpFx: boolean;
  showEdgeGlow: boolean;
  className?: string;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface WarpStreak {
  angle: number;
  dist: number;
  speed: number;
  length: number;
  alpha: number;
}

export default function StageAtmosphereCanvas({
  artworkUrl,
  isPlaying,
  bpm,
  isInstrumentalGap = false,
  wordImpactPulse = 0,
  stylePreset,
  showWarpFx,
  showEdgeGlow,
  className = '',
}: StageAtmosphereCanvasProps) {
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const artRef = useRef<HTMLDivElement | null>(null);
  const rimRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    isPlaying,
    bpm: bpm || 112,
    isInstrumentalGap,
    wordImpactPulse,
    stylePreset,
    showWarpFx,
    showEdgeGlow,
    reduceMotion,
  });

  propsRef.current = {
    isPlaying,
    bpm: bpm || 112,
    isInstrumentalGap,
    wordImpactPulse,
    stylePreset,
    showWarpFx,
    showEdgeGlow,
    reduceMotion,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: DustParticle[] = Array.from({ length: 38 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.012,
      vy: -0.008 - Math.random() * 0.014,
      size: 0.9 + Math.random() * 2.2,
      alpha: 0.16 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
    }));

    const streaks: WarpStreak[] = Array.from({ length: 42 }, (_, i) => ({
      angle: (i / 42) * Math.PI * 2 + (Math.random() - 0.5) * 0.12,
      dist: 0.12 + Math.random() * 0.85,
      speed: 0.35 + Math.random() * 0.65,
      length: 0.04 + Math.random() * 0.12,
      alpha: 0.08 + Math.random() * 0.24,
    }));

    let raf = 0;
    let last = performance.now();
    let smoothEnergy = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;

      const {
        isPlaying: playing,
        bpm: activeBpm,
        isInstrumentalGap: inGap,
        wordImpactPulse: impact,
        stylePreset: preset,
        showWarpFx: warpOn,
        showEdgeGlow: glowOn,
        reduceMotion: noMotion,
      } = propsRef.current;

      // Measure real Web Audio bass/mid energy when available, else subtle BPM beat pulse
      let targetEnergy = 0;
      if (playing && !noMotion) {
        const bins = neoAudioGraph.getSpectrumData();
        let sum = 0;
        for (let i = 0; i < 10; i++) sum += bins[i] || 0;
        const fftAvg = sum / (10 * 255);
        if (fftAvg > 0.015) {
          targetEnergy = Math.min(1, fftAvg * 1.45);
        } else {
          const beatHz = Math.max(60, Math.min(170, activeBpm)) / 60;
          const phase = ((now / 1000) * beatHz) % 1;
          targetEnergy = Math.pow(Math.max(0, 1 - phase * 2.2), 2) * 0.55;
        }
      }
      smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 10);
      const combinedPulse = Math.min(1, smoothEnergy * 0.78 + impact * 0.35 + (inGap ? 0.22 : 0));

      // Gentle breathing artwork scale + Ken Burns drift
      if (artRef.current && !noMotion) {
        const driftX = Math.sin(now * 0.00018) * 1.4;
        const driftY = Math.cos(now * 0.00014) * 1.1;
        const baseScale = preset === 'poster' ? 1.04 : 1.08;
        const beatScale = baseScale + combinedPulse * (inGap ? 0.05 : 0.03);
        artRef.current.style.transform = `translate3d(${driftX}%, ${driftY}%, 0) scale(${beatScale.toFixed(4)})`;
      }

      if (rimRef.current) {
        rimRef.current.style.opacity = glowOn ? String(0.32 + combinedPulse * 0.45) : '0';
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (noMotion || !warpOn) return;

      // 1. Floating starlight / ambient dust bokeh
      for (const p of particles) {
        if (playing) {
          p.x += p.vx * dt;
          p.y += p.vy * dt * (1 + smoothEnergy * 0.9);
          if (p.y < -0.05) p.y = 1.05;
          if (p.x < -0.05) p.x = 1.05;
          if (p.x > 1.05) p.x = -0.05;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(now * 0.002 + p.phase);
        const px = p.x * w;
        const py = p.y * h;
        const r = p.size * (window.devicePixelRatio || 1) * (1 + smoothEnergy * 0.35);

        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(p.alpha * twinkle * (playing ? 0.95 : 0.4)).toFixed(3)})`;
        ctx.fill();
      }

      // 2. Radial warp light streaks (inspired by Video 1 & Video 2 instrumental/drop zoom streaks)
      const warpIntensity = inGap
        ? 0.72 + smoothEnergy * 0.28
        : Math.max(0, combinedPulse - 0.34) * 1.15;

      if (warpIntensity > 0.04) {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const maxR = Math.hypot(cx, cy);

        ctx.save();
        ctx.lineCap = 'round';
        for (const s of streaks) {
          if (playing) {
            s.dist += s.speed * dt * (0.45 + warpIntensity * 1.35);
            if (s.dist > 1.08) s.dist = 0.08 + Math.random() * 0.12;
          }
          const innerR = s.dist * maxR;
          const outerR = (s.dist + s.length * (0.6 + warpIntensity * 1.2)) * maxR;
          const x1 = cx + Math.cos(s.angle) * innerR;
          const y1 = cy + Math.sin(s.angle) * innerR;
          const x2 = cx + Math.cos(s.angle) * outerR;
          const y2 = cy + Math.sin(s.angle) * outerR;

          const grad = ctx.createLinearGradient(x1, y1, x2, y2);
          const peakAlpha = s.alpha * warpIntensity * (preset === 'minimal' ? 0.4 : 0.85);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.55, `rgba(255,255,255,${peakAlpha.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255,255,255,0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = (1 + warpIntensity * 1.4) * (window.devicePixelRatio || 1);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const artOpacityClass =
    stylePreset === 'poster'
      ? 'opacity-55 blur-[2px] saturate-[135%]'
      : stylePreset === 'spotlight'
        ? 'opacity-48 blur-[6px] saturate-[140%]'
        : stylePreset === 'sing'
          ? 'opacity-32 blur-[28px] saturate-[155%]'
          : 'opacity-26 blur-[36px] saturate-[130%]';

  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none select-none z-0 ${className}`}>
      {/* Layer 1: GPU 4x4 Artwork Color Mesh */}
      <MeshBackdrop artworkUrl={artworkUrl} playing={isPlaying} />

      {/* Layer 2: Breathing Full-Bleed Artwork Layer (Video 1 & 2 portrait/album presence) */}
      {artworkUrl && (
        <div
          ref={artRef}
          className="absolute inset-[-4%] transition-opacity duration-700 will-change-transform"
        >
          <img
            src={artworkUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover transition-all duration-700 ${artOpacityClass}`}
          />
        </div>
      )}

      {/* Layer 3: Cinematic Vignette & Typography Contrast Scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            stylePreset === 'poster'
              ? 'radial-gradient(circle at 50% 48%, rgba(8,8,12,0.28) 0%, rgba(5,5,8,0.68) 70%, rgba(2,2,4,0.88) 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(8,8,12,0.34) 0%, rgba(6,6,10,0.62) 62%, rgba(2,2,4,0.86) 100%)',
        }}
      />

      {/* Layer 4: 60fps Bokeh Dust & Radial Warp Light Streaks */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {/* Layer 5: Subtle Liquid Edge Rim Halo (like Video 1 screen glow) */}
      <div
        ref={rimRef}
        className="absolute inset-2 sm:inset-3 rounded-[22px] sm:rounded-[28px] transition-opacity duration-500"
        style={{
          opacity: showEdgeGlow ? 0.45 : 0,
          boxShadow:
            'inset 0 0 28px rgba(255,255,255,0.22), inset 0 0 2px rgba(255,255,255,0.55), 0 0 36px rgba(var(--keyColor-rgb),0.18)',
        }}
      />
    </div>
  );
}
