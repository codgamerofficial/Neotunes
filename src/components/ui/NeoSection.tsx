'use client';

import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface NeoSectionProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actionText?: string;
  onAction?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const NeoSection: React.FC<NeoSectionProps> = ({
  title,
  subtitle,
  icon,
  actionText,
  onAction,
  children,
  className = '',
}) => {
  return (
    <section className={`space-y-3.5 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && <span className="text-[var(--keyColor)] shrink-0">{icon}</span>}
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--systemPrimary)] tracking-tight">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[var(--systemSecondary)] mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        {actionText && onAction && (
          <button
            onClick={onAction}
            className="text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] flex items-center gap-1 transition-colors cursor-pointer shrink-0 py-1"
          >
            <span>{actionText}</span>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--keyColor)]" />
          </button>
        )}
      </div>

      <div>{children}</div>
    </section>
  );
};

export default NeoSection;
