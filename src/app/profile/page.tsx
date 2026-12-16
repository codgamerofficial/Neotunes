'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  User, 
  Clock, 
  Music, 
  Edit2, 
  Sparkles, 
  Heart, 
  Check, 
  X, 
  LogOut, 
  Share2, 
  Settings as SettingsIcon,
  Play,
  Trash2,
} from 'lucide-react';
import { createClientBrowser } from '@/lib/supabase-browser';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { Artwork } from '@/components/ui/Artwork';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import { NeoTabs, TabItem } from '@/components/ui/NeoTabs';
import { useToast } from '@/components/ui/NeoToast';
import { normalizeTrack } from '@/services/normalizeTrack';
import { listeningStatsService, type ReplaySummary } from '@/services/neocore/listeningStats';
import { likedSongsService } from '@/services/likedSongsService';

export default function ProfilePage() {
  const router = useRouter();
  const { history, playTrack, clearHistory } = usePlaybackStore();
  const { showToast } = useToast();
  const { 
    displayName, 
    username, 
    bio, 
    avatarUrl, 
    updateProfile,
  } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'liked'>('overview');
  const [isEditing, setIsEditing] = useState(false);
  const [replaySummary, setReplaySummary] = useState<ReplaySummary | null>(null);
  const [likedCount, setLikedCount] = useState(0);

  // Edit form state
  const [editName, setEditName] = useState(displayName || 'Music Listener');
  const [editUsername, setEditUsername] = useState(username || 'listener');
  const [editBio, setEditBio] = useState(bio || 'Music listener & sound explorer');
  const [editAvatar, setEditAvatar] = useState(avatarUrl || '');

  useEffect(() => {
    setEditName(displayName || 'Music Listener');
    setEditUsername(username || 'listener');
    setEditBio(bio || 'Music listener & sound explorer');
    setEditAvatar(avatarUrl || '');
  }, [displayName, username, bio, avatarUrl]);

  useEffect(() => {
    let alive = true;
    const refreshStats = () => {
      listeningStatsService.getSummary('all').then((s) => {
        if (alive) setReplaySummary(s);
      }).catch(() => {});
      likedSongsService.getLikedTracks().then((list) => {
        if (alive) setLikedCount(list.length);
      }).catch(() => {});
    };
    refreshStats();

    window.addEventListener('neotunes_liked_change', refreshStats);
    return () => {
      alive = false;
      window.removeEventListener('neotunes_liked_change', refreshStats);
    };
  }, []);

  const handleSaveProfile = () => {
    updateProfile({
      displayName: editName,
      username: editUsername,
      bio: editBio,
      avatarUrl: editAvatar,
    });
    const supabase = createClientBrowser();
    supabase.auth
      .updateUser({
        data: {
          full_name: editName.trim(),
          avatar_url: editAvatar.trim(),
        },
      })
      .catch(() => {});
    setIsEditing(false);
    showToast('Profile updated successfully!');
  };

  const handleSignOut = async () => {
    try {
      const { setPlaying } = usePlaybackStore.getState();
      setPlaying(false);
      const supabase = createClientBrowser();
      await supabase.auth.signOut();
    } catch (e) {
      console.warn('Supabase signout error:', e);
    }
    localStorage.removeItem('neotunes_user');
    router.push('/welcome');
  };

  const handleShareProfile = async () => {
    const text = `${displayName || 'Music Listener'} (@${username || 'listener'}) on NeoTunes — ${totalTracksPlayed} tracks played (${listeningTimeDisplay}), ${likedCount} liked songs!`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: `${displayName || 'NeoTunes'} Profile`, text, url: window.location.href }).catch(() => {});
    } else {
      try {
        await navigator.clipboard?.writeText(text);
      } catch {}
      showToast('Profile summary copied to clipboard');
    }
  };

  const topReplayTrack = replaySummary?.topTracks?.[0] || null;
  const topReplayArtist = replaySummary?.topArtists?.[0] || null;

  const normalizedHistory = history.map(normalizeTrack);
  const totalTracksPlayed = replaySummary?.totalPlays || history.length;
  const totalMinutesReal = replaySummary ? Math.round(replaySummary.totalMs / 60000) : 0;
  const listeningTimeDisplay =
    totalMinutesReal >= 60
      ? `${(totalMinutesReal / 60).toFixed(1)}h`
      : `${totalMinutesReal}m`;

  const profileTabs: TabItem<'overview' | 'history' | 'liked'>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'history', label: 'History', count: history.length },
    { id: 'liked', label: 'Liked Songs' },
  ];

  return (
    <FeatureErrorBoundary featureName="Profile">
      <div className="p-4 sm:p-6 md:p-8 space-y-6 text-[var(--systemPrimary)] font-sans select-none max-w-5xl mx-auto pb-6">
        
        {/* ── 1. PROFILE IDENTITY HERO CARD ── */}
        <div className="relative rounded-3xl bg-gradient-to-r from-[var(--surface-elevated)] via-[var(--surface-glass)] to-[var(--pageBG)] border border-[var(--border-subtle)] p-6 sm:p-8 overflow-hidden shadow-2xl flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
          <Artwork
            source={avatarUrl || editAvatar}
            size="large"
            aspectRatio="circle"
            alt={displayName || 'User Avatar'}
            type="artist"
            className="w-28 h-28 sm:w-36 sm:h-36 rounded-full object-cover border-2 border-white/15 shadow-2xl shrink-0"
          />

          <div className="space-y-2 min-w-0 flex-1">
            <span className="text-[10px] font-mono font-bold text-[var(--keyColor)] uppercase tracking-wider px-2.5 py-1 rounded-full bg-[var(--keyColor)]/10 border border-[var(--keyColor)]/25 inline-block">
              LISTENER PROFILE
            </span>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--systemPrimary)] tracking-tight">
              {displayName || 'Music Listener'}
            </h1>

            <p className="text-xs font-mono text-[#00E5FF]">
              @{username || 'listener'}
            </p>

            <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed max-w-md">
              {bio || 'Sound enthusiast discovering music on NeoTunes.'}
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <NeoButton
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(!isEditing)}
              >
                <Edit2 className="h-3.5 w-3.5" /> Edit Profile
              </NeoButton>

              <NeoButton
                variant="secondary"
                size="sm"
                onClick={() => router.push('/settings')}
              >
                <SettingsIcon className="h-3.5 w-3.5" /> Settings
              </NeoButton>

              <NeoButton
                variant="outline"
                size="sm"
                onClick={handleShareProfile}
              >
                <Share2 className="h-3.5 w-3.5" /> Share Profile
              </NeoButton>

              <NeoButton
                variant="danger"
                size="sm"
                onClick={handleSignOut}
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </NeoButton>
            </div>
          </div>
        </div>

        {/* ── 2. EDIT PROFILE FORM DRAWER/CARD (If Editing) ── */}
        {isEditing && (
          <NeoCard className="p-6 space-y-4 bg-[var(--surface-glass)] border-[var(--border-subtle)] shadow-xl">
            <h3 className="text-sm font-bold text-[var(--systemPrimary)] flex items-center gap-2">
              <Edit2 className="h-4 w-4 text-[var(--keyColor)]" /> Edit Profile Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--systemSecondary)]">Display Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-xs outline-none focus:border-[var(--keyColor)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--systemSecondary)]">Username</label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-xs outline-none focus:border-[var(--keyColor)]"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[var(--systemSecondary)]">Avatar Image URL</label>
                <input
                  type="url"
                  value={editAvatar}
                  onChange={(e) => setEditAvatar(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-xs outline-none focus:border-[var(--keyColor)]"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold text-[var(--systemSecondary)]">Bio</label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] text-[var(--systemPrimary)] text-xs outline-none focus:border-[var(--keyColor)] resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <NeoButton variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
                Cancel
              </NeoButton>
              <NeoButton variant="primary" size="sm" onClick={handleSaveProfile}>
                Save Changes
              </NeoButton>
            </div>
          </NeoCard>
        )}

        {/* ── 3. REAL LISTENING STATISTICS ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <NeoCard className="p-4 space-y-1 text-center">
            <div className="text-xl sm:text-2xl font-black text-[var(--keyColor)] font-mono">
              {totalTracksPlayed}
            </div>
            <div className="text-xs text-[var(--systemSecondary)] font-semibold">Tracks Played</div>
          </NeoCard>

          <NeoCard className="p-4 space-y-1 text-center">
            <div className="text-xl sm:text-2xl font-black text-[#00E5FF] font-mono">
              {listeningTimeDisplay}
            </div>
            <div className="text-xs text-[var(--systemSecondary)] font-semibold">Listening Time</div>
          </NeoCard>

          <NeoCard
            className="p-4 space-y-1 text-center col-span-2 sm:col-span-1 cursor-pointer hover:border-[var(--keyColor)]/40 transition-colors"
            onClick={() => router.push('/liked')}
          >
            <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">
              {likedCount}
            </div>
            <div className="text-xs text-[var(--systemSecondary)] font-semibold">Liked Songs</div>
          </NeoCard>
        </div>

        {/* ── 3B. TOP ARTIST & SONG SPOTLIGHT (FROM REPLAY STATS) ── */}
        {(topReplayTrack || topReplayArtist) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {topReplayArtist && (
              <NeoCard
                className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:border-[var(--keyColor)]/40 transition-colors"
                onClick={() => router.push(`/artists/${encodeURIComponent(topReplayArtist.name)}`)}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[var(--keyColor)]">
                    Most Played Artist
                  </div>
                  <div className="text-base font-extrabold text-[var(--systemPrimary)] truncate mt-0.5">
                    {topReplayArtist.name}
                  </div>
                  <div className="text-xs text-[var(--systemSecondary)] mt-0.5">
                    {topReplayArtist.plays} plays
                  </div>
                </div>
                <Sparkles className="h-5 w-5 text-[var(--keyColor)] shrink-0" />
              </NeoCard>
            )}

            {topReplayTrack && (
              <NeoCard
                className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:border-[#00E5FF]/40 transition-colors"
                onClick={() => router.push('/replay')}
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#00E5FF]">
                    Top Track on Repeat
                  </div>
                  <div className="text-base font-extrabold text-[var(--systemPrimary)] truncate mt-0.5">
                    {topReplayTrack.title}
                  </div>
                  <div className="text-xs text-[var(--systemSecondary)] truncate mt-0.5">
                    {topReplayTrack.artist} • {topReplayTrack.plays} plays
                  </div>
                </div>
                <Music className="h-5 w-5 text-[#00E5FF] shrink-0" />
              </NeoCard>
            )}
          </div>
        )}

        {/* ── 4. PROFILE TABS & RECENT HISTORY ── */}
        <div className="space-y-4 pt-2">
          <NeoTabs
            tabs={profileTabs}
            activeTab={activeTab}
            onChange={(tab) => {
              if (tab === 'liked') router.push('/liked');
              else setActiveTab(tab);
            }}
          />

          {activeTab === 'history' || activeTab === 'overview' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--systemSecondary)]">
                  Recent Listening History ({history.length})
                </h3>

                {history.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (normalizedHistory[0]) playTrack(normalizedHistory[0], normalizedHistory);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-[11px] font-bold cursor-pointer hover:opacity-90 transition-opacity"
                    >
                      <Play className="h-3 w-3 fill-current" /> Play Mix
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearHistory();
                        showToast('Listening history cleared');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/10 text-red-400 border border-red-500/20 text-[11px] font-semibold cursor-pointer hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" /> Clear
                    </button>
                  </div>
                )}
              </div>

              {history.length === 0 ? (
                <NeoEmptyState
                  icon={Clock}
                  title="No listening history yet"
                  description="Tracks you listen to will automatically appear here."
                  actionText="Explore Music"
                  onAction={() => router.push('/browse')}
                />
              ) : (
                <div className="space-y-1">
                  {normalizedHistory.slice(0, 10).map((trk, idx) => (
                    <NeoTrackRow
                      key={`${trk.id}_${idx}`}
                      track={trk}
                      index={idx}
                      showIndex={true}
                      playlistContext={normalizedHistory}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>

      </div>
    </FeatureErrorBoundary>
  );
}
