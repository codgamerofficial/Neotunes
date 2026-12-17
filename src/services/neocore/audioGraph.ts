'use client';

import {
  buildManualEqCurve,
  buildTonePadEqCurve,
  EQ_SLOTS,
  type EqCurve,
} from './equalizerCurve';
import {
  analyzeAudioBuffer,
  type TrackMixProfile,
} from './automixAnalyzer';

/**
 * Unified Dual-Deck Web Audio DSP Engine for NeoTunes Studio.
 * Handles:
 * - Dual HTMLAudioElement decks (A/B) for gapless, equal-power crossfade & Smart AutoMix
 * - 10-slot BiquadFilterNode parametric EQ + 2D Tone Pad + automatic half-peak preamp
 * - L/R channel balance, Mid/Side Spatial Headphone Crossfeed, Karaoke vocal suppressor
 * - DynamicsCompressor peak limiter & 2048-FFT real-time AnalyserNode
 * - Graceful non-CORS fallback so uncooperative third-party streams never go silent
 */

export interface AudioGraphSettings {
  volume: number; // 0..1
  muted: boolean;
  playbackRate: number;
  eqMode: 'tone' | 'manual';
  manualBandsDb: number[];
  tonePadX: number;
  tonePadY: number;
  tonePadFocused: boolean;
  channelBalance: number; // -1..1
  spatialEnabled: boolean;
  spatialWidth: number; // 0..1
  karaokeMode: boolean;
  loudnessNormalization: boolean;
}

class NeoAudioGraph {
  private ctx: AudioContext | null = null;
  private decks: [HTMLAudioElement | null, HTMLAudioElement | null] = [null, null];
  private bypassDeck: HTMLAudioElement | null = null;
  private sources: [MediaElementAudioSourceNode | null, MediaElementAudioSourceNode | null] = [null, null];
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private deckFilters: [BiquadFilterNode | null, BiquadFilterNode | null] = [null, null];
  private activeDeckIdx: 0 | 1 = 0;
  private activeEngine: 'webaudio' | 'bypass' = 'webaudio';
  private loadNonce = 0;
  private lastUrl: string | null = null;
  private lastSettings: AudioGraphSettings | null = null;

  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private balanceNode: StereoPannerNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Spatial + Karaoke matrix nodes
  private dryBus: GainNode | null = null;
  private wetSpatialGain: GainNode | null = null;
  private crossfeedDelay: DelayNode | null = null;
  private crossfeedFilter: BiquadFilterNode | null = null;
  private karaokeSplitter: ChannelSplitterNode | null = null;
  private karaokeGainR: GainNode | null = null;
  private karaokeOut: GainNode | null = null;

  private graphAttached = false;
  private corsFallbackActive = false;
  private freqBins = new Uint8Array(64);
  private analysisCache = new Map<string, TrackMixProfile>();
  private hlsInstances: [any | null, any | null, any | null] = [null, null, null];

  private destroyHlsForSlot(slot: 0 | 1 | 2): void {
    const inst = this.hlsInstances[slot];
    if (inst) {
      try {
        inst.destroy();
      } catch {}
      this.hlsInstances[slot] = null;
    }
  }

