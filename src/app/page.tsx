'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Play,
  MoreVertical,
  Sparkles,
  Clock,
  Radio,
  BarChart3,
  ChevronRight,
  Disc3,
  Mic2,
  DownloadCloud,
} from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { createClientBrowser } from '@/lib/supabase-browser';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { useToast } from '@/components/ui/NeoToast';
import { Artwork } from '@/components/ui/Artwork';
import { resolveArtwork } from '@/utils/artwork';
import { getArtistName, Track } from '@/types';
import { MusicSearchService } from '@/services/MusicSearchService';
import { normalizeTrack } from '@/services/normalizeTrack';
import { likedSongsService } from '@/services/likedSongsService';
import { isGenericArtistName, isSpamOrPromoTitle } from '@/lib/searchEngine/normalizer';
import { RadioEngine } from '@/services/discovery/RadioEngine';
import ShelfGrid, { ShelfSkeleton } from '@/components/studio/ShelfGrid';
import { NeoSectionHeader } from '@/components/studio/NeoSectionHeader';
import { NeoTrackShelf } from '@/components/studio/NeoTrackShelf';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import type { YtmShelf } from '@/services/ytmusic/innertubeService';

const QUICK_FILTERS = ['For You', 'Recently Played', 'Made For You', 'Trending', 'New Releases'];

