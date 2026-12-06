'use client';

import React, { useId } from 'react';
import { motion } from 'framer-motion';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

export interface NeoTabsProps<T extends string = string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  className?: string;
  variant?: 'pills' | 'segmented' | 'underline';
}

export function NeoTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className = '',
  variant = 'segmented',
}: NeoTabsProps<T>) {
  const layoutGroupId = useId();

  if (variant === 'underline') {
    return (
      <div className={`flex items-center gap-6 border-b border-[var(--labelDivider)] overflow-x-auto scrollbar-none ${className}`}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`pb-3 text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors relative shrink-0 ${
                isActive ? 'text-[var(--systemPrimary)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
              }`}
            >
              {tab.icon && <span>{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    isActive ? 'bg-[var(--keyColor)]/20 text-[var(--keyColor)]' : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
              {isActive && (
                <motion.span
                  layoutId={`tab-underline-${layoutGroupId}`}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--keyColor)] rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-1 p-1 rounded-full border overflow-x-auto scrollbar-none ${className}`}
      style={{
        backgroundColor: 'var(--surface-glass)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors duration-150 shrink-0 select-none ${
              isActive
                ? 'text-[var(--keyColorText)]'
                : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`tab-pill-${layoutGroupId}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                className="absolute inset-0 rounded-full shadow-sm"
                style={{ backgroundColor: 'var(--keyColorBG)' }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {tab.icon && <span>{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    isActive ? 'bg-black/20 text-current' : 'bg-[var(--systemQuinary)] text-[var(--systemSecondary)]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default NeoTabs;