  private async attachStreamToDeck(
    audio: HTMLAudioElement,
    url: string,
    slot: 0 | 1 | 2,
    isHlsHint?: boolean
  ): Promise<void> {
    this.destroyHlsForSlot(slot);
    const isHls = Boolean(isHlsHint) || /\.m3u8(\?|$)/i.test(url);

    if (!isHls) {
      audio.src = url;
      audio.load();
      return;
    }

    if (audio.canPlayType('application/vnd.apple.mpegurl')) {
      audio.src = url;
      audio.load();
      return;
    }

    const mod = await import('hls.js');
    const Hls = mod.default;
    if (!Hls?.isSupported?.()) {
      throw new Error('HLS playback unsupported in this browser');
    }

    await new Promise<void>((resolve, reject) => {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 24,
      });
      this.hlsInstances[slot] = hls;
      let settled = false;
      const done = (err?: Error) => {
        if (settled) return;
        settled = true;
        if (err) {
          this.destroyHlsForSlot(slot);
          reject(err);
        } else {
          resolve();
        }
      };

      hls.on(Hls.Events.MANIFEST_PARSED, () => done());
      hls.on(Hls.Events.ERROR, (_ev: any, data: any) => {
        if (data?.fatal) {
          done(new Error(data?.details || 'Fatal HLS load error'));
        }
      });

      hls.attachMedia(audio);
      hls.loadSource(url);
      setTimeout(() => done(new Error('HLS manifest timeout')), 5500);
    });
  }

  public ensureInitialized(): void {
    if (typeof window === 'undefined') return;
    if (!this.decks[0]) {
      this.decks[0] = this.createDeckElement(true);
      this.decks[1] = this.createDeckElement(true);
    }
    if (!this.bypassDeck) {
      // Plain HTMLAudioElement NEVER connected to createMediaElementSource so non-CORS streams still play audio
      this.bypassDeck = this.createDeckElement(false);
    }
  }

  private createDeckElement(withCors: boolean): HTMLAudioElement {
    const audio = new Audio();
    audio.preload = 'auto';
    if (withCors) {
      audio.crossOrigin = 'anonymous';
    }
    (audio as any).playsInline = true;
    audio.setAttribute('playsinline', 'true');
    return audio;
  }

  private buildAudioContext(): boolean {
    if (typeof window === 'undefined') return false;
    this.ensureInitialized();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (this.graphAttached) return true;

    try {
      const ctx = this.ctx;
      this.preampNode = ctx.createGain();
      this.eqNodes = EQ_SLOTS.map((slot) => {
        const f = ctx.createBiquadFilter();
        f.type = slot.kind;
        f.frequency.value = slot.frequencyHz;
        f.Q.value = 0.707;
        f.gain.value = 0;
        return f;
      });

      this.balanceNode = ctx.createStereoPanner();
      this.dryBus = ctx.createGain();
      this.wetSpatialGain = ctx.createGain();
      this.wetSpatialGain.gain.value = 0;

      this.crossfeedDelay = ctx.createDelay(0.05);
      this.crossfeedDelay.delayTime.value = 0.00065; // ~650µs headphone ITD
      this.crossfeedFilter = ctx.createBiquadFilter();
      this.crossfeedFilter.type = 'lowpass';
      this.crossfeedFilter.frequency.value = 900;

      // Karaoke mid-cancellation branch
      this.karaokeSplitter = ctx.createChannelSplitter(2);
      this.karaokeGainR = ctx.createGain();
      this.karaokeGainR.gain.value = -1;
      this.karaokeOut = ctx.createGain();
      this.karaokeOut.gain.value = 0;

      this.masterGain = ctx.createGain();
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.2;
      this.limiter.knee.value = 4;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);

      // Connect EQ cascade: preamp -> slot0..slot9 -> balance
      let tail: AudioNode = this.preampNode;
      for (const node of this.eqNodes) {
        tail.connect(node);
        tail = node;
      }
      tail.connect(this.balanceNode);

      // Dry path
      this.balanceNode.connect(this.dryBus);
      this.dryBus.connect(this.masterGain);

      // Spatial crossfeed path
      this.balanceNode.connect(this.crossfeedDelay);
      this.crossfeedDelay.connect(this.crossfeedFilter);
      this.crossfeedFilter.connect(this.wetSpatialGain);
      this.wetSpatialGain.connect(this.masterGain);

      // Karaoke phase cancellation path (L - R summed to mono vocal suppression)
      this.balanceNode.connect(this.karaokeSplitter);
      this.karaokeSplitter.connect(this.karaokeOut, 0);
      this.karaokeSplitter.connect(this.karaokeGainR, 1);
      this.karaokeGainR.connect(this.karaokeOut);
      this.karaokeOut.connect(this.masterGain);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      // Connect both decks
      for (const idx of [0, 1] as const) {
        const el = this.decks[idx]!;
        const src = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        filter.type = 'allpass';
        filter.frequency.value = 20000;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.preampNode);

        this.sources[idx] = src;
        this.deckGains[idx] = gain;
        this.deckFilters[idx] = filter;
      }

      this.deckGains[0]!.gain.value = 1;
      this.deckGains[1]!.gain.value = 0;
      this.ctx.onstatechange = () => {
        if (this.activeEngine === 'webaudio' && this.ctx?.state === 'suspended') {
          const active = this.decks[this.activeDeckIdx];
          if (active && !active.paused) {
            void this.ctx.resume().catch(() => {});
          }
        }
      };
      this.graphAttached = true;
      if (this.lastSettings) {
        this.applySettings(this.lastSettings);
      }
      return true;
    } catch (err) {
      console.warn('[NeoAudioGraph] Web Audio init fallback:', err);
      return false;
    }
  }

  public getActiveDeck(): HTMLAudioElement | null {
    this.ensureInitialized();
    if (this.activeEngine === 'bypass' && this.bypassDeck) {
      return this.bypassDeck;
    }
    return this.decks[this.activeDeckIdx];
  }

  public getDecks(): HTMLAudioElement[] {
    this.ensureInitialized();
    return [this.decks[0], this.decks[1], this.bypassDeck].filter((d): d is HTMLAudioElement => Boolean(d));
  }

  public getActiveDeckIndex(): 0 | 1 {
    return this.activeDeckIdx;
  }

  public unlockContext(): void {
    this.buildAudioContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public async resumeIfNeeded(): Promise<void> {
    if (this.activeEngine === 'webaudio' && this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  public async fallbackCurrentToBypass(): Promise<boolean> {
    if (!this.lastUrl || !this.bypassDeck || this.activeEngine === 'bypass') return false;
    const url = this.lastUrl;
    const curDeck = this.decks[this.activeDeckIdx];
    const startAt = curDeck && Number.isFinite(curDeck.currentTime) ? curDeck.currentTime : 0;

    for (const d of this.decks) {
      d?.pause();
    }

    this.activeEngine = 'bypass';
    this.corsFallbackActive = true;
    this.bypassDeck.crossOrigin = null;
    this.bypassDeck.volume = this.lastSettings?.muted ? 0 : (this.lastSettings?.volume ?? 1);
    this.bypassDeck.playbackRate = this.lastSettings?.playbackRate ?? 1;
    this.bypassDeck.src = url;
    if (startAt > 0.5) {
      this.bypassDeck.currentTime = startAt;
    }
    this.bypassDeck.load();
    try {
      await this.bypassDeck.play();
      return true;
    } catch {
      return false;
    }
  }

  public async loadAndPlay(
    url: string,
    options: { crossfadeSec?: number; startTime?: number; playbackRate?: number; isLocalOrCorsSafe?: boolean; isHls?: boolean } = {}
  ): Promise<{ ok: boolean; engine: 'webaudio' | 'bypass' | 'failed'; deck: HTMLAudioElement | null; error?: string }> {
    this.ensureInitialized();
    const myNonce = ++this.loadNonce;
    this.lastUrl = url;

    const isBlobOrLocal = url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('/');
    if (options.isLocalOrCorsSafe === false && !isBlobOrLocal && this.bypassDeck) {
      for (const d of this.decks) {
        if (d && !d.paused) d.pause();
      }
      this.destroyHlsForSlot(0);
      this.destroyHlsForSlot(1);
      this.activeEngine = 'bypass';
      this.corsFallbackActive = true;
      this.bypassDeck.crossOrigin = null;
      this.bypassDeck.volume = this.lastSettings?.muted ? 0 : (this.lastSettings?.volume ?? 1);
      this.bypassDeck.playbackRate = options.playbackRate ?? 1;
      try {
        await this.attachStreamToDeck(this.bypassDeck, url, 2, options.isHls);
        if (typeof options.startTime === 'number' && options.startTime > 0) {
          this.bypassDeck.currentTime = options.startTime;
        }
        await this.bypassDeck.play();
        return { ok: true, engine: 'bypass', deck: this.bypassDeck };
      } catch (bypassErr: any) {
        return { ok: false, engine: 'failed', deck: null, error: bypassErr?.message || 'Direct stream playback failed' };
      }
    }

    const preferWebAudio = options.isLocalOrCorsSafe !== false || isBlobOrLocal || this.graphAttached;

    if (preferWebAudio) {
      this.buildAudioContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
    }

    const prevIdx = this.activeDeckIdx;
    const fadeSec = Math.max(0, Math.min(12, options.crossfadeSec ?? 0));
    const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const prevDeck = this.decks[prevIdx];
    const shouldCrossfade =
      !isHidden &&
      this.activeEngine === 'webaudio' &&
      fadeSec > 0.3 &&
      prevDeck &&
      !prevDeck.paused &&
      Boolean(prevDeck.src) &&
      this.graphAttached &&
      this.ctx;

    // Crucial mobile background guarantee: when the screen is off or crossfade is disabled,
    // reuse the ALREADY-UNLOCKED active deck so Android Chrome / iOS Safari never blocks .play()!
    const nextIdx: 0 | 1 = shouldCrossfade ? (prevIdx === 0 ? 1 : 0) : prevIdx;
    const nextDeck = this.decks[nextIdx];
    if (!nextDeck) {
      return { ok: false, engine: 'failed', deck: null, error: 'Audio deck unavailable' };
    }

    // Stop bypass deck when starting a new track on primary WebAudio deck
    if (this.bypassDeck) {
      this.bypassDeck.pause();
      this.destroyHlsForSlot(2);
      this.bypassDeck.removeAttribute('src');
      this.bypassDeck.load();
    }

    // CRITICAL: When an audio element is attached to createMediaElementSource(), crossOrigin MUST be 'anonymous'
    // for cross-origin URLs, otherwise Chromium zeroes out PCM samples (100% silent playback)!
    nextDeck.crossOrigin = 'anonymous';
    nextDeck.volume = this.graphAttached ? 1 : (this.lastSettings?.muted ? 0 : (this.lastSettings?.volume ?? 1));
    nextDeck.playbackRate = options.playbackRate ?? 1;
    try {
      await this.attachStreamToDeck(nextDeck, url, nextIdx, options.isHls);
      if (typeof options.startTime === 'number' && options.startTime > 0) {
        nextDeck.currentTime = options.startTime;
      }
    } catch (attachErr: any) {
      return { ok: false, engine: 'failed', deck: null, error: attachErr?.message || 'Failed to attach stream' };
    }

    if (shouldCrossfade && this.ctx && this.deckGains[prevIdx] && this.deckGains[nextIdx]) {
      const now = this.ctx.currentTime;
      const gOut = this.deckGains[prevIdx]!.gain;
      const gIn = this.deckGains[nextIdx]!.gain;
      gOut.cancelScheduledValues(now);
      gIn.cancelScheduledValues(now);

      const steps = 20;
      const curveOut = new Float32Array(steps);
      const curveIn = new Float32Array(steps);
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        curveOut[i] = Math.cos(t * Math.PI * 0.5);
        curveIn[i] = Math.sin(t * Math.PI * 0.5);
      }
      gOut.setValueCurveAtTime(curveOut, now, fadeSec);
      gIn.setValueCurveAtTime(curveIn, now, fadeSec);

      setTimeout(() => {
        if (this.loadNonce === myNonce && this.activeDeckIdx === nextIdx && prevDeck) {
          prevDeck.pause();
        }
      }, fadeSec * 1000 + 80);
    } else {
      if (prevDeck && prevDeck !== nextDeck && !prevDeck.paused) prevDeck.pause();
      if (this.ctx && this.deckGains[nextIdx] && this.deckGains[prevIdx]) {
        const now = this.ctx.currentTime;
        const otherIdx: 0 | 1 = nextIdx === 0 ? 1 : 0;
        this.deckGains[nextIdx]!.gain.setValueAtTime(1, now);
        this.deckGains[otherIdx]!.gain.setValueAtTime(0, now);
      }
    }

    this.activeDeckIdx = nextIdx;
    this.activeEngine = 'webaudio';
    this.corsFallbackActive = false;

    try {
      await nextDeck.play();
      if (this.loadNonce !== myNonce) {
        return { ok: true, engine: 'webaudio', deck: nextDeck };
      }
      if (this.lastSettings) {
        this.applySettings(this.lastSettings);
      }
      return { ok: true, engine: 'webaudio', deck: nextDeck };
    } catch (err: any) {
      if (this.loadNonce !== myNonce || err?.name === 'AbortError') {
        return { ok: false, engine: 'failed', deck: null, error: 'Aborted by newer load' };
      }

      console.warn('[NeoAudioGraph] WebAudio CORS deck failed, retrying plain bypass deck:', err?.message);
      nextDeck.pause();
      nextDeck.removeAttribute('src');
      nextDeck.load();

      // Fallback onto bypassDeck (never passed to createMediaElementSource) so non-CORS HTTP streams still produce sound
      if (!isBlobOrLocal && this.bypassDeck) {
        this.activeEngine = 'bypass';
        this.corsFallbackActive = true;
        this.bypassDeck.crossOrigin = null;
        this.bypassDeck.volume = this.lastSettings?.muted ? 0 : (this.lastSettings?.volume ?? 1);
        this.bypassDeck.playbackRate = options.playbackRate ?? 1;
        try {
          await this.attachStreamToDeck(this.bypassDeck, url, 2, options.isHls);
          if (typeof options.startTime === 'number' && options.startTime > 0) {
            this.bypassDeck.currentTime = options.startTime;
          }
          await this.bypassDeck.play();
          return { ok: true, engine: 'bypass', deck: this.bypassDeck };
        } catch (bypassErr: any) {
          return { ok: false, engine: 'failed', deck: null, error: bypassErr?.message || 'Direct stream playback failed' };
        }
      }

      return { ok: false, engine: 'failed', deck: null, error: err?.message || 'Playback rejected' };
    }
  }

  public applySettings(settings: AudioGraphSettings): void {
    this.lastSettings = settings;
    const vol = settings.muted ? 0 : Math.max(0, Math.min(1, settings.volume));
    for (const d of this.decks) {
      if (d) {
        d.volume = this.graphAttached ? 1 : vol;
        d.playbackRate = settings.playbackRate;
      }
    }
    if (this.bypassDeck) {
      this.bypassDeck.volume = vol;
      this.bypassDeck.playbackRate = settings.playbackRate;
    }

    if (!this.graphAttached || !this.ctx) return;
    const now = this.ctx.currentTime;
    const tau = 0.025;

    const curve: EqCurve =
      settings.eqMode === 'tone'
        ? buildTonePadEqCurve(settings.tonePadX, settings.tonePadY, settings.tonePadFocused)
        : buildManualEqCurve(settings.manualBandsDb);

    // Preamp & normalization
    const normTrimDb = settings.loudnessNormalization ? -1.0 : 0;
    const preampLinear = Math.pow(10, (curve.preampDb + normTrimDb) / 20);
    this.preampNode?.gain.setTargetAtTime(preampLinear, now, tau);

    this.eqNodes.forEach((node, idx) => {
      node.gain.setTargetAtTime(curve.gainsDb[idx] ?? 0, now, tau);
      node.Q.setTargetAtTime(curve.qs[idx] ?? 0.707, now, tau);
    });

    this.balanceNode?.pan.setTargetAtTime(settings.channelBalance, now, tau);
    this.masterGain?.gain.setTargetAtTime(vol, now, tau);

    if (settings.karaokeMode) {
      this.dryBus?.gain.setTargetAtTime(0.15, now, tau);
      this.karaokeOut?.gain.setTargetAtTime(1.0, now, tau);
      this.wetSpatialGain?.gain.setTargetAtTime(0, now, tau);
    } else {
      this.karaokeOut?.gain.setTargetAtTime(0, now, tau);
      const spatial = settings.spatialEnabled ? settings.spatialWidth : 0;
      this.dryBus?.gain.setTargetAtTime(1 - spatial * 0.15, now, tau);
      this.wetSpatialGain?.gain.setTargetAtTime(spatial * 0.42, now, tau);
    }
  }

  public getLatencyMs(): number | null {
    if (!this.ctx) return null;
    const base = (this.ctx as any).baseLatency || 0;
    const out = (this.ctx as any).outputLatency || 0;
    return Math.round((base + out) * 1000);
  }

  public getSampleRate(): number | null {
    return this.ctx?.sampleRate || null;
  }

  public getSpectrumData(): Uint8Array {
    if (!this.analyser) return this.freqBins;
    this.analyser.getByteFrequencyData(this.freqBins);
    return this.freqBins;
  }

  public isCorsFallback(): boolean {
    return this.corsFallbackActive;
  }

  public async analyzeTrackUrl(trackId: string, url: string): Promise<TrackMixProfile | null> {
    const cached = this.analysisCache.get(trackId);
    if (cached) return cached;
    if (!this.ctx && !this.buildAudioContext()) return null;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx!.decodeAudioData(arr);
      const profile = analyzeAudioBuffer(trackId, decoded);
      this.analysisCache.set(trackId, profile);
      return profile;
    } catch {
      return null;
    }
  }
}

export const neoAudioGraph = new NeoAudioGraph();
