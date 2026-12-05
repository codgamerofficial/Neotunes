'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Play,
  Pause,
  Plus,
  Check,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  RotateCcw,
  Music,
  Headphones,
  ListMusic,
  Disc3,
} from 'lucide-react';
import { NeoAssistant, NeoAssistantResponse, PendingActionInfo } from '@/services/NeoAssistant';
import { AICopilotMessage } from '@/types/ai-copilot';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import { Artwork } from '@/components/ui/Artwork';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/NeoCard';
import { resolveArtwork } from '@/utils/artwork';
import { getArtistName, Track } from '@/types';

interface CopilotChatMessage extends AICopilotMessage {
  tracks?: Track[];
  suggestedPrompts?: string[];
  latencyMs?: number;
}

const INITIAL_MESSAGES: CopilotChatMessage[] = [
  {
    id: 'msg_1',
    sender: 'assistant',
    text: "Hello! I'm Neo, your personal music copilot. Ask me to play songs, craft mood playlists, inspect your queue, or adjust audio DSP.",
    createdAt: Date.now(),
  },
];

const QUICK_STARTERS = [
  { label: 'Now Playing', prompt: 'What track is currently playing?', icon: <Disc3 className="w-4 h-4" /> },
  { label: 'Bengali Acoustic', prompt: 'Play Bengali acoustic melodies', icon: <Music className="w-4 h-4" /> },
  { label: 'Calm Acoustic', prompt: 'Play relaxing calm acoustic tracks', icon: <Headphones className="w-4 h-4" /> },
  { label: 'Workout Playlist', prompt: 'Create a high energy workout playlist', icon: <ListMusic className="w-4 h-4" /> },
];

