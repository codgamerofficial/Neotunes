'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, Compass, Library, Sliders } from 'lucide-react';

export function NeoBottomNav() {
  const pathname = usePathname();

  const isPlayerView = pathname === '/player';
  if (isPlayerView) return null;

  const tabItems = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Browse', href: '/browse', icon: Compass },
    { label: 'Search', href: '/search', icon: Search },
    { label: 'Library', href: '/library', icon: Library },
    { label: 'Studio', href: '/audio', icon: Sliders },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 glass-material border-t border-[var(--labelDivider)] z-40 flex items-center justify-around px-2 pt-1.5 pb-[max(env(safe-area-inset-bottom,6px),6px)] shadow-2xl select-none"
      aria-label="Mobile Bottom Navigation"
    >
      {tabItems.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(item.href + '/');
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 rounded-xl transition-transform active:scale-95 relative ${isActive
                ? 'text-[var(--keyColor)] font-bold'
                : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
          >
            <Icon className="h-[20px] w-[20px]" />
            <span className="text-[10px] tracking-tight">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default NeoBottomNav;