export default function HomePage() {
  const router = useRouter();
  const { history, currentTrack, isPlaying, playTrack, addToQueue } = usePlaybackStore();
  const { showToast } = useToast();

  const [greeting, setGreeting] = useState('Good evening');
  const [userName, setUserName] = useState('Music Listener');
  const [activeFilter, setActiveFilter] = useState('For You');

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

    fetch('/api/ytmusic?action=home')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (isMounted && Array.isArray(data?.shelves)) {
          setYtmShelves(data.shelves);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setYtmLoading(false);
      });

    async function loadHomeData() {
      setIsLoading(true);
      try {
        const [featRes, madeForYouRes, trendRes, releaseRes] = await Promise.allSettled([
          MusicSearchService.searchAll('Arijit Singh Karan Aujla Trending', { limit: 3 }),
          MusicSearchService.searchAll('Arijit Singh Pritam Hits', { limit: 8 }),
          MusicSearchService.searchAll('Trending Hits 2027', { limit: 8 }),
          MusicSearchService.searchAll('New Releases Albums 2027', { limit: 8 }),
        ]);

        if (isMounted) {
          const cleanSongs = (songs: Track[]) =>
            Array.from(
              new Map(
                songs
                  .map(normalizeTrack)
                  .filter((t) => {
                    const art = getArtistName(t.artists || t.artist);
                    return !isSpamOrPromoTitle(t.title, art) && !isGenericArtistName(art);
                  })
                  .map((t) => [t.id, t])
              ).values()
            );

          if (featRes.status === 'fulfilled' && featRes.value.songs?.length) {
            const cleanFeat = cleanSongs(featRes.value.songs);
            if (cleanFeat[0]) setFeaturedTrack(cleanFeat[0]);
          }
          if (madeForYouRes.status === 'fulfilled' && madeForYouRes.value?.songs) {
            setMadeForYouTracks(cleanSongs(madeForYouRes.value.songs));
          }
          if (trendRes.status === 'fulfilled' && trendRes.value?.songs) {
            setTrendingTracks(cleanSongs(trendRes.value.songs));
          }
          if (releaseRes.status === 'fulfilled' && releaseRes.value?.songs) {
            setNewReleases(cleanSongs(releaseRes.value.songs));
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

  const recentsList = (history.length > 0 ? history : madeForYouTracks.length > 0 ? madeForYouTracks : trendingTracks).slice(0, 12);
  const topPickLead = featuredTrack || trendingTracks[0] || madeForYouTracks[0] || null;
  const extraPicks = (() => {
    const pool = [...trendingTracks, ...madeForYouTracks, ...newReleases];
    const seenIds = new Set<string>();
    const seenArt = new Set<string>();
    if (topPickLead) {
      seenIds.add(topPickLead.id);
      const leadArt = resolveArtwork(topPickLead);
      if (leadArt) seenArt.add(leadArt);
    }
    const picked: Track[] = [];
    for (const t of pool) {
      if (picked.length >= 4) break;
      if (seenIds.has(t.id)) continue;
      const art = resolveArtwork(t);
      if (art && seenArt.has(art)) continue;
      seenIds.add(t.id);
      if (art) seenArt.add(art);
      picked.push(t);
    }
    if (picked.length < 4) {
      for (const t of pool) {
        if (picked.length >= 4) break;
        if (seenIds.has(t.id)) continue;
        seenIds.add(t.id);
        picked.push(t);
      }
    }
    return picked;
  })();

  const handleStartDiscovery = async () => {
    if (madeForYouTracks.length > 0) {
      playTrack(madeForYouTracks[0], madeForYouTracks);
      showToast('Started NeoTunes Discovery Station');
      return;
    }
    try {
      await RadioEngine.startRadio({ type: 'GENRE', id: 'disc_1', name: 'NeoTunes Discovery Station' });
      showToast('Started NeoTunes Discovery Station');
    } catch {
      router.push('/radio');
    }
  };

  return (
    <div className="px-4 py-3 sm:p-6 lg:px-8 max-w-[1380px] mx-auto space-y-8 sm:space-y-10 font-sans select-none">
      {/* ── OBSIDIAN PRISM '27 EDITORIAL BENTO HERO ── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Dynamic Spotlight Stage (always dark base so white copy stays legible while loading or without art) */}
        <div
          className="lg:col-span-8 relative overflow-hidden rounded-[28px] border border-white/10 min-h-[235px] sm:min-h-[255px] flex flex-col justify-between p-5 sm:p-7 shadow-2xl"
          style={{
            background:
              'linear-gradient(125deg, #0b0e18 0%, #14192b 58%, color-mix(in srgb, var(--keyColor) 26%, #090b12) 100%)',
          }}
        >
          {topPickLead && resolveArtwork(topPickLead) && (
            <>
              <img
                src={resolveArtwork(topPickLead)!}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-[0.28]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(120deg, rgba(6,7,12,0.88) 0%, rgba(6,7,12,0.68) 55%, rgba(6,7,12,0.45) 100%)',
                }}
              />
            </>
          )}

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-extrabold uppercase tracking-[0.16em]"
              style={{
                backgroundColor: 'rgba(var(--keyColor-rgb), 0.14)',
                borderColor: 'rgba(var(--keyColor-rgb), 0.30)',
                color: 'var(--keyColor)',
              }}
            >
              <Sparkles className="h-3 w-3" />
              <span>NeoTunes &apos;27 • Lossless • Zero Ads</span>
            </div>
            <span className="hidden sm:inline text-[11px] font-semibold text-white/60">
              {greeting}, {userName}
            </span>
          </div>

          <div className="relative z-10 mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              {topPickLead ? (
                <button
                  type="button"
                  onClick={() => playTrack(topPickLead, trendingTracks.length > 0 ? trendingTracks : [topPickLead])}
                  className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 ring-1 ring-white/20 shadow-2xl group cursor-pointer"
                >
                  <Artwork
                    track={topPickLead}
                    source={resolveArtwork(topPickLead) || undefined}
                    size="medium"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    alt={topPickLead.title}
                  />
                  <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Play className="h-6 w-6 text-white fill-current ml-0.5" />
                  </span>
                </button>
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white/10 animate-shimmer shrink-0" />
              )}

              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">
                  {topPickLead ? 'Spotlight Selection' : `${greeting}, ${userName}`}
                </p>
                <h1 className="text-xl sm:text-2xl lg:text-[28px] font-black tracking-tight leading-snug text-white line-clamp-2">
                  {topPickLead ? topPickLead.title : 'Pure Fidelity, Built For 2027'}
                </h1>
                <p className="text-xs sm:text-sm text-white/75 line-clamp-2">
                  {topPickLead
                    ? `${getArtistName(topPickLead.artists || topPickLead.artist)} • Studio 320k / FLAC Ready`
                    : '24-Bit FLAC, 320k AAC & Word-Synced Kinetic Lyrics'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (topPickLead) playTrack(topPickLead, trendingTracks.length > 0 ? trendingTracks : [topPickLead]);
                  else handleStartDiscovery();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-extrabold shadow-lg hover:brightness-110 cursor-pointer ios-press"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Play Now
              </button>
              <button
                type="button"
                onClick={handleStartDiscovery}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-white text-xs font-semibold backdrop-blur-md cursor-pointer ios-press"
              >
                <Disc3 className="h-3.5 w-3.5" /> Station
              </button>
            </div>
          </div>
        </div>

        {/* Right: 2×2 Studio Quick Launch Bento */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-3">
          {[
            {
              title: "Discovery '27",
              subtitle: 'Smart station',
              icon: Disc3,
              accent: '#F5C451',
              onClick: handleStartDiscovery,
            },
            {
              title: 'Kinetic Lyrics',
              subtitle: 'Live sing stage',
              icon: Mic2,
              accent: '#fa586a',
              onClick: () => router.push('/lyrics'),
            },
            {
              title: 'Import Mix',
              subtitle: 'Spotify & CSV',
              icon: DownloadCloud,
              accent: '#38bdf8',
              onClick: () => router.push('/spotify'),
            },
            {
              title: 'Jam Room',
              subtitle: 'Listen live',
              icon: Radio,
              accent: '#34d399',
              onClick: () => router.push('/jam'),
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.title}
                type="button"
                onClick={tile.onClick}
                className="neo-bento-tile rounded-[22px] p-4 text-left flex flex-col justify-between min-h-[116px] cursor-pointer group"
              >
                <span
                  className="h-9 w-9 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
                  style={{ backgroundColor: `${tile.accent}22`, color: tile.accent }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="space-y-0.5 pt-2">
                  <div className="text-[13px] font-bold text-[var(--systemPrimary)] truncate">
                    {tile.title}
                  </div>
                  <div className="text-[11px] text-[var(--systemSecondary)] truncate">
                    {tile.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Filter Pills (Mobile + Desktop) */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none -mx-4 px-4 pr-6 sm:mx-0 sm:px-0 pb-1">
        {QUICK_FILTERS.map((f) => {
          const active = activeFilter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFilter(f)}
              className={`relative px-4 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ios-press ${
                active
                  ? 'text-[var(--keyColorText)] shadow-md'
                  : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] border border-[var(--border-subtle)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="homeQuickFilterPill"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-[var(--keyColorBG)]"
                />
              )}
              <span className="relative z-10">{f}</span>
            </button>
          );
        })}
      </div>

      {/* ── TOP PICKS FOR YOU (Editorial Snap Carousel) ── */}
      {(activeFilter === 'For You' || activeFilter === 'Trending') && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-[var(--systemPrimary)]">
            Top Picks for You
          </h2>
          <button
            onClick={() => router.push('/browse')}
            className="text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] flex items-center gap-0.5 cursor-pointer"
          >
            <span>Explore</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
          {/* Lead Top Pick Poster Card */}
          {topPickLead ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.975 }}
              onClick={() => playTrack(topPickLead, trendingTracks.length > 0 ? trendingTracks : [topPickLead])}
              className="relative w-[74vw] max-w-[295px] sm:w-[290px] aspect-[4/4.45] rounded-[24px] overflow-hidden shrink-0 snap-start border border-white/10 shadow-2xl text-left group cursor-pointer bg-[var(--neo-surface)]"
            >
              <Artwork
                track={topPickLead}
                source={resolveArtwork(topPickLead) || undefined}
                variant="hero"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                alt={topPickLead.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-4 space-y-0.5">
                <p className="text-[11px] font-medium text-white/75 truncate">Featured Selection</p>
                <h3 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                  {topPickLead.title}
                </h3>
                <p className="text-xs text-white/70 truncate">
                  {getArtistName(topPickLead.artists || topPickLead.artist)}
                  {topPickLead.releaseDate ? ` • ${topPickLead.releaseDate.slice(0, 4)}` : topPickLead.album && typeof topPickLead.album === 'string' && topPickLead.album !== 'Single' ? ` • ${topPickLead.album}` : ''}
                </p>
              </div>
              <div className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white opacity-90 group-hover:scale-105 transition-transform">
                <Play className="h-4 w-4 fill-current ml-0.5" />
              </div>
            </motion.button>
          ) : (
            <div className="w-[74vw] max-w-[295px] sm:w-[290px] aspect-[4/4.45] rounded-[24px] shrink-0 bg-white/5 animate-shimmer" />
          )}

          {/* NeoTunes Signature Discovery Station Card */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.975 }}
            onClick={handleStartDiscovery}
            className="relative w-[74vw] max-w-[295px] sm:w-[290px] aspect-[4/4.45] rounded-[24px] overflow-hidden shrink-0 snap-start border border-[#F5C451]/30 shadow-2xl text-left group cursor-pointer"
            style={{
              background:
                'linear-gradient(145deg, color-mix(in srgb, var(--keyColor) 78%, #2e1065) 0%, #312e81 44%, #060913 100%)',
            }}
          >
            <div
              className="absolute inset-0 opacity-45 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 80% 20%, rgba(245,196,81,0.42), transparent 52%), radial-gradient(circle at 18% 82%, rgba(0,229,255,0.22), transparent 50%), linear-gradient(125deg, transparent 40%, rgba(255,255,255,0.12) 41%, transparent 42%)',
              }}
            />
            <div className="relative h-full p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-[#F5C451]/35 text-[10px] font-bold uppercase tracking-wider text-[#FFE28A]">
                  New Year &apos;27 Mix
                </span>
                <Disc3 className="h-6 w-6 text-white/85 animate-spin" style={{ animationDuration: '9s' }} />
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[#FFE28A]/85">Lossless • Zero Ads</p>
                <h3 className="text-xl font-black text-white tracking-tight">Discovery Station</h3>
                <p className="text-xs text-white/80 line-clamp-2">
                  2027 soundscapes, smart transitions &amp; pure uncompressed audio
                </p>
              </div>
            </div>
          </motion.button>

          {/* Additional Picks in Snap Rail */}
          {extraPicks.map((trk, idx) => (
            <motion.button
              key={`${trk.id}_pick_${idx}`}
              type="button"
              whileTap={{ scale: 0.975 }}
              onClick={() => playTrack(trk, extraPicks)}
              className="relative w-[74vw] max-w-[295px] sm:w-[290px] aspect-[4/4.45] rounded-[24px] overflow-hidden shrink-0 snap-start border border-white/10 shadow-2xl text-left group cursor-pointer bg-[var(--neo-surface)]"
            >
              <Artwork
                track={trk}
                source={resolveArtwork(trk) || undefined}
                variant="hero"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                alt={trk.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-4 space-y-0.5">
                <p className="text-[11px] font-medium text-white/75 truncate">Recommended Track</p>
                <h3 className="text-base font-extrabold text-white tracking-tight truncate">{trk.title}</h3>
                <p className="text-xs text-white/70 truncate">
                  {getArtistName(trk.artists || trk.artist)}
                </p>
              </div>
              <div className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white opacity-90 group-hover:scale-105 transition-transform">
                <Play className="h-4 w-4 fill-current ml-0.5" />
              </div>
            </motion.button>
          ))}
        </div>
      </section>
      )}

      {/* ── DEDICATED RECENTLY PLAYED FILTER VIEW ── */}
      {activeFilter === 'Recently Played' && (
        <section className="space-y-4">
          <NeoSectionHeader
            title="Recently Played"
            subtitle={`${history.length} ${history.length === 1 ? 'track' : 'tracks'} in session history`}
            seeAllHref="/history"
            seeAllLabel="Full History"
          />
          {history.length === 0 ? (
            <NeoEmptyState
              icon={Clock}
              title="No recent tracks yet"
              description="Play any song to build your recently played shelf."
              actionText="Explore Music"
              onAction={() => router.push('/browse')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {history.slice(0, 20).map((t, i) => (
                <NeoTrackRow
                  key={`${t.id}_hist_${i}`}
                  track={normalizeTrack(t)}
                  index={i}
                  showIndex
                  playlistContext={history}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── RECENTS (4-Row Paged Horizontal Column Shelf — iOS Native Density) ── */}
      {activeFilter === 'For You' && recentsList.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-[var(--systemPrimary)]">
              Recents
            </h2>
            <button
              onClick={() => router.push('/history')}
              className="px-3 py-1 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer ios-press"
            >
              Show all
            </button>
          </div>

          <div className="grid grid-rows-4 grid-flow-col auto-cols-[84vw] sm:auto-cols-[330px] lg:auto-cols-[360px] gap-x-4 gap-y-2 overflow-x-auto snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
            {recentsList.map((trk, idx) => {
              const active = currentTrack?.id === trk.id;
              return (
                <motion.div
                  key={`${trk.id}_recent_${idx}`}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => playTrack(trk, recentsList)}
                  className={`flex items-center gap-3 p-1.5 rounded-2xl snap-start cursor-pointer transition-colors group ${
                    active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--neo-surface)] ring-1 ring-white/10">
                    <Artwork
                      track={trk}
                      source={resolveArtwork(trk)}
                      size="small"
                      alt={trk.title}
                      className="w-full h-full object-cover"
                    />
                    {active && isPlaying && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <span className="h-2.5 w-2.5 rounded-full bg-[var(--keyColor)] animate-pulse" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[14px] font-semibold truncate ${
                        active ? 'text-[var(--keyColor)]' : 'text-[var(--systemPrimary)]'
                      }`}
                    >
                      {trk.title}
                    </div>
                    <div className="text-[12px] text-[var(--systemSecondary)] truncate">
                      {getArtistName(trk.artists || trk.artist)}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Queue ${trk.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      addToQueue(trk);
                      showToast(`Queued "${trk.title}"`);
                    }}
                    className="p-2 rounded-full text-[var(--systemTertiary)] hover:text-[var(--systemPrimary)] hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── FIND YOUR MOOD ── */}
      {activeFilter === 'For You' && (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-[var(--systemPrimary)]">
            Find Your Mood
          </h2>
          <button
            onClick={() => router.push('/browse')}
            className="px-3 py-1 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer ios-press"
          >
            Show all
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { id: 'focus', title: 'Deep Focus', desc: 'Ambient & Lofi flow', icon: Sparkles, color: '#fa586a', query: 'Ambient Focus Concentration' },
            { id: 'chill', title: 'Late Night', desc: 'Warm acoustic chill', icon: Clock, color: '#00E5FF', query: 'Lo-Fi Chill Beats' },
            { id: 'bengali', title: 'Bengali Hits', desc: 'Acoustic & Modern', icon: Radio, color: '#a855f7', query: 'Bengali Top Hits' },
            { id: 'punjabi', title: 'Punjabi Wave', desc: 'High energy urban', icon: BarChart3, color: '#f59e0b', query: 'Punjabi Top Hits' },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <motion.button
                key={m.id}
                whileTap={{ scale: 0.97 }}
                onClick={() => router.push(`/search?q=${encodeURIComponent(m.query)}`)}
                className="neo-bento-tile relative h-[84px] rounded-[22px] overflow-hidden text-left flex items-center gap-3.5 px-4 cursor-pointer"
                style={{
                  background: `radial-gradient(circle at 0% 50%, ${m.color}28, transparent 58%), var(--surface-glass)`,
                }}
              >
                <div className="p-2.5 rounded-xl shrink-0" style={{ backgroundColor: `${m.color}22`, color: m.color }}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold truncate text-[var(--systemPrimary)]">{m.title}</div>
                  <div className="text-[11px] text-[var(--systemSecondary)] truncate">{m.desc}</div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>
      )}

      {/* ── LIVE YOUTUBE MUSIC INNERTUBE SHELVES ── */}
      {(activeFilter === 'For You' || activeFilter === 'Trending') && (
      <div className="space-y-8">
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

      {/* ── MADE FOR YOU TRACKS ── */}
      {(activeFilter === 'For You' || activeFilter === 'Made For You') && (isLoading && madeForYouTracks.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-14 rounded-xl bg-[var(--systemQuinary)] animate-shimmer" />
          ))}
        </div>
      ) : (
        madeForYouTracks.length > 0 && (
          <section className="space-y-3">
            <NeoSectionHeader title="Curated Mix for You" subtitle="Studio quality ready" />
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
          </section>
        )
      ))}

      {/* ── NEW RELEASES ── */}
      {(activeFilter === 'For You' || activeFilter === 'New Releases') && newReleases.length > 0 && (
        <section className="space-y-3">
          <NeoSectionHeader
            title="New Releases"
            seeAllHref="/search?q=New+Releases"
            seeAllLabel="See All"
          />
          {activeFilter === 'New Releases' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {newReleases.map((t, i) => (
                <NeoTrackRow
                  key={`rel_${t.id}_${i}`}
                  track={t}
                  index={i}
                  playlistContext={newReleases}
                  showCover
                  showDuration
                  showLike
                  showMore
                />
              ))}
            </div>
          ) : (
            <NeoTrackShelf
              tracks={newReleases.slice(0, 8)}
              showArtwork
              showDuration={false}
              showLike={false}
            />
          )}
        </section>
      )}
    </div>
  );
}
