'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { motion } from 'framer-motion';
import { useSearchParams, useRouter } from 'next/navigation';
import { usePlaybackStore } from '@/store/playback-store';
import { useAddonsStore } from '@/store/addons-store';
import { searchAddon } from '@/services/neocore/addonClient';
import {
  MusicSearchService,
  NormalizedSearchResult,
  AutocompleteSuggestion,
} from '@/services/MusicSearchService';
import { normalizeString } from '@/lib/searchEngine';
import { Track, Artist, Album, Playlist, getArtistName } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { Artwork } from '@/components/ui/Artwork';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoTrackRow } from '@/components/ui/NeoTrackRow';
import { NeoSkeleton } from '@/components/ui/NeoSkeleton';
import { NeoEmptyState } from '@/components/ui/NeoEmptyState';
import { NeoTabs, TabItem } from '@/components/ui/NeoTabs';
import { NeoSection } from '@/components/ui/NeoSection';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import {
  Search as SearchIcon,
  Play,
  Sparkles,
  X,
  History,
  Compass,
  TrendingUp,
  Disc3,
  User,
  ListMusic,
  Globe,
  Flame,
  Volume2,
  Radio,
  CheckCircle,
  CornerDownLeft,
  Puzzle,
  SlidersHorizontal,
  Menu,
} from 'lucide-react';

const TRENDING_SEARCHES = [
  'Arijit Singh',
  'Kesariya',
  'Karan Aujla Wavy',
  'Diljit Dosanjh',
  'The Weeknd',
  'Bengali Melodies',
  'Anupam Roy',
  'Tum Hi Ho Acoustic',
  'Lo-Fi Chill Beats',
  'Bad Bunny',
  'Coldplay',
  'Hanumankind',
];

const LANGUAGE_PILLS = [
  { label: 'All Languages', id: 'all' },
  { label: 'Hindi', id: 'Hindi' },
  { label: 'Bengali (বাংলা)', id: 'Bengali' },
  { label: 'Punjabi (ਪੰਜਾਬੀ)', id: 'Punjabi' },
  { label: 'English', id: 'English' },
  { label: 'Spanish (Español)', id: 'Spanish' },
  { label: 'Korean (한국어)', id: 'Korean' },
  { label: 'Japanese (日本語)', id: 'Japanese' },
  { label: 'Arabic (العربية)', id: 'Arabic' },
];

const MOOD_PILLS = [
  { label: 'All Moods', id: 'all' },
  { label: 'Chill & Lo-Fi', id: 'chill' },
  { label: 'Workout & Hype', id: 'workout' },
  { label: 'Romantic & Love', id: 'romantic' },
  { label: 'Sad & Melancholy', id: 'sad' },
  { label: 'Party & Dance', id: 'party' },
];

const VERSION_PILLS = [
  { label: 'All Versions', id: 'all' },
  { label: 'Original Studio', id: 'original' },
  { label: 'Acoustic / Unplugged', id: 'acoustic' },
  { label: 'Live Concert', id: 'live' },
  { label: 'Remix / EDM', id: 'remix' },
];

