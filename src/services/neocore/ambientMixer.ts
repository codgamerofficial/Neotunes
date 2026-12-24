/**
 * Procedural Zero-Network Ambient Soundscape Engine (Web Audio API).
 * Synthesizes Rain, Warm Vinyl Crackle, Night Wind, and a subtle Focus Drone
 * purely in memory so users can layer cozy studio textures under any song.
 */

export type AmbientChannel = 'rain' | 'vinyl' | 'wind' | 'drone';

export interface AmbientLevels {
  rain: number;
  vinyl: number;
  wind: number;
  drone: number;
}

export const AMBIENT_PRESETS: Array<{ id: string; label: string; levels: AmbientLevels }> = [
  { id: 'off', label: 'Off', levels: { rain: 0, vinyl: 0, wind: 0, drone: 0 } },
  { id: 'monsoon', label: 'Monsoon Study', levels: { rain: 0.45, vinyl: 0.14, wind: 0.18, drone: 0 } },
  { id: 'cafe', label: 'Café Vinyl', levels: { rain: 0.12, vinyl: 0.42, wind: 0, drone: 0.08 } },
  { id: 'midnight', label: 'Midnight Focus', levels: { rain: 0.25, vinyl: 0, wind: 0.34, drone: 0.26 } },
];

class AmbientSoundscapeMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private gains: Partial<Record<AmbientChannel, GainNode>> = {};
  private started = false;
  private levels: AmbientLevels = { rain: 0, vinyl: 0, wind: 0, drone: 0 };

  public getLevels(): AmbientLevels {
    return { ...this.levels };
  }

  public hasActiveLayer(): boolean {
    return Object.values(this.levels).some((v) => v > 0.005);
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.65;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.started && this.ctx && this.masterGain) {
      this.started = true;
      this.buildRain(this.ctx, this.masterGain);
      this.buildVinyl(this.ctx, this.masterGain);
      this.buildWind(this.ctx, this.masterGain);
      this.buildDrone(this.ctx, this.masterGain);
    }

    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, mode: 'pink' | 'brown' | 'vinyl'): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (mode === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.07;
        b6 = white * 0.115926;
      }
    } else if (mode === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i]!;
        data[i]! *= 2.8;
      }
    } else {
      // Soft dust hiss + occasional warm vinyl crackle pops
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = (Math.random() * 2 - 1) * 0.016;
        last = last * 0.72 + white * 0.28;
        const crackle = Math.random() > 0.9987 ? (Math.random() * 2 - 1) * (0.28 + Math.random() * 0.42) : 0;
        data[i] = Math.max(-0.9, Math.min(0.9, last + crackle));
      }
    }
    return buffer;
  }

  private buildRain(ctx: AudioContext, dest: GainNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 4, 'pink');
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150;
    filter.Q.value = 0.55;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
    this.gains.rain = gain;
  }

  private buildVinyl(ctx: AudioContext, dest: GainNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 5, 'vinyl');
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 420;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
    this.gains.vinyl = gain;
  }

  private buildWind(ctx: AudioContext, dest: GainNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 5, 'brown');
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    filter.Q.value = 1.6;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const gain = ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
    this.gains.wind = gain;
  }

  private buildDrone(ctx: AudioContext, dest: GainNode): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const freqs = [55, 82.41, 110];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.08;
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start();
    }

    filter.connect(gain);
    gain.connect(dest);
    this.gains.drone = gain;
  }

  public setChannel(channel: AmbientChannel, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.levels[channel] = clamped;

    // Avoid creating an AudioContext until the user enables a texture
    if (clamped === 0 && !this.started) return;

    const ctx = this.ensureGraph();
    const node = this.gains[channel];
    if (ctx && node) {
      const scaled = channel === 'drone' ? clamped * 0.45 : clamped * 0.55;
      node.gain.setTargetAtTime(scaled, ctx.currentTime, 0.09);
    }
  }

  public applyPreset(levels: AmbientLevels): void {
    (Object.keys(levels) as AmbientChannel[]).forEach((ch) => {
      this.setChannel(ch, levels[ch]);
    });
  }
}

export const ambientMixer = new AmbientSoundscapeMixer();
