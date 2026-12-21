'use client';

import React, { useState } from 'react';
import {
  Puzzle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Activity,
  CheckCircle2,
  AlertCircle,
  Search,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { useAddonsStore } from '@/store/addons-store';
import { usePlaybackStore } from '@/store/playback-store';
import { searchAddon, type AddonTrack } from '@/services/neocore/addonClient';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import type { Track } from '@/types';

export default function AddonsPage() {
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();
  const { addons, addAddon, removeAddon, toggleAddon, setAddonQuality, moveAddon, testAddon } =
    useAddonsStore();

  const [urlInput, setUrlInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [probeQuery, setProbeQuery] = useState('Arijit Singh Kesariya');
  const [probeResults, setProbeResults] = useState<{ addonName: string; addonId: string; tracks: AddonTrack[] } | null>(null);

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setAdding(true);
    try {
      const cfg = await addAddon(urlInput.trim());
      setUrlInput('');
      showToast(`Installed addon "${cfg.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to install addon', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await testAddon(id);
      if (res.ok) {
        showToast(`Addon responsive (${res.count} test candidates found)`);
      } else {
        showToast(res.error || 'Addon test failed', 'error');
      }
    } finally {
      setTestingId(null);
    }
  };

  const handleLiveSearchProbe = async (id: string) => {
    const addon = addons.find((a) => a.id === id);
    if (!addon || !probeQuery.trim()) return;
    setTestingId(id);
    try {
      const tracks = await searchAddon(addon, probeQuery.trim(), 'LOSSLESS');
      setProbeResults({ addonName: addon.name, addonId: addon.id, tracks: tracks.slice(0, 8) });
      if (tracks.length === 0) showToast('No tracks returned for probe query');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Probe search failed', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const playAddonCandidate = (addonId: string, addonName: string, candidate: AddonTrack) => {
    const track: Track = {
      id: `${addonId}::${candidate.id}`,
      canonicalId: `addon:track:${addonId}:${candidate.id}`,
      source: 'addon',
      sourceType: 'addon',
      sourceId: candidate.id,
      title: candidate.title,
      artist: candidate.artist || 'Unknown Artist',
      artists: [candidate.artist || 'Unknown Artist'],
      album: candidate.album || addonName,
      artworkUrl: candidate.artworkURL || candidate.albumArtworkURL,
      coverUrl: candidate.artworkURL || candidate.albumArtworkURL,
      duration: candidate.duration || 0,
      durationMs: (candidate.duration || 0) * 1000,
      playable: true,
      streamUrl: candidate.streamURL,
      addonId,
      addonName,
      codec: candidate.format || candidate.audioQuality || 'LOSSLESS',
    };
    playTrack(track);
  };

  return (
    <FeatureErrorBoundary featureName="Addons">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-7 max-w-5xl mx-auto font-sans select-none pb-6"
        style={{ color: 'var(--textPrimary)' }}
      >
        {/* Header */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
              <Puzzle className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
              NeoTunes Content Addons
            </h1>
            <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
              Connect NeoTunes Open-Addon lossless FLAC/AAC stream addons via NeoTunes&apos; built-in{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-[11px] font-mono">/api/addon</code>{' '}
              proxy — no browser extension required.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--keyColor) 14%, transparent)',
              borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
              color: 'var(--keyColor)',
            }}
          >
            <ShieldCheck className="h-4 w-4" /> Zero-Extension Proxy Ready
          </div>
        </div>

        {/* Add Addon Form */}
        <NeoCard className="p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
            Install Addon by Manifest or Base URL
          </div>
          <form onSubmit={handleInstall} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://your-addon-host.example.com/manifest.json or /api/addons/builtin-lossless"
              className="flex-1 px-4 py-3 rounded-xl border text-xs sm:text-sm outline-none"
              style={{
                backgroundColor: 'var(--surface-glass)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--textPrimary)',
              }}
            />
            <NeoButton type="submit" variant="primary" size="md" isLoading={adding}>
              <Plus className="h-4 w-4" /> Add Source
            </NeoButton>
            {!addons.some((a) => a.id === 'neotunes_open_lossless') && (
              <NeoButton
                type="button"
                variant="outline"
                size="md"
                isLoading={adding}
                onClick={async () => {
                  setAdding(true);
                  try {
                    const cfg = await addAddon('/api/addons/builtin-lossless');
                    showToast(`Enabled "${cfg.name}"`);
                  } catch {
                    showToast('Could not enable built-in lossless addon', 'error');
                  } finally {
                    setAdding(false);
                  }
                }}
              >
                Enable Built-in Lossless
              </NeoButton>
            )}
          </form>
          <p className="text-[11px]" style={{ color: 'var(--textSecondary)' }}>
            Compatible with standard NeoTunes addon endpoints (
            <code className="px-1 py-0.5 rounded bg-white/10 font-mono text-[10px]">/manifest.json</code>,{' '}
            <code className="px-1 py-0.5 rounded bg-white/10 font-mono text-[10px]">/search?q=...</code>,{' '}
            <code className="px-1 py-0.5 rounded bg-white/10 font-mono text-[10px]">/stream/:id</code>
            ). Enabled addons are queried in top-to-bottom priority during playback resolution and Search.
          </p>
        </NeoCard>

        {/* Installed Addons List */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--textSecondary)' }}>
              Installed Addons ({addons.length})
            </h2>
            {addons.length > 0 && (
              <div className="flex items-center gap-2">
                <Search className="h-3.5 w-3.5 opacity-60" />
                <input
                  type="text"
                  value={probeQuery}
                  onChange={(e) => setProbeQuery(e.target.value)}
                  placeholder="Test query..."
                  className="px-3 py-1 rounded-lg border text-xs outline-none w-48"
                  style={{
                    backgroundColor: 'var(--surface-glass)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--textPrimary)',
                  }}
                />
              </div>
            )}
          </div>

          {addons.length === 0 ? (
            <NeoCard className="p-8 text-center space-y-3">
              <Puzzle className="h-10 w-10 mx-auto opacity-45" />
              <h3 className="text-base font-bold">No external addons installed yet</h3>
              <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--textSecondary)' }}>
                NeoTunes automatically streams catalog tracks via its keyless InnerTube engine, Audius, Cloud, and Local Vault. Add any NeoTunes Open-Addon Hi-Res FLAC addon URL above to unlock higher priority lossless streams.
              </p>
            </NeoCard>
          ) : (
            <div className="space-y-3">
              {addons.map((addon, idx) => {
                const qualitySetting = addon.manifest?.settings?.find((s) => s.key === 'quality');
                return (
                  <NeoCard key={addon.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold truncate">{addon.name}</span>
                          {addon.manifest?.version && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 font-mono">
                              v{addon.manifest.version}
                            </span>
                          )}
                          {addon.status === 'healthy' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Healthy
                            </span>
                          ) : addon.status === 'error' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-400">
                              <AlertCircle className="h-3 w-3" /> {addon.lastError || 'Error'}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs font-mono truncate opacity-70">{addon.baseUrl}</div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => moveAddon(addon.id, 'up')}
                          disabled={idx === 0}
                          className="p-2 rounded-lg border hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Move higher priority"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveAddon(addon.id, 'down')}
                          disabled={idx === addons.length - 1}
                          className="p-2 rounded-lg border hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Move lower priority"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <NeoButton
                          variant="outline"
                          size="sm"
                          isLoading={testingId === addon.id}
                          onClick={() => handleTest(addon.id)}
                        >
                          <Activity className="h-3 w-3" /> Health
                        </NeoButton>
                        <NeoButton
                          variant="secondary"
                          size="sm"
                          isLoading={testingId === addon.id}
                          onClick={() => handleLiveSearchProbe(addon.id)}
                        >
                          <Search className="h-3 w-3" /> Probe
                        </NeoButton>
                        <input
                          type="checkbox"
                          checked={addon.enabled}
                          onChange={() => toggleAddon(addon.id)}
                          className="w-5 h-5 cursor-pointer rounded ml-1"
                          style={{ accentColor: 'var(--keyColor)' }}
                          title="Enable or disable addon"
                        />
                        <button
                          type="button"
                          onClick={() => removeAddon(addon.id)}
                          className="p-2 rounded-lg text-red-400 hover:bg-red-500/15 cursor-pointer"
                          title="Remove addon"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Manifest Badges + Quality Picker */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="flex flex-wrap items-center gap-2">
                        {addon.manifest?.allowDownloads ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                            Offline Cache Allowed
                          </span>
                        ) : null}
                        {addon.manifest?.checkValidLossless ? (
                          <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-semibold">
                            Lossless Verified
                          </span>
                        ) : null}
                        {(addon.manifest?.resources || ['search', 'stream']).map((r) => (
                          <span key={r} className="px-2 py-0.5 rounded bg-white/10 opacity-75">
                            {r}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <span style={{ color: 'var(--textSecondary)' }}>Tier:</span>
                        <select
                          value={addon.pickedQuality || 'LOSSLESS'}
                          onChange={(e) => setAddonQuality(addon.id, e.target.value)}
                          className="px-2.5 py-1 rounded-lg border text-xs outline-none cursor-pointer"
                          style={{
                            backgroundColor: 'var(--surface-elevated)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--textPrimary)',
                          }}
                        >
                          {qualitySetting?.options?.length ? (
                            qualitySetting.options.map((opt) => (
                              <option key={String(opt.value)} value={String(opt.value)}>
                                {opt.label || String(opt.value)}
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="LOSSLESS">LOSSLESS (FLAC)</option>
                              <option value="HIGH">HIGH (320k)</option>
                              <option value="LOW">LOW (Data Saver)</option>
                            </>
                          )}
                        </select>
                      </div>
                    </div>
                  </NeoCard>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Search Probe Results */}
        {probeResults && (
          <NeoCard className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Probe Results from {probeResults.addonName} ({probeResults.tracks.length})
              </h3>
              <button
                type="button"
                onClick={() => setProbeResults(null)}
                className="text-xs opacity-60 hover:opacity-100 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="space-y-2">
              {probeResults.tracks.map((cand) => (
                <div
                  key={cand.id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-glass)' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{cand.title}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--textSecondary)' }}>
                      {cand.artist || 'Unknown'} {cand.format ? `• ${cand.format}` : ''}
                    </div>
                  </div>
                  <NeoButton
                    variant="primary"
                    size="sm"
                    onClick={() => playAddonCandidate(probeResults.addonId, probeResults.addonName, cand)}
                  >
                    <Play className="h-3 w-3 fill-current" /> Stream
                  </NeoButton>
                </div>
              ))}
            </div>
          </NeoCard>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
