'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Play, Compass, Sparkles, Loader2 } from 'lucide-react';
import { RadioEngine } from '@/services/discovery/RadioEngine';
import { RadioSeed, NoveltyMode } from '@/types/discovery';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { NeoTunesMark } from '@/components/navigation/NeoTuneLogo';
import { useToast } from '@/components/ui/NeoToast';
import { usePlaybackStore } from '@/store/playback-store';
import { MusicSearchService } from '@/services/MusicSearchService';
import { normalizeTrack } from '@/services/normalizeTrack';
import { isGenericArtistName, isSpamOrPromoTitle } from '@/lib/searchEngine/normalizer';
import { resolveArtwork } from '@/utils/artwork';
import { Artwork } from '@/components/ui/Artwork';
import { Track, getArtistName } from '@/types';

interface EditorialMix {
  id: string;
  number: string;
  title: string;
  artistsText: string;
  query: string;
  accentGradient: string;
  seed: RadioSeed;
}

const EDITORIAL_MIXES: EditorialMix[] = [
  {
    id: 'mix_01',
    number: '01',
    title: 'My Mix 1',
    artistsText: 'Karan Aujla, Guru Randhawa, Shubh, Ikky',
    query: 'Karan Aujla Guru Randhawa Hits',
    accentGradient: 'from-slate-300/25 via-zinc-700/40 to-zinc-900',
    seed: { type: 'ARTIST', id: 'mix_1', name: 'My Mix 1', artistName: 'Karan Aujla' },
  },
  {
    id: 'mix_02',
    number: '02',
    title: 'My Mix 2',
    artistsText: 'Arijit Singh, Pritam, Shreya Ghoshal, Atif',
    query: 'Arijit Singh Pritam Hits',
    accentGradient: 'from-cyan-300/25 via-slate-700/40 to-zinc-950',
    seed: { type: 'ARTIST', id: 'mix_2', name: 'My Mix 2', artistName: 'Arijit Singh' },
  },
  {
    id: 'mix_03',
    number: '03',
    title: 'My Mix 3',
    artistsText: 'Anupam Roy, Fossils, Bengali Acoustic',
    query: 'Anupam Roy Bengali Melodies',
    accentGradient: 'from-purple-400/25 via-indigo-900/40 to-zinc-950',
    seed: { type: 'GENRE', id: 'mix_3', name: 'Bengali Mix 3' },
  },
  {
    id: 'mix_04',
    number: '04',
    title: 'My Mix 4',
    artistsText: 'The Weeknd, Coldplay, Billie Eilish, Bruno',
    query: 'The Weeknd Top Hits',
    accentGradient: 'from-rose-400/25 via-zinc-800/40 to-zinc-950',
    seed: { type: 'ARTIST', id: 'mix_4', name: 'Global Mix 4', artistName: 'The Weeknd' },
  },
];

const CATEGORY_RADIOS: Array<{ section: string; items: Array<{ id: string; label: string; subtitle: string; color: string; query: string }> }> = [
  {
    section: 'Workout',
    items: [
      { id: 'wrk_1', label: 'Beast Mode Punjabi', subtitle: 'High BPM urban & bhangra', color: '#f97316', query: 'Punjabi Workout Gym Hits' },
      { id: 'wrk_2', label: 'Cardio Synth Pulse', subtitle: 'Adrenaline electronic drive', color: '#06b6d4', query: 'High Energy Cardio Pop' },
      { id: 'wrk_3', label: 'Power Hip-Hop', subtitle: 'Heavy 808s & flow', color: '#eab308', query: 'Workout Hip Hop Mix' },
    ],
  },
  {
    section: 'Focus & Chill',
    items: [
      { id: 'foc_1', label: 'Midnight Lo-Fi', subtitle: 'Beats for deep study', color: '#8b5cf6', query: 'Lofi Study Focus Beats' },
      { id: 'foc_2', label: 'Acoustic Rain', subtitle: 'Gentle unplugged strings', color: '#10b981', query: 'Acoustic Calm Chill' },
      { id: 'foc_3', label: 'Bengali Evening', subtitle: 'Classic & modern melodies', color: '#ec4899', query: 'Bengali Acoustic Melodies' },
    ],
  },
];

