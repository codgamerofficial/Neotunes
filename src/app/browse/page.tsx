'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Compass, Flame, Disc3, Sparkles } from 'lucide-react';
import ShelfGrid, { ShelfSkeleton } from '@/components/studio/ShelfGrid';
import type { YtmCategoryGroup, YtmShelf } from '@/services/ytmusic/innertubeService';

export default function BrowsePage() {
  const router = useRouter();
  const [shelves, setShelves] = useState<YtmShelf[]>([]);
  const [categories, setCategories] = useState<YtmCategoryGroup[]>([]);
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

  return (
    <div className="p-5 sm:p-8 lg:px-10 max-w-7xl mx-auto space-y-8 select-none">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--labelDivider)] pb-4">
        <div>
          <h1 className="text-[30px] sm:text-[34px] font-bold tracking-tight flex items-center gap-2.5">
            <Compass className="h-7 w-7 text-[var(--keyColor)]" /> New &amp; Explore
          </h1>
          <p className="text-[13px] text-[var(--systemSecondary)] mt-1">
            Live YouTube Music Charts, New Releases, and Moods &amp; Genres
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <button
            onClick={() => router.push('/search?q=Top%20Charts%202026')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/8 hover:bg-white/15 cursor-pointer"
          >
            <Flame className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Global Charts
          </button>
          <button
            onClick={() => router.push('/addons')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/8 hover:bg-white/15 cursor-pointer"
          >
            <Disc3 className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Lossless Addons
          </button>
        </div>
      </div>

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

      {/* Moods & Genres Category Tiles */}
      {categories.map((group) => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-[17px] font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--keyColor)]" /> {group.title}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {group.categories.map((cat) => (
              <button
                key={`${cat.title}-${cat.params || ''}`}
                onClick={() => router.push(`/search?q=${encodeURIComponent(`${cat.title} music`)}`)}
                className="relative h-16 rounded-xl bg-[var(--neo-surface)] hover:bg-[var(--neo-surface-elevated)] border border-[var(--neo-border)] px-4 flex items-center overflow-hidden text-left transition-all cursor-pointer group"
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1.5"
                  style={{ backgroundColor: cat.color || 'var(--keyColor)' }}
                />
                <span className="text-sm font-bold pl-1.5 truncate group-hover:translate-x-0.5 transition-transform">
                  {cat.title}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
