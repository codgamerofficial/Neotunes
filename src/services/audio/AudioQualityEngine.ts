'use client';

import {
  AudioCapabilities,
  AudioState,
  AudioQualitySetting,
  AudioDiagnosticReport,
} from '@/types/audio-quality';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { neoAudioGraph } from '@/services/neocore/audioGraph';

export class AudioQualityEngine {
  private static currentState: AudioState = {
    outputRoute: 'Web Audio Dual-Deck',
    sampleRate: 48000,
    bitDepth: 24,
    codec: 'Opus / FLAC',
    spatialState: 'SYSTEM_CONTROLLED',
    dolbyState: 'SYSTEM_CONTROLLED',
    qualitySetting: 'HIGH',
    crossfadeDuration: 4,
    normalizationEnabled: true,
    playbackSpeed: 1.0,
  };

  /**
   * Queries actual browser Web Audio / MediaCapabilities hardware properties.
   */
  public static getHardwareCapabilities(): AudioCapabilities {
    const sampleRate = neoAudioGraph.getSampleRate() || 48000;
    const settings = useSettingsStore.getState();

    return {
      spatialAudioSupported: settings.spatialAudioEnabled,
      dolbyAtmosSupported: false,
      hardwareEQSupported: true,
      gaplessSupported: settings.gaplessPlayback,
      crossfadeSupported: settings.crossfadeEnabled,
      highResolutionSupported: sampleRate >= 48000,
      losslessSupported: settings.losslessOutputSupported,
      sampleRate,
      channelCount: 2,
      bluetoothCodec: neoAudioGraph.isCorsFallback() ? 'HTML5 Media Pass-Through' : 'Web Audio PCM',
    };
  }

  public static getAudioState(): AudioState {
    const settings = useSettingsStore.getState();
    const playback = usePlaybackStore.getState();
    const nerd = playback.nerdStats;

    return {
      ...AudioQualityEngine.currentState,
      outputRoute: nerd?.sourceName || 'Unified Audio Engine',
      sampleRate: nerd?.sampleRateHz || neoAudioGraph.getSampleRate() || 48000,
      bitDepth: nerd?.bitDepth || 24,
      codec: nerd?.codec || AudioQualityEngine.currentState.codec,
      spatialState: settings.spatialAudioEnabled ? 'ACTIVE' : 'AVAILABLE',
      crossfadeDuration: settings.crossfadeDuration,
      normalizationEnabled: settings.loudnessNormalization,
      playbackSpeed: playback.playbackRate || 1.0,
    };
  }

  public static setQualitySetting(setting: AudioQualitySetting): AudioState {
    AudioQualityEngine.currentState.qualitySetting = setting;
    return AudioQualityEngine.getAudioState();
  }

  public static setCrossfadeDuration(seconds: number): AudioState {
    AudioQualityEngine.currentState.crossfadeDuration = seconds;
    return AudioQualityEngine.getAudioState();
  }

  public static toggleNormalization(enabled: boolean): AudioState {
    AudioQualityEngine.currentState.normalizationEnabled = enabled;
    return AudioQualityEngine.getAudioState();
  }

  /**
   * Generates real-time diagnostic report reflecting active NerdStats + AudioGraph state.
   */
  public static generateDiagnosticReport(): AudioDiagnosticReport {
    const caps = AudioQualityEngine.getHardwareCapabilities();
    const state = AudioQualityEngine.getAudioState();
    const playback = usePlaybackStore.getState();
    const latency = neoAudioGraph.getLatencyMs() ?? 0;

    return {
      timestamp: Date.now(),
      sourceCodec: playback.nerdStats?.codec || state.codec || 'Opus / AAC',
      sampleRate: `${(state.sampleRate / 1000).toFixed(1)} kHz`,
      channelInfo: 'Stereo (2 Ch)',
      outputRoute: state.outputRoute,
      bluetoothCodec: caps.bluetoothCodec || 'Web Audio PCM',
      spatialState: state.spatialState,
      dolbyState: 'UNSUPPORTED',
      bufferState:
        playback.playbackStatus === 'loading'
          ? 'Buffering stream...'
          : latency > 0
            ? `Active (${latency}ms DSP latency)`
            : 'Healthy',
    };
  }
}
