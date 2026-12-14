'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { usePlaybackStore } from '@/store/playback-store';
import { spotifyProvider } from '@/services/providers';
import { MusicSearchService } from '@/services/MusicSearchService';
import { Artist, Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { useArtworkTint } from '@/utils/artworkColor';
import { Artwork } from '@/components/ui/Artwork';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { NeoSkeleton } from '@/components/ui/NeoSkeleton';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import { useToast } from '@/components/ui/NeoToast';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { Play, ArrowLeft, User, Shuffle, Check, Heart } from 'lucide-react';
import ShelfGrid from '@/components/studio/ShelfGrid';
import type { YtmShelf } from '@/services/ytmusic/innertubeService';

export default function SingleArtistPage() {
  const router = useRouter();
  const rawParams = useParams();
  const rawId = decodeURIComponent((rawParams?.id as string) || 'arijit-singh');

  const { playTrack, currentTrack, isPlaying } = usePlaybackStore();
  const { showToast } = useToast();
  const [isFollowing, setIsFollowing] = useState(false);
  const [artist, setArtist] = useState<Artist | null>(null);
  const [topTracks, setTopTracks] = useState<Track[]>([]);
  const [shelves, setShelves] = useState<YtmShelf[]>([]);
  const [audience, setAudience] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const heroArt = resolveArtwork(artist);
  const { tintColor } = useArtworkTint(heroArt);

  useEffect(() => {
    let isMounted = true;
    async function loadArtistData() {
      setIsLoading(true);
      try {
        let fetchedArtist: Artist | null = null;
        let fetchedTracks: Track[] = [];
        let fetchedShelves: YtmShelf[] = [];
        let fetchedAudience: string | null = null;

        // 1. Try YouTube Music InnerTube Artist (UC...)
        if (rawId.startsWith('UC') || rawId.startsWith('MPLAUC')) {
          const cleanId = rawId.startsWith('MPLAUC') ? rawId.slice(4) : rawId;
          try {
            const res = await fetch(`/api/ytmusic?action=artist&id=${encodeURIComponent(cleanId)}`);
            if (res.ok) {
              const data = await res.json();
              const ytm = data.artist;
              if (ytm) {
                fetchedArtist = {
                  id: ytm.id,
                  canonicalId: `youtube:artist:${ytm.id}`,
                  source: 'youtube',
                  sourceId: ytm.id,
                  name: ytm.name,
                  imageUrl: ytm.heroImage || '',
                  avatarUrl: ytm.heroImage || '',
                };
                fetchedAudience = ytm.audience || null;
                fetchedShelves = ytm.shelves || [];
                fetchedTracks = (ytm.topSongs || []).map((t: any) => ({
                  id: `yt_${t.videoId}`,
                  canonicalId: `youtube:video:${t.videoId}`,
                  source: 'youtube',
                  sourceId: t.videoId,
                  sourceType: 'youtube',
                  title: t.title,
                  artists: (t.artists || []).map((a: any) => a.name),
                  artist: (t.artists || []).map((a: any) => a.name).join(', ') || ytm.name,
                  album: t.album?.name || 'Single',
                  artworkUrl: t.thumbnail || ytm.heroImage || '',
                  coverUrl: t.thumbnail || ytm.heroImage || '',
                  duration: t.durationSec || 200,
                  durationMs: (t.durationSec || 200) * 1000,
                  explicit: Boolean(t.explicit),
                  playable: true,
                }));
              }
            }
          } catch { }
        }

        // 1b. Resolve JioSaavn / iTunes / Deezer Artist IDs directly
        if (!fetchedArtist && (rawId.startsWith('jio_') || rawId.startsWith('itunes_') || rawId.startsWith('dz_'))) {
          try {
            const res = await fetch(`/api/ytmusic?action=catalog_artist&id=${encodeURIComponent(rawId)}`);
            if (res.ok) {
              const data = await res.json();
              if (data.artist) {
                fetchedArtist = {
                  id: rawId,
                  canonicalId: rawId,
                  source: rawId.startsWith('jio_') ? 'jiosaavn' : rawId.startsWith('dz_') ? 'deezer' : 'itunes',
                  sourceId: rawId,
                  name: data.artist.name,
                  imageUrl: data.artist.imageUrl || '',
                  avatarUrl: data.artist.avatarUrl || '',
                  genres: data.artist.genres || [],
                  followers: data.artist.followers || 0,
                };
                fetchedTracks = data.tracks || [];
                if (Array.isArray(data.albums) && data.albums.length > 0) {
                  fetchedShelves = [
                    {
                      title: 'Albums & Singles',
                      strapline: null,
                      layout: 'square',
                      seeAll: null,
                      items: data.albums.map((al: any) => ({
                        kind: 'album',
                        id: al.id,
                        title: al.title,
                        subtitle: al.subtitle || data.artist.name,
                        artists: [{ name: data.artist.name, id: rawId }],
                        album: null,
                        thumbnail: al.thumbnail || null,
                        wide: false,
                        durationSec: null,
                        explicit: false,
                      })),
                    },
                  ];
                }
              }
            }
          } catch {}
        }

        // 2. Fallback to Spotify / Search
        if (!fetchedArtist && (rawId.startsWith('spotify:') || (!rawId.startsWith('jio_') && !rawId.startsWith('itunes_') && !rawId.startsWith('dz_') && rawId.length >= 16))) {
          fetchedArtist = await spotifyProvider.getArtist(rawId);
          if (fetchedArtist) {
            fetchedTracks = await spotifyProvider.getArtistTopTracks(fetchedArtist.sourceId || rawId);
          }
        }

        if (!fetchedArtist) {
          const queryTerm = rawId.replace(/[-_]/g, ' ');
          const searchRes = await MusicSearchService.searchAll(queryTerm);
          if (searchRes.artists.length > 0) {
            fetchedArtist = searchRes.artists[0]!;
            fetchedTracks = searchRes.songs.filter((s) =>
              s.artists.some((a) => {
                const nameStr = typeof a === 'string' ? a : (a as any)?.name || '';
                return nameStr.toLowerCase().includes(fetchedArtist!.name.toLowerCase());
              })
            );
            if (fetchedTracks.length === 0) fetchedTracks = searchRes.songs;
          } else if (searchRes.songs.length > 0) {
            const firstSong = searchRes.songs[0]!;
            const firstArt = firstSong.artists[0];
            const artistName = typeof firstArt === 'string' ? firstArt : (firstArt as any)?.name || 'Artist';
            fetchedArtist = {
              id: firstSong.id,
              canonicalId: firstSong.id,
              source: 'youtube',
              sourceId: firstSong.id,
              name: artistName,
              imageUrl: firstSong.artworkUrl || firstSong.coverUrl,
              avatarUrl: firstSong.artworkUrl || firstSong.coverUrl,
              genres: ['Music'],
            };
            fetchedTracks = searchRes.songs;
          }
        }

        if (isMounted) {
          setArtist(fetchedArtist);
          setTopTracks(fetchedTracks);
          setShelves(fetchedShelves);
          setAudience(fetchedAudience);
        }
      } catch (err) {
        console.warn('Artist load error:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadArtistData();
    return () => {
      isMounted = false;
    };
  }, [rawId]);

  if (isLoading) {
    return (
      <div className="p-6 md:p-10 space-y-8 max-w-6xl mx-auto">
        <NeoSkeleton className="h-64 w-full rounded-3xl" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => <NeoSkeleton key={i} className="h-14 w-full rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!artist) {
    return (
      <NeoEmptyState
        icon={User}
        title="Artist Not Found"
        description="We couldn't find this artist."
        actionText="Search Artists"
        onAction={() => router.push('/search')}
      />
    );
  }

  return (
    <FeatureErrorBoundary featureName="Artist Page">
      <div
        className="min-h-screen transition-colors duration-500"
        style={{
          background: tintColor ? `linear-gradient(180deg, ${tintColor} 0%, var(--pageBG) 480px)` : undefined,
        }}
      >
        <div className="p-5 sm:p-8 lg:px-10 max-w-6xl mx-auto space-y-8 select-none">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>

          {/* Apple Music Artist Hero */}
          <div className="relative rounded-3xl overflow-hidden border border-[var(--border-subtle)] min-h-[280px] flex items-end p-6 sm:p-9 shadow-2xl">
            {heroArt && (
              <img
                src={heroArt}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between w-full gap-4">
              <div className="flex items-center gap-5">
                <Artwork
                  source={heroArt}
                  aspectRatio="circle"
                  size="large"
                  className="w-24 h-24 sm:w-32 sm:h-32 rounded-full object-cover ring-2 ring-white/25 shadow-2xl shrink-0"
                  alt={artist.name}
                />
                <div>
                  <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">{artist.name}</h1>
                  {audience && <p className="text-xs font-medium text-white/75 mt-1">{audience}</p>}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => topTracks[0] && playTrack(topTracks[0], topTracks)}
                  className="h-12 w-12 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center shadow-xl hover:scale-105 transition-transform cursor-pointer"
                  aria-label="Play Artist"
                >
                  <Play className="h-5 w-5 fill-current ml-0.5" />
                </button>
                <button
                  onClick={() => {
                    if (!topTracks.length) return;
                    const shuffled = [...topTracks].sort(() => Math.random() - 0.5);
                    playTrack(shuffled[0]!, shuffled);
                  }}
                  className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-[var(--systemPrimary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="h-4 w-4" /> Shuffle
                </button>
                <button
                  onClick={() => {
                    setIsFollowing((v) => !v);
                    showToast(!isFollowing ? `Following ${artist.name}` : `Unfollowed ${artist.name}`);
                  }}
                  className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-[var(--systemPrimary)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {isFollowing ? <Check className="h-4 w-4 text-[var(--keyColor)]" /> : <Heart className="h-4 w-4" />}
                  {isFollowing ? 'Following' : 'Favorite'}
                </button>
              </div>
            </div>
          </div>

          {/* Top Songs */}
          {topTracks.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[17px] font-bold">Top Songs</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {topTracks.slice(0, 12).map((t, idx) => (
                  <NeoTrackRow
                    key={`${t.id}-${idx}`}
                    track={t}
                    index={idx}
                    showIndex={true}
                    playlistContext={topTracks}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Artist Albums / Singles / Similar Artists Shelves */}
          {shelves.map((shelf, idx) => (
            <ShelfGrid key={`${shelf.title}-${idx}`} shelf={shelf} />
          ))}
        </div>
      </div>
    </FeatureErrorBoundary>
  );
}
