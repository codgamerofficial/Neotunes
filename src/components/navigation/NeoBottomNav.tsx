'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Home, LayoutGrid, Radio, Library, Search } from 'lucide-react';

export function NeoBottomNav() {
  const pathname = usePathname();

  const isPlayerView = pathname === '/player' || pathname === '/lyrics/stage';
  if (isPlayerView) return null;

  const tabItems = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Explore', href: '/browse', icon: LayoutGrid },
    { label: 'Radio', href: '/radio', icon: Radio },
    { label: 'Library', href: '/library', icon: Library },
    { label: 'Search', href: '/search', icon: Search },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-[max(env(safe-area-inset-bottom,10px),10px)] left-3 right-3 z-40 h-[62px] rounded-full ios-glass-capsule flex items-center px-1.5 select-none"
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
            className={`relative flex-1 h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-colors duration-150 active:scale-95 ${
              isActive
                ? 'text-[var(--systemPrimary)] font-semibold'
                : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId="neoBottomActiveLens"
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                className="absolute inset-0 rounded-full bg-[var(--systemPrimary)]/[0.14] border border-[var(--systemPrimary)]/[0.10] shadow-sm pointer-events-none"
              />
            )}
            <Icon className="relative z-10 h-[19px] w-[19px]" strokeWidth={isActive ? 2.25 : 1.85} />
            <span className="relative z-10 text-[10px] tracking-tight leading-none">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default NeoBottomNav;
