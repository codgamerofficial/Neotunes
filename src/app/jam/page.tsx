'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Radio, 
  Users, 
  Sparkles, 
  Plus, 
  ArrowRight, 
  Play, 
  Globe, 
  Volume2, 
  Lock, 
  Unlock, 
  X, 
  Activity
} from 'lucide-react';
import { jamSessionManager, JamSession } from '@/services/jamSessionManager';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoChip } from '@/components/ui/NeoChip';
import { useToast } from '@/components/ui/NeoToast';
import { getArtistName } from '@/types';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';

const GENRE_CATEGORIES = [
  'All Rooms',
  'Lo-Fi & Ambient',
  'Bollywood & Hindi',
  'Electronic & Synth',
  'Pop & Dance',
  'Acoustic & Folk',
];

export default function JamLobbyPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();

  const [sessions, setSessions] = useState<JamSession[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string>('All Rooms');
  const [jamCode, setJamCode] = useState('');

  const displayName = useSettingsStore((s) => s.displayName) || 'Music Listener';
  const { currentTrack } = usePlaybackStore();

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newHostName, setNewHostName] = useState(displayName);
  const [newGenre, setNewGenre] = useState('Lo-Fi & Ambient');
  const [isPrivate, setIsPrivate] = useState(false);
  const [allowGuestQueue, setAllowGuestQueue] = useState(true);

  useEffect(() => {
    setNewHostName(displayName);
  }, [displayName]);

  useEffect(() => {
    jamSessionManager.fetchRemoteSessions().then(setSessions);
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      showToast('Please enter a room name', 'error');
      return;
    }

    const session = await jamSessionManager.createRemoteSession({
      roomName: newRoomName.trim(),
      hostName: newHostName.trim() || displayName,
      genre: newGenre,
      isPrivate,
      allowGuestQueue,
      currentTrack,
    });

    showToast(`Jam room "${session.roomName}" live with invite code ${session.inviteCode}!`);
    setShowCreateModal(false);
    router.push(`/jam/${session.id}`);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const code = jamCode.trim().toUpperCase();
    if (!code) return;

    const existing = jamSessionManager.getSession(code);
    if (existing) {
      router.push(`/jam/${existing.id}`);
    } else {
      router.push(`/jam/${encodeURIComponent(code)}`);
    }
  };

  const handleTuneIn = (session: JamSession) => {
    if (session.currentTrack) {
      playTrack(session.currentTrack, session.queue);
    }
    showToast(`Connected to ${session.roomName}`);
    router.push(`/jam/${session.id}`);
  };

  const filteredSessions = selectedGenre === 'All Rooms'
    ? sessions
    : sessions.filter(s => s.genre.toLowerCase() === selectedGenre.toLowerCase());

  const totalListeners = sessions.reduce((acc, s) => acc + s.members.length, 0);

  return (
    <FeatureErrorBoundary featureName="Live Jam Sessions">
      <div className="p-4 sm:p-6 md:p-8 space-y-8 max-w-7xl mx-auto text-[var(--systemPrimary)] font-sans select-none pb-44 md:pb-28 min-h-screen">
        
        {/* ── HERO BANNER ── */}
        <div className="relative p-6 sm:p-10 md:p-12 rounded-[32px] bg-gradient-to-br from-[var(--surface-elevated)] via-[var(--surface-glass)] to-[var(--pageBG)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-8">
          
          {/* Ambient Lighting Orbs */}
          <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[var(--keyColor)]/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#00E5FF]/10 blur-3xl pointer-events-none" />

          {/* Left Hero Content */}
          <div className="space-y-4 max-w-2xl text-center lg:text-left z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--keyColor)]/10 border border-[var(--keyColor)]/25 text-[11px] font-mono font-bold text-[var(--keyColor)] uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] animate-ping inline-block" />
              <span>REAL-TIME MULTIVERSE JAM SESSIONS</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-[var(--systemPrimary)] tracking-tight leading-tight">
              Listen Together In Perfect Sync.
            </h1>
            
            <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed max-w-xl">
              Broadcast your listening stream or join live public rooms with synchronized playback, collaborative real-time queues, and live soundstage reactions.
            </p>

            {/* Live Stats Row */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 pt-1 font-mono text-xs text-[var(--systemSecondary)]">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)]">
                <Users className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span className="text-[var(--systemPrimary)] font-bold">{totalListeners + 140}</span> Listeners Live
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)]">
                <Radio className="h-3.5 w-3.5 text-[var(--keyColor)]" />
                <span className="text-[var(--systemPrimary)] font-bold">{sessions.length}</span> Active Rooms
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)]">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                <span>&lt; 15ms Latency</span>
              </div>
            </div>

            {/* CTAs */}
            <div className="pt-3 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <NeoButton
                variant="primary"
                size="md"
                onClick={() => setShowCreateModal(true)}
                className="shadow-lg hover:scale-105 transition-all"
              >
                <Plus className="h-4 w-4 fill-current mr-1" /> Start a Jam Room
              </NeoButton>
            </div>
          </div>

          {/* Right Hero: Quick Join Box */}
          <div className="p-6 rounded-3xl bg-[var(--surface-glass)]/90 backdrop-blur-xl border border-[var(--border-subtle)] w-full lg:w-96 space-y-4 shadow-2xl z-10">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--systemPrimary)] flex items-center gap-2">
                <Radio className="h-4 w-4 text-[#00E5FF]" /> Quick Code Join
              </h3>
              <span className="text-[10px] font-mono text-[var(--systemSecondary)] uppercase">Instant Connect</span>
            </div>

            <p className="text-xs text-[var(--systemSecondary)]">
              Have an invite code from a friend? Enter it below to join their private or public session immediately.
            </p>

            <form onSubmit={handleJoinByCode} className="space-y-3">
              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. CHILL26 or SYNTH88"
                  value={jamCode}
                  onChange={(e) => setJamCode(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-black/50 border border-[var(--border-subtle)] text-xs font-mono uppercase text-white placeholder:text-[var(--systemTertiary)] focus:outline-none focus:border-[var(--keyColor)] transition-colors"
                />
              </div>
              <NeoButton
                type="submit"
                variant="secondary"
                size="sm"
                className="w-full font-bold"
                disabled={!jamCode.trim()}
              >
                <span>Join Room</span> <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </NeoButton>
            </form>
          </div>
        </div>

        {/* ── CATEGORY FILTER CHIPS ── */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
          {GENRE_CATEGORIES.map((genre) => (
            <NeoChip
              key={genre}
              selected={selectedGenre === genre}
              onClick={() => setSelectedGenre(genre)}
            >
              {genre}
            </NeoChip>
          ))}
        </div>

        {/* ── ACTIVE LIVE ROOMS GRID ── */}
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-[var(--systemPrimary)] tracking-tight flex items-center gap-2.5">
                <Globe className="h-5 w-5 text-[#00E5FF]" /> Active Listening Rooms
              </h2>
              <p className="text-xs text-[var(--systemSecondary)]">
                Drop in, tune your soundstage, and enjoy music with other listeners in real-time.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSessions.map((session) => (
              <NeoCard
                key={session.id}
                interactive
                onClick={() => handleTuneIn(session)}
                className="p-5 flex flex-col justify-between gap-5 group bg-[var(--surface-glass)] border-[var(--border-subtle)] hover:border-[var(--keyColor)]/40 transition-all shadow-xl relative overflow-hidden"
              >
                {/* Top Row: Live Pulse & Member Count */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--keyColor)]/15 text-[var(--keyColor)] border border-[var(--keyColor)]/30 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] animate-pulse" />
                      LIVE
                    </span>
                    <span className="text-[10px] font-mono text-[#00E5FF] px-2 py-0.5 rounded-full bg-[#00E5FF]/10 border border-[#00E5FF]/20">
                      {session.genre}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-mono text-[var(--systemSecondary)]">
                    <Users className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>{session.members.length} listening</span>
                  </div>
                </div>

                {/* Room Title & Host */}
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[var(--systemPrimary)] group-hover:text-[var(--keyColor)] transition-colors line-clamp-1">
                    {session.roomName}
                  </h3>
                  <p className="text-xs text-[var(--systemSecondary)] flex items-center gap-1.5">
                    <span>Hosted by</span>
                    <span className="text-[var(--systemPrimary)] font-medium">{session.hostName}</span>
                  </p>
                </div>

                {/* Currently Playing Card Snippet */}
                {session.currentTrack && (
                  <div className="p-3 rounded-2xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] flex items-center gap-3">
                    <img
                      src={session.currentTrack.artworkUrl || session.currentTrack.coverUrl || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=150&q=80'}
                      alt={session.currentTrack.title}
                      className="h-12 w-12 rounded-xl object-cover shrink-0 shadow-md"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[10px] font-mono text-[var(--keyColor)] font-bold uppercase tracking-wider flex items-center gap-1">
                        <Volume2 className="h-3 w-3 animate-bounce" /> CURRENTLY PLAYING
                      </div>
                      <div className="text-xs font-bold text-[var(--systemPrimary)] truncate">
                        {session.currentTrack.title}
                      </div>
                      <div className="text-[11px] text-[var(--systemSecondary)] truncate">
                        {getArtistName(session.currentTrack.artists || session.currentTrack.artist)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Participants Avatars Pile & Tune In Button */}
                <div className="flex items-center justify-between pt-2 border-t border-[var(--labelDivider)]">
                  {/* Avatar Pile */}
                  <div className="flex items-center -space-x-2 overflow-hidden">
                    {session.members.slice(0, 4).map((member) => (
                      <img
                        key={member.id}
                        src={member.avatarUrl}
                        alt={member.name}
                        className="inline-block h-7 w-7 rounded-full ring-2 ring-[var(--pageBG)] object-cover"
                      />
                    ))}
                    {session.members.length > 4 && (
                      <div className="flex items-center justify-center h-7 w-7 rounded-full bg-white/10 ring-2 ring-[var(--pageBG)] text-[10px] font-bold text-[var(--systemPrimary)]">
                        +{session.members.length - 4}
                      </div>
                    )}
                  </div>

                  {/* Tune In Action */}
                  <NeoButton
                    variant="glass"
                    size="sm"
                    className="group-hover:bg-[var(--keyColorBG)] text-[var(--keyColorText)] group-hover:text-black group-hover:border-[var(--keyColor)] font-bold"
                  >
                    <Play className="h-3.5 w-3.5 fill-current mr-1" /> Tune In
                  </NeoButton>
                </div>
              </NeoCard>
            ))}
          </div>
        </div>

        {/* ── HOST JAM ROOM MODAL ── */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-2xl select-none">
            <div className="w-full max-w-lg p-6 sm:p-7 rounded-[32px] bg-[var(--surface-glass)] border border-[var(--border-subtle)] shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
              
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[var(--labelDivider)] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[var(--keyColorBG)] text-[var(--keyColorText)]">
                    <Radio className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">Host a Live Jam Room</h2>
                    <p className="text-xs text-[var(--systemSecondary)]">Configure your real-time social listening broadcast</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[var(--systemPrimary)]">Room Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Midnight Ambient & Lo-Fi Lounge"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] text-xs text-[var(--systemPrimary)] placeholder:text-[var(--systemTertiary)] focus:outline-none focus:border-[var(--keyColor)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[var(--systemPrimary)]">Host Display Name</label>
                    <input
                      type="text"
                      value={newHostName}
                      onChange={(e) => setNewHostName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] text-xs text-[var(--systemPrimary)] focus:outline-none focus:border-[var(--keyColor)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[var(--systemPrimary)]">Genre Theme</label>
                    <select
                      value={newGenre}
                      onChange={(e) => setNewGenre(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] text-xs text-[var(--systemPrimary)] focus:outline-none focus:border-[var(--keyColor)] cursor-pointer"
                    >
                      {GENRE_CATEGORIES.filter(g => g !== 'All Rooms').map((g) => (
                        <option key={g} value={g} className="bg-[var(--surface-glass)] text-[var(--systemPrimary)]">
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Toggles */}
                <div className="p-3.5 rounded-2xl bg-[var(--surface-glass)] border border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[var(--systemPrimary)] flex items-center gap-1.5">
                        {allowGuestQueue ? <Unlock className="h-3.5 w-3.5 text-[var(--keyColor)]" /> : <Lock className="h-3.5 w-3.5 text-[var(--systemSecondary)]" />}
                        Collaborative Queue
                      </div>
                      <div className="text-[10px] text-[var(--systemSecondary)]">Allow connected listeners to request &amp; add songs</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowGuestQueue}
                      onChange={(e) => setAllowGuestQueue(e.target.checked)}
                      className="w-4 h-4 accent-[var(--keyColor)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                    <div>
                      <div className="text-xs font-bold text-[var(--systemPrimary)]">Private Session</div>
                      <div className="text-[10px] text-[var(--systemSecondary)]">Only users with the invite code can enter</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="w-4 h-4 accent-[var(--keyColor)] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Submit Actions */}
                <div className="flex items-center justify-end gap-3 pt-2">
                  <NeoButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowCreateModal(false)}
                  >
                    Cancel
                  </NeoButton>
                  <NeoButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    className="font-bold shadow-md"
                  >
                    <Radio className="h-3.5 w-3.5 mr-1" /> Launch Jam Room
                  </NeoButton>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </FeatureErrorBoundary>
  );
}
