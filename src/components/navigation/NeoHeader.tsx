'use client';

import React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { ArrowLeft, Menu, Search, Sparkles, Settings, Command, BarChart3 } from 'lucide-react';

export interface NeoHeaderProps {
  onOpenMobileMenu?: () => void;
  onOpenAskNeo: () => void;
  onOpenCmdK: () => void;
}

export function NeoHeader({
  onOpenMobileMenu,
  onOpenAskNeo,
  onOpenCmdK,
}: NeoHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();

  if (pathname === '/player') return null;

  const showBackButton =
    pathname !== '/' && !['/search', '/browse', '/library', '/profile'].includes(pathname);

  const getPageTitle = () => {
    if (pathname === '/') return 'Home';
    if (pathname.startsWith('/search')) return 'Search';
    if (pathname.startsWith('/browse')) return 'New & Explore';
    if (pathname.startsWith('/library')) return 'Library';
    if (pathname.startsWith('/replay')) return 'Replay';
    if (pathname.startsWith('/addons')) return 'Addons';
    if (pathname.startsWith('/audio')) return 'Audio Lab';
    if (pathname.startsWith('/jam')) return 'Listen Together';
    if (pathname.startsWith('/spotify')) return 'Spotify Import';
    if (pathname.startsWith('/profile')) return 'Profile';
    if (pathname.startsWith('/history')) return 'History';
    if (pathname.startsWith('/downloads')) return 'Downloads & Local';
    if (pathname.startsWith('/liked')) return 'Liked Songs';
    if (pathname.startsWith('/settings')) return 'Settings';
    return 'NeoTunes';
  };

  return (
    <header className="h-14 px-4 md:px-8 flex items-center justify-between bg-[var(--systemHeaderMaterialSover)] backdrop-blur-2xl border-b border-[var(--labelDivider)] z-30 shrink-0 sticky top-0">
      <div className="flex items-center gap-3 min-w-0">
        {showBackButton ? (
          <button
            onClick={() => router.back()}
            className="p-2 rounded-full bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-colors cursor-pointer active:scale-95"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={onOpenMobileMenu}
            className="p-2 rounded-full bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] md:hidden cursor-pointer active:scale-95"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        <span className="text-base font-bold md:hidden truncate">{getPageTitle()}</span>

        {pathname !== '/search' && (
          <button
            onClick={onOpenCmdK}
            className="hidden md:flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[var(--systemQuinary)] border border-[var(--border-subtle)] hover:border-[var(--keyColor)]/50 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] text-[13px] transition-all w-72 lg:w-96 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-[var(--keyColor)] shrink-0" />
            <span className="flex-1 text-left truncate">Search songs, artists, albums, addons...</span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-[var(--systemQuinary)] border border-[var(--border-subtle)] rounded">
              <Command className="h-2.5 w-2.5" /> K
            </kbd>
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {pathname !== '/search' && (
          <button
            onClick={() => router.push('/search')}
            className="p-2 rounded-full bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] md:hidden cursor-pointer active:scale-95"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>
        )}

        <button
          onClick={() => router.push('/replay')}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--systemPrimary)] cursor-pointer transition-colors"
          title="NeoTunes Replay Stats"
        >
          <BarChart3 className="h-3.5 w-3.5 text-[var(--keyColor)]" />
          <span>Replay</span>
        </button>

        <button
          onClick={onOpenAskNeo}
          className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-semibold hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-sm"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden xs:inline sm:inline">Ask Neo</span>
        </button>

        <button
          onClick={() => router.push('/settings')}
          className="p-2 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer transition-colors active:scale-95"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

export default NeoHeader;
