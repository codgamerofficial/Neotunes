'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  RefreshCw,
  Check,
  ArrowRight,
  DownloadCloud,
  ListPlus,
  Play,
} from 'lucide-react';
import { LibraryMigrationEngine } from '@/services/portability/LibraryMigrationEngine';
import { parsePlainTrackList } from '@/services/playlistImport';
import { likedSongsService } from '@/services/likedSongsService';
import { ImportMigrationReport, TrackMatchResult } from '@/types/portability';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import { usePlaybackStore } from '@/store/playback-store';
import { getArtistName } from '@/types';

export default function ImportCenterPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();

  const [payloadInput, setPayloadInput] = useState('');
  const [playlistName, setPlaylistName] = useState('Migrated Library Mix');
  const [isProcessing, setIsProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [report, setReport] = useState<ImportMigrationReport | null>(null);

  const handleStartImport = async () => {
    const trimmed = payloadInput.trim();
    if (!trimmed) {
      showToast('Paste a JSON, CSV, M3U, or plain tracklist first', 'error');
      return;
    }

    const parsed = parsePlainTrackList(trimmed);
    if (parsed.length === 0) {
      showToast('Could not parse any tracks from that payload', 'error');
      return;
    }

    setIsProcessing(true);
    setReport(null);
    setProgress({ current: 0, total: parsed.length });

    try {
      const rawTracks = parsed.map((i) => ({
        title: i.title,
        artist: i.artist || 'Unknown',
        album: i.album || undefined,
        duration: i.durationSec || undefined,
        isrc: i.isrc || undefined,
      }));

      const res = await LibraryMigrationEngine.processImportItems(rawTracks, (cur, tot) => {
        setProgress({ current: cur, total: tot });
      });

      setReport(res);
      showToast(`Processed ${res.totalProcessed} tracks (${res.exactMatchesCount} exact matches)`);
    } catch {
      showToast('Failed to process import payload', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAcceptReviewItem = (item: TrackMatchResult) => {
    if (!item.matchedTrack || !report) return;
    setReport({
      ...report,
      exactMatchesCount: report.exactMatchesCount + 1,
      needsReviewCount: Math.max(0, report.needsReviewCount - 1),
      matchedTracks: [...report.matchedTracks, item.matchedTrack],
      reviewItems: report.reviewItems.filter((r) => r !== item),
    });
    showToast(`Accepted "${item.matchedTrack.title}"`, 'info');
  };

  const handleSaveMatched = async () => {
    if (!report || report.matchedTracks.length === 0) return;
    setSaving(true);
    try {
      const pl = await likedSongsService.createPlaylist(
        playlistName.trim() || 'Migrated Library Mix',
        'Imported via NeoTunes Library Portability Center'
      );
      for (const trk of report.matchedTracks) {
        await likedSongsService.addTrackToPlaylist(pl.id, trk);
      }
      showToast(`Saved "${pl.name}" (${report.matchedTracks.length} tracks)`);
      router.push(`/playlists/${encodeURIComponent(pl.id)}`);
    } catch {
      showToast('Could not save playlist', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FeatureErrorBoundary featureName="Import Center">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-6 font-sans pb-44 md:pb-40 max-w-4xl mx-auto"
        style={{ color: 'var(--systemPrimary)' }}
      >
        {/* Header */}
        <div className="border-b pb-5 space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
            <Upload className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
            Import &amp; Library Portability
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: 'var(--systemSecondary)' }}>
            Bring existing playlists into NeoTunes from JSON, CSV, M3U, or plain tracklists with canonical track matching and version safety.
          </p>
        </div>

        {/* Shortcut Banner to Unified Spotify / YouTube / Deezer Importer */}
        <Link href="/spotify" className="block">
          <NeoCard
            interactive
            className="p-4 sm:p-5 flex items-center justify-between gap-4"
            style={{
              background:
                'radial-gradient(circle at 90% 20%, rgba(var(--keyColor-rgb), 0.18), transparent 55%), var(--surface-glass)',
              borderColor: 'rgba(var(--keyColor-rgb), 0.28)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'rgba(var(--keyColor-rgb), 0.15)',
                  color: 'var(--keyColor)',
                }}
              >
                <DownloadCloud className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">Have a Spotify, YouTube Music, or Deezer link?</p>
                <p className="text-xs truncate" style={{ color: 'var(--systemSecondary)' }}>
                  Open the full Universal Importer for link extraction, batch progress, cover art, and match swapping.
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--keyColor)' }} />
          </NeoCard>
        </Link>

        {/* Input Box */}
        <NeoCard glass className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold" style={{ color: 'var(--systemSecondary)' }}>
              Target Playlist Name
            </label>
            <input
              type="text"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none"
              style={{
                backgroundColor: 'var(--systemQuinary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--systemPrimary)',
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold" style={{ color: 'var(--systemSecondary)' }}>
              Paste JSON, CSV, M3U, or Tracklist (Title - Artist)
            </label>
            <textarea
              value={payloadInput}
              onChange={(e) => setPayloadInput(e.target.value)}
              placeholder='[{"title": "Shayad", "artist": "Arijit Singh"}, {"title": "Blinding Lights", "artist": "The Weeknd"}]'
              className="w-full h-36 p-4 rounded-2xl border text-xs font-mono outline-none resize-y"
              style={{
                backgroundColor: 'var(--systemQuinary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--systemPrimary)',
              }}
            />
          </div>

          <div className="flex justify-end">
            <NeoButton
              variant="primary"
              size="md"
              onClick={handleStartImport}
              disabled={isProcessing || !payloadInput.trim()}
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" /> Processing ({progress.current}/{progress.total})
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" /> Start Exact Match Import
                </>
              )}
            </NeoButton>
          </div>
        </NeoCard>

        {/* Report Overview */}
        {report && (
          <div className="space-y-5">
            <NeoCard elevated className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold">Migration Summary Report</h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--systemSecondary)' }}>
                    {report.totalProcessed} processed • {report.exactMatchesCount} exact • {report.needsReviewCount} need review • {report.unavailableCount} unavailable
                  </p>
                </div>
                {report.matchedTracks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <NeoButton
                      variant="secondary"
                      size="sm"
                      onClick={() => playTrack(report.matchedTracks[0]!, report.matchedTracks)}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Play All
                    </NeoButton>
                    <NeoButton variant="primary" size="sm" isLoading={saving} onClick={handleSaveMatched}>
                      <ListPlus className="h-3.5 w-3.5" /> Save Playlist
                    </NeoButton>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
                  <span className="block text-xl font-black">{report.exactMatchesCount}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider">Exact Matches</span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-400">
                  <span className="block text-xl font-black">{report.needsReviewCount}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider">Needs Review</span>
                </div>
                <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-400">
                  <span className="block text-xl font-black">{report.unavailableCount}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider">Unavailable</span>
                </div>
                <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-sky-400">
                  <span className="block text-xl font-black">{report.duplicatesCount}</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider">Duplicates</span>
                </div>
              </div>
            </NeoCard>

            {report.reviewItems.length > 0 && (
              <NeoCard className="p-5 space-y-3">
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                  Tracks Needing Review ({report.reviewItems.length})
                </h4>
                <div className="space-y-2.5">
                  {report.reviewItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      style={{ backgroundColor: 'var(--systemQuinary)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] text-amber-400 uppercase font-bold">{item.matchExplanation}</span>
                        <h5 className="text-xs font-bold truncate">
                          {item.sourceTrack.title} — {item.sourceTrack.artist}
                        </h5>
                        {item.matchedTrack && (
                          <p className="text-[11px] truncate" style={{ color: 'var(--systemSecondary)' }}>
                            Match: &ldquo;{item.matchedTrack.title}&rdquo; by {getArtistName(item.matchedTrack.artist)}
                          </p>
                        )}
                      </div>

                      <NeoButton variant="primary" size="sm" onClick={() => handleAcceptReviewItem(item)}>
                        <Check className="h-3.5 w-3.5" /> Accept
                      </NeoButton>
                    </div>
                  ))}
                </div>
              </NeoCard>
            )}
          </div>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
