'use client';

import React from 'react';
import { LogOut } from 'lucide-react';
import { Artwork } from '@/components/ui/Artwork';

interface SidebarProfileProps {
  isOpen: boolean;
  user: any;
  onProfileClick: () => void;
  onSignOut: () => void;
}

export default function SidebarProfile({
  isOpen,
  user,
  onProfileClick,
  onSignOut,
}: SidebarProfileProps) {

  const userName =
    user?.user_metadata?.full_name ||
    user?.name ||
    (user?.email ? user.email.split('@')[0] : 'Music Listener');

  const userAvatar =
    user?.user_metadata?.avatar_url ||
    user?.avatar_url ||
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100&q=80';

  if (!isOpen) {
    return (
      <div className="relative flex items-center justify-center py-1 shrink-0 select-none group">
        <button
          type="button"
          onClick={onProfileClick}
          title={`${userName} - View Profile`}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:ring-2 hover:ring-[var(--keyColor)]/60 transition-all cursor-pointer overflow-hidden border border-[var(--border-subtle)]"
          aria-label={`${userName} - View Profile`}
        >
          <Artwork
            source={userAvatar}
            size="small"
            aspectRatio="circle"
            alt={userName}
            type="artist"
            className="w-full h-full object-cover"
          />
        </button>
      </div>
    );
  }

  return (
    <div className="py-1 shrink-0 select-none">
      <div
        onClick={onProfileClick}
        className="p-2 rounded-2xl bg-[var(--systemQuinary)] hover:bg-[var(--systemQuaternary)] border border-[var(--border-subtle)] transition-all duration-150 flex items-center justify-between group cursor-pointer shadow-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Artwork
            source={userAvatar}
            size="small"
            aspectRatio="circle"
            alt={userName}
            type="artist"
            className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0 group-hover:ring-1 group-hover:ring-[var(--keyColor)]/50 transition-all"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[var(--systemPrimary)] group-hover:text-[var(--keyColor)] transition-colors truncate">
              {userName}
            </div>
            <div className="text-[10px] text-[var(--systemSecondary)] font-medium">View Profile</div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSignOut();
          }}
          className="p-1.5 rounded-xl text-[var(--systemSecondary)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
          title="Sign Out"
          aria-label="Sign Out"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
