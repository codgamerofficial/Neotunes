'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CloudRain, Disc3, Sparkles, Wind, X } from 'lucide-react';
import {
  AMBIENT_PRESETS,
  ambientMixer,
  type AmbientChannel,
  type AmbientLevels,
} from '@/services/neocore/ambientMixer';

interface AmbientMixerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onActiveChange?: (active: boolean) => void;
}

const CHANNELS: Array<{
  id: AmbientChannel;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { id: 'rain', label: 'Soft Rain', desc: 'Band-pass pink noise droplets', icon: CloudRain, accent: '#38bdf8' },
  { id: 'vinyl', label: 'Warm Vinyl', desc: 'Dust hiss & subtle analog crackle', icon: Disc3, accent: '#f5c451' },
  { id: 'wind', label: 'Night Wind', desc: 'LFO-swept brown noise atmosphere', icon: Wind, accent: '#a78bfa' },
  { id: 'drone', label: 'Focus Drone', desc: 'Warm low analog pad (55/82/110Hz)', icon: Sparkles, accent: '#fa586a' },
];

export default function AmbientMixerModal({ isOpen, onClose, onActiveChange }: AmbientMixerModalProps) {
  const [levels, setLevels] = useState<AmbientLevels>(() => ambientMixer.getLevels());

  useEffect(() => {
    if (isOpen) setLevels(ambientMixer.getLevels());
  }, [isOpen]);

  const updateChannel = (ch: AmbientChannel, value: number) => {
    ambientMixer.setChannel(ch, value);
    const next = ambientMixer.getLevels();
    setLevels(next);
    onActiveChange?.(Object.values(next).some((v) => v > 0.005));
  };

  const applyPreset = (preset: AmbientLevels) => {
    ambientMixer.applyPreset(preset);
    const next = ambientMixer.getLevels();
    setLevels(next);
    onActiveChange?.(Object.values(next).some((v) => v > 0.005));
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] border border-white/15 bg-[#0B0D16]/90 p-5 sm:p-6 shadow-[0_32px_90px_rgba(0,0,0,0.75)] backdrop-blur-2xl text-white"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-sky-400">
                  Live Procedural DSP
                </div>
                <h3 className="text-lg font-black tracking-tight">Ambient Soundscape</h3>
                <p className="text-xs text-white/60 mt-0.5">
                  Layer cozy zero-data textures underneath any song.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close ambient mixer"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Mood Presets */}
            <div className="flex flex-wrap gap-1.5 mb-5">
              {AMBIENT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.levels)}
                  className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-bold text-white/85 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* 4 Independent Procedural Layers */}
            <div className="space-y-3.5">
              {CHANNELS.map((ch) => {
                const Icon = ch.icon;
                const val = levels[ch.id];
                const pct = Math.round(val * 100);
                return (
                  <div
                    key={ch.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: `${ch.accent}22`, color: ch.accent }}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold leading-tight">{ch.label}</div>
                          <div className="text-[10.5px] text-white/55 truncate">{ch.desc}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-white/75 w-9 text-right">
                        {pct}%
                      </span>
                    </div>
                    <input
                      id={`ambient-${ch.id}`}
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={val}
                      onChange={(e) => updateChannel(ch.id, Number(e.target.value))}
                      aria-label={`${ch.label} volume`}
                      className="w-full h-1.5 cursor-pointer rounded-full accent-[var(--keyColor,#fa586a)]"
                    />
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
