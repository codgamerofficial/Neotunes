'use client';

import React from 'react';
import Link from 'next/link';
import { LucideIcon } from 'lucide-react';

interface SidebarNavItemProps {
  href?: string;
  onClick?: () => void;
  icon: LucideIcon;
  label: string;
  isActive?: boolean;
  isOpen: boolean;
  isSpecial?: boolean;
  badge?: string | number;
  className?: string;
}

export default function SidebarNavItem({
  href,
  onClick,
  icon: Icon,
  label,
  isActive = false,
  isOpen,
  isSpecial = false,
  badge,
  className = '',
}: SidebarNavItemProps) {
  const baseClasses = `relative flex items-center h-[34px] rounded-[12px] text-[13px] text-left select-none transition-all duration-150 ease-out group outline-none focus-visible:ring-2 focus-visible:ring-[var(--keyColor)]/60 ${isOpen ? 'px-3 gap-2.5 w-full' : 'justify-center w-10 mx-auto'
    } ${isActive
      ? 'bg-[var(--navSidebarSelectedState)] text-[var(--systemPrimary)] font-semibold border border-[rgba(var(--keyColor-rgb),0.22)] shadow-sm'
      : isSpecial
        ? 'text-[var(--systemPrimary)] hover:bg-[var(--systemQuinary)] border border-transparent'
        : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] hover:bg-[var(--systemQuinary)] border border-transparent'
    } ${className}`;

  const content = (
    <>
      {isActive && isOpen && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-full bg-[var(--keyColor)] shadow-[0_0_10px_rgba(var(--keyColor-rgb),0.8)]"
        />
      )}
      <Icon
        className={`w-[17px] h-[17px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${isActive || isSpecial
            ? 'text-[var(--keyColor)]'
            : 'text-[var(--systemSecondary)] group-hover:text-[var(--systemPrimary)]'
          }`}
      />

      {isOpen && (
        <span className={`truncate flex-1 text-left ${isActive ? 'font-semibold' : 'font-medium'}`}>
          {label}
        </span>
      )}

      {isOpen && badge && (
        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold tracking-wide bg-[var(--keyColor)]/12 text-[var(--keyColor)] border border-[var(--keyColor)]/20 shrink-0">
          {badge}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={baseClasses} aria-label={label} title={!isOpen ? label : undefined}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={baseClasses}
      aria-label={label}
      title={!isOpen ? label : undefined}
    >
      {content}
    </button>
  );
}
