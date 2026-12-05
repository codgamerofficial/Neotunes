'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DownloadCloud, Play, ListPlus, CheckCircle2, Sparkles, Music } from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import { likedSongsService } from '@/services/likedSongsService';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import { getArtistName, type Track } from '@/types';

interface ImportRow {
  query: { title: string; artist: string };
  matched: Track | null;
}

export default function SpotifyImportPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();

  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [loading, setLoading] = useState(false);

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() && !textInput.trim()) {
      showToast('Paste a Spotify playlist/track URL or tracklist lines', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/spotify/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim(), text: textInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Import failed', 'error');
        return;
      }
      setPlaylistTitle(data.playlistName || 'Imported Spotify Mix');
      setRows(Array.isArray(data.resolved) ? data.resolved : []);
      const count = (data.resolved || []).filter((r: ImportRow) => r.matched).length;
      showToast(`Matched ${count} playable tracks using NeoTunes TrackMatcher`);
    } catch {
      showToast('Network error importing playlist', 'error');
    } finally {
      setLoading(false);
    }
  };

  const matchedTracks = rows.map((r) => r.matched).filter((t): t is Track => Boolean(t));

  const handleSavePlaylist = async () => {
    if (matchedTracks.length === 0) return;
    const pl = await likedSongsService.createPlaylist(
      playlistTitle || 'Spotify Import',
      'Imported and matched via NeoTunes TrackMatcher'
    );
    for (const trk of matchedTracks) {
      await likedSongsService.addTrackToPlaylist(pl.id, trk);
    }
    showToast(`Saved "${pl.name}" (${matchedTracks.length} tracks)`);
    router.push(`/playlists/${encodeURIComponent(pl.id)}`);
  };

  return (
    <FeatureErrorBoundary featureName="Spotify Importer">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-6 max-w-5xl mx-auto min-h-screen font-sans select-none pb-48 md:pb-32"
        style={{ color: 'var(--textPrimary)' }}
      >
        <div className="border-b pb-5 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <DownloadCloud className="h-7 w-7" style={{ color: 'var(--keyColor)' }} />
            Spotify &amp; Playlist Importer
          </h1>
          <p className="text-xs sm:text-sm font-medium" style={{ color: 'var(--textSecondary)' }}>
            Paste any public `open.spotify.com/playlist/...` link or a list of tracks (`Title - Artist`) and NeoTunes resolves Hi-Res playable matches automatically.
          </p>
        </div>

        <NeoCard className="p-5 sm:p-6 space-y-4">
          <form onSubmit={handleResolve} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold" style={{ color: 'var(--textSecondary)' }}>
                Public Spotify Link (Playlist, Album, or Track)
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://open.spotify.com/playlist/..."
                className="w-full px-4 py-3 rounded-xl border text-xs sm:text-sm outline-none"
                style={{
                  backgroundColor: 'var(--surface-glass)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--textPrimary)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold" style={{ color: 'var(--textSecondary)' }}>
                Or Paste Tracklist (`Title - Artist` per line)
              </label>
              <textarea
                rows={4}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`Kesariya - Arijit Singh\nBlinding Lights - The Weeknd\nWavy - Karan Aujla`}
                className="w-full px-4 py-3 rounded-xl border text-xs font-mono outline-none resize-y"
                style={{
                  backgroundColor: 'var(--surface-glass)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--textPrimary)',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--textSecondary)' }}>
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />
                Zero Spotify API keys needed • Uses fuzzy canonical TrackMatcher scoring
              </span>
              <NeoButton type="submit" variant="primary" size="md" isLoading={loading}>
                Resolve Playable Tracks
              </NeoButton>
            </div>
          </form>
        </NeoCard>

        {rows.length > 0 && (
          <NeoCard className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">{playlistTitle}</h2>
                <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
                  Matched {matchedTracks.length} / {rows.length} tracks
                </p>
              </div>
              {matchedTracks.length > 0 && (
                <div className="flex items-center gap-2">
                  <NeoButton
                    variant="secondary"
                    size="sm"
                    onClick={() => playTrack(matchedTracks[0]!, matchedTracks)}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" /> Play All
                  </NeoButton>
                  <NeoButton variant="primary" size="sm" onClick={handleSavePlaylist}>
                    <ListPlus className="h-3.5 w-3.5" /> Save to Playlists
                  </NeoButton>
                </div>
              )}
            </div>

            <div className="space-y-2">
              {rows.map((r, i) => (
                <div
                  key={`${r.query.title}_${i}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border"
                  style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {r.matched?.artworkUrl ? (
                      <img src={r.matched.artworkUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                        <Music className="h-4 w-4 opacity-55" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {r.matched?.title || r.query.title}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--textSecondary)' }}>
                        {r.matched
                          ? getArtistName(r.matched.artists || r.matched.artist)
                          : `${r.query.artist || 'Unknown'} • No playable match`}
                      </div>
                    </div>
                  </div>

                  {r.matched ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <NeoButton
                        variant="outline"
                        size="sm"
                        onClick={() => playTrack(r.matched!, matchedTracks)}
                      >
                        Play
                      </NeoButton>
                    </div>
                  ) : (
                    <span className="text-[10px] text-amber-400 font-semibold">Unmatched</span>
                  )}
                </div>
              ))}
            </div>
          </NeoCard>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
