import { pickBestMatch } from './trackMatcher';

export interface AddonSettingOption {
  value: string | number | boolean;
  label?: string;
}

export interface AddonSetting {
  key: string;
  default?: string | number | boolean;
  options?: AddonSettingOption[];
}

export interface AddonManifest {
  id: string;
  name: string;
  version: string;
  resources?: string[];
  settings?: AddonSetting[];
  allowDownloads?: boolean | number;
  checkValidLossless?: boolean | number;
}

export interface AddonTrack {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  duration?: number;
  artworkURL?: string;
  albumArtworkURL?: string;
  format?: string;
  audioQuality?: string;
  streamURL?: string;
  explicit?: boolean;
}

export interface AddonStreamResponse {
  url?: string;
  manifest?: string;
  format?: string;
  codec?: string;
  sampleRate?: number;
  bitDepth?: number;
  bitrate?: number;
  encrypted?: boolean;
  error?: string;
}

export interface AddonConfig {
  id: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  pickedQuality?: string;
  manifest?: AddonManifest | null;
  lastTestedAt?: number;
  status?: 'healthy' | 'error' | 'untested';
  lastError?: string;
}

export function normalizeAddonBaseUrl(raw: string): string {
  return raw.trim().replace(/\/manifest\.json$/i, '').replace(/\/+$/, '');
}

async function fetchAddonJson<T>(url: string, useProxyFirst = false): Promise<T> {
  const isSameOrigin = url.startsWith('/');
  if (!useProxyFirst || isSameOrigin) {
    try {
      const direct = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (direct.ok) return (await direct.json()) as T;
    } catch {
      if (isSameOrigin) throw new Error('Built-in addon request failed');
      // Fallback to CORS-transparent Next.js server proxy
    }
  }
  const proxied = await fetch(`/api/addon?target=${encodeURIComponent(url)}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!proxied.ok) {
    throw new Error(`Addon HTTP ${proxied.status}`);
  }
  return (await proxied.json()) as T;
}

function buildSettingParams(manifest: AddonManifest | null | undefined, tier: 'LOSSLESS' | 'HIGH' | 'LOW', pickedQuality?: string): URLSearchParams {
  const params = new URLSearchParams();
  for (const s of manifest?.settings || []) {
    if (s.key && s.default !== undefined && s.default !== null) {
      params.set(s.key, String(s.default));
    }
  }
  const qualitySetting = manifest?.settings?.find((s) => s.key === 'quality');
  if (qualitySetting?.options?.length) {
    if (pickedQuality) {
      params.set('quality', pickedQuality);
    } else {
      const opts = qualitySetting.options.map((o) => String(o.value));
      const match =
        tier === 'LOSSLESS'
          ? opts.find((v) => /lossless|flac|hires|max|master/i.test(v))
          : tier === 'HIGH'
            ? opts.find((v) => /high|320|256/i.test(v))
            : opts.find((v) => /low|128|normal/i.test(v));
      if (match) params.set('quality', match);
    }
  }
  return params;
}

export async function fetchAddonManifest(rawUrl: string): Promise<AddonManifest> {
  const baseUrl = normalizeAddonBaseUrl(rawUrl);
  try {
    const manifest = await fetchAddonJson<AddonManifest>(`${baseUrl}/manifest.json`);
    if (!manifest || !manifest.id) {
      throw new Error('Manifest missing required "id" field');
    }
    return manifest;
  } catch (err) {
    // Probe /search when manifest.json is omitted (NeoTunes SourceFormats.identify parity)
    const probe = await fetchAddonJson<{ tracks?: AddonTrack[] }>(`${baseUrl}/search?q=test`);
    if (Array.isArray(probe?.tracks)) {
      return {
        id: baseUrl.replace(/^https?:\/\//, '').replace(/[^a-z0-9]/gi, '_'),
        name: new URL(baseUrl).hostname,
        version: '1.0.0',
        resources: ['search', 'stream'],
      };
    }
    throw err;
  }
}

export async function searchAddon(
  addon: AddonConfig,
  query: string,
  tier: 'LOSSLESS' | 'HIGH' | 'LOW' = 'LOSSLESS'
): Promise<AddonTrack[]> {
  const baseUrl = normalizeAddonBaseUrl(addon.baseUrl);
  const params = buildSettingParams(addon.manifest, tier, addon.pickedQuality);
  params.set('q', query.trim());
  const data = await fetchAddonJson<{ tracks?: AddonTrack[] }>(`${baseUrl}/search?${params.toString()}`);
  return Array.isArray(data?.tracks) ? data.tracks : [];
}

export async function resolveAddonStream(
  addon: AddonConfig,
  addonTrack: AddonTrack,
  tier: 'LOSSLESS' | 'HIGH' | 'LOW' = 'LOSSLESS'
): Promise<AddonStreamResponse | null> {
  if (addonTrack.streamURL) {
    return {
      url: addonTrack.streamURL,
      format: addonTrack.format,
      codec: addonTrack.format || addonTrack.audioQuality,
    };
  }
  const baseUrl = normalizeAddonBaseUrl(addon.baseUrl);
  const params = buildSettingParams(addon.manifest, tier, addon.pickedQuality);
  const query = params.toString();
  const streamUrl = `${baseUrl}/stream/${encodeURIComponent(addonTrack.id)}${query ? `?${query}` : ''}`;
  const res = await fetchAddonJson<AddonStreamResponse>(streamUrl);
  if (!res || res.encrypted || (!res.url && !res.manifest)) return null;
  // Skip codecs browsers cannot decode natively
  if (res.codec && /^(dsd|ac-4|ec-3|eac3)$/i.test(res.codec)) return null;
  return res;
}

export async function resolveTrackFromAddons(
  addons: AddonConfig[],
  target: { title: string; artist: string; durationSec?: number | null; album?: string | null },
  tier: 'LOSSLESS' | 'HIGH' | 'LOW' = 'LOSSLESS'
): Promise<{ addon: AddonConfig; track: AddonTrack; stream: AddonStreamResponse } | null> {
  const active = addons.filter((a) => a.enabled);
  for (const addon of active) {
    try {
      const results = await searchAddon(addon, `${target.title} ${target.artist}`.trim(), tier);
      if (!results.length) continue;
      const best = pickBestMatch(
        results.map((r, idx) => ({
          ...r,
          _rawIdx: idx,
          artist: r.artist || '',
          durationSec: typeof r.duration === 'number' ? r.duration : null,
          album: r.album || null,
        })),
        target
      );
      if (!best) continue;
      const originalTrack = results[best._rawIdx];
      if (!originalTrack) continue;
      const stream = await resolveAddonStream(addon, originalTrack, tier);
      if (stream?.url) {
        return { addon, track: originalTrack, stream };
      }
    } catch {
      // Move cleanly to next enabled addon
    }
  }
  return null;
}
