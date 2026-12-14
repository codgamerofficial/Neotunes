'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { usePlaybackStore } from '@/store/playback-store';
import { spotifyProvider } from '@/services/providers';
import { MusicSearchService } from '@/services/MusicSearchService';
import { Album, Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { useArtworkTint } from '@/utils/artworkColor';
import { Artwork } from '@/components/ui/Artwork';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { NeoSkeleton } from '@/components/ui/NeoSkeleton';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { Play, Heart, ArrowLeft, Disc3, Shuffle, Share2 } from 'lucide-react';
import { useToast } from '@/components/ui/NeoToast';
import { likedSongsService } from '@/services/likedSongsService';

export default function SingleAlbumPage() {
  const router = useRouter();
  const rawParams = useParams();
  const rawId = decodeURIComponent((rawParams?.id as string) || 'after-hours');

  const { playTrack, currentTrack, isPlaying } = usePlaybackStore();
  const { showToast } = useToast();
  const [album, setAlbum] = useState<Album | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);

  const coverSrc = resolveArtwork(album);
  const { tintColor } = useArtworkTint(coverSrc);

  useEffect(() => {
    let isMounted = true;
    async function loadAlbumData() {
      setIsLoading(true);
      try {
        let fetchedAlbum: Album | null = null;
        let fetchedTracks: Track[] = [];

        // 1. Try YouTube Music InnerTube album (MPREb_ / OLAK5uy_)
        if (rawId.startsWith('MPREb_') || rawId.startsWith('OLAK5uy_')) {
          try {
            const res = await fetch(`/api/ytmusic?action=album&id=${encodeURIComponent(rawId)}`);
            if (res.ok) {
              const data = await res.json();
              const ytm = data.album;
              if (ytm) {
                fetchedAlbum = {
                  id: ytm.id,
                  canonicalId: `youtube:album:${ytm.id}`,
                  source: 'youtube',
                  sourceId: ytm.id,
                  title: ytm.title,
                  name: ytm.title,
                  artists: (ytm.artists || []).map((a: any) => a.name),
                  artistName: (ytm.artists || []).map((a: any) => a.name).join(', ') || ytm.subtitle,
                  artworkUrl: ytm.thumbnail || '',
                  coverUrl: ytm.thumbnail || '',
                  releaseDate: ytm.meta || ytm.subtitle,
                  totalTracks: ytm.tracks?.length || 0,
                };
                fetchedTracks = (ytm.tracks || []).map((t: any) => ({
                  id: `yt_${t.videoId}`,
                  canonicalId: `youtube:video:${t.videoId}`,
                  source: 'youtube',
                  sourceId: t.videoId,
                  sourceType: 'youtube',
                  title: t.title,
                  artists: (t.artists || []).map((a: any) => a.name),
                  artist: (t.artists || []).map((a: any) => a.name).join(', ') || fetchedAlbum!.artistName || 'Artist',
                  album: ytm.title,
                  artworkUrl: t.thumbnail || ytm.thumbnail || '',
                  coverUrl: t.thumbnail || ytm.thumbnail || '',
                  duration: t.durationSec || 200,
                  durationMs: (t.durationSec || 200) * 1000,
                  explicit: Boolean(t.explicit),
                  playable: true,
                }));
              }
            }
          } catch { }
        }

        // 1b. Resolve JioSaavn / iTunes / Deezer Album IDs directly
        if (!fetchedAlbum && (rawId.startsWith('jio_alb_') || rawId.startsWith('jio_') || rawId.startsWith('itunes_alb_') || rawId.startsWith('dz_') || /^\d+$/.test(rawId))) {
          try {
            const res = await fetch(`/api/ytmusic?action=catalog_album&id=${encodeURIComponent(rawId)}`);
            if (res.ok) {
              const data = await res.json();
              if (data.album) {
                fetchedAlbum = {
                  id: rawId,
                  canonicalId: rawId,
                  source: rawId.startsWith('jio_') ? 'jiosaavn' : rawId.startsWith('itunes_') ? 'itunes' : 'deezer',
                  sourceId: rawId,
                  title: data.album.title,
                  name: data.album.name,
                  artists: data.album.artists || [],
                  artistName: data.album.artistName || 'Artist',
                  artworkUrl: data.album.artworkUrl || '',
                  coverUrl: data.album.coverUrl || '',
                  releaseDate: data.album.releaseDate || '',
                  totalTracks: data.album.totalTracks || data.tracks?.length || 0,
                };
                fetchedTracks = data.tracks || [];
              }
            }
          } catch {}
        }

        // 2. Fallback to Spotify / Search
        if (!fetchedAlbum && (rawId.startsWith('spotify:') || (!rawId.startsWith('jio_') && !rawId.startsWith('itunes_') && !rawId.startsWith('dz_') && !/^\d+$/.test(rawId) && rawId.length >= 16))) {
          fetchedAlbum = await spotifyProvider.getAlbum(rawId);
          if (fetchedAlbum) {
            fetchedTracks = await spotifyProvider.getAlbumTracks(fetchedAlbum.sourceId || rawId);
          }
        }

        if (!fetchedAlbum) {
          const queryTerm = rawId.replace(/[-_]/g, ' ');
          const searchRes = await MusicSearchService.searchAll(queryTerm);
          if (searchRes.albums.length > 0) {
            fetchedAlbum = searchRes.albums[0]!;
            fetchedTracks = searchRes.songs.filter((s) => {
              const albumName = typeof s.album === 'string' ? s.album : s.album?.name || '';
              return albumName.toLowerCase().includes((fetchedAlbum!.title || fetchedAlbum!.name || '').toLowerCase());
            });
            if (fetchedTracks.length === 0) fetchedTracks = searchRes.songs;
          } else if (searchRes.songs.length > 0) {
            const firstSong = searchRes.songs[0]!;
            const albumName = typeof firstSong.album === 'string' ? firstSong.album : firstSong.album?.name || 'Single';
            const artistNames = firstSong.artists.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean);
            fetchedAlbum = {
              id: firstSong.id,
              canonicalId: firstSong.id,
              source: 'youtube',
              sourceId: firstSong.id,
              title: albumName,
              name: albumName,
              artists: artistNames,
              artistName: artistNames.join(', '),
              artworkUrl: firstSong.artworkUrl || firstSong.coverUrl,
              coverUrl: firstSong.artworkUrl || firstSong.coverUrl,
              releaseDate: '2025',
              totalTracks: searchRes.songs.length,
            };
            fetchedTracks = searchRes.songs;
          }
        }

        if (isMounted) {
          setAlbum(fetchedAlbum);
          setTracks(fetchedTracks);
        }
      } catch (err) {
        console.warn('Album load error:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadAlbumData();
    return () => {
      isMounted = false;
    };
  }, [rawId]);

  if (isLoading) {
    return (
      <div className="p-6 md:p-10 space-y-8 max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row gap-6 items-center">
          <NeoSkeleton className="w-56 h-56 rounded-2xl shrink-0" />
          <div className="space-y-4 w-full max-w-md">
            <NeoSkeleton className="h-4 w-28" />
            <NeoSkeleton className="h-10 w-72" />
            <NeoSkeleton className="h-10 w-44 rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!album) {
    return (
      <NeoEmptyState
        icon={Disc3}
        title="Album Not Found"
        description="We couldn't locate this album."
        actionText="Search Music"
        onAction={() => router.push('/search')}
      />
    );
  }

  const handlePlayAll = () => {
    if (tracks.length > 0) playTrack(tracks[0]!, tracks);
  };

  const handleShuffle = () => {
    if (tracks.length > 0) {
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      playTrack(shuffled[0]!, shuffled);
      showToast(`Shuffling ${album.title}`);
    }
  };

  return (
    <FeatureErrorBoundary featureName="Album Page">
      <div
        className="min-h-screen transition-colors duration-500"
        style={{
          background: tintColor
            ? `linear-gradient(180deg, ${tintColor} 0%, var(--pageBG) 420px)`
            : undefined,
        }}
      >
        <div className="p-5 sm:p-8 lg:px-10 max-w-6xl mx-auto space-y-8 select-none">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          {/* Apple Music Album Header */}
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-7">
            <div className="relative w-52 h-52 sm:w-64 sm:h-64 shrink-0">
              {coverSrc && (
                <img
                  src={coverSrc}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover rounded-2xl blur-2xl saturate-200 opacity-35 scale-90"
                />
              )}
              <Artwork
                source={coverSrc}
                size="large"
                className="relative w-full h-full rounded-[12px] object-cover shadow-2xl ring-1 ring-white/15"
                alt={album.title || 'Album'}
              />
            </div>

            <div className="space-y-3 text-center sm:text-left min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--systemSecondary)]">Album</div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--systemPrimary)]">{album.title || album.name}</h1>
              <p className="text-lg font-normal text-[var(--systemPrimary)] opacity-85">
                {album.artistName || (Array.isArray(album.artists) ? album.artists.join(', ') : '')}
              </p>
              <p className="text-xs font-semibold text-[var(--systemSecondary)]">
                {album.releaseDate || ''} • {tracks.length} songs
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-3">
                <button
                  onClick={handlePlayAll}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-sm font-semibold hover:scale-105 active:scale-95 transition-transform cursor-pointer shadow-lg"
                >
                  <Play className="h-4 w-4 fill-current" /> Play
                </button>
                <button
                  onClick={handleShuffle}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-sm font-semibold cursor-pointer active:scale-95 transition-all"
                >
                  <Shuffle className="h-4 w-4" /> Shuffle
                </button>
                <button
                  onClick={async () => {
                    if (tracks[0]) {
                      const next = await likedSongsService.toggleLike(tracks[0]);
                      setIsSaved(next);
                      showToast(next ? 'Saved to Liked Songs' : 'Removed from Liked');
                    }
                  }}
                  className="p-2.5 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] cursor-pointer active:scale-95 transition-all"
                  aria-label="Save"
                >
                  <Heart className={`h-4 w-4 ${isSaved ? 'fill-[var(--keyColor)] text-[var(--keyColor)]' : ''}`} />
                </button>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(window.location.href);
                    showToast('Album link copied');
                  }}
                  className="p-2.5 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] cursor-pointer active:scale-95 transition-all"
                  aria-label="Share"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Tracklist */}
          <div className="space-y-1 pt-4 border-t border-[var(--labelDivider)]">
            {tracks.map((track, idx) => (
              <NeoTrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                showIndex={true}
                playlistContext={tracks}
              />
            ))}
          </div>
        </div>
      </div>
    </FeatureErrorBoundary>
  );
}
