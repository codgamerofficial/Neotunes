'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Radio,
  Users,
  Play,
  Pause,
  SkipForward,
  Copy,
  Check,
  Send,
  Sparkles,
  Activity,
  ArrowLeft,
  RefreshCw,
  Lock,
  Unlock,
  Plus,
} from 'lucide-react';
import { jamSessionManager, JamSession } from '@/services/jamSessionManager';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { MusicSearchService } from '@/services/MusicSearchService';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import { getArtistName } from '@/types';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';

const REACTION_EMOJIS = ['🔥', '💖', '⚡', '🎉', '🎧', '🚀', '🙌', '💯'];

export default function JamRoomPage() {
  const params = useParams();
  const router = useRouter();
  const { showToast } = useToast();
  const roomId = decodeURIComponent((params?.id as string) || 'JAM-NEO-01');

  const displayName = useSettingsStore((s) => s.displayName) || 'Listener';
  const { currentTrack, isPlaying, progress, duration, setPlaying, nextTrack, playTrack, seekTo } =
    usePlaybackStore();

  const [session, setSession] = useState<JamSession | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [queueQuery, setQueueQuery] = useState('');
  const [addingTrack, setAddingTrack] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);
  const [activeTab, setActiveTab] = useState<'chat' | 'queue' | 'members'>('chat');
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: string; emoji: string; x: number }>
  >([]);
  const lastRemoteSyncSigRef = useRef<string>('');
  const latestClockOffsetRef = useRef<number>(0);

  const syncLocalPlayerToRoom = useCallback(
    (s: JamSession, offsetMs: number, forceSeek = false) => {
      if (!s.currentTrack) return;
      const store = usePlaybackStore.getState();
      const trackChanged = store.currentTrack?.id !== s.currentTrack.id;
      const targetSec = jamSessionManager.computeLivePositionMs(s, offsetMs) / 1000;

      if (trackChanged) {
        store.playTrack(s.currentTrack, s.queue.length ? s.queue : [s.currentTrack]);
      }
      if (trackChanged || forceSeek || Math.abs(store.progress - targetSec) > 3.5) {
        store.seekTo(Math.max(0, targetSec));
      }
      if (store.isPlaying !== s.isPlaying) {
        store.setPlaying(s.isPlaying);
      }
    },
    []
  );

  useEffect(() => {
    let mounted = true;
    let unsub: (() => void) | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    (async () => {
      const joined = await jamSessionManager.joinRemoteSession(roomId, displayName);
      if (!mounted) return;
      setSession({ ...joined });

      if (joined.currentTrack) {
        syncLocalPlayerToRoom(joined, 0, true);
      }

      // Calibrate NTP clock offset asynchronously without blocking room header render
      jamSessionManager.estimateServerClockOffset().then(({ offsetMs, rttMs: measuredRtt }) => {
        if (!mounted) return;
        latestClockOffsetRef.current = offsetMs;
        setClockOffsetMs(offsetMs);
        setRttMs(measuredRtt);
      });

      const maybeApplyRemoteState = (incoming: JamSession) => {
        const sig = `${incoming.currentTrack?.id || 'none'}:${incoming.isPlaying ? 1 : 0}:${incoming.anchorServerMs || 0}:${incoming.anchorPosMs ?? incoming.positionMs ?? 0}`;
        if (sig === lastRemoteSyncSigRef.current) return;
        lastRemoteSyncSigRef.current = sig;
        if (incoming.currentTrack) {
          syncLocalPlayerToRoom(incoming, latestClockOffsetRef.current, false);
        }
      };

      lastRemoteSyncSigRef.current = `${joined.currentTrack?.id || 'none'}:${joined.isPlaying ? 1 : 0}:${joined.anchorServerMs || 0}:${joined.anchorPosMs ?? joined.positionMs ?? 0}`;

      unsub = jamSessionManager.subscribe((updated) => {
        if (updated.id === joined.id && mounted) {
          setSession({ ...updated });
          maybeApplyRemoteState(updated);
        }
      });

      pollTimer = setInterval(async () => {
        const latest = await jamSessionManager.fetchRemoteSession(joined.id);
        if (latest && mounted) {
          setSession((prev) => {
            if (!prev || (latest.queueSeq ?? 0) >= (prev.queueSeq ?? 0)) {
              return { ...latest };
            }
            return prev;
          });
          maybeApplyRemoteState(latest);
        }
      }, 3500);
    })();

    return () => {
      mounted = false;
      unsub?.();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [roomId, displayName, syncLocalPlayerToRoom]);

  const handleCopyInviteLink = () => {
    if (!session) return;
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/invite/${session.inviteCode}`
        : session.inviteCode;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    showToast(`Copied invite link (${session.inviteCode})`);
    setTimeout(() => setCopied(false), 2000);
  };

  const isHost =
    session?.hostName?.toLowerCase() === displayName.toLowerCase() ||
    session?.members?.[0]?.name?.toLowerCase() === displayName.toLowerCase();
  const canControlTransport = !session?.hostOnlyControl || isHost;

  const handleTogglePlaySync = async () => {
    if (!session || !canControlTransport) {
      showToast('Host lock is enabled — only the host can alter transport', 'error');
      return;
    }
    const nextPlay = !isPlaying;
    setPlaying(nextPlay);
    const updated = await jamSessionManager.syncPlayback(session.id, {
      currentTrack: currentTrack || session.currentTrack,
      positionMs: Math.round(progress * 1000),
      isPlaying: nextPlay,
    });
    if (updated) setSession({ ...updated });
  };

  const handleResyncClock = async () => {
    if (!session) return;
    const [{ offsetMs, rttMs: latestRtt }, latest] = await Promise.all([
      jamSessionManager.estimateServerClockOffset(),
      jamSessionManager.fetchRemoteSession(session.id),
    ]);
    setClockOffsetMs(offsetMs);
    setRttMs(latestRtt);
    const target = latest || session;
    setSession({ ...target });
    syncLocalPlayerToRoom(target, offsetMs, true);
    showToast(`Resynced to room clock (${latestRtt}ms RTT)`);
  };

  const handleSendEmoji = async (emoji: string) => {
    if (!session) return;
    const id = `fl_${Date.now()}_${Math.random()}`;
    const x = Math.floor(Math.random() * 60) + 20;
    setFloatingReactions((prev) => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2000);
    const updated = await jamSessionManager.pushReaction(session.id, displayName, emoji);
    if (updated) setSession({ ...updated });
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    const updated = await jamSessionManager.pushChatMessage(session.id, displayName, text);
    if (updated) setSession({ ...updated });
  };

  const handleAddSongToRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !queueQuery.trim()) return;
    setAddingTrack(true);
    try {
      const res = await MusicSearchService.searchAll(queueQuery.trim());
      const pick = res.songs[0];
      if (!pick) {
        showToast('No matching track found', 'error');
        return;
      }
      const updated = await jamSessionManager.pushQueueTrack(session.id, pick);
      if (updated) setSession({ ...updated });
      setQueueQuery('');
      showToast(`Queued "${pick.title}" for everyone`);
    } catch {
      showToast('Could not search track for queue', 'error');
    } finally {
      setAddingTrack(false);
    }
  };

  const activeTrack = session?.currentTrack || currentTrack;
  const artistName = activeTrack ? getArtistName(activeTrack.artists || activeTrack.artist) : 'Ready to Queue';
  const albumName = activeTrack
    ? typeof activeTrack.album === 'object' && activeTrack.album
      ? activeTrack.album.name || (activeTrack.album as any).title
      : activeTrack.album || 'Single'
    : 'Pick a song to start synced listening';

  return (
    <FeatureErrorBoundary featureName="Jam Room">
      <div
        className="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto font-sans select-none pb-6"
        style={{ color: 'var(--textPrimary)' }}
      >
        {/* ── ROOM HEADER BAR ── */}
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl border shadow-xl backdrop-blur-xl"
          style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              onClick={() => router.push('/jam')}
              className="p-2.5 rounded-2xl bg-[var(--systemQuinary)] hover:bg-white/10 transition-all cursor-pointer"
              aria-label="Back to Lobby"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>

            <div
              className="p-2.5 rounded-2xl shadow-md shrink-0"
              style={{ backgroundColor: 'var(--keyColor)', color: 'var(--keyOnColor)' }}
            >
              <Radio className="h-5 w-5" />
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black truncate">
                  {session?.roomName || 'Live Jam Session'}
                </h1>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--keyColor) 15%, transparent)',
                    color: 'var(--keyColor)',
                    borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
                  }}
                >
                  LIVE
                </span>
              </div>
              <p className="text-xs truncate font-medium" style={{ color: 'var(--textSecondary)' }}>
                Hosted by {session?.hostName || 'Room Host'} • {session?.genre || 'Music'} • Clock RTT {rttMs}ms ({clockOffsetMs >= 0 ? `+${clockOffsetMs}` : clockOffsetMs}ms offset)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap self-end sm:self-auto shrink-0">
            {isHost && session && (
              <button
                type="button"
                onClick={async () => {
                  const nextLock = !session.hostOnlyControl;
                  const updated = await jamSessionManager.syncPlayback(session.id, { hostOnlyControl: nextLock });
                  if (updated) setSession({ ...updated });
                  showToast(nextLock ? 'Host-only playback control enabled' : 'Anyone can control playback');
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                {session.hostOnlyControl ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {session.hostOnlyControl ? 'Host Locked' : 'Open Controls'}
              </button>
            )}

            <button
              type="button"
              onClick={handleResyncClock}
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-xs font-bold cursor-pointer hover:bg-white/10"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />
              Resync
            </button>

            <button
              onClick={handleCopyInviteLink}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-mono font-bold transition-all cursor-pointer shadow-sm"
              style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />
              ) : (
                <Copy className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />
              )}
              <span>INVITE: {session?.inviteCode || 'LIVE'}</span>
            </button>
          </div>
        </div>

        {/* ── MAIN JAM GRID ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT 2 COLS */}
          <div className="lg:col-span-2 space-y-6">
            <div
              className="relative p-6 sm:p-8 rounded-[32px] border shadow-2xl space-y-6 overflow-hidden backdrop-blur-2xl"
              style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
            >
              {/* Floating Reaction Bubbles */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden z-30">
                {floatingReactions.map((r) => (
                  <div
                    key={r.id}
                    style={{ left: `${r.x}%` }}
                    className="absolute bottom-8 text-3xl animate-[jamFloatUp_1.9s_cubic-bezier(0.22,1,0.36,1)_forwards] drop-shadow-md select-none"
                  >
                    {r.emoji}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--keyColor) 12%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--keyColor) 25%, transparent)',
                    color: 'var(--keyColor)',
                  }}
                >
                  <Activity className="h-3.5 w-3.5 animate-pulse" /> ANCHOR CLOCK SYNC ACTIVE
                </span>

                <div className="flex items-center gap-1.5 text-xs font-mono" style={{ color: 'var(--textSecondary)' }}>
                  <Users className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} />
                  <span>{session?.members.length || 1} tuned in</span>
                </div>
              </div>

              {/* Track Identity + Transport */}
              <div className="flex flex-col sm:flex-row items-center gap-6 z-10 relative">
                <img
                  src={
                    activeTrack?.artworkUrl ||
                    activeTrack?.coverUrl ||
                    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&q=80'
                  }
                  alt="Current Track Artwork"
                  className="h-36 w-36 sm:h-44 sm:w-44 rounded-3xl object-cover shadow-2xl border border-[var(--border-subtle)] shrink-0"
                />

                <div className="space-y-3 text-center sm:text-left min-w-0 flex-1">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                      {activeTrack?.title || 'Waiting for Track'}
                    </h2>
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--keyColor)' }}>
                      {artistName}
                    </p>
                    <p className="text-xs truncate font-medium" style={{ color: 'var(--textSecondary)' }}>
                      {albumName}
                    </p>
                  </div>

                  <div className="flex items-center justify-center sm:justify-start gap-3 pt-1">
                    <button
                      onClick={handleTogglePlaySync}
                      className="h-12 w-12 rounded-full flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer"
                      style={{ backgroundColor: 'var(--keyColor)', color: 'var(--keyOnColor)' }}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? (
                        <Pause className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      onClick={async () => {
                        if (!canControlTransport) return;
                        if (session?.queue?.[0]) {
                          const next = session.queue[0];
                          playTrack(next, session.queue.slice(1));
                          await jamSessionManager.syncPlayback(session.id, {
                            currentTrack: next,
                            positionMs: 0,
                            isPlaying: true,
                          });
                        } else {
                          nextTrack();
                        }
                      }}
                      className="p-3 rounded-full bg-[var(--systemQuinary)] border border-[var(--border-subtle)] hover:bg-white/10 transition-all cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center"
                      aria-label="Next track"
                    >
                      <SkipForward className="h-4 w-4 fill-current" />
                    </button>

                    {currentTrack && session?.currentTrack?.id !== currentTrack.id && (
                      <NeoButton
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          if (!session) return;
                          const updated = await jamSessionManager.syncPlayback(session.id, {
                            currentTrack,
                            positionMs: Math.round(progress * 1000),
                            isPlaying,
                          });
                          if (updated) setSession({ ...updated });
                          showToast(`Broadcast "${currentTrack.title}" to room`);
                        }}
                      >
                        Share My Track
                      </NeoButton>
                    )}
                  </div>

                  {/* Interactive Sync Progress Scrub Bar */}
                  {activeTrack && (
                    <div className="pt-2 space-y-1">
                      <div
                        role="slider"
                        aria-label="Room playback position"
                        aria-valuemin={0}
                        aria-valuemax={duration || activeTrack.duration || 210}
                        aria-valuenow={Math.round(progress)}
                        onClick={async (e) => {
                          if (!canControlTransport || !session) {
                            showToast('Host lock is enabled', 'error');
                            return;
                          }
                          const dur = duration || activeTrack.duration || 210;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                          const targetSec = frac * dur;
                          seekTo(targetSec);
                          const updated = await jamSessionManager.syncPlayback(session.id, {
                            currentTrack: activeTrack,
                            positionMs: Math.round(targetSec * 1000),
                            isPlaying,
                          });
                          if (updated) setSession({ ...updated });
                        }}
                        className="h-1.5 hover:h-2.5 w-full rounded-full bg-white/15 overflow-hidden cursor-pointer transition-all"
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-150"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, (progress / Math.max(1, duration || activeTrack.duration || 210)) * 100)
                            )}%`,
                            backgroundColor: 'var(--keyColor)',
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-mono opacity-65 tabular-nums">
                        <span>
                          {Math.floor(progress / 60)}:{String(Math.floor(progress % 60)).padStart(2, '0')}
                        </span>
                        <span>
                          {Math.floor((duration || activeTrack.duration || 210) / 60)}:
                          {String(Math.floor((duration || activeTrack.duration || 210) % 60)).padStart(2, '0')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Reactions Dock */}
              <div className="pt-4 border-t space-y-2.5 z-10 relative" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--textSecondary)' }}>
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--keyColor)' }} /> Send Live Soundstage Reaction
                  </span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => handleSendEmoji(emoji)}
                      className="p-3 rounded-2xl text-xl transition-all hover:scale-110 active:scale-95 cursor-pointer border shrink-0"
                      style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COL: CHAT, QUEUE & MEMBERS */}
          <div
            className="p-5 sm:p-6 rounded-[32px] border shadow-2xl flex flex-col justify-between space-y-4 min-h-[500px] backdrop-blur-2xl"
            style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1 p-1 rounded-2xl border shrink-0" style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}>
              {(['chat', 'queue', 'members'] as const).map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className="flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: 'var(--keyColor)', color: 'var(--keyOnColor)' }
                        : { color: 'var(--textSecondary)' }
                    }
                  >
                    {tab === 'chat'
                      ? 'Chat'
                      : tab === 'queue'
                        ? `Queue (${session?.queue.length || 0})`
                        : `Listeners (${session?.members.length || 1})`}
                  </button>
                );
              })}
            </div>

            {activeTab === 'chat' && (
              <div className="flex-1 flex flex-col justify-between space-y-4 min-h-0">
                <div className="flex-1 space-y-3 overflow-y-auto max-h-[360px] scrollbar-none pr-1">
                  {(session?.chatMessages || []).map((msg) => (
                    <div key={msg.id} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[11px] font-bold"
                          style={{ color: msg.userId === 'system' ? 'var(--textSecondary)' : 'var(--keyColor)' }}
                        >
                          {msg.userName}
                        </span>
                        <span className="text-[9px] font-mono opacity-60">
                          {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div
                        className="p-2.5 rounded-2xl border text-xs leading-relaxed"
                        style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        {msg.message}
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendChatMessage} className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <input
                    type="text"
                    placeholder={`Message room as ${displayName}...`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl border text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--surface-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--textPrimary)',
                    }}
                  />
                  <NeoButton type="submit" variant="primary" size="sm" disabled={!chatInput.trim()}>
                    <Send className="h-3.5 w-3.5" />
                  </NeoButton>
                </form>
              </div>
            )}

            {activeTab === 'queue' && (
              <div className="flex-1 flex flex-col justify-between space-y-3 min-h-0">
                <div className="flex-1 space-y-2 overflow-y-auto max-h-[340px] scrollbar-none">
                  {session?.queue && session.queue.length > 0 ? (
                    session.queue.map((trk, idx) => (
                      <button
                        key={`${trk.id}_${idx}`}
                        type="button"
                        onClick={async () => {
                          if (!canControlTransport) return;
                          playTrack(trk, session.queue);
                          const updated = await jamSessionManager.syncPlayback(session.id, {
                            currentTrack: trk,
                            positionMs: 0,
                            isPlaying: true,
                          });
                          if (updated) setSession({ ...updated });
                        }}
                        className="w-full text-left flex items-center justify-between p-2.5 rounded-2xl border hover:bg-white/10 cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-bold truncate">{trk.title}</div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--textSecondary)' }}>
                            {getArtistName(trk.artists || trk.artist)}
                          </div>
                        </div>
                        <Play className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--keyColor)' }} />
                      </button>
                    ))
                  ) : (
                    <div className="p-6 text-center space-y-2 rounded-2xl border" style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <Sparkles className="h-6 w-6 mx-auto opacity-60" style={{ color: 'var(--keyColor)' }} />
                      <p className="text-xs" style={{ color: 'var(--textSecondary)' }}>
                        Search below to queue any song for everyone in the room.
                      </p>
                    </div>
                  )}
                </div>

                {(session?.allowGuestQueue !== false || isHost) && (
                  <form onSubmit={handleAddSongToRoom} className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <input
                      type="text"
                      placeholder="Queue a track (title or artist)..."
                      value={queueQuery}
                      onChange={(e) => setQueueQuery(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--surface-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--textPrimary)',
                      }}
                    />
                    <NeoButton type="submit" variant="primary" size="sm" isLoading={addingTrack}>
                      <Plus className="h-3.5 w-3.5" />
                    </NeoButton>
                  </form>
                )}
              </div>
            )}

            {activeTab === 'members' && (
              <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[420px] scrollbar-none">
                {(session?.members || []).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2.5 rounded-2xl border"
                    style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-3">
                      <img src={m.avatarUrl} alt={m.name} className="h-8 w-8 rounded-full object-cover ring-1 ring-white/10" />
                      <div>
                        <div className="text-xs font-bold">{m.name}</div>
                        <div className="text-[10px]" style={{ color: 'var(--textSecondary)' }}>
                          Clock-synced listener
                        </div>
                      </div>
                    </div>
                    {m.isHost && (
                      <span
                        className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--keyColor) 15%, transparent)',
                          color: 'var(--keyColor)',
                          borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
                        }}
                      >
                        HOST
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </FeatureErrorBoundary>
  );
}
