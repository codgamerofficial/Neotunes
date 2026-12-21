'use client';

import React from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import NeoTuneLogo, { NeoTunesMark } from '../NeoTuneLogo';

interface SidebarHeaderProps {
  isOpen: boolean;
  onToggle: () => void;
  onLogoClick: () => void;
}

export default function SidebarHeader({
  isOpen,
  onToggle,
  onLogoClick,
}: SidebarHeaderProps) {
  return (
    <div
      className={`h-[60px] flex items-center border-b border-[var(--labelDivider)] select-none shrink-0 transition-all duration-200 ${
        isOpen ? 'px-4 justify-between' : 'px-2 justify-center'
      }`}
    >
      {isOpen ? (
        <>
          <div
            onClick={onLogoClick}
            className="cursor-pointer group flex items-center min-w-0"
            title="NeoTunes Home"
          >
            <NeoTuneLogo size="md" showText={true} />
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] transition-all cursor-pointer active:scale-95 shrink-0"
            title="Collapse Sidebar"
            aria-label="Collapse Sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[var(--systemQuaternary)] transition-all cursor-pointer relative group"
          title="Expand Sidebar"
          aria-label="Expand Sidebar"
        >
          <NeoTunesMark size="sm" className="group-hover:opacity-0 transition-opacity duration-150" />
          <PanelLeftOpen className="w-4 h-4 text-[var(--systemPrimary)] absolute opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
        </button>
      )}
    </div>
  );
}
