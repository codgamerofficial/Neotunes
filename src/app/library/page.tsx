'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Heart,
  Download,
  Folder,
  Plus,
  ListMusic,
  X,
  Play,
  Disc3,
  ChevronRight,
  Sliders,
  Plug,
} from 'lucide-react';

import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { Artwork } from '@/components/ui/Artwork';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoTunesMark } from '@/components/navigation/NeoTuneLogo';
import { useToast } from '@/components/ui/NeoToast';
import { usePlaybackStore } from '@/store/playback-store';
import { listeningStatsService, type ReplaySummary } from '@/services/neocore/listeningStats';
import { getArtistName } from '@/types';

export default function LibraryPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { history, currentTrack, playTrack } = usePlaybackStore();
  const { showToast } = useToast();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistDesc, setPlaylistDesc] = useState('');
  const [replayStats, setReplayStats] = useState<ReplaySummary | null>(null);

  useEffect(() => {
    let alive = true;
    listeningStatsService
      .getSummary('all')
      .then((sum) => {
        if (alive) setReplayStats(sum);
      })
      .catch(() => {});

    const onSync = () => {
      queryClient.invalidateQueries({ queryKey: ['user-playlists'] });
      queryClient.invalidateQueries({ queryKey: ['liked-songs-count'] });
    };
    window.addEventListener('neotunes_playlist_change', onSync);
    window.addEventListener('neotunes_liked_change', onSync);

    return () => {
      alive = false;
      window.removeEventListener('neotunes_playlist_change', onSync);
      window.removeEventListener('neotunes_liked_change', onSync);
    };
  }, [queryClient]);

  // Fetch Playlists (Server + Local guest storage)
  const { data: playlistsData, isLoading: isLoadingPlaylists } = useQuery({
    queryKey: ['user-playlists'],
    queryFn: async () => {
      let serverPlaylists: any[] = [];
      try {
        const res = await fetch('/api/playlists');
        if (res.ok) {
          const data = await res.json();
          serverPlaylists = data.playlists || [];
        }
      } catch {}

      let localPlaylists: any[] = [];
      try {
        const stored = localStorage.getItem('neotunes_local_playlists');
        if (stored) {
          localPlaylists = JSON.parse(stored);
        }
      } catch {}

      const ids = new Set(serverPlaylists.map((p: any) => p.id));
      const merged = [
        ...serverPlaylists,
        ...localPlaylists.filter((p: any) => !ids.has(p.id)),
      ];

      return { playlists: merged };
    },
  });

  // Fetch Liked Songs
  const { data: likedData } = useQuery({
    queryKey: ['liked-songs-count'],
    queryFn: async () => {
      try {
        const res = await fetch('/api/liked');
        if (res.ok) return res.json();
      } catch {}
      try {
        const raw = localStorage.getItem('neotunes_liked_tracks_data');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return { tracks: parsed };
        }
      } catch {}
      return { tracks: [] };
    },
  });

  // Create Playlist Mutation
  const createPlaylistMutation = useMutation({
    mutationFn: async (payload: { name: string; description: string }) => {
      try {
        const res = await fetch('/api/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.playlist?.id) return data;
        }
      } catch {}

      const localId = `local_${Date.now()}`;
      const newPlaylist = {
        id: localId,
        name: payload.name,
        description: payload.description,
        tracks: [],
        cover_url: '',
        created_at: new Date().toISOString(),
      };
      let existing: any[] = [];
      try {
        const stored = localStorage.getItem('neotunes_local_playlists');
        if (stored) existing = JSON.parse(stored);
      } catch {}
      localStorage.setItem('neotunes_local_playlists', JSON.stringify([newPlaylist, ...existing]));
      return { playlist: newPlaylist };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-playlists'] });
      setShowCreateModal(false);
      setPlaylistName('');
      setPlaylistDesc('');
      showToast('Playlist created successfully!');
    },
    onError: () => {
      showToast('Failed to create playlist', 'error');
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistName.trim()) return;
    createPlaylistMutation.mutate({
      name: playlistName.trim(),
      description: playlistDesc.trim(),
    });
  };

  const playlists = playlistsData?.playlists || [];
  const likedCount = likedData?.tracks?.length || 0;

  const totalMinutes = replayStats ? Math.max(0, Math.round(replayStats.totalMs / 60000)) : 0;
  const totalPlays = replayStats?.totalPlays || history.length;
  const topReplayTrack = replayStats?.topTracks?.[0] || null;
  const fallbackTrack = currentTrack || history[0] || null;
  const topSongTitle = topReplayTrack?.title || fallbackTrack?.title || 'Start Listening';
  const topSongArtist =
    topReplayTrack?.artist ||
    (fallbackTrack ? getArtistName(fallbackTrack.artists || fallbackTrack.artist) : 'NeoTunes Studio');

  const navRows = [
    { label: 'Downloads', href: '/downloads', icon: Download },
    { label: 'Local Music', href: '/downloads', icon: Folder },
    { label: 'Spotify', href: '/spotify', icon: Disc3 },
    { label: 'Audio Lab & EQ', href: '/audio', icon: Sliders },
    { label: 'Addons / Lossless', href: '/addons', icon: Plug },
  ];

  const yrShort = String(new Date().getFullYear()).slice(-2);
  const moShort = String(new Date().getMonth() + 1).padStart(2, '0');

  return (
    <FeatureErrorBoundary featureName="Library">
      <div className="px-4 py-3 sm:p-8 lg:px-10 space-y-6 max-w-6xl mx-auto text-[var(--systemPrimary)] font-sans select-none">
        {/* Large iOS Header */}
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-black tracking-tight text-[var(--systemPrimary)] leading-none">
            Library
          </h1>
          <button
            onClick={() => setShowCreateModal(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-bold cursor-pointer ios-press shadow-md"
          >
            <Plus className="h-4 w-4" /> New Playlist
          </button>
        </div>

        {/* Horizontal Listening Experience Cards (Exact Showcase Layout, 100% NeoTunes Branded) */}
        <section className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.975 }}
            onClick={() => router.push('/replay')}
            className="w-[80vw] max-w-[330px] sm:w-[320px] shrink-0 snap-start rounded-2xl p-4 sm:p-5 text-left border border-white/10 shadow-xl flex flex-col justify-between min-h-[154px] cursor-pointer relative overflow-hidden"
            style={{
              background:
                'linear-gradient(145deg, rgba(44, 34, 48, 0.95) 0%, rgba(20, 20, 26, 0.96) 55%, rgba(12, 12, 16, 0.98) 100%)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/60">
                Your Listening Experience
              </span>
              <NeoTunesMark size={20} theme="monochrome-white" />
            </div>

            <div className="my-2">
              <div className="text-3xl font-black text-white tracking-tight tabular-nums leading-none">
                {totalMinutes.toLocaleString()}
              </div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/75 mt-1">
                Minutes Listened
              </div>
            </div>

            <div className="flex items-end justify-between text-[10px] text-white/55">
              <div>
                <div className="font-extrabold text-white/90 tracking-wide uppercase">NEOTUNES STUDIO</div>
                <div>{totalPlays.toLocaleString()} plays • All time</div>
              </div>
              <div className="text-right">
                <div className="uppercase tracking-wider">Member Since</div>
                <div className="font-extrabold text-white/85 tabular-nums">
                  {moShort}/{yrShort}
                </div>
              </div>
            </div>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.975 }}
            onClick={() => (fallbackTrack ? playTrack(fallbackTrack) : router.push('/replay'))}
            className="w-[74vw] max-w-[300px] sm:w-[300px] shrink-0 snap-start rounded-2xl p-4 sm:p-5 text-left border border-white/10 shadow-xl flex flex-col justify-between min-h-[154px] cursor-pointer relative overflow-hidden"
            style={{
              background:
                'linear-gradient(145deg, rgba(24, 32, 42, 0.95) 0%, rgba(14, 16, 22, 0.98) 100%)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/60">
                Your Listening Experience
              </span>
              <NeoTunesMark size={20} theme="monochrome-white" />
            </div>

            <div className="my-2">
              <div className="text-2xl font-black text-white tracking-tight truncate">{topSongTitle}</div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/75 mt-1">
                Top Song
              </div>
            </div>

            <div className="text-[10px] text-white/55">
              <div className="font-extrabold text-white/90 tracking-wide uppercase">NEOTUNES STUDIO</div>
              <div className="truncate">{topSongArtist}</div>
            </div>
          </motion.button>
        </section>

        {/* Clean iOS List Navigation Rows */}
        <section className="divide-y divide-[var(--labelDivider)] border-y border-[var(--labelDivider)]">
          {navRows.map((row) => {
            const Icon = row.icon;
            return (
              <motion.button
                key={row.label}
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={() => router.push(row.href)}
                className="w-full py-3.5 px-1 flex items-center justify-between text-left hover:bg-white/[0.03] transition-colors cursor-pointer group"
              >
                <span className="flex items-center gap-3.5 text-[15px] font-semibold text-[var(--systemPrimary)]">
                  <Icon className="h-5 w-5 text-[var(--systemPrimary)] opacity-90" strokeWidth={1.9} />
                  <span>{row.label}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-[var(--systemTertiary)] group-hover:translate-x-0.5 transition-transform" />
              </motion.button>
            );
          })}
        </section>

        {/* Playlists Showcase */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-tight">Playlists</h2>
            <span className="text-xs text-[var(--systemSecondary)]">{playlists.length} saved</span>
          </div>

          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 pb-2">
            {/* Liked Music Glossy Tile */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => router.push('/liked')}
              className="w-[40vw] max-w-[164px] sm:w-[172px] shrink-0 snap-start text-left space-y-2 cursor-pointer group"
            >
              <div
                className="aspect-square rounded-2xl flex items-center justify-center shadow-xl border border-white/15 group-hover:scale-[1.02] transition-transform"
                style={{
                  background: 'linear-gradient(150deg, #93c5fd 0%, #c084fc 48%, #f472b6 100%)',
                }}
              >
                <Heart className="h-14 w-14 text-white fill-white drop-shadow-lg" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--systemPrimary)] truncate">Liked Music</div>
                <div className="text-xs text-[var(--systemSecondary)] truncate">
                  Auto playlist • {likedCount}
                </div>
              </div>
            </motion.button>

            {/* New Playlist Matte Tile */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setShowCreateModal(true)}
              className="w-[40vw] max-w-[164px] sm:w-[172px] shrink-0 snap-start text-left space-y-2 cursor-pointer group"
            >
              <div className="aspect-square rounded-2xl bg-[var(--neo-surface)] hover:bg-[var(--neo-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center transition-colors">
                <Plus className="h-11 w-11 text-[var(--systemPrimary)]/85 group-hover:scale-110 transition-transform" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--systemPrimary)] truncate">New playlist</div>
                <div className="text-xs text-[var(--systemSecondary)] truncate">Create custom mix</div>
              </div>
            </motion.button>

            {/* Import Spotify Matte Tile */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => router.push('/spotify')}
              className="w-[40vw] max-w-[164px] sm:w-[172px] shrink-0 snap-start text-left space-y-2 cursor-pointer group"
            >
              <div className="aspect-square rounded-2xl bg-[var(--neo-surface)] hover:bg-[var(--neo-surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center transition-colors">
                <Disc3 className="h-11 w-11 text-[var(--systemPrimary)]/85 group-hover:rotate-45 transition-transform duration-300" />
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--systemPrimary)] truncate">Import Spotify</div>
                <div className="text-xs text-[var(--systemSecondary)] truncate">From a playlist</div>
              </div>
            </motion.button>

            {/* User Created Playlists */}
            {!isLoadingPlaylists &&
              playlists.map((pl: any) => (
                <motion.button
                  key={pl.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => router.push(`/playlists/${pl.id}`)}
                  className="w-[40vw] max-w-[164px] sm:w-[172px] shrink-0 snap-start text-left space-y-2 cursor-pointer group"
                >
                  <div className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--neo-surface)] border border-[var(--border-subtle)]">
                    {pl.cover_url || pl.coverUrl || pl.artworkUrl ? (
                      <Artwork
                        source={pl.cover_url || pl.coverUrl || pl.artworkUrl}
                        size="medium"
                        canonicalId={pl.id}
                        type="playlist"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-white/[0.04]">
                        <ListMusic className="h-10 w-10 text-[var(--systemTertiary)]" />
                      </div>
                    )}
                    <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="h-8 w-8 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center shadow-lg">
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[var(--systemPrimary)] truncate">{pl.name}</div>
                    <div className="text-xs text-[var(--systemSecondary)] truncate">
                      {pl.tracks?.length || pl.trackCount || 0} tracks
                    </div>
                  </div>
                </motion.button>
              ))}
          </div>
        </section>

        {/* Create Playlist Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-[10070] flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-md select-none">
            <div className="w-full sm:max-w-md p-6 rounded-t-3xl sm:rounded-3xl neo-glass-modal border border-[var(--border-subtle)] shadow-2xl space-y-5 pb-safe">
              <div className="flex items-center justify-between border-b border-[var(--labelDivider)] pb-3">
                <h3 className="text-base font-bold text-[var(--systemPrimary)] flex items-center gap-2">
                  <Plus className="h-5 w-5 text-[var(--keyColor)]" /> New Playlist
                </h3>
                <button
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full hover:bg-white/10 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-[var(--systemSecondary)]">
                    Playlist Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Late Night Acoustic"
                    value={playlistName}
                    onChange={(e) => setPlaylistName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--systemPrimary)] placeholder:text-[var(--systemTertiary)] outline-none focus:border-[var(--keyColor)]"
                    autoFocus
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-[var(--systemSecondary)]">
                    Description (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Give your playlist a mood or theme..."
                    value={playlistDesc}
                    onChange={(e) => setPlaylistDesc(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-xs sm:text-sm text-[var(--systemPrimary)] placeholder:text-[var(--systemTertiary)] outline-none focus:border-[var(--keyColor)] resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <NeoButton type="button" variant="ghost" size="sm" onClick={() => setShowCreateModal(false)}>
                    Cancel
                  </NeoButton>
                  <NeoButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={createPlaylistMutation.isPending || !playlistName.trim()}
                    isLoading={createPlaylistMutation.isPending}
                  >
                    Create
                  </NeoButton>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
