'use client';

import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Play, ListPlus } from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { useToast } from '@/components/ui/NeoToast';
import type { YtmMusicItem, YtmShelf } from '@/services/ytmusic/innertubeService';
import type { Track } from '@/types';
import { cleanTitle, isGenericArtistName, isSpamOrPromoTitle } from '@/lib/searchEngine/normalizer';

function extractArtistFromSubtitle(sub: string): string {
  const token = (sub || '')
    .split('•')
    .map((s) => s.trim())
    .find(
      (s) =>
        s.length > 0 &&
        !/^(song|video|album|ep|single|playlist)$/i.test(s) &&
        !/^\d{1,2}:\d{2}/.test(s) &&
        !/\b(views?|plays?|subscribers?)\b/i.test(s) &&
        !isGenericArtistName(s)
    );
  return token || 'Artist';
}

function ytmItemToTrack(item: YtmMusicItem): Track {
  const artistNames =
    item.artists.length > 0
      ? item.artists.map((a) => a.name).filter((n) => !isGenericArtistName(n))
      : [];
  const resolvedArtists = artistNames.length > 0 ? artistNames : [extractArtistFromSubtitle(item.subtitle)];
  const highArt = item.thumbnail?.replace(/=w\d+-h\d+/, '=w600-h600') || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
  return {
    id: `yt_${item.id}`,
    canonicalId: `youtube:video:${item.id}`,
    source: 'youtube',
    sourceId: item.id,
    sourceType: 'youtube',
    title: cleanTitle(item.title),
    artists: resolvedArtists,
    artist: resolvedArtists.join(', '),
    album: item.album?.name || 'Single',
    artworkUrl: highArt,
    coverUrl: highArt,
    duration: item.durationSec || 210,
    durationMs: (item.durationSec || 210) * 1000,
    explicit: item.explicit,
    playable: true,
  };
}

