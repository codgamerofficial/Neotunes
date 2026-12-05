export interface FeatureFlags {
  ENABLE_AI_ASSISTANT: boolean;
  ENABLE_SOCIAL: boolean;
  ENABLE_SPATIAL_AUDIO: boolean;
  ENABLE_VISUALIZER: boolean;
  ENABLE_CROSSFADE: boolean;
  ENABLE_SMART_MIXES: boolean;
  ENABLE_COLLAB_PLAYLISTS: boolean;
  ENABLE_DOWNLOADS: boolean;
  ENABLE_WEB: boolean;
  ENABLE_AUDIO_DEBUG: boolean;
}

function envFlag(key: string, fallback: boolean): boolean {
  const val = typeof process !== 'undefined' ? process.env?.[key] : undefined;
  if (val === undefined || val === '') return fallback;
  return val === 'true' || val === '1';
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  ENABLE_AI_ASSISTANT: envFlag('NEXT_PUBLIC_ENABLE_AI_ASSISTANT', true),
  ENABLE_SOCIAL: envFlag('NEXT_PUBLIC_ENABLE_SOCIAL', true),
  ENABLE_SPATIAL_AUDIO: envFlag('NEXT_PUBLIC_ENABLE_SPATIAL_AUDIO', true),
  ENABLE_VISUALIZER: envFlag('NEXT_PUBLIC_ENABLE_VISUALIZER', true),
  ENABLE_CROSSFADE: envFlag('NEXT_PUBLIC_ENABLE_CROSSFADE', true),
  ENABLE_SMART_MIXES: envFlag('NEXT_PUBLIC_ENABLE_SMART_MIXES', true),
  ENABLE_COLLAB_PLAYLISTS: envFlag('NEXT_PUBLIC_ENABLE_COLLAB_PLAYLISTS', true),
  ENABLE_DOWNLOADS: envFlag('NEXT_PUBLIC_ENABLE_DOWNLOADS', true),
  ENABLE_WEB: true,
  ENABLE_AUDIO_DEBUG: process.env.NODE_ENV !== 'production',
};

class FeatureFlagManager {
  private flags: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };

  public isEnabled(flag: keyof FeatureFlags): boolean {
    return this.flags[flag] ?? false;
  }

  public updateFlags(override: Partial<FeatureFlags>): void {
    this.flags = { ...this.flags, ...override };
  }

  public getAllFlags(): FeatureFlags {
    return { ...this.flags };
  }
}

export const featureFlagManager = new FeatureFlagManager();
