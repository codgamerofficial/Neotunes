'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Flame, Disc3, Sparkles, Play } from 'lucide-react';
import ShelfGrid, { ShelfSkeleton } from '@/components/studio/ShelfGrid';
import type { YtmCategoryGroup, YtmShelf } from '@/services/ytmusic/innertubeService';
import { MusicSearchService } from '@/services/MusicSearchService';
import { normalizeTrack } from '@/services/normalizeTrack';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { usePlaybackStore } from '@/store/playback-store';
import type { Track } from '@/types';

const CATEGORY_MAP: Record<string, { label: string; query: string }> = {
  bollywood: { label: 'Bollywood Hits', query: 'Arijit Singh Pritam Hits' },
  punjabi: { label: 'Punjabi Pop', query: 'Diljit Dosanjh Karan Aujla Hits' },
  bengali: { label: 'Bengali Classics', query: 'Anupam Roy Bengali Melodies' },
  global: { label: 'Global Top Hits', query: 'The Weeknd Bruno Mars Top Hits' },
  lofi: { label: 'Lo-Fi Chill Beats', query: 'Lo-Fi Chill Study Beats' },
  latin: { label: 'Latin & Reggaeton', query: 'Bad Bunny Reggaeton Hits' },
};

interface MoodTile {
  title: string;
  subtitle: string;
  accent: string;
  gradient: string;
  query: string;
}

const VISUAL_MOOD_TILES: MoodTile[] = [
  {
    title: 'Chill',
    subtitle: 'Coffee Shop Blend',
    accent: '#93c5fd',
    gradient: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
    query: 'Coffee Shop Chill Acoustic',
  },
  {
    title: 'Commute',
    subtitle: 'Feel-Good Drive',
    accent: '#eab308',
    gradient: 'linear-gradient(135deg, #713f12 0%, #1f2937 100%)',
    query: 'Feel Good Drive Hits',
  },
  {
    title: 'Energize',
    subtitle: 'Pump-Up Pop',
    accent: '#facc15',
    gradient: 'linear-gradient(135deg, #854d0e 0%, #27272a 100%)',
    query: 'High Energy Pop Hits',
  },
  {
    title: 'Feel good',
    subtitle: 'Sunshine Indie',
    accent: '#86efac',
    gradient: 'linear-gradient(135deg, #14532d 0%, #0f172a 100%)',
    query: 'Sunshine Indie Feel Good',
  },
  {
    title: 'Focus',
    subtitle: 'Lofi Loft',
    accent: '#d4d4d8',
    gradient: 'linear-gradient(135deg, #3f3f46 0%, #18181b 100%)',
    query: 'Lofi Study Focus Beats',
  },
  {
    title: 'Workout',
    subtitle: 'Beast Mode Hits',
    accent: '#fb923c',
    gradient: 'linear-gradient(135deg, #7c2d12 0%, #18181b 100%)',
    query: 'Workout Punjabi Hype Gym',
  },
  {
    title: 'Party',
    subtitle: 'Bollywood Dance',
    accent: '#c084fc',
    gradient: 'linear-gradient(135deg, #581c87 0%, #1e1b4b 100%)',
    query: 'Bollywood Party Dance Hits',
  },
  {
    title: 'Romance',
    subtitle: 'Soulful Love',
    accent: '#ef4444',
    gradient: 'linear-gradient(135deg, #7f1d1d 0%, #1c1917 100%)',
    query: 'Romantic Hindi Love Songs',
  },
  {
    title: 'Sad',
    subtitle: 'Melancholy Rain',
    accent: '#a1a1aa',
    gradient: 'linear-gradient(135deg, #27272a 0%, #09090b 100%)',
    query: 'Sad Emotional Arijit Singh',
  },
  {
    title: 'Bengali',
    subtitle: 'Bangla Unplugged',
    accent: '#38bdf8',
    gradient: 'linear-gradient(135deg, #0c4a6e 0%, #111827 100%)',
    query: 'Bengali Acoustic Hits',
  },
  {
    title: 'Punjabi',
    subtitle: 'Desi Bass Wave',
    accent: '#f43f5e',
    gradient: 'linear-gradient(135deg, #881337 0%, #18181b 100%)',
    query: 'Karan Aujla Diljit Punjabi Hits',
  },
  {
    title: 'Sleep',
    subtitle: 'Ambient Peace',
    accent: '#818cf8',
    gradient: 'linear-gradient(135deg, #312e81 0%, #09090b 100%)',
    query: 'Calm Sleep Ambient Piano',
  },
];

function BrowseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categoryKey = (searchParams.get('category') || '').toLowerCase();
  const activeCategory = CATEGORY_MAP[categoryKey] || null;

  const { playTrack } = usePlaybackStore();
  const [shelves, setShelves] = useState<YtmShelf[]>([]);
  const [categories, setCategories] = useState<YtmCategoryGroup[]>([]);
  const [categoryTracks, setCategoryTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch('/api/ytmusic?action=explore')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        if (Array.isArray(data.shelves)) setShelves(data.shelves);
        if (Array.isArray(data.categories)) setCategories(data.categories);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const categoryQuery = activeCategory?.query || '';
  useEffect(() => {
    if (!categoryQuery) {
      setCategoryTracks([]);
      return;
    }
    let alive = true;
    MusicSearchService.searchAll(categoryQuery, { limit: 10 })
      .then((res) => {
        if (alive) setCategoryTracks((res.songs || []).map(normalizeTrack));
      })
      .catch(() => {
        if (alive) setCategoryTracks([]);
      });
    return () => {
      alive = false;
    };
  }, [categoryQuery]);

  return (
    <div className="px-4 py-3 sm:p-8 lg:px-10 max-w-7xl mx-auto space-y-7 select-none">
      {/* Large iOS Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[32px] sm:text-[36px] font-black tracking-tight text-[var(--systemPrimary)] leading-none">
            Explore
          </h1>
          <p className="text-xs sm:text-sm text-[var(--systemSecondary)] mt-1.5 hidden sm:block">
            Curated Moods, Global Charts &amp; Live NeoTunes Discovery
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => router.push('/search?q=Top%20Charts%202026')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ios-glass-capsule text-[var(--systemPrimary)] ios-press cursor-pointer"
          >
            <Flame className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Charts
          </button>
          <button
            onClick={() => router.push('/addons')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ios-glass-capsule text-[var(--systemPrimary)] ios-press cursor-pointer"
          >
            <Disc3 className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Lossless Addons
          </button>
        </div>
      </div>

      {/* Category Hub Spotlight (when navigated via /browse?category=...) */}
      {activeCategory && categoryTracks.length > 0 && (
        <section className="space-y-3 p-4 sm:p-5 rounded-3xl bg-white/[0.04] border border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--keyColor)]">
                Featured Category
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[var(--systemPrimary)]">
                {activeCategory.label}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => playTrack(categoryTracks[0]!, categoryTracks)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-bold cursor-pointer ios-press shadow-md"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Play All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {categoryTracks.slice(0, 8).map((t, i) => (
              <NeoTrackRow
                key={`cat_${t.id}_${i}`}
                track={t}
                index={i}
                playlistContext={categoryTracks}
                showCover
                showDuration
                showLike
                showMore
              />
            ))}
          </div>
        </section>
      )}

      {/* Color-Strip 2-Column Visual Mood Grid (Exact Showcase Aesthetic) */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {VISUAL_MOOD_TILES.map((tile) => (
          <motion.button
            key={tile.title}
            type="button"
            whileTap={{ scale: 0.965 }}
            onClick={() => router.push(`/search?q=${encodeURIComponent(tile.query)}`)}
            className="group relative h-[96px] sm:h-[110px] rounded-2xl overflow-hidden text-left border border-white/10 shadow-lg cursor-pointer"
            style={{ background: tile.gradient }}
          >
            {/* Signature Left Vertical Accent Band */}
            <div
              className="absolute left-0 top-0 bottom-0 w-[23%] transition-all duration-300 group-hover:w-[27%]"
              style={{ backgroundColor: tile.accent }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/15 via-black/35 to-black/60 pointer-events-none" />

            <div className="relative z-10 h-full p-3 flex flex-col justify-between">
              <span className="text-[14px] sm:text-[15px] font-extrabold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                {tile.title}
              </span>
              <span className="text-[11px] sm:text-xs font-semibold text-white/85 pl-[24%] truncate drop-shadow">
                {tile.subtitle}
              </span>
            </div>
          </motion.button>
        ))}
      </section>

      {/* Live InnerTube Charts & New Releases */}
      {loading ? (
        <div className="space-y-8">
          <ShelfSkeleton layout="square" />
          <ShelfSkeleton layout="tracks" />
        </div>
      ) : (
        <div className="space-y-8">
          {shelves.map((shelf, idx) => (
            <ShelfGrid key={`${shelf.title}-${idx}`} shelf={shelf} />
          ))}
        </div>
      )}

      {/* Extra Dynamic Mood & Genre Groups */}
      {categories.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-[17px] font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--keyColor)]" /> {group.title}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {group.categories.map((cat) => (
              <motion.button
                key={`${cat.title}-${cat.params || ''}`}
                whileTap={{ scale: 0.97 }}
                onClick={() => router.push(`/search?q=${encodeURIComponent(`${cat.title} music`)}`)}
                className="relative h-16 rounded-2xl bg-[var(--neo-surface)] hover:bg-[var(--neo-surface-elevated)] border border-[var(--neo-border)] px-4 flex items-center overflow-hidden text-left transition-all cursor-pointer group"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-2"
                  style={{ backgroundColor: cat.color || 'var(--keyColor)' }}
                />
                <span className="text-sm font-bold pl-2 truncate group-hover:translate-x-0.5 transition-transform">
                  {cat.title}
                </span>
              </motion.button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-8 max-w-7xl mx-auto">
          <ShelfSkeleton layout="square" />
        </div>
      }
    >
      <BrowseContent />
    </Suspense>
  );
}
