'use client';

import React from 'react';

interface GlassPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function GlassPill({ active = false, children, className = '', ...props }: GlassPillProps) {
  return (
    <button
      className={`px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer min-h-[40px] flex items-center justify-center border shrink-0 ${
        active
          ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border-[var(--keyColor)] font-bold shadow-sm'
          : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] border-[var(--border-subtle)] hover:bg-[var(--systemQuaternary)]'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default GlassPill;
