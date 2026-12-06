'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { openDB, type IDBPDatabase } from 'idb';
import {
  Download,
  Trash2,
  HardDrive,
  Play,
  Music,
  Upload,
  FolderPlus,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import { NeoSkeleton } from '@/components/ui/NeoSkeleton';
import { useToast } from '@/components/ui/NeoToast';
import { getArtistName, type Track } from '@/types';

interface OfflineVaultRecord {
  id: string;
  track: Track;
  blob?: Blob;
  mimeType?: string;
  sizeBytes: number;
  downloadedAt: string;
  sourceKind: 'imported' | 'cached' | 'legacy';
}

const VAULT_DB = 'neotunes-offline-audio';
const VAULT_STORE = 'tracks';

let vaultPromise: Promise<IDBPDatabase> | null = null;
function getVaultDb(): Promise<IDBPDatabase> {
  if (!vaultPromise) {
    vaultPromise = openDB(VAULT_DB, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(VAULT_STORE)) {
          db.createObjectStore(VAULT_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return vaultPromise;
}

function parseFilenameMetadata(filename: string): { artist: string; title: string } {
  const base = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const dashSplit = base.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0]!.trim() || 'Local File',
      title: dashSplit.slice(1).join(' - ').trim() || base,
    };
  }
  return { artist: 'Local File', title: base || 'Untitled Audio' };
}

function readAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => {
      URL.revokeObjectURL(url);
      audio.src = '';
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export default function DownloadsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { currentTrack, playTrack } = usePlaybackStore();
  const { showToast } = useToast();

  const [records, setRecords] = useState<OfflineVaultRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [showCleanupConfirm, setShowCleanupConfirm] = useState(false);

  const loadVault = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const db = await getVaultDb();
      const idbItems = (await db.getAll(VAULT_STORE)) as OfflineVaultRecord[];

      // Include any legacy localStorage downloads not yet inside IDB
      let legacyItems: OfflineVaultRecord[] = [];
      try {
        const stored = localStorage.getItem('neotunes_downloads');
        if (stored) {
          const parsed = JSON.parse(stored) as Array<{ id: string; track: Track; sizeBytes?: number; downloadedAt?: string }>;
          const idbIds = new Set(idbItems.map((x) => x.id));
          legacyItems = parsed
            .filter((x) => x?.id && !idbIds.has(x.id))
            .map((x) => ({
              id: x.id,
              track: x.track,
              sizeBytes: x.sizeBytes || 0,
              downloadedAt: x.downloadedAt || new Date().toISOString(),
              sourceKind: 'legacy' as const,
            }));
        }
      } catch { }

      setRecords([...idbItems, ...legacyItems]);
    } catch {
      setRecords([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVault();
  }, [loadVault]);

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      const db = await getVaultDb();
      let importedCount = 0;

      for (const file of Array.from(files)) {
        const { artist, title } = parseFilenameMetadata(file.name);
        const duration = await readAudioDuration(file);
        const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const ext = (file.name.split('.').pop() || 'AUDIO').toUpperCase();

        const track: Track = {
          id,
          canonicalId: `local:track:${id}`,
          source: 'local',
          sourceType: 'local',
          sourceId: id,
          title,
          artist,
          artists: [artist],
          album: 'Local Hi-Res Vault',
          duration,
          durationMs: duration * 1000,
          playable: true,
          codec: ext,
          audioQuality: ext === 'FLAC' || ext === 'WAV' ? 'Lossless' : 'MP3 320',
        };

        const record: OfflineVaultRecord = {
          id,
          track,
          blob: file,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          downloadedAt: new Date().toISOString(),
          sourceKind: 'imported',
        };

        await db.put(VAULT_STORE, record);
        importedCount++;
      }

      await loadVault();
      showToast(`Imported ${importedCount} local audio track${importedCount === 1 ? '' : 's'} into Offline Vault`);
    } catch {
      showToast('Failed to import audio files', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleCacheActiveTrack = async () => {
    if (!currentTrack?.streamUrl) {
      showToast('Play a direct, Addon, or Cloud track to cache its raw stream offline', 'error');
      return;
    }
    try {
      showToast('Downloading stream into IndexedDB Vault...');
      const res = await fetch(currentTrack.streamUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const db = await getVaultDb();
      const id = `cached_${currentTrack.id}`;
      const record: OfflineVaultRecord = {
        id,
        track: { ...currentTrack, id, source: 'local', sourceType: 'local' },
        blob,
        mimeType: blob.type || 'audio/mpeg',
        sizeBytes: blob.size,
        downloadedAt: new Date().toISOString(),
        sourceKind: 'cached',
      };
      await db.put(VAULT_STORE, record);
      await loadVault();
      showToast(`Cached "${currentTrack.title}" (${(blob.size / (1024 * 1024)).toFixed(1)} MB)`);
    } catch {
      showToast('Stream host blocked direct offline download', 'error');
    }
  };

  const handlePlayOffline = (rec: OfflineVaultRecord) => {
    if (rec.blob) {
      const objectUrl = URL.createObjectURL(rec.blob);
      playTrack({
        ...rec.track,
        streamUrl: objectUrl,
        source: 'local',
        sourceType: 'local',
      });
    } else {
      playTrack(rec.track);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const db = await getVaultDb();
      await db.delete(VAULT_STORE, id);
    } catch { }
    try {
      const stored = localStorage.getItem('neotunes_downloads');
      if (stored) {
        const filtered = JSON.parse(stored).filter((item: any) => item.id !== id);
        localStorage.setItem('neotunes_downloads', JSON.stringify(filtered));
      }
    } catch { }
    setRecords((prev) => prev.filter((item) => item.id !== id));
    showToast('Removed track from Offline Vault');
  };

  const handleConfirmCleanup = async () => {
    try {
      const db = await getVaultDb();
      await db.clear(VAULT_STORE);
    } catch { }
    try {
      localStorage.removeItem('neotunes_downloads');
    } catch { }
    setRecords([]);
    setShowCleanupConfirm(false);
    showToast('Offline Vault cleared');
  };

  const totalSizeBytes = records.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const formattedStorageUsed =
    totalSizeBytes > 0 ? `${(totalSizeBytes / (1024 * 1024)).toFixed(1)} MB` : '0 MB';

  return (
    <div
      className="p-4 sm:p-6 md:p-8 space-y-6 font-sans select-none max-w-5xl mx-auto min-h-screen pb-48 md:pb-32"
      style={{ color: 'var(--textPrimary)' }}
    >
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Download className="h-6 w-6" style={{ color: 'var(--keyColor)' }} />
            Offline Vault &amp; Local Audio
          </h1>
          <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
            Import FLAC, WAV, MP3, M4A, or Opus files directly into browser IndexedDB for lossless Web Audio DSP playback — even completely offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NeoButton
            variant="primary"
            size="sm"
            isLoading={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderPlus className="h-4 w-4" /> Import Audio Files
          </NeoButton>
          {currentTrack?.streamUrl && (
            <NeoButton variant="outline" size="sm" onClick={handleCacheActiveTrack}>
              <Download className="h-3.5 w-3.5" /> Save Active Stream
            </NeoButton>
          )}
          {records.length > 0 && (
            <NeoButton variant="danger" size="sm" onClick={() => setShowCleanupConfirm(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Clear Vault
            </NeoButton>
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="audio/*,.flac,.mp3,.wav,.m4a,.ogg,.opus,.aac"
            onChange={(e) => {
              handleImportFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>

      {/* Drag & Drop + Storage Analytics Card */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleImportFiles(e.dataTransfer.files);
        }}
      >
        <NeoCard className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold">
              <HardDrive className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> IndexedDB Audio Vault
            </div>
            <span className="text-xs font-mono font-bold" style={{ color: 'var(--keyColor)' }}>
              {formattedStorageUsed} Used
            </span>
          </div>

          <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                backgroundColor: 'var(--keyColor)',
                width: totalSizeBytes > 0 ? `${Math.min(100, (totalSizeBytes / (500 * 1024 * 1024)) * 100)}%` : '0%',
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--textSecondary)' }}>
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" /> {records.length} offline playable items • Drop FLAC / MP3 / WAV here anytime
            </span>
            <span>Plays straight through Dual-Deck DSP</span>
          </div>
        </NeoCard>
      </div>

      {/* Track List */}
      <div className="space-y-3 pt-1">
        <h3 className="text-xs font-extrabold uppercase tracking-wider px-1" style={{ color: 'var(--textSecondary)' }}>
          Vault Tracks ({records.length})
        </h3>

        {isLoading ? (
          <NeoSkeleton variant="track" count={4} />
        ) : records.length === 0 ? (
          <NeoEmptyState
            icon={Upload}
            title="Your Offline Audio Vault is empty"
            description="Drop local .flac / .mp3 / .wav files above or click Import Audio Files to play them offline through NeoTunes Studio EQ and AutoMix."
            actionText="Explore Streaming Catalog"
            onAction={() => router.push('/browse')}
          />
        ) : (
          <div className="space-y-2">
            {records.map((item, idx) => (
              <div
                key={item.id}
                onClick={() => handlePlayOffline(item)}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border hover:bg-white/[0.05] cursor-pointer transition-all group"
                style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="w-6 text-xs font-mono opacity-55 text-center shrink-0">{idx + 1}</span>
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--keyColor) 16%, transparent)',
                      color: 'var(--keyColor)',
                    }}
                  >
                    <Music className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-bold truncate group-hover:text-[var(--keyColor)] transition-colors">
                      {item.track.title}
                    </div>
                    <div className="text-[11px] truncate flex items-center gap-2" style={{ color: 'var(--textSecondary)' }}>
                      <span>{getArtistName(item.track.artists || item.track.artist)}</span>
                      {item.track.codec && <span>• {item.track.codec}</span>}
                      {item.sizeBytes > 0 && <span>• {(item.sizeBytes / (1024 * 1024)).toFixed(1)} MB</span>}
                      {item.blob && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> Offline Blob
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ backgroundColor: 'var(--keyColor)', color: 'var(--keyOnColor)' }}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item.id);
                    }}
                    className="p-2 rounded-full opacity-60 hover:opacity-100 hover:text-red-400 cursor-pointer"
                    title="Delete from Vault"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cleanup Confirmation Dialog */}
      {showCleanupConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md select-none">
          <div
            className="w-full max-w-sm p-6 rounded-3xl border shadow-2xl space-y-4 text-center"
            style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <h3 className="text-base font-bold">Clear Offline Vault?</h3>
            <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
              This deletes all cached and imported audio blobs stored inside IndexedDB.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <NeoButton variant="ghost" size="sm" onClick={() => setShowCleanupConfirm(false)}>
                Cancel
              </NeoButton>
              <NeoButton variant="danger" size="sm" onClick={handleConfirmCleanup}>
                Confirm Clear
              </NeoButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