export default function RadioDiscoveryHubPage() {
  const { showToast } = useToast();
  const { playTrack, history } = usePlaybackStore();
  const [noveltyMode, setNoveltyMode] = useState<NoveltyMode>('BALANCED');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [mixArtMap, setMixArtMap] = useState<Record<string, Track | null>>({});

  useEffect(() => {
    let alive = true;
    Promise.all(
      EDITORIAL_MIXES.map(async (m) => {
        try {
          const res = await MusicSearchService.searchAll(m.query, { limit: 1 });
          return [m.id, res.songs[0] ? normalizeTrack(res.songs[0]) : null] as const;
        } catch {
          return [m.id, null] as const;
        }
      })
    ).then((entries) => {
      if (!alive) return;
      const map: Record<string, Track | null> = {};
      entries.forEach(([k, v]) => {
        map[k] = v;
      });
      setMixArtMap(map);
    });
    return () => {
      alive = false;
    };
  }, []);

  const handlePlayStation = async (id: string, title: string, query: string, seed?: RadioSeed) => {
    setLoadingId(id);
    try {
      const effectiveQuery =
        noveltyMode === 'ADVENTUROUS'
          ? `${query} acoustic live indie`
          : noveltyMode === 'SAFE'
            ? query
            : `${query} hits`;
      const searchRes = await MusicSearchService.searchAll(effectiveQuery, { limit: 15 });
      const cleanSongs = (searchRes.songs || [])
        .map(normalizeTrack)
        .filter((t) => {
          const art = getArtistName(t.artists || t.artist);
          return !isSpamOrPromoTitle(t.title, art) && !isGenericArtistName(art);
        });

      if (cleanSongs.length > 0) {
        let ordered = cleanSongs;
        if (noveltyMode === 'BALANCED' && cleanSongs.length > 2) {
          ordered = [...cleanSongs.slice(0, 2), ...cleanSongs.slice(2).sort(() => Math.random() - 0.5)];
        } else if (noveltyMode === 'ADVENTUROUS' && cleanSongs.length > 1) {
          ordered = [...cleanSongs].sort(() => Math.random() - 0.5);
        }
        playTrack(ordered[0]!, ordered);
        showToast(`Playing ${title} (${noveltyMode.toLowerCase()} mode)`);
      } else if (seed) {
        await RadioEngine.startRadio({ ...seed, id: `${seed.id}_${noveltyMode}` });
        showToast(`Starting ${title}...`);
      }
    } catch {
      showToast(`Unable to start ${title}`, 'error');
    } finally {
      setLoadingId(null);
    }
  };

  const handleStartLikedRadio = async () => {
    if (history.length > 0) {
      playTrack(history[0], history);
      showToast('Started Liked & Recent Mix');
      return;
    }
    await handlePlayStation('liked_mix', 'Liked Music Radio', 'Arijit Singh Best Hits');
  };

  return (
    <FeatureErrorBoundary featureName="Radio & Discovery Hub">
      <div className="px-4 py-3 sm:p-8 lg:px-10 space-y-7 text-[var(--systemPrimary)] font-sans select-none max-w-6xl mx-auto">
        {/* Large iOS Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-[32px] sm:text-[36px] font-black tracking-tight text-[var(--systemPrimary)] leading-none">
            Radio
          </h1>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <Compass className="h-3.5 w-3.5 text-[var(--keyColor)]" />
            <span className="text-[var(--systemSecondary)]">Mode:</span>
            {(['SAFE', 'BALANCED', 'ADVENTUROUS'] as NoveltyMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setNoveltyMode(m)}
                className={`relative px-2.5 py-1 rounded-full transition-colors cursor-pointer ios-press ${
                  noveltyMode === m
                    ? 'text-[var(--keyColorText)] font-bold'
                    : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                }`}
              >
                {noveltyMode === m && (
                  <motion.span
                    layoutId="radioNoveltyPill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[var(--keyColorBG)]"
                  />
                )}
                <span className="relative z-10">{m.charAt(0) + m.slice(1).toLowerCase()}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Hero Dual Square Liquid Glass Stations (Exact Showcase Layout) */}
        <section className="grid grid-cols-2 gap-3 max-w-lg">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={loadingId === 'supermix'}
            onClick={() =>
              handlePlayStation('supermix', 'My Supermix', 'Arijit Singh Karan Aujla Trending Hits')
            }
            className="relative aspect-square rounded-[22px] overflow-hidden p-4 flex flex-col justify-between text-left border border-white/15 shadow-2xl cursor-pointer group"
            style={{
              background:
                'radial-gradient(circle at 25% 25%, #67e8f9 0%, #0e7490 48%, #1e293b 100%)',
            }}
          >
            <div className="flex justify-end">
              {loadingId === 'supermix' && <Loader2 className="h-4 w-4 text-white animate-spin" />}
            </div>
            <div className="flex items-center justify-center flex-1">
              <NeoTunesMark size={48} theme="monochrome-white" className="drop-shadow-xl group-hover:scale-105" />
            </div>
            <div className="text-sm font-bold text-white drop-shadow text-center">My Supermix</div>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={loadingId === 'liked_mix'}
            onClick={handleStartLikedRadio}
            className="relative aspect-square rounded-[22px] overflow-hidden p-4 flex flex-col justify-between text-left border border-white/15 shadow-2xl cursor-pointer group"
            style={{
              background:
                'radial-gradient(circle at 30% 25%, #f0abfc 0%, #9333ea 52%, #3b0764 100%)',
            }}
          >
            <div className="flex justify-end">
              {loadingId === 'liked_mix' && <Loader2 className="h-4 w-4 text-white animate-spin" />}
            </div>
            <div className="flex items-center justify-center flex-1">
              <NeoTunesMark size={48} theme="monochrome-white" className="drop-shadow-xl group-hover:scale-105" />
            </div>
            <div className="text-sm font-bold text-white drop-shadow text-center">Liked Music</div>
          </motion.button>
        </section>

        {/* Your Mixes Editorial Carousel */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-tight flex items-center gap-2">
              Your Mixes
            </h2>
          </div>

          <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
            {EDITORIAL_MIXES.map((mix) => {
              const coverTrack = mixArtMap[mix.id];
              const isBusy = loadingId === mix.id;
              return (
                <motion.button
                  key={mix.id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handlePlayStation(mix.id, mix.title, mix.query, mix.seed)}
                  className="w-[64vw] max-w-[235px] sm:w-[220px] shrink-0 snap-start text-left space-y-2 group cursor-pointer"
                >
                  <div
                    className={`relative aspect-square rounded-[18px] overflow-hidden border border-white/15 bg-gradient-to-b ${mix.accentGradient} shadow-xl flex flex-col justify-between`}
                  >
                    {/* Top editorial band */}
                    <div className="h-7 px-3 flex items-center justify-between bg-white/10 backdrop-blur-md">
                      <span className="h-5 w-5 rounded-full bg-black/40 flex items-center justify-center text-white">
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                        )}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-widest text-white/75">
                        NeoTunes
                      </span>
                    </div>

                    {/* Center artwork cutout */}
                    <div className="relative flex-1 overflow-hidden bg-black/30">
                      {coverTrack ? (
                        <Artwork
                          track={coverTrack}
                          source={resolveArtwork(coverTrack)}
                          variant="hero"
                          alt={mix.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-white/5 to-white/15">
                          <Sparkles className="h-8 w-8 text-white/40" />
                        </div>
                      )}
                    </div>

                    {/* Bottom editorial typography band */}
                    <div className="px-3 py-2 bg-white/85 text-black flex items-baseline justify-between">
                      <span className="text-lg font-light tracking-tight">My Mix</span>
                      <span className="text-xl font-black tracking-tight tabular-nums">{mix.number}</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-bold text-[var(--systemPrimary)] truncate group-hover:text-[var(--keyColor)] transition-colors">
                      {mix.title}
                    </div>
                    <div className="text-[11px] text-[var(--systemSecondary)] line-clamp-2 leading-snug">
                      {mix.artistsText}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Category Radio Shelves */}
        {CATEGORY_RADIOS.map((group) => (
          <section key={group.section} className="space-y-3">
            <h2 className="text-[20px] font-extrabold tracking-tight">{group.section}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {group.items.map((station) => (
                <motion.button
                  key={station.id}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handlePlayStation(station.id, station.label, station.query)}
                  className="p-4 rounded-2xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] hover:border-white/25 text-left flex items-center justify-between gap-3 cursor-pointer group transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: station.color }}
                      />
                      <span className="text-sm font-bold text-[var(--systemPrimary)] truncate">
                        {station.label}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--systemSecondary)] truncate">{station.subtitle}</p>
                  </div>
                  <div className="w-9 h-9 rounded-full bg-white/10 group-hover:bg-[var(--keyColorBG)] group-hover:text-[var(--keyColorText)] flex items-center justify-center shrink-0 transition-colors">
                    {loadingId === station.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4 fill-current ml-0.5" />
                    )}
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </FeatureErrorBoundary>
  );
}
