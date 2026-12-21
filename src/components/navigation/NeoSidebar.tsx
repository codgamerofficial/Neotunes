'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Search,
  Compass,
  Library,
  Heart,
  Download,
  History,
  Sparkles,
  BarChart3,
  Sliders,
  Plug,
  Radio,
  Disc3,
  ListMusic,
  Settings,
  Mic2,
} from 'lucide-react';
import SidebarHeader from './sidebar/SidebarHeader';
import SidebarNavItem from './sidebar/SidebarNavItem';
import SidebarProfile from './sidebar/SidebarProfile';

export interface NeoSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onOpenAskNeo: () => void;
  user: any;
  onSignOut: () => void;
}

export function NeoSidebar({
  isOpen,
  onToggle,
  onOpenAskNeo,
  user,
  onSignOut,
}: NeoSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const isRouteActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const primaryNav = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'New & Explore', href: '/browse', icon: Compass },
    { label: 'Search', href: '/search', icon: Search },
  ];

  const libraryNav = [
    { label: 'Library', href: '/library', icon: Library },
    { label: 'Replay Stats', href: '/replay', icon: BarChart3, badge: 'NEW' },
    { label: 'Playlists', href: '/playlists', icon: ListMusic },
    { label: 'Liked Songs', href: '/liked', icon: Heart },
    { label: 'Offline & Local', href: '/downloads', icon: Download },
    { label: 'History', href: '/history', icon: History },
  ];

  const neoEngineNav = [
    { label: 'Kinetic Lyrics', href: '/lyrics', icon: Mic2, badge: 'STAGE' },
    { label: 'Audio Lab & EQ', href: '/audio', icon: Sliders },
    { label: 'Addons / Sources', href: '/addons', icon: Plug },
    { label: 'Listen Together', href: '/jam', icon: Radio, badge: 'LIVE' },
    { label: 'Spotify Import', href: '/spotify', icon: Disc3 },
    { label: 'Settings', href: '/settings', icon: Settings },
  ];

  return (
    <aside
      className={`hidden md:flex flex-col md:h-[calc(100%-24px)] md:my-3 md:ml-3 md:rounded-[26px] neo-floating-rail border border-[var(--border-subtle)] select-none shrink-0 relative z-30 transition-[width] duration-200 ease-out overflow-hidden ${isOpen ? 'w-[244px]' : 'w-[72px]'
        }`}
      aria-label="Sidebar Navigation"
    >
      <SidebarHeader
        isOpen={isOpen}
        onToggle={onToggle}
        onLogoClick={() => router.push('/')}
      />

      <div className="flex-1 min-h-0 py-2 px-2.5 flex flex-col gap-2 overflow-y-auto overflow-x-hidden scrollbar-none">
        <nav className="flex flex-col gap-0.5 shrink-0" aria-label="Discover">
          {primaryNav.map((item) => (
            <SidebarNavItem
              key={item.href}
              href={item.href}
              icon={item.icon}
              label={item.label}
              isOpen={isOpen}
              isActive={isRouteActive(item.href)}
            />
          ))}
        </nav>

        <div className="shrink-0">
          {isOpen ? (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--systemTertiary)]">
              Library
            </div>
          ) : (
            <div className="mx-auto w-6 h-[1px] bg-[var(--labelDivider)] my-1" />
          )}
          <nav className="flex flex-col gap-0.5" aria-label="Library">
            {libraryNav.map((item) => (
              <SidebarNavItem
                key={item.href}
                href={item.href}
                icon={item.icon}
                label={item.label}
                badge={item.badge}
                isOpen={isOpen}
                isActive={isRouteActive(item.href)}
              />
            ))}
          </nav>
        </div>

        <div className="shrink-0">
          {isOpen ? (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--systemTertiary)]">
              Studio &amp; Sources
            </div>
          ) : (
            <div className="mx-auto w-6 h-[1px] bg-[var(--labelDivider)] my-1" />
          )}
          <nav className="flex flex-col gap-0.5" aria-label="Studio & Sources">
            <SidebarNavItem
              onClick={onOpenAskNeo}
              icon={Sparkles}
              label="Ask Neo AI"
              isOpen={isOpen}
              isSpecial={true}
              badge="AI"
            />
            {neoEngineNav.map((item) => (
              <SidebarNavItem
                key={item.href}
                href={item.href}
                icon={item.icon}
                label={item.label}
                badge={item.badge}
                isOpen={isOpen}
                isActive={isRouteActive(item.href)}
              />
            ))}
          </nav>
        </div>
      </div>

      <div className="px-2.5 py-2 border-t border-[var(--labelDivider)] shrink-0">
        <SidebarProfile
          isOpen={isOpen}
          user={user}
          onProfileClick={() => router.push('/profile')}
          onSignOut={onSignOut}
        />
      </div>
    </aside>
  );
}

export default NeoSidebar;