const DISCOVER_GENRES = [
  { name: 'Bollywood Hits', genre: 'Hindi Cinema', color: '#fa586a', query: 'Arijit Singh Pritam Hits', destination: '/browse?category=bollywood' },
  { name: 'Punjabi Pop', genre: 'Punjabi Wave', color: '#06b6d4', query: 'Diljit Dosanjh Karan Aujla', destination: '/browse?category=punjabi' },
  { name: 'Bengali Classics', genre: 'Rabindra & Rock', color: '#8b5cf6', query: 'Anupam Roy Bengali Melodies', destination: '/browse?category=bengali' },
  { name: 'Global Top Hits', genre: 'International Pop', color: '#ec4899', query: 'Global Top Hits', destination: '/browse?category=global' },
  { name: 'Lo-Fi Chill Beats', genre: 'Ambient Focus', color: '#10b981', query: 'Lo-Fi Chill Beats', destination: '/browse?category=lofi' },
  { name: 'Latin & Reggaeton', genre: 'Urban Latin', color: '#f97316', query: 'Bad Bunny Reggaeton Hits', destination: '/browse?category=latin' },
];

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQuery = searchParams.get('q') || '';
  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const { playTrack, history, currentTrack, isPlaying } = usePlaybackStore();
  const addons = useAddonsStore((s) => s.addons);
  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [resolvedQuery, setResolvedQuery] = useState(initialQuery);
  const [sourceScope, setSourceScope] = useState<'youtube' | 'library' | 'addons'>('youtube');
  const [activeTab, setActiveTab] = useState<'All' | 'Songs' | 'Artists' | 'Albums' | 'Playlists' | 'Addons'>('All');
  const [addonTracks, setAddonTracks] = useState<Array<{ addonName: string; track: Track }>>([]);
  const [selectedLanguage, setSelectedLanguage] = useState('all');
  const [selectedMood, setSelectedMood] = useState('all');
  const [selectedVersion, setSelectedVersion] = useState('all');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [suggestedCorrection, setSuggestedCorrection] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState<number>(-1);

  const [results, setResults] = useState<NormalizedSearchResult>({
    topResult: null,
    songs: [],
    artists: [],
    albums: [],
    playlists: [],
  });

  const requestIdRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const suggestionsAbortRef = useRef<AbortController | null>(null);
  const suggestionsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissedSuggestionsForRef = useRef<string>('');
  const lastDispatchedQueryRef = useRef<string>('');

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('neotunes_recent_searches');
      if (stored) {
        setRecentSearches(JSON.parse(stored).slice(0, 8));
      }
    } catch { }
  }, []);

  const saveRecentSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const updated = [trimmed, ...prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem('neotunes_recent_searches', JSON.stringify(updated));
      } catch { }
      return updated;
    });
  };

  const removeRecentSearch = (term: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((item) => item !== term);
      try {
        localStorage.setItem('neotunes_recent_searches', JSON.stringify(updated));
      } catch { }
      return updated;
    });
  };

  const clearAllRecent = () => {
    setRecentSearches([]);
    localStorage.removeItem('neotunes_recent_searches');
  };

  // Close autocomplete dropdown cleanly on outside pointer tap (Desktop & Mobile)
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Keyboard shortcut listener: press '/' anywhere to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (e.key === 'Escape') {
        setShowSuggestions(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Search execution with monotonic Request ID + AbortController cancellation
  const performSearch = React.useCallback(async (searchTerm: string, forceOriginal = false) => {
    const trimmed = searchTerm.trim();
    setShowSuggestions(false);

    if (!trimmed) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setResults({ topResult: null, songs: [], artists: [], albums: [], playlists: [] });
      setResolvedQuery('');
      setIsLoading(false);
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    try {
      const enabledAddons = useAddonsStore.getState().addons.filter((a) => a.enabled);
      const [searchData, ...addonResults] = await Promise.all([
        MusicSearchService.searchAll(trimmed, {
          signal: controller.signal,
        }),
        ...enabledAddons.slice(0, 3).map(async (addon) => {
          try {
            const list = await searchAddon(addon, trimmed, 'LOSSLESS');
            return list.slice(0, 10).map((t) => ({
              addonName: addon.name || addon.id,
              track: {
                id: `${addon.id}::${t.id}`,
                canonicalId: `addon:track:${addon.id}:${t.id}`,
                source: 'addon' as const,
                sourceType: 'addon' as const,
                sourceId: t.id,
                title: t.title,
                artist: t.artist || 'Unknown Artist',
                artists: t.artist ? [t.artist] : ['Unknown Artist'],
                album: t.album || addon.name || 'Addon Stream',
                duration: t.duration || 0,
                durationMs: (t.duration || 0) * 1000,
                playable: true,
                coverUrl: t.artworkURL || t.albumArtworkURL || '',
                artworkUrl: t.artworkURL || t.albumArtworkURL || '',
                streamUrl: t.streamURL,
                addonId: addon.id,
                addonName: addon.name || addon.id,
                codec: t.format || t.audioQuality || 'FLAC',
              } satisfies Track,
            }));
          } catch {
            return [];
          }
        }),
      ]);

      // Stale response guard: only update if this matches the latest request ID
      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      setResults(searchData);
      setAddonTracks(addonResults.flat());
      setResolvedQuery(trimmed);
      saveRecentSearch(trimmed);

      // Track session interaction with artist
      if (searchData.topResult?.type === 'artist') {
        MusicSearchService.recordInteraction((searchData.topResult.data as Artist).name);
      } else if (searchData.songs[0]) {
        MusicSearchService.recordInteraction(
          typeof searchData.songs[0].artist === 'string'
            ? searchData.songs[0].artist
            : (searchData.songs[0].artist as any)?.name
        );
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError' && currentRequestId === requestIdRef.current) {
        console.error('Search query failed:', err);
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  // Live Autocomplete Suggestions Debounce (150ms)
  useEffect(() => {
    const trimmed = inputQuery.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSuggestedCorrection(null);
      setShowSuggestions(false);
      return;
    }

    const timer = setTimeout(async () => {
      if (dismissedSuggestionsForRef.current === trimmed.toLowerCase()) {
        return;
      }
      if (suggestionsAbortRef.current) {
        suggestionsAbortRef.current.abort();
      }
      const controller = new AbortController();
      suggestionsAbortRef.current = controller;

      try {
        const [sug, ytmSugRes] = await Promise.all([
          MusicSearchService.getSuggestions(trimmed, controller.signal),
          fetch(`/api/ytmusic?action=suggestions&q=${encodeURIComponent(trimmed)}`, {
            signal: controller.signal,
          })
            .then((r) => (r.ok ? r.json() : { suggestions: [] }))
            .catch(() => ({ suggestions: [] })),
        ]);
        const ytmItems: AutocompleteSuggestion[] = Array.isArray(ytmSugRes?.suggestions)
          ? ytmSugRes.suggestions
            .slice(0, 4)
            .map((rawItem: unknown, idx: number): AutocompleteSuggestion | null => {
              const label =
                typeof rawItem === 'string'
                  ? rawItem
                  : rawItem && typeof rawItem === 'object'
                    ? String(
                      (rawItem as { text?: string; typed?: string; rest?: string }).text ||
                      `${(rawItem as { typed?: string }).typed || ''}${(rawItem as { rest?: string }).rest || ''}`
                    ).trim()
                    : '';
              if (!label) return null;
              return {
                id: `ytm_sug_${idx}_${label}`,
                type: 'song',
                title: label,
                name: label,
                artist: 'YouTube Music',
              };
            })
            .filter((x: AutocompleteSuggestion | null): x is AutocompleteSuggestion => x !== null)
          : [];
        const base = [...(sug.artists || []), ...(sug.songs || []), ...(sug.albums || [])];
        const seen = new Set(base.map((b) => (b.name || b.title || '').toLowerCase()));
        const combined = [
          ...base,
          ...ytmItems.filter((y) => !seen.has((y.title || '').toLowerCase())),
        ].slice(0, 8);
        if (dismissedSuggestionsForRef.current === trimmed.toLowerCase()) {
          return;
        }
        setSuggestions(combined);
        setSuggestedCorrection(sug.didYouMean ? sug.correctedQuery : null);
        setShowSuggestions(combined.length > 0 || Boolean(sug.didYouMean));
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
        }
      }
    }, 120);
    suggestionsTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (suggestionsTimerRef.current === timer) suggestionsTimerRef.current = null;
    };
  }, [inputQuery]);

  // Main search debounce (180ms)
  useEffect(() => {
    const trimmedInput = inputQuery.trim();
    const normInput = normalizeString(trimmedInput);
    const normResolved = normalizeString(resolvedQuery);

    if (!trimmedInput) {
      lastDispatchedQueryRef.current = '';
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setResults({ topResult: null, songs: [], artists: [], albums: [], playlists: [] });
      setResolvedQuery('');
      setIsLoading(false);
      return;
    }

    // Avoid firing duplicate searches when handleSelectQuery or URL sync already dispatched this exact query
    if (normInput === normalizeString(lastDispatchedQueryRef.current)) {
      return;
    }

    // Immediately mark as loading if user typed a different query than what is displayed
    if (normInput !== normResolved) {
      setIsLoading(true);
    }

    const timer = setTimeout(() => {
      lastDispatchedQueryRef.current = trimmedInput;
      performSearch(trimmedInput);
    }, 180);

    return () => clearTimeout(timer);
  }, [inputQuery, performSearch, resolvedQuery]);

  const lastSyncedInitialQueryRef = useRef<string>('');

  // Sync initial query from URL only when URL query itself changes
  useEffect(() => {
    if (initialQuery && initialQuery !== lastSyncedInitialQueryRef.current) {
      lastSyncedInitialQueryRef.current = initialQuery;
      lastDispatchedQueryRef.current = initialQuery;
      setInputQuery(initialQuery);
      performSearch(initialQuery);
    }
  }, [initialQuery, performSearch]);

  const handleSelectQuery = (term: string) => {
    const clean = term.trim();
    dismissedSuggestionsForRef.current = clean.toLowerCase();
    lastDispatchedQueryRef.current = clean;
    if (suggestionsTimerRef.current) {
      clearTimeout(suggestionsTimerRef.current);
      suggestionsTimerRef.current = null;
    }
    if (suggestionsAbortRef.current) {
      suggestionsAbortRef.current.abort();
    }
    setInputQuery(term);
    setShowSuggestions(false);
    inputRef.current?.blur();
    performSearch(term);
  };

  // Client-side filtering by Language, Mood, and Version
  const filteredSongs = React.useMemo(() => {
    let list = results.songs;

    if (selectedLanguage !== 'all') {
      const targetLang = selectedLanguage.toLowerCase();
      list = list.filter((s) => {
        const lang = ((s as any).language || '').toLowerCase();
        const title = s.title.toLowerCase();
        return lang.includes(targetLang) || title.includes(targetLang);
      });
    }

    if (selectedMood !== 'all') {
      const targetMood = selectedMood.toLowerCase();
      list = list.filter((s) => {
        const mood = ((s as any).mood || '').toLowerCase();
        const title = s.title.toLowerCase();
        return mood.includes(targetMood) || title.includes(targetMood);
      });
    }

    if (selectedVersion !== 'all') {
      const targetVersion = selectedVersion.toLowerCase();
      list = list.filter((s) => {
        const title = s.title.toLowerCase();
        if (targetVersion === 'acoustic') return title.includes('acoustic') || title.includes('unplugged');
        if (targetVersion === 'live') return title.includes('live') || title.includes('concert');
        if (targetVersion === 'remix') return title.includes('remix') || title.includes('mix') || title.includes('edm');
        if (targetVersion === 'original') return !title.includes('acoustic') && !title.includes('live') && !title.includes('remix') && !title.includes('cover');
        return true;
      });
    }

    return list;
  }, [results.songs, selectedLanguage, selectedMood, selectedVersion]);

  const normInput = normalizeString(inputQuery.trim());
  const normResolved = normalizeString(resolvedQuery.trim());
  const isSearchingNewQuery = Boolean(inputQuery.trim()) && (isLoading || normInput !== normResolved);
  const activeFilterCount =
    (selectedLanguage !== 'all' ? 1 : 0) +
    (selectedMood !== 'all' ? 1 : 0) +
    (selectedVersion !== 'all' ? 1 : 0);

  const hasResults = Boolean(
    results.topResult ||
    filteredSongs.length > 0 ||
    results.artists.length > 0 ||
    results.albums.length > 0 ||
    results.playlists.length > 0 ||
    addonTracks.length > 0
  );

  const searchTabs: TabItem<'All' | 'Songs' | 'Artists' | 'Albums' | 'Playlists' | 'Addons'>[] = [
    { id: 'All', label: 'All Results' },
    { id: 'Songs', label: 'Songs', count: filteredSongs.length },
    { id: 'Artists', label: 'Artists', count: results.artists.length },
    { id: 'Albums', label: 'Albums', count: results.albums.length },
    { id: 'Playlists', label: 'Playlists', count: results.playlists.length },
    ...(addonTracks.length > 0 || addons.some((a) => a.enabled)
      ? [{ id: 'Addons' as const, label: 'Addons (Lossless)', count: addonTracks.length }]
      : []),
  ];

  const libraryMatches = React.useMemo(() => {
    const q = inputQuery.trim().toLowerCase();
    const pool = [...history];
    if (!q) return pool.slice(0, 12);
    return pool.filter((t) => {
      const art = getArtistName(t.artists || t.artist).toLowerCase();
      return t.title.toLowerCase().includes(q) || art.includes(q);
    });
  }, [history, inputQuery]);

  const handleScopeChange = (scope: 'youtube' | 'library' | 'addons') => {
    setSourceScope(scope);
    if (scope === 'addons') setActiveTab('Addons');
    else if (scope === 'youtube' && activeTab === 'Addons') setActiveTab('All');
  };

  return (
    <div
      className="px-4 pt-[max(env(safe-area-inset-top,12px),12px)] pb-6 sm:p-8 lg:px-10 space-y-4 sm:space-y-6 max-w-6xl mx-auto font-sans select-none fade-in"
      style={{ color: 'var(--systemPrimary)' }}
    >
      {/* ── 1. FLOATING PILL SEARCH HEADER + SOURCE SWITCHER ── */}
      <div ref={searchBoxRef} className="relative z-30 max-w-3xl mx-auto space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('neotunes:open-mobile-menu'))}
            aria-label="Open menu"
            className="md:hidden h-10 w-10 rounded-full ios-glass-capsule flex items-center justify-center text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] shrink-0 cursor-pointer ios-press"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="relative flex-1 flex items-center min-w-0">
            <SearchIcon className="absolute left-3.5 h-4 w-4 pointer-events-none text-[var(--systemSecondary)]" />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              role="combobox"
              aria-expanded={showSuggestions}
              aria-controls="search-suggestions-dropdown"
              aria-autocomplete="list"
              value={inputQuery}
              onChange={(e) => {
                dismissedSuggestionsForRef.current = '';
                setInputQuery(e.target.value);
              }}
              onFocus={() => {
                if (suggestions.length > 0) setShowSuggestions(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveSuggestionIndex((prev) => Math.min(prev + 1, suggestions.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveSuggestionIndex((prev) => Math.max(prev - 1, -1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (activeSuggestionIndex >= 0 && suggestions[activeSuggestionIndex]) {
                    const item = suggestions[activeSuggestionIndex];
                    const term = item.name || item.title || inputQuery;
                    handleSelectQuery(term);
                  } else {
                    handleSelectQuery(inputQuery);
                  }
                }
              }}
              placeholder="Artists, Songs, Lyrics & More"
              className="w-full pl-10 pr-10 py-2.5 sm:py-3.5 rounded-full ios-glass-capsule focus:ring-2 focus:ring-[var(--keyColor)]/30 text-[13px] sm:text-sm font-medium outline-none transition-all placeholder:text-[var(--systemSecondary)]"
              style={{ color: 'var(--systemPrimary)' }}
            />

            <div className="absolute right-2.5 flex items-center gap-1">
              {isLoading ? (
                <div className="p-1" aria-label="Loading search results">
                  <div className="w-4 h-4 rounded-full border-2 border-[var(--keyColor)] border-t-transparent animate-spin" />
                </div>
              ) : inputQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    lastDispatchedQueryRef.current = '';
                    dismissedSuggestionsForRef.current = '';
                    setInputQuery('');
                    setResolvedQuery('');
                    setShowSuggestions(false);
                    if (abortControllerRef.current) abortControllerRef.current.abort();
                    setResults({ topResult: null, songs: [], artists: [], albums: [], playlists: [] });
                    setAddonTracks([]);
                    inputRef.current?.focus();
                  }}
                  className="p-1.5 rounded-full hover:bg-[var(--systemQuinary)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-all cursor-pointer"
                  aria-label="Clear search query"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-semibold text-[var(--systemSecondary)] bg-[var(--systemQuinary)] border border-[var(--border-subtle)] rounded-md">
                  /
                </kbd>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('neotunes:open-ask-neo'))}
            aria-label="Ask Neo AI"
            className="md:hidden h-10 w-10 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center shrink-0 cursor-pointer ios-press shadow-md"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        </div>

        {/* Full-Width iOS Animated Segmented Source Pill Switcher */}
        <div className="w-full p-1 rounded-full bg-[var(--surface-glass)] border border-[var(--border-subtle)] grid grid-cols-3 gap-1">
          {([
            { id: 'youtube', label: 'YouTube' },
            { id: 'library', label: 'Library' },
            { id: 'addons', label: 'Addons' },
          ] as const).map((item) => {
            const active = sourceScope === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleScopeChange(item.id)}
                className={`relative py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${active ? 'text-[var(--systemPrimary)]' : 'text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                  }`}
              >
                {active && (
                  <motion.span
                    layoutId="searchSourceSlider"
                    transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                    className="absolute inset-0 rounded-full bg-white/[0.15] border border-white/[0.12] shadow-sm pointer-events-none"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── AUTOCOMPLETE DROPDOWN POPOVER ── */}
        {showSuggestions && inputQuery.trim() && (suggestions.length > 0 || Boolean(suggestedCorrection)) && (
          <div
            id="search-suggestions-dropdown"
            role="listbox"
            aria-label="Search suggestions"
            className="absolute top-full left-0 right-0 mt-2 backdrop-blur-2xl border rounded-2xl shadow-2xl overflow-y-auto scrollbar-none z-50 divide-y animate-in fade-in slide-in-from-top-2 duration-150 max-h-[min(340px,calc(100vh-230px))] sm:max-h-[min(400px,calc(100vh-250px))]"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {suggestedCorrection && (
              <button
                type="button"
                onClick={() => handleSelectQuery(suggestedCorrection)}
                className="w-full text-left px-4 py-3 hover:bg-[var(--systemQuinary)] transition-colors flex items-center gap-3 cursor-pointer group"
              >
                <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--keyColor)' }} />
                <span className="text-xs text-[var(--systemSecondary)]">
                  Did you mean <strong className="text-[var(--systemPrimary)]">{suggestedCorrection}</strong>?
                </span>
              </button>
            )}

            {suggestions.map((item, idx) => (
              <button
                key={`${item.id}_${idx}`}
                type="button"
                onClick={() => {
                  const target = item.name || item.title || inputQuery;
                  handleSelectQuery(target);
                }}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between transition-colors cursor-pointer group ${activeSuggestionIndex === idx ? 'bg-[var(--tracklistHoverColor)]' : 'hover:bg-[var(--tracklistHoverColor)]'
                  }`}
              >
                <div className="flex items-center gap-3 truncate">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt=""
                      className={`w-8 h-8 object-cover shrink-0 ${item.type === 'artist' ? 'rounded-full' : 'rounded-lg'}`}
                    />
                  ) : item.type === 'artist' ? (
                    <div className="w-8 h-8 rounded-full bg-[var(--systemQuinary)] flex items-center justify-center shrink-0">
                      <User className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-[var(--systemQuinary)] flex items-center justify-center shrink-0">
                      <Disc3 className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
                    </div>
                  )}

                  <div className="truncate">
                    <p className="text-xs font-bold text-[var(--systemPrimary)] truncate">{item.name || item.title}</p>
                    <p className="text-[10px] text-[var(--systemSecondary)] capitalize">
                      {item.type} {item.artist ? `• ${item.artist}` : ''}
                    </p>
                  </div>
                </div>

                <CornerDownLeft className="h-3 w-3 text-[var(--systemSecondary)] opacity-0 group-hover:opacity-100 shrink-0 ml-2" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── 2. "DID YOU MEAN" BANNER ── */}
      {sourceScope !== 'library' && !isSearchingNewQuery && resolvedQuery && results.didYouMean && results.correctedQuery && normInput === normResolved && (
        <div className="flex items-center justify-center">
          <div
            className="inline-flex flex-wrap items-center gap-2 px-4 py-2 rounded-full border text-xs shadow-lg"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--keyColor) 12%, var(--surface-glass))',
              borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
              color: 'var(--systemPrimary)',
            }}
          >
            <Sparkles className="h-4 w-4" style={{ color: 'var(--keyColor)' }} />
            <span>
              Showing results for <strong style={{ color: 'var(--keyColor)' }}>{results.correctedQuery}</strong>.
            </span>
            {results.originalQuery && results.originalQuery.toLowerCase() !== results.correctedQuery.toLowerCase() && (
              <button
                type="button"
                onClick={() => handleSelectQuery(results.originalQuery!)}
                className="underline text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-colors cursor-pointer ml-1 rounded"
              >
                Search for <em>{results.originalQuery}</em> instead
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── 3. FILTER TABS & SECONDARY PILLS (Compact Mobile Fold + Zero Left-Clip Scroll Rails) ── */}
      {sourceScope !== 'library' && !isSearchingNewQuery && resolvedQuery.length > 0 && hasResults && (
        <div className="space-y-2.5 sm:space-y-3">
          <div className="flex items-center gap-2 max-w-full">
            <div className="relative flex-1 min-w-0">
              <div className="overflow-x-auto scrollbar-none flex justify-start py-1 px-0.5 touch-pan-x flex-nowrap">
                <NeoTabs tabs={searchTabs} activeTab={activeTab} onChange={setActiveTab} variant="segmented" />
              </div>
              <div className="sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[var(--pageBG)] to-transparent z-10" />
            </div>
            <button
              type="button"
              onClick={() => setShowMobileFilters((v) => !v)}
              aria-expanded={showMobileFilters || activeFilterCount > 0}
              aria-label="Toggle language and mood filters"
              className={`md:hidden shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${showMobileFilters || activeFilterCount > 0
                ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border-transparent shadow-sm'
                : 'bg-[var(--surface-glass)] text-[var(--systemSecondary)] border-[var(--border-subtle)]'
                }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}</span>
            </button>
          </div>

          <div className={`${showMobileFilters || activeFilterCount > 0 ? 'block' : 'hidden md:block'} space-y-2 pt-0.5`}>
            {/* Language filter rail */}
            <div className="relative max-w-full">
              <div
                role="tablist"
                aria-label="Filter by language"
                className="flex items-center justify-start gap-2 overflow-x-auto scrollbar-none py-1 px-1 touch-pan-x flex-nowrap md:flex-wrap md:overflow-visible"
              >
                {LANGUAGE_PILLS.map((lang) => {
                  const isSelected = selectedLanguage === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedLanguage(lang.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-150 shrink-0 cursor-pointer border ${isSelected
                        ? 'shadow-sm'
                        : 'border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                        }`}
                      style={
                        isSelected
                          ? { backgroundColor: 'var(--keyColorBG)', color: 'var(--keyColorText)', borderColor: 'var(--keyColorBG)' }
                          : { backgroundColor: 'var(--surface-glass)' }
                      }
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[var(--pageBG)] to-transparent z-10" />
            </div>

            {/* Mood & Version combined compact horizontal filter rail */}
            <div className="relative max-w-full">
              <div
                role="tablist"
                aria-label="Filter by mood and version"
                className="flex items-center justify-start gap-2 overflow-x-auto scrollbar-none py-1 px-1 touch-pan-x flex-nowrap md:flex-wrap md:overflow-visible"
              >
                {MOOD_PILLS.map((m) => {
                  const isSelected = selectedMood === m.id;
                  return (
                    <button
                      key={`mood_${m.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedMood(m.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all duration-150 shrink-0 cursor-pointer border ${isSelected
                        ? 'shadow-sm'
                        : 'border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                        }`}
                      style={
                        isSelected
                          ? { backgroundColor: 'var(--keyColorBG)', color: 'var(--keyColorText)', borderColor: 'var(--keyColorBG)' }
                          : { backgroundColor: 'var(--surface-glass)' }
                      }
                    >
                      {m.label}
                    </button>
                  );
                })}
                <span className="h-4 w-[1px] bg-[var(--labelDivider)] shrink-0 mx-0.5" aria-hidden="true" />
                {VERSION_PILLS.map((v) => {
                  const isSelected = selectedVersion === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedVersion(v.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-all duration-150 shrink-0 cursor-pointer border ${isSelected
                        ? 'shadow-sm'
                        : 'border-[var(--border-subtle)] text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)]'
                        }`}
                      style={
                        isSelected
                          ? { backgroundColor: 'var(--keyColorBG)', color: 'var(--keyColorText)', borderColor: 'var(--keyColorBG)' }
                          : { backgroundColor: 'var(--surface-glass)' }
                      }
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[var(--pageBG)] to-transparent z-10" />
            </div>
          </div>
        </div>
      )}

      {/* ── 4. COMPACT LOADING SKELETON STATE ── */}
      {sourceScope !== 'library' && isSearchingNewQuery && (
        <div className="space-y-6 pt-2 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <div className="h-4 w-24 rounded animate-shimmer" />
              <div
                className="p-6 rounded-2xl border space-y-4"
                style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="w-28 h-28 mx-auto rounded-2xl animate-shimmer" />
                <div className="space-y-2 text-center">
                  <div className="h-5 w-40 mx-auto rounded animate-shimmer" />
                  <div className="h-3.5 w-24 mx-auto rounded animate-shimmer" />
                </div>
              </div>
            </div>
            <div className="lg:col-span-7 space-y-3">
              <div className="h-4 w-28 rounded animate-shimmer" />
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl border flex items-center gap-3 px-4"
                    style={{ backgroundColor: 'var(--surface-glass)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="w-10 h-10 rounded-lg shrink-0 animate-shimmer" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-48 rounded animate-shimmer" />
                      <div className="h-3 w-32 rounded animate-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── LIBRARY SOURCE VIEW WHEN LIBRARY TAB SELECTED ── */}
      {sourceScope === 'library' && (
        <div className="space-y-4 pt-1 max-w-3xl mx-auto">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold tracking-tight text-[var(--systemPrimary)]">
              In Your Library &amp; Recent Listening
            </h3>
            <span className="text-xs text-[var(--systemSecondary)]">{libraryMatches.length} tracks</span>
          </div>
          {libraryMatches.length === 0 ? (
            <NeoEmptyState
              icon={SearchIcon}
              title="No matching library tracks"
              description="Play songs or save favorites to quickly search your personal listening collection here."
            />
          ) : (
            <div className="space-y-1">
              {libraryMatches.map((song, idx) => (
                <NeoTrackRow
                  key={`lib_${song.id}_${idx}`}
                  track={song}
                  index={idx}
                  showIndex={false}
                  playlistContext={libraryMatches}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 5. IDLE DISCOVERY & RECENT LIST (Clean List Rows Like iOS Showcase) ── */}
      {sourceScope !== 'library' && !inputQuery.trim() && !isSearchingNewQuery && (
        <div className="space-y-7 pt-1 max-w-3xl mx-auto">
          {(recentSearches.length > 0 || history.length > 0) && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold tracking-tight text-[var(--systemPrimary)]">
                  Recent searches
                </h3>
                {recentSearches.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllRecent}
                    className="text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-colors cursor-pointer"
                    aria-label="Clear all recent searches"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {recentSearches.map((term) => {
                  const matchedTrack = history.find(
                    (t) =>
                      t.title.toLowerCase().includes(term.toLowerCase()) ||
                      getArtistName(t.artists || t.artist).toLowerCase().includes(term.toLowerCase())
                  );
                  const isTrackPlaying = matchedTrack && currentTrack?.id === matchedTrack.id && isPlaying;
                  return (
                    <motion.div
                      key={term}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => (matchedTrack ? playTrack(matchedTrack, history) : handleSelectQuery(term))}
                      className="group flex items-center gap-3 py-2 px-1.5 rounded-xl hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-[var(--neo-surface)] border border-white/10 flex items-center justify-center">
                        {matchedTrack ? (
                          <Artwork
                            track={matchedTrack}
                            source={resolveArtwork(matchedTrack)}
                            size="small"
                            alt={matchedTrack.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <History className="h-4 w-4 text-[var(--systemSecondary)]" />
                        )}
                        {isTrackPlaying && (
                          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--systemPrimary)] truncate">
                          {matchedTrack ? matchedTrack.title : term}
                        </div>
                        <div className="text-xs text-[var(--systemSecondary)] truncate">
                          {matchedTrack ? getArtistName(matchedTrack.artists || matchedTrack.artist) : 'Recent search'}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => removeRecentSearch(term, e)}
                        className="p-2 text-[var(--systemTertiary)] hover:text-[var(--systemPrimary)] rounded-full cursor-pointer transition-colors shrink-0"
                        aria-label={`Remove ${term} from recent searches`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Trending Searches */}
          <div className="space-y-3">
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[var(--systemSecondary)] flex items-center gap-2">
              <TrendingUp className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Trending Globally
            </h3>
            <div className="flex flex-wrap gap-2">
              {TRENDING_SEARCHES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleSelectQuery(item)}
                  className="px-3.5 py-1.5 rounded-full border border-[var(--border-subtle)] hover:border-[var(--keyColor)]/50 text-xs font-semibold text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] transition-all cursor-pointer"
                  style={{ backgroundColor: 'var(--surface-glass)' }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Global Languages */}
          <div className="space-y-3">
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[var(--systemSecondary)] flex items-center gap-2">
              <Globe className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Global Languages
            </h3>
            <div className="flex flex-wrap gap-2">
              {LANGUAGE_PILLS.filter((l) => l.id !== 'all').map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleSelectQuery(lang.label)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--keyColor)]/50 text-xs font-bold transition-all cursor-pointer active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--surface-glass)', color: 'var(--systemPrimary)' }}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Curated Hubs */}
          <div className="space-y-3">
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[var(--systemSecondary)] flex items-center gap-2">
              <Compass className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Browse Categories
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {DISCOVER_GENRES.map((g, idx) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => router.push(g.destination)}
                  className="p-4 rounded-2xl border border-[var(--border-subtle)] hover:border-[var(--keyColor)]/50 active:scale-[0.98] transition-all flex flex-col justify-between min-h-[100px] text-left cursor-pointer group shadow-sm hover-lift artwork-press"
                  style={{
                    background: `linear-gradient(135deg, color-mix(in srgb, ${idx % 2 === 0 ? 'var(--keyColor)' : '#00E5FF'} 14%, var(--surface-glass)), var(--surface-glass))`,
                  }}
                  aria-label={`Open ${g.name} curated hub - ${g.genre}`}
                >
                  <span className="text-xs font-extrabold text-[var(--systemPrimary)] group-hover:text-[var(--keyColor)] transition-colors">
                    {g.name}
                  </span>
                  <span className="text-[11px] text-[var(--systemSecondary)] transition-colors">
                    {g.genre}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 6. ZERO RESULTS RECOVERY ── */}
      {sourceScope !== 'library' && !isSearchingNewQuery && resolvedQuery.trim().length > 0 && !hasResults && (
        <div className="space-y-8">
          <NeoEmptyState
            icon={SearchIcon}
            title="We couldn't find an exact track for that search"
            description={`No exact match found for "${resolvedQuery}". Check for spelling differences, try English/Romanized spelling, or explore trending recommendations below.`}
            actionText="Explore Browse"
            onAction={() => router.push('/browse')}
          />

          <div className="space-y-3 pt-4">
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[var(--systemSecondary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--keyColor)' }} /> Recommended Discoveries
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {TRENDING_SEARCHES.slice(0, 6).map((item) => (
                <NeoCard
                  key={item}
                  interactive
                  onClick={() => handleSelectQuery(item)}
                  className="p-3 cursor-pointer text-center"
                >
                  <p className="text-xs font-bold truncate">{item}</p>
                  <p className="text-[10px] text-[var(--systemSecondary)] mt-1">Trending</p>
                </NeoCard>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 7. SEARCH RESULTS PRESENTATION ── */}
      {sourceScope !== 'library' && !isSearchingNewQuery && resolvedQuery.trim().length > 0 && hasResults && (
        <div className="space-y-8">
          {activeTab === 'All' && results.topResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {(() => {
                if (results.topResult?.type === 'artist') {
                  const artist = results.topResult.data as Artist;
                  return (
                    <div className="lg:col-span-5 space-y-2.5 sm:space-y-3">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--systemSecondary)]">Top Artist</h3>
                      <NeoCard
                        interactive
                        onClick={() => router.push(`/artists/${encodeURIComponent(artist.id || artist.name)}`)}
                        className="p-4 sm:p-6 flex sm:block items-center gap-4 sm:space-y-4 group relative overflow-hidden hover-lift artwork-press transition-all duration-300"
                      >
                        <Artwork
                          source={artist.imageUrl || artist.avatarUrl || (artist as { coverUrl?: string }).coverUrl}
                          size="large"
                          aspectRatio="circle"
                          alt={artist.name}
                          type="artist"
                          className="w-16 h-16 sm:w-32 sm:h-32 sm:mx-auto rounded-full object-cover border border-[var(--border-subtle)] shadow-xl shrink-0 group-hover:scale-105 transition-transform"
                        />
                        <div className="min-w-0 flex-1 text-left sm:text-center space-y-0.5 sm:space-y-1">
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-block mb-0.5 sm:mb-1"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--keyColor) 14%, transparent)',
                              color: 'var(--keyColor)',
                              borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
                            }}
                          >
                            ARTIST
                          </span>
                          <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight group-hover:text-[var(--keyColor)] transition-colors truncate">
                            {artist.name}
                          </h2>
                          <p className="text-xs text-[var(--systemSecondary)] font-semibold truncate">
                            {artist.genres && artist.genres.length > 0 ? artist.genres.slice(0, 2).join(' • ') : 'Verified Artist'}
                          </p>
                        </div>
                      </NeoCard>
                    </div>
                  );
                }

                const topTrack: Track | null =
                  results.topResult?.type === 'song' ? (results.topResult.data as Track) : filteredSongs[0] || null;

                if (!topTrack) return null;

                return (
                  <div className="lg:col-span-5 space-y-2.5 sm:space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--systemSecondary)]">Top Result</h3>
                    <NeoCard
                      interactive
                      onClick={() => playTrack(topTrack)}
                      className="p-4 sm:p-6 space-y-3 sm:space-y-4 group relative overflow-hidden shadow-2xl hover-lift artwork-press transition-all duration-300 hover:shadow-[0_0_60px_rgba(var(--keyColor-rgb),0.2)]"
                    >
                      <div className="flex sm:block items-center gap-3.5 sm:space-y-4">
                        <Artwork
                          source={resolveArtwork(topTrack)}
                          size="large"
                          canonicalId={topTrack.id}
                          type="track"
                          className="w-20 h-20 sm:w-32 sm:h-32 rounded-2xl object-cover border border-[var(--border-subtle)] shadow-xl shrink-0 group-hover:scale-105 transition-transform"
                        />

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border inline-block"
                              style={{
                                backgroundColor: 'color-mix(in srgb, var(--keyColor) 14%, transparent)',
                                color: 'var(--keyColor)',
                                borderColor: 'color-mix(in srgb, var(--keyColor) 35%, transparent)',
                              }}
                            >
                              EXACT MATCH
                            </span>
                            {topTrack.title.toLowerCase().includes('acoustic') && (
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 inline-block">
                                ACOUSTIC
                              </span>
                            )}
                          </div>

                          <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight group-hover:text-[var(--keyColor)] transition-colors truncate">
                            {topTrack.title}
                          </h2>
                          <p className="text-xs sm:text-sm text-[var(--systemSecondary)] font-semibold truncate">
                            {getArtistName(topTrack.artists || topTrack.artist)}
                          </p>
                        </div>
                      </div>

                      <div className="pt-1 sm:pt-2 flex items-center gap-3">
                        <NeoButton
                          variant="primary"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            playTrack(topTrack);
                          }}
                        >
                          <Play className="h-4 w-4 fill-current ml-0.5" /> Play
                        </NeoButton>
                      </div>
                    </NeoCard>
                  </div>
                );
              })()}

              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--systemSecondary)]">Top Songs</h3>
                <div className="space-y-1">
                  {filteredSongs.slice(0, 4).map((song, idx) => (
                    <NeoTrackRow
                      key={`${song.id}_${idx}`}
                      track={song}
                      index={idx}
                      showIndex={false}
                      playlistContext={filteredSongs}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SONGS LIST */}
          {(activeTab === 'All' || activeTab === 'Songs') && filteredSongs.length > 0 && (
            <NeoSection
              title="Songs"
              actionText={activeTab === 'All' ? 'See all songs' : undefined}
              onAction={() => setActiveTab('Songs')}
            >
              <div className="space-y-1">
                {(activeTab === 'Songs' ? filteredSongs : filteredSongs.slice(0, 8)).map((song, idx) => (
                  <NeoTrackRow
                    key={`${song.id}_${idx}`}
                    track={song}
                    index={idx}
                    showIndex={true}
                    playlistContext={filteredSongs}
                  />
                ))}
              </div>
            </NeoSection>
          )}

          {/* ARTISTS GRID */}
          {(activeTab === 'All' || activeTab === 'Artists') && results.artists.length > 0 && (
            <NeoSection
              title="Artists"
              actionText={activeTab === 'All' ? 'See all artists' : undefined}
              onAction={() => setActiveTab('Artists')}
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4 stagger-children">
                {results.artists.map((art, idx) => (
                  <NeoCard
                    key={`${art.id}_${idx}`}
                    interactive
                    onClick={() => router.push(`/artists/${encodeURIComponent(art.id || art.name)}`)}
                    className="p-4 text-center space-y-3 group cursor-pointer hover-lift artwork-press transition-all duration-300"
                  >
                    <Artwork
                      source={art.imageUrl || art.avatarUrl}
                      size="medium"
                      aspectRatio="circle"
                      alt={art.name}
                      type="artist"
                      className="w-24 h-24 mx-auto rounded-full object-cover border border-[var(--border-subtle)] shadow-lg group-hover:scale-105 transition-transform"
                    />
                    <div>
                      <h4 className="font-bold text-xs sm:text-sm text-[var(--systemPrimary)] truncate group-hover:text-[var(--keyColor)] transition-colors">
                        {art.name}
                      </h4>
                      <p className="text-[11px] text-[var(--systemSecondary)] mt-0.5">Artist</p>
                    </div>
                  </NeoCard>
                ))}
              </div>
            </NeoSection>
          )}

          {/* ALBUMS GRID */}
          {(activeTab === 'All' || activeTab === 'Albums') && results.albums.length > 0 && (
            <NeoSection
              title="Albums"
              actionText={activeTab === 'All' ? 'See all albums' : undefined}
              onAction={() => setActiveTab('Albums')}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 stagger-children">
                {results.albums.map((alb, idx) => (
                  <NeoCard
                    key={`${alb.id}_${idx}`}
                    interactive
                    onClick={() => router.push(`/albums/${encodeURIComponent(alb.id || alb.title || alb.name || '')}`)}
                    className="p-3 space-y-2.5 group cursor-pointer hover-lift artwork-press transition-all duration-300"
                  >
                    <Artwork
                      source={resolveArtwork(alb)}
                      size="medium"
                      canonicalId={alb.id}
                      type="album"
                      className="w-full aspect-square rounded-xl object-cover border border-[var(--border-subtle)] shadow-md group-hover:scale-105 transition-transform"
                    />
                    <div>
                      <h4 className="font-bold text-xs sm:text-sm text-[var(--systemPrimary)] truncate group-hover:text-[var(--keyColor)] transition-colors">
                        {alb.title || alb.name}
                      </h4>
                      <p className="text-[11px] text-[var(--systemSecondary)] truncate mt-0.5">
                        {alb.artistName || (Array.isArray(alb.artists) ? alb.artists.join(', ') : 'Album')}
                      </p>
                    </div>
                  </NeoCard>
                ))}
              </div>
            </NeoSection>
          )}

          {/* PLAYLISTS GRID */}
          {(activeTab === 'All' || activeTab === 'Playlists') && results.playlists.length > 0 && (
            <NeoSection
              title="Playlists"
              actionText={activeTab === 'All' ? 'See all playlists' : undefined}
              onAction={() => setActiveTab('Playlists')}
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 stagger-children">
                {results.playlists.map((pl, idx) => (
                  <NeoCard
                    key={`${pl.id}_${idx}`}
                    interactive
                    onClick={() => router.push(`/playlists/${encodeURIComponent(pl.id || pl.name)}`)}
                    className="p-3 space-y-2.5 group cursor-pointer hover-lift artwork-press transition-all duration-300"
                  >
                    <Artwork
                      source={resolveArtwork(pl)}
                      size="medium"
                      canonicalId={pl.id}
                      type="playlist"
                      className="w-full aspect-square rounded-xl object-cover border border-[var(--border-subtle)] shadow-md group-hover:scale-105 transition-transform"
                    />
                    <div>
                      <h4 className="font-bold text-xs sm:text-sm truncate group-hover:text-[var(--keyColor)] transition-colors">
                        {pl.name}
                      </h4>
                      <p className="text-[11px] text-[var(--systemSecondary)] truncate mt-0.5">By {pl.owner || 'NeoTunes'}</p>
                    </div>
                  </NeoCard>
                ))}
              </div>
            </NeoSection>
          )}

          {/* ADDONS (LOSSLESS / EXTERNAL) RESULTS */}
          {(activeTab === 'All' || activeTab === 'Addons') && (
            <NeoSection
              title="Lossless Addon Sources"
              actionText={addonTracks.length > 0 && activeTab === 'All' ? 'See all addon matches' : 'Manage Addons'}
              onAction={() => (addonTracks.length > 0 && activeTab === 'All' ? setActiveTab('Addons') : router.push('/addons'))}
            >
              {addonTracks.length > 0 ? (
                <div className="space-y-1.5">
                  {(activeTab === 'Addons' ? addonTracks : addonTracks.slice(0, 6)).map(({ addonName, track }, idx) => (
                    <div
                      key={`${track.id}_${idx}`}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-2xl border hover:bg-[var(--systemQuinary)] transition-colors"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-glass)' }}
                    >
                      <div className="min-w-0 flex-1">
                        <NeoTrackRow
                          track={track}
                          index={idx}
                          showIndex={false}
                          playlistContext={addonTracks.map((x) => x.track)}
                        />
                      </div>
                      <span
                        className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--keyColor) 15%, transparent)',
                          color: 'var(--keyColor)',
                        }}
                      >
                        <Puzzle className="h-3 w-3" /> {addonName} • {track.codec || 'HI-RES'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                activeTab === 'Addons' && (
                  <NeoEmptyState
                    icon={Puzzle}
                    title="No enabled Addons matched this query"
                    description="Install or enable FLAC/Lossless NeoTunes Open-Addon endpoints in Addons to stream directly here."
                    actionText="Open Addons"
                    onAction={() => router.push('/addons')}
                  />
                )
              )}
            </NeoSection>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <FeatureErrorBoundary featureName="Search">
      <Suspense
        fallback={
          <div className="p-8 text-center text-xs text-[var(--systemSecondary)] animate-pulse">Loading Search...</div>
        }
      >
        <SearchContent />
      </Suspense>
    </FeatureErrorBoundary>
  );
}
