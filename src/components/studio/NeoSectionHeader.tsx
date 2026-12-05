'use client';

import React from 'react';
import Link from 'next/link';

interface NeoSectionHeaderProps {
  title: string;
  subtitle?: string;
  seeAllHref?: string;
  seeAllLabel?: string;
  className?: string;
}

export function NeoSectionHeader({
  title,
  subtitle,
  seeAllHref,
  seeAllLabel = 'See All',
  className = '',
}: NeoSectionHeaderProps) {
  return (
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-3 ${className}`}>
      <div className="flex items-center gap-2">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--systemPrimary)]">
          {title}
        </h2>
        {subtitle && (
          <span className="text-xs text-[var(--systemSecondary)] font-medium">
            • {subtitle}
          </span>
        )}
      </div>
      {seeAllHref && (
        <Link
          href={seeAllHref}
          className="tab-underline active text-xs font-bold text-[var(--keyColor)] hover:text-[var(--keyColor)] transition-colors px-2 py-1"
        >
          {seeAllLabel}
        </Link>
      )}
    </div>
  );
}

export default NeoSectionHeader;