'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Play, Pause, Heart, MoreHorizontal, Plus, Volume2, ListPlus, CornerUpRight, User, FolderPlus, Trash2 } from 'lucide-react';
import { Track, getArtistName } from '@/types';
import { Artwork } from '@/components/ui/Artwork';
import { usePlaybackStore } from '@/store/playback-store';
import { likedSongsService } from '@/services/likedSongsService';
import { useToast } from '@/components/ui/NeoToast';
import AddToPlaylistModal from '@/components/player/AddToPlaylistModal';

export interface NeoTrackRowProps {
  track: Track;
  index?: number;
  showIndex?: boolean;
  showCover?: boolean;
  showDuration?: boolean;
  showLike?: boolean;
  showMore?: boolean;
  showAddQueue?: boolean;
  onMoreClick?: (track: Track, e: React.MouseEvent) => void;
  onRemoveFromPlaylist?: (track: Track) => void;
  playlistContext?: Track[];
  className?: string;
}

export function NeoTrackRow({
  track,
  index,
  showIndex = false,
  showCover = true,
  showDuration = true,
  showLike = true,
  showMore = true,
  showAddQueue = true,
  onMoreClick,
  onRemoveFromPlaylist,
  playlistContext,
  className = '',
}: NeoTrackRowProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const { currentTrack, isPlaying, playTrack, setPlaying, addToQueue, addNext } = usePlaybackStore();
  const [isLiked, setIsLiked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!track?.id) return;
    setIsLiked(likedSongsService.isLiked(track.id));

    const handleLikedChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ trackId: string; isLiked: boolean }>;
      if (customEvent.detail && customEvent.detail.trackId === track.id) {
        setIsLiked(customEvent.detail.isLiked);
      }
    };

    window.addEventListener('neotunes_liked_change', handleLikedChange);
    return () => {
      window.removeEventListener('neotunes_liked_change', handleLikedChange);
    };
  }, [track?.id]);

  const isCurrentTrack = currentTrack?.id === track.id || currentTrack?.canonicalId === track.canonicalId;
  const isCurrentlyPlaying = isCurrentTrack && isPlaying;

  const handleRowClick = () => {
    if (isCurrentTrack) {
      setPlaying(!isPlaying);
    } else {
      playTrack(track, playlistContext);
    }
  };

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = await likedSongsService.toggleLike(track);
    setIsLiked(next);
    showToast(next ? `Saved "${track.title}" to Liked Songs` : `Removed from Liked Songs`);
  };

  const handleAddQueue = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToQueue(track);
    showToast(`Added "${track.title}" to queue`);
  };

  const handleMore = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onMoreClick) {
      onMoreClick(track, e);
    } else {
      setMenuOpen((v) => !v);
    }
  };

  const rawSeconds =
    track.duration && !isNaN(track.duration) && track.duration > 0
      ? track.duration
      : track.durationMs && track.durationMs > 0
        ? Math.round(track.durationMs / 1000)
        : 0;

  const formatDuration = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds <= 0) return '';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formattedDuration = formatDuration(rawSeconds);
  const artistName = getArtistName(track.artists || track.artist);

  return (
    <div
      onClick={handleRowClick}
      className={`group relative flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl hover:bg-[var(--tracklistHoverColor)] transition-all duration-150 cursor-pointer select-none border border-transparent hover:border-[var(--border-subtle)] ${isCurrentTrack ? 'bg-[var(--tracklistHoverColor)] border-[var(--border-subtle)] shadow-sm' : ''
        } ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {showIndex && typeof index === 'number' && (
          <span className="w-5 text-center text-xs font-mono font-bold text-[var(--systemSecondary)] group-hover:hidden shrink-0">
            {isCurrentlyPlaying ? <Volume2 className="h-3.5 w-3.5 text-[var(--keyColor)] animate-pulse mx-auto" /> : index + 1}
          </span>
        )}

        {showIndex && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleRowClick();
            }}
            className="w-5 hidden group-hover:flex items-center justify-center text-[var(--systemPrimary)] shrink-0 cursor-pointer"
            aria-label={isCurrentlyPlaying ? 'Pause' : 'Play'}
          >
            {isCurrentlyPlaying ? (
              <Pause className="h-4 w-4 fill-current text-[var(--keyColor)]" />
            ) : (
              <Play className="h-4 w-4 fill-current text-[var(--systemPrimary)]" />
            )}
          </button>
        )}

        {showCover && (
          <div className="relative shrink-0">
            <Artwork
              track={track}
              size="small"
              className="h-11 w-11 rounded-xl object-cover border border-[var(--border-subtle)] shadow-sm"
            />
            {isCurrentlyPlaying && (
              <div className="absolute inset-0 bg-black/40 rounded-xl flex items-center justify-center">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--keyColor)] shadow-md animate-pulse" />
              </div>
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h4
            className={`text-sm font-bold truncate transition-colors ${isCurrentTrack ? 'text-[var(--keyColor)]' : 'text-[var(--systemPrimary)]'
              }`}
          >
            {track.title}
          </h4>
          <p className="text-xs text-[var(--systemSecondary)] truncate mt-0.5 font-medium">
            {artistName}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {showLike && (
          <button
            type="button"
            onClick={handleLike}
            className={`p-2 rounded-full hover:bg-[var(--systemQuinary)] transition-colors touch-target flex items-center justify-center cursor-pointer ${isLiked ? 'text-[var(--keyColor)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            title="Like track"
          >
            <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
        )}

        {showAddQueue && (
          <button
            type="button"
            onClick={handleAddQueue}
            className="p-2 rounded-full hover:bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--keyColor)] transition-colors hidden sm:flex touch-target items-center justify-center cursor-pointer"
            title="Add to queue"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}

        {showDuration && formattedDuration && (
          <span className="text-xs text-[var(--systemSecondary)] font-mono min-w-[36px] text-right">
            {formattedDuration}
          </span>
        )}

        {showMore && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={handleMore}
              className="p-2 rounded-full hover:bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-colors touch-target flex items-center justify-center cursor-pointer"
              title="More options"
              aria-label={`More actions for ${track.title}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-1.5 w-48 rounded-2xl border border-[var(--border-subtle)] bg-[#141418]/95 backdrop-blur-2xl shadow-2xl p-1.5 z-50 space-y-0.5 text-left"
              >
                <button
                  type="button"
                  onClick={() => {
                    addNext(track);
                    showToast(`Playing "${track.title}" next`);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                >
                  <CornerUpRight className="h-3.5 w-3.5 text-[var(--keyColor)]" />
                  <span>Play Next</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    handleAddQueue(e);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                >
                  <ListPlus className="h-3.5 w-3.5 text-white/75" />
                  <span>Add to Queue</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setPlaylistModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-white/75" />
                  <span>Add to Playlist</span>
                </button>
                {artistName && artistName !== 'Artist' && artistName !== 'Unknown Artist' && (
                  <button
                    type="button"
                    onClick={() => {
                      const primaryArtist = artistName.split(/[,&]|feat\./i)[0]?.trim() || artistName;
                      setMenuOpen(false);
                      router.push(`/artists/${encodeURIComponent(primaryArtist)}`);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-white/75" />
                    <span className="truncate">View Artist</span>
                  </button>
                )}
                {onRemoveFromPlaylist && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemoveFromPlaylist(track);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" />
                    <span>Remove from Playlist</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {playlistModalOpen && (
        <AddToPlaylistModal
          isOpen={playlistModalOpen}
          onClose={() => setPlaylistModalOpen(false)}
          track={track}
        />
      )}
    </div>
  );
}

export default NeoTrackRow;
