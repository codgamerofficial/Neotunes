'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { LucideIcon, Sparkles } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export default function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  const router = useRouter();

  const handleAction = () => {
    if (onAction) onAction();
    else if (actionHref) router.push(actionHref);
  };

  return (
    <div
      className="flex flex-col items-center justify-center p-8 text-center space-y-4 max-w-md mx-auto my-12 border rounded-3xl backdrop-blur-xl"
      style={{
        backgroundColor: 'var(--surface-glass)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--textPrimary)',
      }}
    >
      <div
        className="h-14 w-14 rounded-2xl border flex items-center justify-center shadow-lg"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--keyColor) 14%, transparent)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--keyColor)',
        }}
      >
        <Icon className="h-7 w-7" />
      </div>

      <div className="space-y-1">
        <h3 className="text-base font-black">{title}</h3>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--textSecondary)' }}>
          {description}
        </p>
      </div>

      {actionLabel && (
        <button
          onClick={handleAction}
          className="mt-2 px-5 py-2.5 rounded-full text-xs font-black uppercase tracking-wider hover:scale-105 transition-transform cursor-pointer shadow-lg"
          style={{ backgroundColor: 'var(--keyColor)', color: 'var(--keyOnColor)' }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