export function ShelfSkeleton({ layout = 'square' }: { layout?: 'square' | 'tracks' | 'circle' }) {
  return (
    <div className="space-y-3">
      <div className="h-5 w-48 rounded-lg animate-shimmer bg-white/8" />
      {layout === 'tracks' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-14 rounded-xl bg-white/5 animate-shimmer" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-2">
              <div className={`aspect-square bg-white/8 animate-shimmer ${layout === 'circle' ? 'rounded-full' : 'rounded-[8px]'}`} />
              <div className="h-3.5 w-3/4 rounded bg-white/8 animate-shimmer" />
              <div className="h-3 w-1/2 rounded bg-white/5 animate-shimmer" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ShelfGrid({ shelf }: { shelf: YtmShelf }) {
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const { playTrack, addToQueue } = usePlaybackStore();
  const { showToast } = useToast();

  const cleanItems = (shelf?.items || []).filter((item) => {
    if (item.kind !== 'song' && item.kind !== 'video') return true;
    const art = item.artists.map((a) => a.name).join(', ') || item.subtitle;
    return !isSpamOrPromoTitle(item.title, art);
  });

  if (!shelf || cleanItems.length === 0) return null;

  const scrollByViewport = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  const handleOpenItem = (item: YtmMusicItem) => {
    if (item.kind === 'song' || item.kind === 'video') {
      const siblingSongs = cleanItems.filter((i) => i.kind === 'song' || i.kind === 'video').map(ytmItemToTrack);
      const track = ytmItemToTrack(item);
      playTrack(track, siblingSongs.length > 0 ? siblingSongs : [track]);
      return;
    }
    if (item.kind === 'album') {
      router.push(`/album/${encodeURIComponent(item.id)}`);
      return;
    }
    if (item.kind === 'artist') {
      router.push(`/artist/${encodeURIComponent(item.id)}`);
      return;
    }
    if (item.kind === 'playlist') {
      router.push(`/playlist/${encodeURIComponent(item.id)}`);
      return;
    }
    router.push(`/search?q=${encodeURIComponent(item.title)}`);
  };

  // Track-row shelf layout (Apple Music TrackLockupsShelf style)
  if (shelf.layout === 'tracks') {
    const songs = cleanItems.slice(0, 12).map(ytmItemToTrack);
    return (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <div>
            {shelf.strapline && (
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--systemSecondary)]">
                {shelf.strapline}
              </div>
            )}
            <h2 className="text-[17px] font-bold text-[var(--systemPrimary)] tracking-tight">{shelf.title}</h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-1">
          {songs.map((track, idx) => (
            <div
              key={`${track.id}-${idx}`}
              onClick={() => playTrack(track, songs)}
              className="group flex items-center gap-3 p-1.5 rounded-[8px] hover:bg-[var(--tracklistHoverColor)] transition-colors cursor-pointer"
            >
              <div className="relative w-11 h-11 rounded-[6px] overflow-hidden bg-white/8 shrink-0">
                <img
                  src={track.artworkUrl || ''}
                  alt={track.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Play className="h-4 w-4 text-white fill-white" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-[var(--systemPrimary)] truncate">{track.title}</div>
                <div className="text-[12px] text-[var(--systemSecondary)] truncate">{track.artist as string}</div>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  addToQueue(track);
                  showToast(`Added "${track.title}" to queue`);
                }}
                className="p-1.5 rounded-full opacity-0 group-hover:opacity-100 hover:bg-white/10 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
                title="Add to queue"
              >
                <ListPlus className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Horizontal scroll-snap carousel shelf with glass arrows
  return (
    <section className="group/shelf relative space-y-3">
      <div className="flex items-baseline justify-between">
        <div>
          {shelf.strapline && (
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--systemSecondary)]">
              {shelf.strapline}
            </div>
          )}
          <h2 className="text-[17px] font-bold text-[var(--systemPrimary)] tracking-tight">{shelf.title}</h2>
        </div>
      </div>

      <div className="relative">
        <button
          onClick={() => scrollByViewport(-1)}
          className="hidden lg:flex absolute -left-3 top-[38%] -translate-y-1/2 z-20 w-7 h-12 rounded-full items-center justify-center bg-[var(--systemStandardThinMaterialSover)] backdrop-blur-xl text-[var(--systemPrimary)] opacity-0 group-hover/shelf:opacity-100 transition-opacity shadow-lg border border-white/10 cursor-pointer"
          aria-label="Scroll left"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={scrollerRef}
          className="flex gap-4 overflow-x-auto scrollbar-none scroll-smooth snap-x snap-mandatory pb-1"
        >
          {cleanItems.map((item) => {
            const isCircle = shelf.layout === 'circle' || item.kind === 'artist';
            const isVideo = shelf.layout === 'video' || item.wide;
            const thumb = item.thumbnail?.replace(/=w\d+-h\d+/, '=w544-h544') || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;

            return (
              <div
                key={`${item.kind}-${item.id}`}
                onClick={() => handleOpenItem(item)}
                className={`snap-start shrink-0 group/card cursor-pointer space-y-2 ${
                  isVideo ? 'w-[240px] sm:w-[270px]' : isCircle ? 'w-[132px] sm:w-[148px]' : 'w-[158px] sm:w-[186px]'
                }`}
              >
                <div
                  className={`relative overflow-hidden bg-white/8 ring-1 ring-white/10 ${
                    isCircle
                      ? 'aspect-square rounded-full'
                      : isVideo
                        ? 'aspect-video rounded-[8px]'
                        : 'aspect-square rounded-[8px]'
                  }`}
                >
                  <img
                    src={thumb}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover/card:scale-[1.03] transition-transform duration-300"
                  />

                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/card:opacity-100 transition-opacity flex items-end justify-between p-2.5">
                    <span className="h-8 w-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center shadow-lg border border-white/15">
                      <Play className="h-4 w-4 fill-white ml-0.5" />
                    </span>
                    {(item.kind === 'song' || item.kind === 'video') && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const tr = ytmItemToTrack(item);
                          addToQueue(tr);
                          showToast(`Added "${tr.title}" to queue`);
                        }}
                        className="h-8 w-8 rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center shadow-lg border border-white/15 hover:bg-black/75 cursor-pointer"
                        title="Add to queue"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className={isCircle ? 'text-center' : ''}>
                  <div className="text-[13px] font-medium text-[var(--systemPrimary)] truncate leading-tight">
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="text-[12px] text-[var(--systemSecondary)] truncate leading-tight mt-0.5">
                      {item.subtitle}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={() => scrollByViewport(1)}
          className="hidden lg:flex absolute -right-3 top-[38%] -translate-y-1/2 z-20 w-7 h-12 rounded-full items-center justify-center bg-[var(--systemStandardThinMaterialSover)] backdrop-blur-xl text-[var(--systemPrimary)] opacity-0 group-hover/shelf:opacity-100 transition-opacity shadow-lg border border-white/10 cursor-pointer"
          aria-label="Scroll right"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
