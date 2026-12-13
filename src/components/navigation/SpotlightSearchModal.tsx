'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Mic, Sparkles, X, Music, Flame, ArrowRight, History, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/NeoToast';

interface SpotlightSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_RECENTS = ['Arijit Singh', 'The Weeknd', 'Kesariya', 'Coldplay', 'Lo-Fi Coding Beats'];
const TRENDING_SEARCHES = ['Punjabi Hits', 'Hip Hop 2026', 'Lo-Fi Chill', 'Pop Hits', 'Trending India'];
const GENRE_CHIPS = ['Pop', 'R&B', 'Bollywood', 'EDM', 'Lo-Fi', 'Rock', 'Classical', 'Hip-Hop'];

function extractSuggestionText(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as { text?: string; typed?: string; rest?: string };
    return String(obj.text || `${obj.typed || ''}${obj.rest || ''}`).trim();
  }
  return '';
}

export default function SpotlightSearchModal({ isOpen, onClose }: SpotlightSearchModalProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(DEFAULT_RECENTS);
  const [liveSuggestions, setLiveSuggestions] = useState<string[]>([]);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = JSON.parse(localStorage.getItem('neotunes_recent_searches') || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        setRecentSearches(saved.slice(0, 6));
      } else {
        setRecentSearches(DEFAULT_RECENTS);
      }
    } catch {
      setRecentSearches(DEFAULT_RECENTS);
    }
  }, [isOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !trimmed) {
      setLiveSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/ytmusic?action=suggestions&q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data?.suggestions)) {
          const clean = Array.from(
            new Set(data.suggestions.map(extractSuggestionText).filter(Boolean))
          ).slice(0, 5) as string[];
          setLiveSuggestions(clean);
        }
      } catch {}
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else setQuery('');
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
    };
  }, []);

  const handleSearchSubmit = (searchQuery: string) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    try {
      const existing = JSON.parse(localStorage.getItem('neotunes_recent_searches') || '[]');
      const next = [trimmed, ...(Array.isArray(existing) ? existing.filter((s: string) => s !== trimmed) : [])].slice(0, 8);
      localStorage.setItem('neotunes_recent_searches', JSON.stringify(next));
      setRecentSearches(next.slice(0, 6));
    } catch {}
    onClose();
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleClearRecents = () => {
    try {
      localStorage.removeItem('neotunes_recent_searches');
    } catch {}
    setRecentSearches([]);
    showToast('Recent searches cleared');
  };

  const handleVoiceSearch = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      showToast('Voice search is not supported in this browser', 'error');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setIsListening(true);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setQuery(transcript);
          if (event.results[0].isFinal) {
            setIsListening(false);
            handleSearchSubmit(transcript);
          }
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        showToast('Microphone unavailable or permission denied', 'error');
      };
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      showToast('Unable to start voice search', 'error');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="spotlight-search-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/75 backdrop-blur-2xl cursor-pointer"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-2xl bg-[#101010]/90 border border-white/10 rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden cursor-default"
          >
          {/* Top Glass Search Header */}
          <div className="relative flex items-center px-5 py-4 border-b border-white/10 bg-white/[0.02]">
            <Search className="h-6 w-6 text-[#00D4FF] mr-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit(query)}
              placeholder="Search songs, artists, albums, or ask AI..."
              className="w-full bg-transparent text-white placeholder-white/40 text-lg font-medium outline-none"
              autoFocus
            />
            
            {query && (
              <button
                onClick={() => setQuery('')}
                className="p-1 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-all mr-2"
              >
                <X className="h-5 w-5" />
              </button>
            )}

            <button
              onClick={handleVoiceSearch}
              className={`p-2 rounded-full transition-all mr-2 ${
                isListening
                  ? 'bg-[#FF2D95] text-white animate-pulse shadow-[0_0_15px_#FF2D95]'
                  : 'bg-white/5 text-white/70 hover:text-white hover:bg-white/10'
              }`}
              title="Voice Search"
            >
              <Mic className="h-5 w-5" />
            </button>

            <button
              onClick={onClose}
              className="px-2.5 py-1 text-xs font-semibold text-white/40 bg-white/5 rounded-lg border border-white/10"
            >
              ESC
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 max-h-[60vh] overflow-y-auto space-y-6 scrollbar-none">
            {/* Direct Query Preview & Live Suggestions */}
            {query.trim() && (
              <div className="space-y-2">
                <div
                  onClick={() => handleSearchSubmit(query)}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-[#00D4FF]/15 to-[#7A3CFF]/15 border border-[#00D4FF]/30 cursor-pointer hover:border-[#00D4FF] transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <Sparkles className="h-5 w-5 text-[#00D4FF] animate-spin-slow" />
                    <span className="text-white font-medium">Search for <strong className="text-[#00D4FF]">&quot;{query}&quot;</strong></span>
                  </div>
                  <ArrowRight className="h-5 w-5 text-[#00D4FF] group-hover:translate-x-1 transition-transform" />
                </div>

                {liveSuggestions.length > 0 && (
                  <div className="space-y-1">
                    {liveSuggestions.map((sug, idx) => (
                      <button
                        key={`spot_sug_${idx}_${sug}`}
                        type="button"
                        onClick={() => handleSearchSubmit(sug)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-left transition-all cursor-pointer group"
                      >
                        <span className="flex items-center gap-2.5 text-sm text-white/90 truncate">
                          <Search className="h-3.5 w-3.5 text-[#00D4FF] shrink-0" />
                          <span className="truncate">{sug}</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-white/30 group-hover:text-white/80 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Genre & Vibe Chips */}
            <div>
              <h4 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">Explore Vibes &amp; Genres</h4>
              <div className="flex flex-wrap gap-2">
                {GENRE_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    onClick={() => handleSearchSubmit(chip)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-white/80 hover:text-white hover:border-[#00D4FF] hover:bg-[#00D4FF]/10 transition-all cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
                    <History className="h-3.5 w-3.5" /> Recent Searches
                  </h4>
                  <button
                    type="button"
                    onClick={handleClearRecents}
                    className="flex items-center gap-1 text-[11px] font-semibold text-white/40 hover:text-white/80 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {recentSearches.map((item, idx) => (
                    <div
                      key={`spot_rec_${idx}_${item}`}
                      onClick={() => handleSearchSubmit(item)}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.08] hover:border-white/20 cursor-pointer transition-all text-sm text-white/90"
                    >
                      <Music className="h-4 w-4 text-[#7A3CFF] shrink-0" />
                      <span className="truncate">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Trending Now */}
            <div>
              <h4 className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3 flex items-center gap-2">
                <Flame className="h-3.5 w-3.5 text-[#FF2D95]" /> Trending Searches
              </h4>
              <div className="space-y-1">
                {TRENDING_SEARCHES.map((trend, idx) => (
                  <div
                    key={trend}
                    onClick={() => handleSearchSubmit(trend)}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-white/5 cursor-pointer transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-[#FF2D95] w-4">{idx + 1}</span>
                      <span className="text-sm font-medium text-white group-hover:text-[#00D4FF] transition-colors">{trend}</span>
                    </div>
                    <span className="text-xs text-white/40 group-hover:text-white/70">Explore →</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