export default function AICopilotPage() {
  const [messages, setMessages] = useState<CopilotChatMessage[]>(INITIAL_MESSAGES);
  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeProgress, setActiveProgress] = useState('');
  const [queuedIds, setQueuedIds] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  const { playTrack, addToQueue, isPlaying, currentTrack, setPlaying } = usePlaybackStore();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isLoading]);

  const handleResetChat = () => {
    setMessages([{ ...INITIAL_MESSAGES[0], id: `msg_${Date.now()}`, createdAt: Date.now() }]);
    setInputPrompt('');
    setActiveProgress('');
  };

  const handleSendPrompt = async (customPrompt?: string) => {
    const query = (customPrompt || inputPrompt).trim();
    if (!query || isLoading) return;

    const userMsg: CopilotChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: query,
      createdAt: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInputPrompt('');
    setIsLoading(true);
    setActiveProgress('Searching NeoTunes catalog & player context...');

    try {
      const res: NeoAssistantResponse = await NeoAssistant.handleUserPrompt(query, messages as any);
      const tracksList = res.tracks && res.tracks.length > 0 ? res.tracks : [];
      const assistantMsg: CopilotChatMessage = {
        id: `ast_${Date.now()}`,
        sender: 'assistant',
        text: res.reply,
        attachedTrack: tracksList[0],
        tracks: tracksList,
        pendingAction: res.pendingAction,
        suggestedPrompts: res.suggestedPrompts,
        latencyMs: res.latencyMs,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const errorMsg: CopilotChatMessage = {
        id: `ast_${Date.now()}`,
        sender: 'assistant',
        text: "I hit a temporary snag handling that request. Please try a song title, artist, or playlist mood.",
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      setActiveProgress('');
    }
  };

  const handlePlay = (trk: Track, list?: Track[]) => {
    const active =
      (currentTrack?.id === trk.id || (trk.canonicalId && currentTrack?.canonicalId === trk.canonicalId)) &&
      isPlaying;
    if (active) {
      setPlaying(false);
    } else {
      playTrack(trk, list && list.length > 0 ? list : [trk]);
    }
  };

  const handleQueue = (e: React.MouseEvent, trk: Track) => {
    e.stopPropagation();
    addToQueue(trk);
    setQueuedIds((prev) => ({ ...prev, [trk.id]: true }));
    setTimeout(() => {
      setQueuedIds((prev) => {
        const next = { ...prev };
        delete next[trk.id];
        return next;
      });
    }, 1800);
  };

  const handleConfirmPendingAction = async (msg: CopilotChatMessage) => {
    if (!msg.pendingAction?.actionId || isLoading) return;
    setIsLoading(true);
    setActiveProgress(`Executing confirmed action...`);
    try {
      const res = await NeoAssistant.confirmPendingAction(msg.pendingAction.actionId);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, pendingAction: null } : m))
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `ast_${Date.now()}`,
          sender: 'assistant',
          text: res.reply,
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setIsLoading(false);
      setActiveProgress('');
    }
  };

  const hasInput = inputPrompt.trim().length > 0;

  return (
    <FeatureErrorBoundary featureName="AI Copilot">
      <div className="p-4 sm:p-6 md:p-10 space-y-5 text-[var(--systemPrimary)] font-sans select-none pb-36 md:pb-24 max-w-4xl mx-auto min-h-[calc(100dvh-80px)] flex flex-col justify-between">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-9 h-9 rounded-xl bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center shadow-md">
                <Bot className="h-5 w-5" />
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--systemPrimary)] tracking-tight">
                Neo AI Copilot
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[rgba(var(--keyColor-rgb),0.12)] text-[11px] font-bold text-[var(--keyColor)] border border-[rgba(var(--keyColor-rgb),0.28)] uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--keyColor)] animate-pulse" />
                Instant Engine
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--systemSecondary)]">
              Natural-language music copilot across verified NeoTunes streams, playlists, queue & studio DSP.
            </p>
          </div>

          {messages.length > 1 && (
            <button
              onClick={handleResetChat}
              className="px-3.5 py-2 rounded-full neo-glass border border-[var(--vibrantSeparator)] hover:border-[rgba(var(--keyColor-rgb),0.45)] text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Chat
            </button>
          )}
        </div>

        {/* Starter Action Cards when Fresh */}
        {messages.length === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {QUICK_STARTERS.map((q) => (
              <button
                key={q.prompt}
                onClick={() => handleSendPrompt(q.prompt)}
                className="text-left p-3.5 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] hover:border-[rgba(var(--keyColor-rgb),0.45)] hover:bg-[var(--surface-glass-hover)] transition-all cursor-pointer flex items-center gap-3 active:scale-[0.985]"
              >
                <div className="w-9 h-9 rounded-xl bg-[rgba(var(--keyColor-rgb),0.12)] text-[var(--keyColor)] border border-[rgba(var(--keyColor-rgb),0.22)] flex items-center justify-center shrink-0">
                  {q.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[var(--systemPrimary)] truncate">
                    {q.label}
                  </div>
                  <div className="text-[11px] text-[var(--systemSecondary)] truncate">
                    {q.prompt}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Chat Stream */}
        <NeoCard glass className="flex-1 flex flex-col justify-between p-4 sm:p-6 min-h-[340px] max-h-[62dvh]">
          <div ref={scrollRef} className="space-y-4 overflow-y-auto pr-1 custom-scrollbar">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] p-3.5 sm:p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] font-medium rounded-br-sm shadow-md'
                      : 'neo-glass-elevated border border-[var(--vibrantSeparator)] text-[var(--systemPrimary)] rounded-tl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.tracks && msg.tracks.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-[var(--vibrantSeparator)] space-y-2">
                      {msg.tracks.length > 1 && (
                        <div className="flex items-center justify-between pb-1">
                          <span className="text-[11px] font-semibold text-[var(--systemSecondary)]">
                            {msg.tracks.length} Verified Tracks
                          </span>
                          <button
                            onClick={() => handlePlay(msg.tracks![0], msg.tracks)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-[11px] font-bold hover:brightness-110 cursor-pointer active:scale-95"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            Play All
                          </button>
                        </div>
                      )}

                      {msg.tracks.map((trk, ti) => {
                        const active =
                          (currentTrack?.id === trk.id ||
                            (trk.canonicalId && currentTrack?.canonicalId === trk.canonicalId)) &&
                          isPlaying;
                        const queued = Boolean(queuedIds[trk.id]);

                        return (
                          <div
                            key={trk.id || ti}
                            onClick={() => handlePlay(trk, msg.tracks)}
                            className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'bg-[rgba(var(--keyColor-rgb),0.12)] border-[rgba(var(--keyColor-rgb),0.45)]'
                                : 'bg-[var(--surface-glass)] border-[var(--vibrantSeparator)] hover:bg-[var(--surface-glass-hover)]'
                            }`}
                          >
                            <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-[var(--surface-elevated)]">
                              <Artwork
                                source={resolveArtwork(trk)}
                                size="small"
                                alt={trk.title}
                                canonicalId={trk.id}
                                type="track"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  active ? 'text-[var(--keyColor)]' : 'text-[var(--systemPrimary)]'
                                }`}
                              >
                                {trk.title}
                              </p>
                              <p className="text-[11px] text-[var(--systemSecondary)] truncate">
                                {getArtistName(trk.artist)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={(e) => handleQueue(e, trk)}
                                title="Add to Queue"
                                className="p-2 rounded-full bg-[var(--surface-elevated)] border border-[var(--vibrantSeparator)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
                              >
                                {queued ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Plus className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePlay(trk, msg.tracks);
                                }}
                                title={active ? 'Pause' : 'Play'}
                                className="p-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] hover:brightness-110 cursor-pointer"
                              >
                                {active ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.pendingAction && (
                    <div className="mt-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                      <div className="flex items-start gap-2 text-amber-300">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span className="text-xs font-medium">{msg.pendingAction.summary}</span>
                      </div>
                      <NeoButton
                        size="sm"
                        onClick={() => handleConfirmPendingAction(msg)}
                        className="flex items-center gap-1.5"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Confirm & Execute
                      </NeoButton>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] text-xs text-[var(--systemSecondary)] w-fit">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--keyColor)]" />
                <span>{activeProgress || 'Processing...'}</span>
              </div>
            )}
          </div>
        </NeoCard>

        {/* Prompt Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendPrompt();
          }}
          className="flex items-center gap-2 p-2 pl-4 rounded-2xl neo-glass-elevated border border-[var(--vibrantSeparator)] focus-within:border-[rgba(var(--keyColor-rgb),0.55)] focus-within:ring-2 focus-within:ring-[rgba(var(--keyColor-rgb),0.16)] transition-all"
        >
          <input
            type="text"
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            placeholder="Ask Neo Copilot: 'Play Bengali acoustic', 'What's playing?', 'Show my queue'..."
            className="flex-1 min-w-0 bg-transparent border-0 text-xs sm:text-sm text-[var(--systemPrimary)] placeholder:text-[var(--systemTertiary)] focus:outline-none py-2"
          />
          <button
            type="submit"
            disabled={!hasInput || isLoading}
            aria-label="Send prompt"
            className={`px-4 py-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold shrink-0 transition-all cursor-pointer active:scale-95 disabled:cursor-not-allowed ${
              hasInput && !isLoading
                ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] shadow-md hover:brightness-110'
                : 'bg-[var(--systemQuaternary)] text-[var(--systemTertiary)] border border-[var(--vibrantSeparator)]'
            }`}
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Ask Neo</span>
          </button>
        </form>
      </div>
    </FeatureErrorBoundary>
  );
}
