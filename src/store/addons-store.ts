import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  AddonConfig,
  fetchAddonManifest,
  normalizeAddonBaseUrl,
  searchAddon,
} from '@/services/neocore/addonClient';

interface AddonsState {
  addons: AddonConfig[];
  addAddon: (baseUrl: string) => Promise<AddonConfig>;
  removeAddon: (id: string) => void;
  toggleAddon: (id: string) => void;
  setAddonQuality: (id: string, quality: string) => void;
  moveAddon: (id: string, direction: 'up' | 'down') => void;
  testAddon: (id: string) => Promise<{ ok: boolean; count: number; error?: string }>;
}

const BUILTIN_LOSSLESS_ADDON: AddonConfig = {
  id: 'neotunes_open_lossless',
  name: 'NeoTunes Open Lossless (Archive FLAC + Audius)',
  baseUrl: '/api/addons/builtin-lossless',
  enabled: true,
  pickedQuality: 'LOSSLESS',
  manifest: {
    id: 'neotunes_open_lossless',
    name: 'NeoTunes Open Lossless (Archive FLAC + Audius)',
    version: '2.0.0',
    resources: ['search', 'stream'],
    allowDownloads: true,
    checkValidLossless: true,
    settings: [
      {
        key: 'quality',
        default: 'LOSSLESS',
        options: [
          { value: 'LOSSLESS', label: 'LOSSLESS (FLAC / PCM)' },
          { value: 'HIGH', label: 'HIGH (320 kbps)' },
          { value: 'LOW', label: 'LOW (Data Saver)' },
        ],
      },
    ],
  },
  status: 'healthy',
};

export const useAddonsStore = create<AddonsState>()(
  persist(
    (set, get) => ({
      addons: [BUILTIN_LOSSLESS_ADDON],

      addAddon: async (rawUrl) => {
        const baseUrl = normalizeAddonBaseUrl(rawUrl);
        if (!baseUrl) throw new Error('Enter a valid addon URL');

        const manifest = await fetchAddonManifest(baseUrl);
        const config: AddonConfig = {
          id: manifest.id || baseUrl,
          name: manifest.name || manifest.id || baseUrl,
          baseUrl,
          enabled: true,
          manifest,
          pickedQuality: manifest.settings?.find((s) => s.key === 'quality')?.default
            ? String(manifest.settings.find((s) => s.key === 'quality')!.default)
            : undefined,
          lastTestedAt: Date.now(),
          status: 'healthy',
        };

        set((state) => ({
          addons: [config, ...state.addons.filter((a) => a.baseUrl !== baseUrl)],
        }));
        return config;
      },

      removeAddon: (id) =>
        set((state) => ({ addons: state.addons.filter((a) => a.id !== id) })),

      toggleAddon: (id) =>
        set((state) => ({
          addons: state.addons.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)),
        })),

      setAddonQuality: (id, pickedQuality) =>
        set((state) => ({
          addons: state.addons.map((a) => (a.id === id ? { ...a, pickedQuality } : a)),
        })),

      moveAddon: (id, direction) =>
        set((state) => {
          const idx = state.addons.findIndex((a) => a.id === id);
          if (idx < 0) return state;
          const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (nextIdx < 0 || nextIdx >= state.addons.length) return state;
          const copy = [...state.addons];
          const [item] = copy.splice(idx, 1);
          copy.splice(nextIdx, 0, item);
          return { addons: copy };
        }),

      testAddon: async (id) => {
        const addon = get().addons.find((a) => a.id === id);
        if (!addon) return { ok: false, count: 0, error: 'Addon not found' };
        try {
          const manifest = await fetchAddonManifest(addon.baseUrl);
          const tracks = await searchAddon({ ...addon, manifest }, 'Blinding Lights', 'LOSSLESS');
          set((state) => ({
            addons: state.addons.map((a) =>
              a.id === id
                ? { ...a, manifest, lastTestedAt: Date.now(), status: 'healthy', lastError: undefined }
                : a
            ),
          }));
          return { ok: true, count: tracks.length };
        } catch (err: any) {
          const msg = err?.message || 'Health check failed';
          set((state) => ({
            addons: state.addons.map((a) =>
              a.id === id
                ? { ...a, lastTestedAt: Date.now(), status: 'error', lastError: msg }
                : a
            ),
          }));
          return { ok: false, count: 0, error: msg };
        }
      },
    }),
    { name: 'neotunes-addons' }
  )
);
