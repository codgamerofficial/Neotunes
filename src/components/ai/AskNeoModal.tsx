'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Send,
  X,
  Play,
  Pause,
  Bot,
  Loader2,
  Plus,
  Check,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  Music,
  Headphones,
  ListMusic,
  Sliders,
  Disc3,
} from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { NeoAssistant, NeoAssistantResponse, PendingActionInfo } from '@/services/NeoAssistant';
import { Artwork } from '@/components/ui/Artwork';
import { NeoButton } from '@/components/ui/NeoButton';
import { Track, getArtistName } from '@/types';
import { resolveArtwork } from '@/utils/artwork';

interface AskNeoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export type NeoStateType = 'idle' | 'thinking' | 'responding' | 'success' | 'error';

interface ChatMessage {
  id: string;
  sender: 'user' | 'neo';
  text: string;
  tracks?: Track[];
  executedTools?: Array<{ name: string; source: string; success: boolean }>;
  pendingAction?: PendingActionInfo | null;
  tags?: string[];
  suggestedPrompts?: string[];
  isError?: boolean;
  latencyMs?: number;
}

interface StarterAction {
  label: string;
  subtitle: string;
  prompt: string;
  icon: React.ReactNode;
}

const STARTER_ACTIONS: StarterAction[] = [
  {
    label: 'Now Playing',
    subtitle: 'Inspect active track & audio route',
    prompt: 'What track is currently playing?',
    icon: <Disc3 className="w-4 h-4" />,
  },
  {
    label: 'Bengali Acoustic',
    subtitle: 'Play warm unplugged Bengali songs',
    prompt: 'Play Bengali acoustic melodies',
    icon: <Music className="w-4 h-4" />,
  },
  {
    label: 'Calm Acoustic',
    subtitle: 'Relaxing late-night listening mix',
    prompt: 'Play relaxing calm acoustic tracks',
    icon: <Headphones className="w-4 h-4" />,
  },
  {
    label: 'Workout Mix',
    subtitle: 'Build a high energy workout playlist',
    prompt: 'Create a high energy workout playlist',
    icon: <ListMusic className="w-4 h-4" />,
  },
  {
    label: 'Fresh Picks',
    subtitle: 'Discover trending tracks on NeoTunes',
    prompt: 'Recommend something fresh from NeoTunes',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    label: 'Studio Sound',
    subtitle: 'Tune Smart DJ & Spatial DSP',
    prompt: 'Enable Smart DJ mix',
    icon: <Sliders className="w-4 h-4" />,
  },
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 'initial_1',
  sender: 'neo',
  text: "Hi! I'm Neo, your personal music copilot. Ask me to play songs, craft smart playlists, inspect your queue, or tune studio audio DSP.",
};

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '3:30';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export default function AskNeoModal({ isOpen, onClose }: AskNeoModalProps) {
  const { currentTrack, isPlaying, setPlaying, playTrack, addToQueue } = usePlaybackStore();

  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [inputValue, setInputValue] = useState('');
  const [neoState, setNeoState] = useState<NeoStateType>('idle');
  const [activeToolProgress, setActiveToolProgress] = useState('');
  const [queuedTrackIds, setQueuedTrackIds] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 120);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, neoState]);

  const handleResetChat = () => {
    setMessages([{ ...INITIAL_MESSAGE, id: `initial_${Date.now()}` }]);
    setNeoState('idle');
    setActiveToolProgress('');
    setInputValue('');
    inputRef.current?.focus();
  };

  const handleSend = useCallback(
    async (customPrompt?: string) => {
      const query = (customPrompt || inputValue).trim();
      if (!query || neoState === 'thinking') return;

      const userMsg: ChatMessage = {
        id: `usr_${Date.now()}`,
        sender: 'user',
        text: query,
      };

      setMessages((prev) => [...prev, userMsg]);
      if (!customPrompt) setInputValue('');
      setNeoState('thinking');
      setActiveToolProgress('Checking catalog & active player state...');

      try {
        const response: NeoAssistantResponse = await NeoAssistant.handleUserPrompt(query, messages);

        const neoMsg: ChatMessage = {
          id: `neo_${Date.now()}`,
          sender: 'neo',
          text: response.reply,
          tracks: response.tracks,
          executedTools: response.executedTools,
          pendingAction: response.pendingAction,
          tags: response.tags,
          suggestedPrompts: response.suggestedPrompts,
          latencyMs: response.latencyMs,
        };

        setMessages((prev) => [...prev, neoMsg]);
        setNeoState('success');
      } catch (err) {
        console.error('NeoAssistant error:', err);
        setMessages((prev) => [
          ...prev,
          {
            id: `neo_err_${Date.now()}`,
            sender: 'neo',
            text: "I couldn't process that right now. Please try a track name, artist, or playlist mood.",
            isError: true,
          },
        ]);
        setNeoState('error');
      } finally {
        setActiveToolProgress('');
        setTimeout(() => setNeoState('idle'), 600);
      }
    },
    [inputValue, neoState, messages]
  );

  const handlePlayTrack = (track: Track, list?: Track[]) => {
    const activeMatch =
      (currentTrack?.id === track.id || (track.canonicalId && currentTrack?.canonicalId === track.canonicalId)) &&
      isPlaying;

    if (activeMatch) {
      setPlaying(false);
    } else {
      playTrack(track, list && list.length > 0 ? list : [track]);
    }
  };

  const handleQueueTrack = (e: React.MouseEvent, track: Track) => {
    e.stopPropagation();
    addToQueue(track);
    setQueuedTrackIds((prev) => ({ ...prev, [track.id]: true }));
    setTimeout(() => {
      setQueuedTrackIds((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
    }, 1800);
  };

  const handleConfirmAction = async (msgId: string, pendingAction: PendingActionInfo) => {
    setNeoState('thinking');
    setActiveToolProgress(`Executing confirmed action: ${pendingAction.tool}...`);

    try {
      const result = await NeoAssistant.confirmPendingAction(pendingAction.actionId);

      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, pendingAction: null } : m))
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `neo_confirm_${Date.now()}`,
          sender: 'neo',
          text: result.reply,
          executedTools: result.executedTools,
        },
      ]);
      setNeoState('success');
    } catch {
      setNeoState('error');
    } finally {
      setActiveToolProgress('');
      setTimeout(() => setNeoState('idle'), 500);
    }
  };

  if (!mounted || !isOpen) return null;

  const isFreshWelcome = messages.length === 1 && neoState !== 'thinking';
  const hasInput = inputValue.trim().length > 0;

  return createPortal(
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[10065] flex items-end sm:items-center justify-center sm:p-4 bg-black/65 backdrop-blur-md select-none font-sans"
        role="dialog"
        aria-modal="true"
        aria-label="Neo AI Music Copilot"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        {/* Responsive Liquid Glass Window / Mobile Bottom Sheet */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 24 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className="relative z-10 w-full sm:max-w-2xl h-[88dvh] sm:h-[min(680px,calc(100dvh-48px))] max-h-[92dvh] rounded-t-[28px] sm:rounded-3xl neo-glass-modal border border-[var(--vibrantSeparator)] shadow-[0_24px_80px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden text-[var(--systemPrimary)]"
        >
          {/* Ambient Top Gloss Glow */}
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[360px] h-32 rounded-full blur-3xl opacity-30"
            style={{ background: 'var(--keyColor)' }}
          />

          {/* Mobile Drag Handle */}
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 relative z-10">
            <div className="w-10 h-1 rounded-full bg-[var(--systemTertiary)]/40" />
          </div>

          {/* Header */}
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[var(--vibrantSeparator)] flex items-center justify-between gap-3 bg-[var(--surface-glass)] shrink-0 relative z-10">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-2xl bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center shrink-0"
                style={{ boxShadow: '0 6px 20px rgba(var(--keyColor-rgb), 0.38)' }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-bold text-sm sm:text-base tracking-tight text-[var(--systemPrimary)]">
                    Neo AI Copilot
                  </h2>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[rgba(var(--keyColor-rgb),0.14)] text-[var(--keyColor)] border border-[rgba(var(--keyColor-rgb),0.28)] tracking-wide uppercase">
                    Instant Engine
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[var(--systemSecondary)] truncate">
                  {currentTrack
                    ? `Playing: ${currentTrack.title} · ${getArtistName(currentTrack.artist)}`
                    : 'Playback, smart playlists, queue & studio audio DSP'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {messages.length > 1 && (
                <button
                  onClick={handleResetChat}
                  title="Start New Chat"
                  aria-label="New chat"
                  className="h-9 px-2.5 rounded-full bg-[var(--surface-glass-hover)] hover:bg-[var(--systemQuaternary)] border border-[var(--vibrantSeparator)] flex items-center gap-1.5 text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-all cursor-pointer active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New</span>
                </button>
              )}
              <button
                onClick={onClose}
                aria-label="Close Neo AI Copilot"
                className="w-9 h-9 rounded-full bg-[var(--surface-glass-hover)] hover:bg-[var(--systemQuaternary)] border border-[var(--vibrantSeparator)] flex items-center justify-center text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-all cursor-pointer active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Body */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 custom-scrollbar relative z-10"
          >
            {isFreshWelcome ? (
              /* Balanced Liquid Glass Welcome Grid — Zero Empty Void */
              <div className="h-full flex flex-col justify-between gap-5 py-1">
                <div className="flex flex-col items-center text-center pt-2 sm:pt-4 px-2">
                  <div className="relative mb-3">
                    <div
                      className="absolute inset-0 rounded-full blur-xl opacity-45"
                      style={{ background: 'var(--keyColor)' }}
                    />
                    <div className="relative w-14 h-14 rounded-2xl neo-glass-elevated border border-[rgba(var(--keyColor-rgb),0.35)] flex items-center justify-center text-[var(--keyColor)] shadow-lg">
                      <Bot className="w-7 h-7" />
                    </div>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold tracking-tight text-[var(--systemPrimary)] mb-1">
                    What would you like to hear?
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[var(--systemSecondary)] max-w-md leading-relaxed">
                    {INITIAL_MESSAGE.text}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-1">
                  {STARTER_ACTIONS.map((item) => (
                    <button
                      key={item.prompt}
                      onClick={() => handleSend(item.prompt)}
                      className="group text-left p-3 sm:p-3.5 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] hover:border-[rgba(var(--keyColor-rgb),0.45)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer active:scale-[0.985] flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[rgba(var(--keyColor-rgb),0.12)] text-[var(--keyColor)] border border-[rgba(var(--keyColor-rgb),0.22)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        {item.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-[13px] font-semibold text-[var(--systemPrimary)] truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[var(--systemTertiary)] truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* Active Conversation Stream */
              <div className="space-y-4">
                {messages.map((msg, idx) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    {msg.sender === 'neo' && (
                      <div className="flex items-center gap-2 mb-1.5 px-1">
                        <Bot className="w-3.5 h-3.5 text-[var(--keyColor)]" />
                        <span className="text-[11px] font-bold tracking-wide text-[var(--keyColor)]">
                          Neo
                        </span>
                        {msg.latencyMs !== undefined && msg.latencyMs > 0 && (
                          <span className="text-[10px] font-mono text-[var(--systemTertiary)]">
                            {msg.latencyMs}ms
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[92%] sm:max-w-[88%] rounded-2xl px-4 py-3 text-[13px] sm:text-sm leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] font-medium rounded-br-sm shadow-md'
                          : msg.isError
                            ? 'bg-red-500/12 border border-red-500/30 text-red-400 rounded-tl-sm'
                            : 'neo-glass-elevated border border-[var(--vibrantSeparator)] text-[var(--systemPrimary)] rounded-tl-sm'
                      }`}
                    >
                      {/* Executed Tools Badges */}
                      {msg.executedTools && msg.executedTools.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {msg.executedTools.map((t, tidx) => (
                            <span
                              key={tidx}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--surface-glass)] border border-[var(--vibrantSeparator)] text-[10px] font-mono text-[var(--systemSecondary)]"
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  t.success ? 'bg-emerald-400' : 'bg-amber-400'
                                }`}
                              />
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="whitespace-pre-wrap">{msg.text}</p>

                      {/* Tracks Grid inside Chat */}
                      {msg.tracks && msg.tracks.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[var(--vibrantSeparator)] space-y-2">
                          {msg.tracks.length > 1 && (
                            <div className="flex items-center justify-between px-0.5 pb-1">
                              <span className="text-[11px] font-semibold text-[var(--systemSecondary)]">
                                {msg.tracks.length} Verified Tracks
                              </span>
                              <button
                                onClick={() => handlePlayTrack(msg.tracks![0], msg.tracks)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-[11px] font-bold hover:brightness-110 transition-all cursor-pointer active:scale-95"
                              >
                                <Play className="w-3 h-3 fill-current" />
                                Play All
                              </button>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            {msg.tracks.map((trk, ti) => {
                              const isTrackPlaying =
                                (currentTrack?.id === trk.id ||
                                  (trk.canonicalId && currentTrack?.canonicalId === trk.canonicalId)) &&
                                isPlaying;
                              const isQueued = Boolean(queuedTrackIds[trk.id]);

                              return (
                                <div
                                  key={trk.id || ti}
                                  onClick={() => handlePlayTrack(trk, msg.tracks)}
                                  className={`group flex items-center gap-3 p-2 rounded-xl border transition-all cursor-pointer ${
                                    isTrackPlaying
                                      ? 'bg-[rgba(var(--keyColor-rgb),0.12)] border-[rgba(var(--keyColor-rgb),0.45)]'
                                      : 'bg-[var(--surface-glass)] border-[var(--vibrantSeparator)] hover:bg-[var(--surface-glass-hover)] hover:border-[rgba(var(--keyColor-rgb),0.3)]'
                                  }`}
                                >
                                  <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-[var(--surface-elevated)] relative">
                                    <Artwork
                                      source={resolveArtwork(trk)}
                                      size="small"
                                      alt={trk.title}
                                      canonicalId={trk.id}
                                      type="track"
                                      className="w-full h-full object-cover"
                                    />
                                    <div
                                      className={`absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity ${
                                        isTrackPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                      }`}
                                    >
                                      {isTrackPlaying ? (
                                        <Pause className="w-4 h-4 text-white fill-white" />
                                      ) : (
                                        <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <p
                                      className={`text-xs sm:text-[13px] font-semibold truncate ${
                                        isTrackPlaying ? 'text-[var(--keyColor)]' : 'text-[var(--systemPrimary)]'
                                      }`}
                                    >
                                      {trk.title}
                                    </p>
                                    <p className="text-[11px] text-[var(--systemSecondary)] truncate">
                                      {getArtistName(trk.artist)} · {formatDuration(trk.duration)}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      onClick={(e) => handleQueueTrack(e, trk)}
                                      title="Add to Queue"
                                      aria-label={`Queue ${trk.title}`}
                                      className="w-8 h-8 rounded-full bg-[var(--surface-elevated)] hover:bg-[var(--systemQuaternary)] border border-[var(--vibrantSeparator)] flex items-center justify-center text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-colors cursor-pointer"
                                    >
                                      {isQueued ? (
                                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handlePlayTrack(trk, msg.tracks);
                                      }}
                                      title={isTrackPlaying ? 'Pause' : 'Play Track'}
                                      aria-label={isTrackPlaying ? `Pause ${trk.title}` : `Play ${trk.title}`}
                                      className="w-8 h-8 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                                    >
                                      {isTrackPlaying ? (
                                        <Pause className="w-3.5 h-3.5 fill-current" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Confirmation Prompt for High Risk Actions */}
                      {msg.pendingAction && (
                        <div className="mt-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                          <div className="flex items-start gap-2.5 text-amber-300">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <div className="text-xs space-y-1">
                              <div className="font-bold">Confirmation Required</div>
                              <div className="text-[var(--systemSecondary)]">
                                {msg.pendingAction.summary}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <NeoButton
                              size="sm"
                              onClick={() => handleConfirmAction(msg.id, msg.pendingAction!)}
                              className="flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Confirm & Execute
                            </NeoButton>
                            <button
                              onClick={() =>
                                setMessages((prev) =>
                                  prev.map((m) => (m.id === msg.id ? { ...m, pendingAction: null } : m))
                                )
                              }
                              className="px-3 py-1.5 rounded-full text-xs text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] hover:bg-[var(--surface-glass-hover)] transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Quick Follow-Up Suggestions on Latest Neo Reply */}
                    {msg.sender === 'neo' &&
                      idx === messages.length - 1 &&
                      msg.suggestedPrompts &&
                      msg.suggestedPrompts.length > 0 &&
                      neoState !== 'thinking' && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {msg.suggestedPrompts.map((p) => (
                            <button
                              key={p}
                              onClick={() => handleSend(p)}
                              className="text-[11px] font-medium px-3 py-1.5 rounded-full neo-glass border border-[var(--vibrantSeparator)] hover:border-[rgba(var(--keyColor-rgb),0.45)] hover:bg-[var(--surface-glass-hover)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                            >
                              <Sparkles className="w-3 h-3 text-[var(--keyColor)] shrink-0" />
                              {p}
                            </button>
                          ))}
                        </div>
                      )}
                  </motion.div>
                ))}

                {neoState === 'thinking' && (
                  <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] text-xs text-[var(--systemSecondary)] w-fit">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--keyColor)] shrink-0" />
                    <span>{activeToolProgress || 'Searching catalog...'}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Input Footer */}
          <div className="px-4 sm:px-6 pt-3 pb-4 sm:pb-5 border-t border-[var(--vibrantSeparator)] bg-[var(--surface-glass)] pb-safe shrink-0 relative z-10">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-center gap-2 p-1.5 pl-4 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] focus-within:border-[rgba(var(--keyColor-rgb),0.55)] focus-within:ring-2 focus-within:ring-[rgba(var(--keyColor-rgb),0.16)] transition-all"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask Neo to play, search, queue, or create a mix..."
                className="flex-1 min-w-0 bg-transparent border-0 text-xs sm:text-sm text-[var(--systemPrimary)] placeholder:text-[var(--systemTertiary)] focus:outline-none py-2"
              />
              <button
                type="submit"
                disabled={!hasInput || neoState === 'thinking'}
                aria-label="Send message to Neo"
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-95 disabled:cursor-not-allowed ${
                  hasInput && neoState !== 'thinking'
                    ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] shadow-md hover:brightness-110'
                    : 'bg-[var(--systemQuaternary)] text-[var(--systemTertiary)] border border-[var(--vibrantSeparator)]'
                }`}
              >
                {neoState === 'thinking' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
