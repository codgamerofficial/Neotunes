'use client';

import React from 'react';
import { Music } from 'lucide-react';
import { NeoButton } from './NeoButton';

export interface NeoEmptyStateProps {
  icon?: any;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const NeoEmptyState: React.FC<NeoEmptyStateProps> = ({
  icon: Icon = Music,
  title,
  description,
  actionText,
  onAction,
  className = '',
}) => {
  return (
    <div className={`p-8 sm:p-12 text-center rounded-3xl apple-glass-card flex flex-col items-center justify-center space-y-4 max-w-md mx-auto my-6 select-none ${className}`}>
      <div className="p-4 rounded-2xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--keyColor)] shadow-sm">
        <Icon className="h-8 w-8" />
      </div>

      <div className="space-y-1 text-center">
        <h3 className="text-base sm:text-lg font-bold text-[var(--systemPrimary)] tracking-tight">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed max-w-xs">
          {description}
        </p>
      </div>

      {actionText && onAction && (
        <NeoButton variant="primary" size="sm" onClick={onAction} className="mt-2">
          {actionText}
        </NeoButton>
      )}
    </div>
  );
};

export default NeoEmptyState;
