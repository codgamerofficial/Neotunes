'use client';

import React from 'react';

export interface NeoChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  variant?: 'default' | 'accent' | 'cyan' | 'tonal';
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export const NeoChip: React.FC<NeoChipProps> = ({
  selected = false,
  variant = 'default',
  icon,
  className = '',
  children,
  ...props
}) => {
  return (
    <button
      className={`
        px-4 py-2 rounded-full text-xs font-semibold shrink-0 transition-all duration-150 cursor-pointer 
        flex items-center gap-2 select-none border min-h-[36px]
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--keyColor)]/50 active:scale-95
        ${
          selected
            ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border-[var(--keyColor)] shadow-md'
            : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)] border-[var(--border-subtle)] hover:text-[var(--systemPrimary)] hover:bg-[var(--systemQuaternary)]'
        }
        ${className}
      `}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {selected && !icon && (
        <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
      )}
      <span>{children}</span>
    </button>
  );
};

export default NeoChip;
