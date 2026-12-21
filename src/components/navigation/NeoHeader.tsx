'use client';

import React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { ArrowLeft, Menu, Search, Sparkles, Settings, Command, BarChart3, History, Play } from 'lucide-react';
import { NeoTunesMark } from './NeoTuneLogo';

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

  const isHome = pathname === '/';
  const isSearch = pathname.startsWith('/search');
  const isMainTab = isHome || ['/browse', '/radio', '/library'].some((p) => pathname === p);
  const showBackButton = !isMainTab && !isSearch;

  const replayYearBadge = '27';

  return (
    <header
      className={`${
        isSearch ? 'hidden md:flex' : 'flex'
      } min-h-[60px] pt-[max(env(safe-area-inset-top,0px),var(--desktop-caption-top,0px))] pl-3.5 sm:pl-5 md:pl-7 pr-[calc(0.875rem+var(--desktop-caption-right,0px))] sm:pr-[calc(1.25rem+var(--desktop-caption-right,0px))] md:pr-[calc(1.75rem+var(--desktop-caption-right,0px))] items-center justify-between gap-2 bg-[var(--systemHeaderMaterialSover)] backdrop-blur-2xl md:border-b md:border-white/[0.06] z-30 shrink-0 sticky top-0 desktop-drag-region`}
    >
      {/* Left Region */}
      <div className="flex items-center gap-2.5 min-w-0">
        {showBackButton ? (
          <button
            type="button"
            onClick={() => router.back()}
            className="h-9 w-9 rounded-full ios-glass-capsule text-[var(--systemPrimary)] flex items-center justify-center cursor-pointer ios-press shrink-0"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="h-9 w-9 rounded-full ios-glass-capsule text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] md:hidden flex items-center justify-center cursor-pointer ios-press shrink-0"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        {/* Mobile Home Brand + Replay '27 Pill */}
        {isHome && (
          <div className="flex md:hidden items-center gap-2 min-w-0">
            <NeoTunesMark size={24} />
            <button
              type="button"
              onClick={() => router.push('/replay')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#F5C451]/20 to-[#00E5FF]/15 border border-[#F5C451]/40 text-[10px] font-extrabold tracking-wider text-[#FFE28A] uppercase ios-press cursor-pointer"
            >
              <span>REPLAY&apos;{replayYearBadge}</span>
              <Play className="h-2.5 w-2.5 fill-current" />
            </button>
          </div>
        )}

        {/* Desktop Command Palette Search Trigger */}
        {pathname !== '/search' && (
          <button
            type="button"
            onClick={onOpenCmdK}
            className="hidden md:flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] hover:border-[var(--keyColor)]/45 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] text-[13px] transition-all w-72 lg:w-[400px] cursor-pointer shadow-sm"
          >
            <Search className="h-3.5 w-3.5 text-[var(--keyColor)] shrink-0" />
            <span className="flex-1 text-left truncate">Search songs, artists, albums, lyrics...</span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-sans font-semibold bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] rounded-md">
              <Command className="h-2.5 w-2.5" /> K
            </kbd>
          </button>
        )}
      </div>

      {/* Right Region: Floating Frosted iOS Action Capsule */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Desktop Controls */}
        <button
          type="button"
          onClick={() => router.push('/replay')}
          className="hidden md:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--surface-glass)] hover:bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--systemPrimary)] cursor-pointer transition-colors"
          title="NeoTunes Replay '27 Stats"
        >
          <BarChart3 className="h-3.5 w-3.5 text-[var(--keyColor)]" />
          <span>Replay &apos;27</span>
        </button>

        {/* Mobile Unified Glass Utility Pill */}
        <div className="flex md:hidden items-center gap-1 p-1 rounded-full ios-glass-capsule">
          <button
            type="button"
            onClick={() => router.push('/history')}
            aria-label="Listening History"
            className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] ios-press cursor-pointer"
          >
            <History className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenAskNeo}
            className="flex items-center gap-1 px-2.5 h-7 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-[11px] font-bold ios-press cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>Ask Neo</span>
          </button>
          <button
            type="button"
            onClick={() => router.push('/settings')}
            aria-label="Settings"
            className="h-7 w-7 rounded-full bg-[var(--systemQuinary)] flex items-center justify-center text-[var(--systemPrimary)] ios-press cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Desktop Ask Neo & Settings */}
        <button
          type="button"
          onClick={onOpenAskNeo}
          className="hidden md:flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-semibold hover:brightness-110 active:scale-95 transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>Ask Neo</span>
        </button>

        <button
          type="button"
          onClick={() => router.push('/settings')}
          className="hidden md:flex p-2 rounded-full bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer transition-colors active:scale-95"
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
