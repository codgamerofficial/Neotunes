'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePlaybackStore } from '@/store/playback-store';
import { Sparkles, Clock, Radio, BarChart3 } from 'lucide-react';
import { createClientBrowser } from '@/lib/supabase-browser';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { useToast } from '@/components/ui/NeoToast';
import { Track } from '@/types';
import { MusicSearchService } from '@/services/MusicSearchService';
import { normalizeTrack } from '@/services/normalizeTrack';
import { likedSongsService } from '@/services/likedSongsService';
import ShelfGrid, { ShelfSkeleton } from '@/components/studio/ShelfGrid';
import { NeoHeroCard } from '@/components/studio/NeoHeroCard';
import { NeoSectionHeader } from '@/components/studio/NeoSectionHeader';
import { NeoTrackShelf } from '@/components/studio/NeoTrackShelf';
import type { YtmShelf } from '@/services/ytmusic/innertubeService';

const QUICK_FILTERS = ['For You', 'Recently Played', 'Made For You', 'Trending', 'New Releases'];

export default function HomePage() {
  const router = useRouter();
  const { history } = usePlaybackStore();
  const { showToast } = useToast();

  const [greeting, setGreeting] = useState('Good evening');
  const [userName, setUserName] = useState('Music Listener');
  const [activeFilter, setActiveFilter] = useState('For You');
  const [isSavedHero, setIsSavedHero] = useState(false);

  const [featuredTrack, setFeaturedTrack] = useState<Track | null>(null);
  const [madeForYouTracks, setMadeForYouTracks] = useState<Track[]>([]);
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [newReleases, setNewReleases] = useState<Track[]>([]);
  const [ytmShelves, setYtmShelves] = useState<YtmShelf[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [ytmLoading, setYtmLoading] = useState(true);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) setGreeting('Good morning');
    else if (hour >= 12 && hour < 17) setGreeting('Good afternoon');
    else if (hour >= 17 && hour < 22) setGreeting('Good evening');
    else setGreeting('Good night');

    const supabase = createClientBrowser();
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) {
        const name = data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'Music Listener';
        setUserName(name.split(' ')[0]);
      }
    });

    let isMounted = true;

    // Fetch live YouTube Music Home Shelves (NeoTunes InnerTube)
    fetch('/api/ytmusic?action=home')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (isMounted && Array.isArray(data?.shelves)) {
          setYtmShelves(data.shelves);
        }
      })
      .catch(() => { })
      .finally(() => {
        if (isMounted) setYtmLoading(false);
      });

    async function loadHomeData() {
      setIsLoading(true);
      try {
        const [featRes, madeForYouRes, trendRes, releaseRes] = await Promise.allSettled([
          MusicSearchService.searchAll('Where This Flower Blooms Tyler The Creator', { limit: 1 }),
          MusicSearchService.searchAll('Arijit Singh Pritam Hits', { limit: 6 }),
          MusicSearchService.searchAll('Trending Hits 2026', { limit: 6 }),
          MusicSearchService.searchAll('New Releases Albums 2026', { limit: 6 }),
        ]);

        if (isMounted) {
          if (featRes.status === 'fulfilled' && featRes.value.songs?.length) {
            const hero = normalizeTrack(featRes.value.songs[0]);
            setFeaturedTrack(hero);
            setIsSavedHero(likedSongsService.isLiked(hero.id));
          } else {
            const fallbackHero = normalizeTrack({
              id: 'feat_1',
              title: 'Where This Flower Blooms',
              artists: ['Tyler, The Creator', 'Frank Ocean'],
              album: 'Flower Boy',
              duration: 196,
            });
            setFeaturedTrack(fallbackHero);
            setIsSavedHero(likedSongsService.isLiked(fallbackHero.id));
          }

          if (madeForYouRes.status === 'fulfilled' && madeForYouRes.value?.songs) {
            const norm = madeForYouRes.value.songs.map(normalizeTrack);
            setMadeForYouTracks(Array.from(new Map(norm.map((t) => [t.id, t])).values()));
          }
          if (trendRes.status === 'fulfilled' && trendRes.value?.songs) {
            const norm = trendRes.value.songs.map(normalizeTrack);
            setTrendingTracks(Array.from(new Map(norm.map((t) => [t.id, t])).values()));
          }
          if (releaseRes.status === 'fulfilled' && releaseRes.value?.songs) {
            const norm = releaseRes.value.songs.map(normalizeTrack);
            setNewReleases(Array.from(new Map(norm.map((t) => [t.id, t])).values()));
          }
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadHomeData();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleHeroSave = async () => {
    if (!featuredTrack) return;
    const saved = await likedSongsService.toggleLike(featuredTrack);
    setIsSavedHero(saved);
    showToast(saved ? `Saved "${featuredTrack.title}" to Liked Songs` : 'Removed from Liked Songs');
  };

  // Always show all sections; filter pills remain for visual state only
  const showAll = true;

  return (
    <div className="p-5 sm:p-8 lg:px-10 max-w-7xl mx-auto space-y-8 font-sans select-none fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--labelDivider)] pb-5">
        <div className="fade-in" style={{ animationDelay: '50ms' }}>
          <h1 className="text-[30px] sm:text-[34px] font-black tracking-tight leading-[1.1] text-[var(--systemPrimary)]">
            {greeting}, {userName}
          </h1>
          <p className="text-[13px] text-[var(--systemSecondary)] mt-2">
            Lossless Streaming • Zero Ads • Background Playback • Studio DSP
          </p>
        </div>

        <div className="flex items-center gap-2 fade-in" style={{ animationDelay: '100ms' }}>
          <button
            onClick={() => router.push('/replay')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-xs font-semibold cursor-pointer transition-colors hover-lift"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Replay
          </button>
          <button
            onClick={() => router.push('/jam')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-bold cursor-pointer hover:scale-105 transition-transform shadow-md"
          >
            <Radio className="h-3.5 w-3.5" /> Listen Together
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1 fade-in" style={{ animationDelay: '150ms' }}>
        {QUICK_FILTERS.map((f) => {
          const active = activeFilter === f;
          return (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer hover-lift ${active
                ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] shadow-md'
                : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] border border-[var(--border-subtle)]'
                }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      {/* Featured Hero Card */}
      {showAll && (
        <NeoHeroCard
          track={featuredTrack || ({
            id: 'feat_1',
            title: 'Where This Flower Blooms',
            artists: ['Tyler, The Creator', 'Frank Ocean'],
            album: 'Flower Boy',
            duration: 196,
          } as Track)}
          isSaved={isSavedHero}
          onSaveToggle={handleHeroSave}
          className="fade-in hover-lift"
        />
      )}

      {/* Recently Played Shelf */}
      {(showAll || activeFilter === 'Recently Played') && history.length > 0 && (
        <section className="fade-in" style={{ animationDelay: '200ms' }}>
          <NeoSectionHeader
            title="Recently Played"
            seeAllHref="/history"
            seeAllLabel="See All"
          />
          <NeoTrackShelf
            tracks={history.slice(0, 8)}
            showArtwork
            showDuration={false}
            showLike={false}
          />
        </section>
      )}

      {/* NeoTunes Live YouTube Music InnerTube Shelves */}
      {showAll && (
        <div className="space-y-8 fade-in" style={{ animationDelay: '250ms' }}>
          {ytmLoading ? (
            <>
              <ShelfSkeleton layout="tracks" />
              <ShelfSkeleton layout="square" />
            </>
          ) : (
            ytmShelves.map((shelf, idx) => <ShelfGrid key={`${shelf.title}-${idx}`} shelf={shelf} />)
          )}
        </div>
      )}

      {/* Made For You */}
      {(showAll || activeFilter === 'Made For You') && (
        <section className="fade-in space-y-3" style={{ animationDelay: '300ms' }}>
          <NeoSectionHeader
            title="Made For You"
            subtitle="Personalized for your taste"
          />
          {isLoading && madeForYouTracks.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-14 rounded-xl bg-[var(--systemQuinary)] animate-shimmer" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {madeForYouTracks.map((t, i) => (
                <NeoTrackRow
                  key={t.id}
                  track={t}
                  index={i}
                  playlistContext={madeForYouTracks}
                  showCover
                  showDuration
                  showLike
                  showMore
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Trending */}
      {(showAll || activeFilter === 'Trending') && trendingTracks.length > 0 && (
        <section className="fade-in space-y-3" style={{ animationDelay: '350ms' }}>
          <NeoSectionHeader
            title="Trending Now"
            seeAllHref="/search?q=Trending+Hits"
            seeAllLabel="See All"
          />
          <NeoTrackShelf
            tracks={trendingTracks.slice(0, 8)}
            showArtwork
            showDuration={false}
            showLike={false}
          />
        </section>
      )}

      {/* New Releases */}
      {(showAll || activeFilter === 'New Releases') && newReleases.length > 0 && (
        <section className="fade-in space-y-3" style={{ animationDelay: '400ms' }}>
          <NeoSectionHeader
            title="New Releases"
            seeAllHref="/search?q=New+Releases"
            seeAllLabel="See All"
          />
          <NeoTrackShelf
            tracks={newReleases.slice(0, 8)}
            showArtwork
            showDuration={false}
            showLike={false}
          />
        </section>
      )}

      {/* Moods & Regional */}
      {showAll && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-2 fade-in" style={{ animationDelay: '450ms' }}>
          <section className="space-y-3">
            <NeoSectionHeader title="Mood & Activity" />
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'focus', title: 'Deep Focus', desc: 'Flow state ambient & lofi', icon: Sparkles, color: '#fa586a', query: 'Ambient Focus Concentration' },
                { id: 'chill', title: 'Late Night', desc: 'Warm acoustic & smooth lofi', icon: Clock, color: '#00E5FF', query: 'Lo-Fi Chill Beats' },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => router.push(`/search?q=${encodeURIComponent(m.query)}`)}
                    className="p-4 rounded-2xl apple-glass-card text-left flex items-center gap-3 cursor-pointer hover-lift artwork-press"
                  >
                    <div className="p-2.5 rounded-xl bg-white/8" style={{ color: m.color }}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate text-[var(--systemPrimary)]">{m.title}</div>
                      <div className="text-[11px] text-[var(--systemSecondary)] truncate">{m.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <NeoSectionHeader title="Regional Sounds" />
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'bengali', title: 'Bengali Hits', desc: 'Modern & Classic Melodies', query: 'Bengali Top Hits' },
                { id: 'punjabi', title: 'Punjabi Hype', desc: 'Bhangra, Urban & Pop', query: 'Punjabi Top Hits' },
                { id: 'hindi', title: 'Bollywood Top 50', desc: 'Hindi Cinema & Indie', query: 'Hindi Top Hits' },
                { id: 'english', title: 'Global Pop', desc: 'International Pop & R&B', query: 'Global Pop Top Hits' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => router.push(`/search?q=${encodeURIComponent(r.query)}`)}
                  className="p-4 rounded-2xl apple-glass-card text-left cursor-pointer hover-lift artwork-press"
                >
                  <div className="text-sm font-bold truncate text-[var(--systemPrimary)]">{r.title}</div>
                  <div className="text-[11px] text-[var(--systemSecondary)] truncate mt-0.5">{r.desc}</div>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
