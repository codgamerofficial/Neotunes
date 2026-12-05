'use client';

import React from 'react';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'strong' | 'yellow';
}

export function GlassCard({ children, className = '', variant = 'default', ...props }: GlassCardProps) {
  let baseStyle = 'rounded-2xl border transition-all duration-300 backdrop-blur-md ';
  
  if (variant === 'yellow') {
    baseStyle += 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border-[var(--keyColor)] shadow-lg ';
  } else if (variant === 'strong') {
    baseStyle += 'bg-[var(--surface-elevated)] text-[var(--systemPrimary)] border-[var(--border-subtle)] shadow-xl ';
  } else {
    baseStyle += 'bg-[var(--surface-glass)] text-[var(--systemPrimary)] border-[var(--border-subtle)] shadow-lg ';
  }

  return (
    <div className={`${baseStyle} ${className}`} {...props}>
      {children}
    </div>
  );
}

export default GlassCard;
