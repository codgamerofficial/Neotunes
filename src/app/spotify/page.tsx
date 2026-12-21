'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  DownloadCloud,
  Play,
  ListPlus,
  CheckCircle2,
  Sparkles,
  Music,
  Link2,
  FileText,
  Upload,
  ClipboardPaste,
  X,
  RefreshCw,
  AlertTriangle,
  ArrowLeftRight,
  Download,
  Check,
  Search,
  StopCircle,
  Disc3,
  ExternalLink,
  Pencil,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import { usePlaybackStore } from '@/store/playback-store';
import { likedSongsService } from '@/services/likedSongsService';
import { NeoCard } from '@/components/ui/NeoCard';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';
import {
  describeImportUrl,
  exportTracksToCsv,
  exportTracksToM3u,
  formatDurationShort,
  getSourceDisplayLabel,
  parsePlainTrackList,
  type ExtractedPlaylistPayload,
  type ImportSourcePlatform,
  type ParsedImportTrack,
  type ResolvedImportRow,
} from '@/services/playlistImport';
import { getArtistName, type Track } from '@/types';

type InputTab = 'link' | 'text' | 'file';
type FilterMode = 'all' | 'matched' | 'unmatched';

interface UiImportRow extends ResolvedImportRow {
  rowKey: string;
  status: 'pending' | 'resolving' | 'done';
  selected: boolean;
}

const SAMPLE_LISTS: Array<{ label: string; name: string; lines: string }> = [
  {
    label: 'Bollywood & Desi',
    name: 'Desi Favorites Mix',
    lines: [
      'Kesariya - Arijit Singh',
      'Apna Bana Le - Arijit Singh',
      'Wavy - Karan Aujla',
      'Tauba Tauba - Karan Aujla',
      'Holud Pakhi - LoFi - DJ Rik, BiKi',
    ].join('\n'),
  },
  {
    label: 'Global Pop',
    name: 'Global Pop Essentials',
    lines: [
      'Blinding Lights - The Weeknd',
      'Starboy - The Weeknd',
      'Cruel Summer - Taylor Swift',
      'Levitating - Dua Lipa',
      'Die With A Smile - Lady Gaga, Bruno Mars',
    ].join('\n'),
  },
  {
    label: 'Phonk & Viral',
    name: 'Viral Phonk Mix',
    lines: [
      'Aam Pata Jora Jora - Sagar Ghosh',
      'MONTAGEM AMBRA (Slowed) - Enøch, CRVNER',
      'Ashke - Karan Aujla',
    ].join('\n'),
  },
];

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function platformBadgeLabel(platform: ImportSourcePlatform): string {
  switch (platform) {
    case 'spotify':
      return 'Spotify';
    case 'youtube':
      return 'YouTube Music';
    case 'deezer':
      return 'Deezer';
    case 'file':
      return 'Imported File';
    default:
      return 'Tracklist';
  }
}

function confidenceBadgeStyle(confidence: UiImportRow['confidence']): {
  label: string;
  className: string;
} {
  switch (confidence) {
    case 'exact':
      return {
        label: 'Exact',
        className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      };
    case 'high':
      return {
        label: 'High',
        className: 'bg-[rgba(var(--keyColor-rgb),0.14)] text-[var(--keyColor)] border-[rgba(var(--keyColor-rgb),0.3)]',
      };
    case 'medium':
      return {
        label: 'Good',
        className: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
      };
    case 'low':
      return {
        label: 'Review',
        className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      };
    default:
      return {
        label: 'Unmatched',
        className: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
      };
  }
}

export default function SpotifyImportPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { playTrack } = usePlaybackStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);

  const [activeTab, setActiveTab] = useState<InputTab>('link');
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedTracks, setUploadedTracks] = useState<ParsedImportTrack[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [playlistTitle, setPlaylistTitle] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [playlistSubtitle, setPlaylistSubtitle] = useState('');
  const [playlistCover, setPlaylistCover] = useState<string | null>(null);
  const [sourcePlatform, setSourcePlatform] = useState<ImportSourcePlatform>('spotify');
  const [totalTruncated, setTotalTruncated] = useState(false);

  const [rows, setRows] = useState<UiImportRow[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [resolvingBatch, setResolvingBatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPlaylistId, setSavedPlaylistId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [expandedAltKey, setExpandedAltKey] = useState<string | null>(null);
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState('');
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const detectedUrlLabel = useMemo(() => describeImportUrl(urlInput), [urlInput]);

  const textLineCount = useMemo(() => {
    if (!textInput.trim()) return 0;
    return parsePlainTrackList(textInput).length;
  }, [textInput]);

  const stats = useMemo(() => {
    const total = rows.length;
    const done = rows.filter((r) => r.status === 'done').length;
    const matched = rows.filter((r) => r.status === 'done' && Boolean(r.matched)).length;
    const exactOrHigh = rows.filter(
      (r) => r.status === 'done' && (r.confidence === 'exact' || r.confidence === 'high')
    ).length;
    const unmatched = rows.filter((r) => r.status === 'done' && !r.matched).length;
    const selectedCount = rows.filter((r) => r.matched && r.selected).length;
    return { total, done, matched, exactOrHigh, unmatched, selectedCount };
  }, [rows]);

  const selectedTracks = useMemo(
    () => rows.filter((r) => r.matched && r.selected).map((r) => r.matched!),
    [rows]
  );

  const allMatchedTracks = useMemo(
    () => rows.map((r) => r.matched).filter((t): t is Track => Boolean(t)),
    [rows]
  );

  const filteredRows = useMemo(() => {
    if (filterMode === 'matched') return rows.filter((r) => r.status === 'done' && r.matched);
    if (filterMode === 'unmatched') return rows.filter((r) => r.status === 'done' && !r.matched);
    return rows;
  }, [rows, filterMode]);

  const collageCovers = useMemo(() => {
    if (playlistCover) return [playlistCover];
    const imgs: string[] = [];
    for (const r of rows) {
      const src = r.matched?.artworkUrl || r.query.coverUrl;
      if (src && !imgs.includes(src)) imgs.push(src);
      if (imgs.length >= 4) break;
    }
    return imgs;
  }, [playlistCover, rows]);

  const isBusy = extracting || resolvingBatch;
  const progressPct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setUrlInput(clip.trim());
        setErrorBanner(null);
        showToast('Pasted link from clipboard', 'info');
      }
    } catch {
      showToast('Clipboard access blocked — press Ctrl+V', 'info');
    }
  };

  const handleFileLoad = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parsePlainTrackList(text);
      if (parsed.length === 0) {
        showToast('No tracks found in that file (use CSV, M3U, JSON, or TXT)', 'error');
        return;
      }
      setUploadedFileName(file.name);
      setUploadedTracks(parsed);
      setErrorBanner(null);
      setActiveTab('file');
      showToast(`Loaded ${parsed.length} tracks from ${file.name}`);
    } catch {
      showToast('Could not read that file', 'error');
    }
  };

  const runBatchResolution = async (initialTracks: ParsedImportTrack[], baseRows: UiImportRow[]) => {
    setResolvingBatch(true);
    cancelRef.current = false;

    const BATCH_SIZE = 5;
    let totalMatched = 0;

    for (let start = 0; start < initialTracks.length; start += BATCH_SIZE) {
      if (cancelRef.current) break;
      const end = Math.min(start + BATCH_SIZE, initialTracks.length);
      const batch = initialTracks.slice(start, end);

      setRows((prev) =>
        prev.map((row, idx) => (idx >= start && idx < end ? { ...row, status: 'resolving' } : row))
      );

      try {
        const res = await fetch('/api/spotify/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'resolve', tracks: batch }),
        });
        const data = await res.json();
        const resolvedBatch: ResolvedImportRow[] = Array.isArray(data?.resolved) ? data.resolved : [];

        for (const r of resolvedBatch) {
          if (r?.matched) totalMatched++;
        }

        setRows((prev) =>
          prev.map((row, idx) => {
            if (idx < start || idx >= end) return row;
            const resolved = resolvedBatch[idx - start];
            if (!resolved) {
              return { ...row, status: 'done', matched: null, score: 0, confidence: 'none', sourceLabel: 'Unmatched', alternatives: [], selected: false };
            }
            return {
              ...row,
              ...resolved,
              status: 'done',
              selected: Boolean(resolved.matched),
            };
          })
        );
      } catch {
        setRows((prev) =>
          prev.map((row, idx) =>
            idx >= start && idx < end
              ? { ...row, status: 'done', matched: null, score: 0, confidence: 'none', sourceLabel: 'Unmatched', alternatives: [], selected: false }
              : row
          )
        );
      }
    }

    setResolvingBatch(false);
    if (cancelRef.current) {
      showToast('Import paused — matched tracks are ready to play', 'info');
    } else if (totalMatched > 0) {
      showToast(`Matched ${totalMatched} of ${baseRows.length} playable tracks`);
    } else {
      showToast('No exact matches found — try editing the query on any row', 'info');
    }
  };

  const handleImportSubmit = async (e?: React.FormEvent, overrideText?: string, overrideName?: string) => {
    e?.preventDefault();
    setErrorBanner(null);
    setSavedPlaylistId(null);
    setExpandedAltKey(null);
    setEditingRowKey(null);
    setFilterMode('all');

    let extracted: ExtractedPlaylistPayload | null = null;

    if (activeTab === 'file' && !overrideText) {
      if (uploadedTracks.length === 0) {
        setErrorBanner('Drop or choose a CSV, M3U, JSON, or TXT file first.');
        return;
      }
      extracted = {
        playlistName: uploadedFileName.replace(/\.(csv|m3u8?|json|txt)$/i, '') || 'Imported File',
        playlistSubtitle: `${uploadedTracks.length} tracks • ${uploadedFileName}`,
        playlistCover: null,
        sourcePlatform: 'file',
        sourceUrl: null,
        totalRequested: uploadedTracks.length,
        totalTruncated: uploadedTracks.length >= 100,
        tracks: uploadedTracks,
      };
    } else if (activeTab === 'text' || overrideText) {
      const sourceText = (overrideText ?? textInput).trim();
      if (!sourceText) {
        setErrorBanner('Paste one or more tracks ("Title - Artist") or choose a sample list.');
        return;
      }
      const parsed = parsePlainTrackList(sourceText);
      if (parsed.length === 0) {
        setErrorBanner('Could not parse track lines. Try format: Kesariya - Arijit Singh');
        return;
      }
      extracted = {
        playlistName: overrideName || 'Imported Mix',
        playlistSubtitle: `${parsed.length} tracks • Custom List`,
        playlistCover: null,
        sourcePlatform: 'text',
        sourceUrl: null,
        totalRequested: parsed.length,
        totalTruncated: parsed.length >= 100,
        tracks: parsed,
      };
    } else {
      if (!urlInput.trim()) {
        setErrorBanner('Paste a public Spotify, YouTube Music, or Deezer link first.');
        return;
      }
      setExtracting(true);
      try {
        const res = await fetch('/api/spotify/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'extract', url: urlInput.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorBanner(data?.error || 'Could not extract tracks from that link.');
          setExtracting(false);
          return;
        }
        extracted = data as ExtractedPlaylistPayload;
      } catch {
        setErrorBanner('Network error contacting importer API. Please try again.');
        setExtracting(false);
        return;
      } finally {
        setExtracting(false);
      }
    }

    if (!extracted || extracted.tracks.length === 0) {
      setErrorBanner('No tracks found to resolve.');
      return;
    }

    setPlaylistTitle(extracted.playlistName || 'Imported Mix');
    setPlaylistSubtitle(extracted.playlistSubtitle || '');
    setPlaylistCover(extracted.playlistCover || null);
    setSourcePlatform(extracted.sourcePlatform);
    setTotalTruncated(Boolean(extracted.totalTruncated));

    const initialRows: UiImportRow[] = extracted.tracks.map((q, idx) => ({
      rowKey: `${q.title}_${idx}_${Date.now()}`,
      query: q,
      matched: null,
      score: 0,
      confidence: 'none',
      sourceLabel: 'Pending',
      alternatives: [],
      status: 'pending',
      selected: false,
    }));

    setRows(initialRows);
    await runBatchResolution(extracted.tracks, initialRows);
  };

  const handleCancelImport = () => {
    cancelRef.current = true;
  };

  const handleSwapAlternative = (rowKey: string, altTrack: Track) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const previousMatched = row.matched;
        const nextAlts = row.alternatives.filter((a) => a.id !== altTrack.id);
        if (previousMatched) nextAlts.unshift(previousMatched);
        return {
          ...row,
          matched: altTrack,
          sourceLabel: getSourceDisplayLabel(altTrack),
          selected: true,
          confidence: row.confidence === 'none' ? 'medium' : row.confidence,
          alternatives: nextAlts.slice(0, 3),
        };
      })
    );
    setExpandedAltKey(null);
    showToast(`Switched to "${altTrack.title}"`, 'info');
  };

  const handleRetryRow = async (row: UiImportRow, queryText?: string) => {
    const raw = (queryText ?? `${row.query.title} ${row.query.artist}`.trim()).trim();
    if (!raw) return;

    setRetryingKey(row.rowKey);
    const parsedSingle = parsePlainTrackList(raw)[0] || { title: raw, artist: '' };
    const retryQuery: ParsedImportTrack = queryText
      ? { ...parsedSingle, coverUrl: row.query.coverUrl }
      : row.query;

    try {
      const res = await fetch('/api/spotify/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'resolve', tracks: [retryQuery] }),
      });
      const data = await res.json();
      const resolved: ResolvedImportRow | undefined = data?.resolved?.[0];
      if (resolved) {
        setRows((prev) =>
          prev.map((r) =>
            r.rowKey === row.rowKey
              ? {
                  ...r,
                  ...resolved,
                  query: retryQuery,
                  status: 'done',
                  selected: Boolean(resolved.matched),
                }
              : r
          )
        );
        if (resolved.matched) {
          showToast(`Matched "${resolved.matched.title}"`);
          setEditingRowKey(null);
        } else {
          showToast('Still unmatched — try shortening the title or adding the artist', 'info');
        }
      }
    } catch {
      showToast('Retry failed due to network error', 'error');
    } finally {
      setRetryingKey(null);
    }
  };

  const handleToggleAllSelected = () => {
    const allSelected = stats.selectedCount === stats.matched && stats.matched > 0;
    setRows((prev) =>
      prev.map((r) => (r.matched ? { ...r, selected: !allSelected } : r))
    );
  };

  const handleSavePlaylist = async () => {
    const tracksToSave = selectedTracks.length > 0 ? selectedTracks : allMatchedTracks;
    if (tracksToSave.length === 0) return;

    setSaving(true);
    try {
      const finalName = playlistTitle.trim() || 'Imported Playlist';
      const pl = await likedSongsService.createPlaylist(
        finalName,
        `Imported from ${platformBadgeLabel(sourcePlatform)} via NeoTunes TrackMatcher`
      );
      for (const trk of tracksToSave) {
        await likedSongsService.addTrackToPlaylist(pl.id, trk);
      }
      setSavedPlaylistId(pl.id);
      showToast(`Saved "${pl.name}" (${tracksToSave.length} tracks)`);
    } catch {
      showToast('Failed to save playlist', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = (format: 'csv' | 'm3u' | 'json') => {
    const list = selectedTracks.length > 0 ? selectedTracks : allMatchedTracks;
    if (list.length === 0) return;
    const safeName = (playlistTitle || 'neotunes-playlist')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '') || 'neotunes-playlist';

    if (format === 'csv') {
      downloadTextFile(`${safeName}.csv`, exportTracksToCsv(list), 'text/csv;charset=utf-8');
    } else if (format === 'm3u') {
      downloadTextFile(`${safeName}.m3u8`, exportTracksToM3u(playlistTitle || 'NeoTunes Playlist', list), 'audio/x-mpegurl;charset=utf-8');
    } else {
      downloadTextFile(
        `${safeName}.json`,
        JSON.stringify({ name: playlistTitle || 'NeoTunes Playlist', tracks: list }, null, 2),
        'application/json'
      );
    }
    setShowExportMenu(false);
    showToast(`Exported ${list.length} tracks as ${format.toUpperCase()}`);
  };

  const handleClearAll = () => {
    cancelRef.current = true;
    setRows([]);
    setPlaylistTitle('');
    setPlaylistSubtitle('');
    setPlaylistCover(null);
    setSavedPlaylistId(null);
    setErrorBanner(null);
    setTotalTruncated(false);
    setUrlInput('');
    setTextInput('');
    setUploadedFileName('');
    setUploadedTracks([]);
  };

  return (
    <FeatureErrorBoundary featureName="Spotify & Playlist Importer">
      <div
        className="relative p-4 sm:p-6 md:p-8 space-y-6 max-w-5xl mx-auto font-sans pb-44 md:pb-40"
        style={{ color: 'var(--systemPrimary)' }}
      >
        {/* Hero Header */}
        <section
          className="relative overflow-hidden rounded-3xl border p-5 sm:p-7"
          style={{
            background:
              'radial-gradient(circle at 88% 12%, rgba(var(--keyColor-rgb), 0.22), transparent 46%), radial-gradient(circle at 12% 100%, rgba(245, 196, 81, 0.10), transparent 44%), var(--surface-glass)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]"
                style={{
                  backgroundColor: 'rgba(var(--keyColor-rgb), 0.12)',
                  borderColor: 'rgba(var(--keyColor-rgb), 0.28)',
                  color: 'var(--keyColor)',
                }}
              >
                <Sparkles className="h-3 w-3" />
                Universal Importer • Zero API Keys
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-3">
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-2xl shrink-0"
                  style={{
                    backgroundColor: 'rgba(var(--keyColor-rgb), 0.16)',
                    color: 'var(--keyColor)',
                  }}
                >
                  <DownloadCloud className="h-5 w-5" />
                </span>
                Spotify &amp; Playlist Importer
              </h1>
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--systemSecondary)' }}>
                Bring any public Spotify, YouTube Music, or Deezer playlist, album, or track — or drop a CSV/M3U file. NeoTunes resolves playable Hi-Res matches across 5 free catalogs automatically.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 lg:max-w-[240px] lg:justify-end">
              {['Spotify', 'YouTube Music', 'Deezer', 'CSV / M3U', 'JSON'].map((chip) => (
                <span
                  key={chip}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                  style={{
                    backgroundColor: 'var(--systemQuinary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--systemSecondary)',
                  }}
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Input Studio Card */}
        <NeoCard glass className="p-4 sm:p-6 space-y-5">
          {/* Segmented Mode Tabs */}
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl border"
            style={{
              backgroundColor: 'var(--systemQuinary)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {[
              { id: 'link' as const, label: 'Paste Link', icon: Link2 },
              { id: 'text' as const, label: 'Tracklist', icon: FileText },
              { id: 'file' as const, label: 'Upload File', icon: Upload },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setErrorBanner(null);
                  }}
                  className="relative flex items-center justify-center gap-2 py-2.5 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--surface-elevated)',
                          color: 'var(--systemPrimary)',
                          boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
                        }
                      : { color: 'var(--systemSecondary)' }
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" style={active ? { color: 'var(--keyColor)' } : undefined} />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleImportSubmit} className="space-y-4">
            {activeTab === 'link' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold" style={{ color: 'var(--systemSecondary)' }}>
                    Public Playlist, Album, or Track URL
                  </label>
                  {detectedUrlLabel && (
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                      style={{
                        backgroundColor: 'rgba(var(--keyColor-rgb), 0.14)',
                        borderColor: 'rgba(var(--keyColor-rgb), 0.3)',
                        color: 'var(--keyColor)',
                      }}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Detected: {detectedUrlLabel}
                    </span>
                  )}
                </div>

                <div
                  className="search-focus flex items-center gap-2 rounded-2xl border px-3 py-1.5 transition-all"
                  style={{
                    backgroundColor: 'var(--systemQuinary)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--systemTertiary)' }} />
                  <input
                    type="text"
                    value={urlInput}
                    onChange={(e) => {
                      setUrlInput(e.target.value);
                      setErrorBanner(null);
                    }}
                    placeholder="https://open.spotify.com/playlist/... or youtube.com/playlist?list=..."
                    className="w-full py-2 bg-transparent text-xs sm:text-sm outline-none"
                    style={{ color: 'var(--systemPrimary)' }}
                  />
                  {urlInput ? (
                    <button
                      type="button"
                      onClick={() => setUrlInput('')}
                      aria-label="Clear link"
                      className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
                      style={{ color: 'var(--systemSecondary)' }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold hover:bg-white/10 cursor-pointer shrink-0"
                      style={{
                        backgroundColor: 'var(--systemQuaternary)',
                        color: 'var(--systemPrimary)',
                      }}
                    >
                      <ClipboardPaste className="h-3 w-3" />
                      Paste
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--systemTertiary)' }}>
                  <span>Supports:</span>
                  {['open.spotify.com', 'spotify.link', 'music.youtube.com', 'deezer.com'].map((host) => (
                    <code
                      key={host}
                      className="px-2 py-0.5 rounded-md font-mono text-[10px]"
                      style={{
                        backgroundColor: 'var(--systemQuinary)',
                        color: 'var(--systemSecondary)',
                      }}
                    >
                      {host}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'text' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold" style={{ color: 'var(--systemSecondary)' }}>
                    Paste one song per line (Title - Artist), CSV, M3U, or JSON
                  </label>
                  {textLineCount > 0 && (
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: 'rgba(var(--keyColor-rgb), 0.14)',
                        color: 'var(--keyColor)',
                      }}
                    >
                      {textLineCount} track{textLineCount === 1 ? '' : 's'} detected
                    </span>
                  )}
                </div>

                <textarea
                  rows={5}
                  value={textInput}
                  onChange={(e) => {
                    setTextInput(e.target.value);
                    setErrorBanner(null);
                  }}
                  placeholder={`Kesariya - Arijit Singh\nBlinding Lights - The Weeknd\nWavy - Karan Aujla\nAam Pata Jora Jora - Sagar Ghosh`}
                  className="w-full px-4 py-3 rounded-2xl border text-xs font-mono outline-none resize-y leading-relaxed"
                  style={{
                    backgroundColor: 'var(--systemQuinary)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--systemPrimary)',
                  }}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--systemTertiary)' }}>
                    Try sample:
                  </span>
                  {SAMPLE_LISTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => {
                        setTextInput(sample.lines);
                        setErrorBanner(null);
                        handleImportSubmit(undefined, sample.lines, sample.name);
                      }}
                      className="px-2.5 py-1 rounded-full border text-[11px] font-semibold hover:brightness-110 transition-all cursor-pointer"
                      style={{
                        backgroundColor: 'var(--systemQuinary)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--systemSecondary)',
                      }}
                    >
                      + {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'file' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileLoad(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-6 py-9 text-center cursor-pointer transition-all"
                style={{
                  borderColor: isDragging ? 'var(--keyColor)' : 'var(--border-subtle)',
                  backgroundColor: isDragging ? 'rgba(var(--keyColor-rgb), 0.08)' : 'var(--systemQuinary)',
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.m3u,.m3u8,.json,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileLoad(file);
                  }}
                />
                <span
                  className="h-12 w-12 rounded-2xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'rgba(var(--keyColor-rgb), 0.14)',
                    color: 'var(--keyColor)',
                  }}
                >
                  <Upload className="h-5 w-5" />
                </span>
                {uploadedFileName ? (
                  <>
                    <p className="text-sm font-bold">{uploadedFileName}</p>
                    <p className="text-xs" style={{ color: 'var(--systemSecondary)' }}>
                      {uploadedTracks.length} tracks ready to resolve • Click to replace file
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-bold">Drop a playlist file here, or click to browse</p>
                    <p className="text-xs max-w-md" style={{ color: 'var(--systemSecondary)' }}>
                      Works with Exportify, Soundiiz, TuneMyMusic CSVs, M3U/M3U8 files, JSON exports, and plain TXT tracklists (up to 100 tracks).
                    </p>
                  </>
                )}
              </div>
            )}

            <AnimatePresence>
              {errorBanner && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="flex-1">{errorBanner}</span>
                  <button type="button" onClick={() => setErrorBanner(null)} className="cursor-pointer opacity-75 hover:opacity-100">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--systemTertiary)' }}>
                <Disc3 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--keyColor)' }} />
                Matches across JioSaavn 320k, YouTube Music, Deezer, iTunes &amp; YouTube
              </span>
              <div className="flex items-center gap-2">
                {resolvingBatch ? (
                  <NeoButton type="button" variant="secondary" size="md" onClick={handleCancelImport}>
                    <StopCircle className="h-4 w-4" />
                    Stop
                  </NeoButton>
                ) : rows.length > 0 ? (
                  <NeoButton type="button" variant="ghost" size="md" onClick={handleClearAll}>
                    Clear
                  </NeoButton>
                ) : null}
                <NeoButton type="submit" variant="primary" size="md" isLoading={extracting} disabled={resolvingBatch}>
                  {resolvingBatch ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Matching {stats.done}/{stats.total}
                    </>
                  ) : (
                    'Resolve Playable Tracks'
                  )}
                </NeoButton>
              </div>
            </div>
          </form>
        </NeoCard>

        {/* Results Panel */}
        {rows.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <NeoCard elevated className="p-4 sm:p-6 space-y-5">
              {/* Playlist Summary Header */}
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                {/* Artwork / Collage */}
                <div
                  className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 border shadow-lg"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--systemQuinary)' }}
                >
                  {collageCovers.length === 1 ? (
                    <img src={collageCovers[0]} alt="" className="w-full h-full object-cover" />
                  ) : collageCovers.length >= 2 ? (
                    <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                      {[0, 1, 2, 3].map((i) =>
                        collageCovers[i] ? (
                          <img key={i} src={collageCovers[i]} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div key={i} className="bg-white/5" />
                        )
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Music className="h-8 w-8" style={{ color: 'var(--systemTertiary)' }} />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                      style={{
                        backgroundColor: 'rgba(var(--keyColor-rgb), 0.14)',
                        borderColor: 'rgba(var(--keyColor-rgb), 0.28)',
                        color: 'var(--keyColor)',
                      }}
                    >
                      {platformBadgeLabel(sourcePlatform)}
                    </span>
                    {totalTruncated && (
                      <span className="text-[10px] text-amber-400 font-semibold">
                        First 100 tracks imported
                      </span>
                    )}
                  </div>

                  {editingTitle ? (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        value={playlistTitle}
                        onChange={(e) => setPlaylistTitle(e.target.value)}
                        onBlur={() => setEditingTitle(false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') setEditingTitle(false);
                        }}
                        className="px-2.5 py-1 rounded-lg border text-lg font-extrabold outline-none flex-1 min-w-0"
                        style={{
                          backgroundColor: 'var(--systemQuinary)',
                          borderColor: 'var(--keyColor)',
                          color: 'var(--systemPrimary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setEditingTitle(false)}
                        className="p-1.5 rounded-lg cursor-pointer"
                        style={{ backgroundColor: 'var(--keyColorBG)', color: 'var(--keyColorText)' }}
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-lg sm:text-xl font-extrabold truncate">{playlistTitle}</h2>
                      <button
                        type="button"
                        onClick={() => setEditingTitle(true)}
                        title="Rename playlist"
                        className="p-1 rounded-md hover:bg-white/10 cursor-pointer shrink-0"
                        style={{ color: 'var(--systemTertiary)' }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {playlistSubtitle && (
                    <p className="text-xs truncate" style={{ color: 'var(--systemSecondary)' }}>
                      {playlistSubtitle}
                    </p>
                  )}

                  {/* Stats Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-400">
                      {stats.matched} / {stats.total} Matched
                    </span>
                    {stats.exactOrHigh > 0 && (
                      <span
                        className="px-2.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'rgba(var(--keyColor-rgb), 0.12)',
                          color: 'var(--keyColor)',
                        }}
                      >
                        {stats.exactOrHigh} High Accuracy
                      </span>
                    )}
                    {stats.unmatched > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/12 text-amber-400">
                        {stats.unmatched} Unmatched
                      </span>
                    )}
                  </div>
                </div>

                {/* Primary Actions */}
                {allMatchedTracks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <NeoButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const queue = selectedTracks.length > 0 ? selectedTracks : allMatchedTracks;
                        if (queue[0]) playTrack(queue[0], queue);
                      }}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Play All
                    </NeoButton>

                    {savedPlaylistId ? (
                      <NeoButton
                        variant="primary"
                        size="sm"
                        onClick={() => router.push(`/playlists/${encodeURIComponent(savedPlaylistId)}`)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open Playlist
                      </NeoButton>
                    ) : (
                      <NeoButton variant="primary" size="sm" isLoading={saving} onClick={handleSavePlaylist}>
                        <ListPlus className="h-3.5 w-3.5" />
                        Save ({stats.selectedCount || allMatchedTracks.length})
                      </NeoButton>
                    )}

                    <div className="relative">
                      <NeoButton
                        variant="outline"
                        size="sm"
                        onClick={() => setShowExportMenu((v) => !v)}
                        aria-label="Export playlist"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export
                      </NeoButton>
                      <AnimatePresence>
                        {showExportMenu && (
                          <motion.div
                            initial={{ opacity: 0, y: 6, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.96 }}
                            className="absolute right-0 mt-1.5 w-36 rounded-xl border p-1 shadow-2xl z-30 neo-glass-elevated"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            {(['csv', 'm3u', 'json'] as const).map((fmt) => (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => handleExport(fmt)}
                                className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer uppercase"
                              >
                                Export {fmt}
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </div>

              {/* Progress Bar */}
              {(resolvingBatch || (stats.done < stats.total && stats.total > 0)) && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--systemSecondary)' }}>
                    <span>Resolving playable audio sources...</span>
                    <span className="font-mono">{progressPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--systemQuaternary)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: 'var(--keyColor)' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: 0.28 }}
                    />
                  </div>
                </div>
              )}

              {/* Filter & Selection Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-1 pt-3">
                  {[
                    { id: 'all' as const, label: `All (${stats.total})` },
                    { id: 'matched' as const, label: `Matched (${stats.matched})` },
                    { id: 'unmatched' as const, label: `Unmatched (${stats.unmatched})` },
                  ].map((pill) => {
                    const active = filterMode === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setFilterMode(pill.id)}
                        className="px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer"
                        style={
                          active
                            ? { backgroundColor: 'var(--keyColorBG)', color: 'var(--keyColorText)' }
                            : { backgroundColor: 'var(--systemQuinary)', color: 'var(--systemSecondary)' }
                        }
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                {stats.matched > 1 && (
                  <button
                    type="button"
                    onClick={handleToggleAllSelected}
                    className="mt-3 text-[11px] font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--systemSecondary)' }}
                  >
                    {stats.selectedCount === stats.matched ? 'Deselect all' : 'Select all matched'}
                  </button>
                )}
              </div>

              {/* Track Rows */}
              <div className="space-y-2">
                {filteredRows.map((row) => {
                  const rowIndex = rows.indexOf(row);
                  const badge = confidenceBadgeStyle(row.confidence);
                  const displayArt = row.matched?.artworkUrl || row.query.coverUrl || '';
                  const displayTitle = row.matched?.title || row.query.title;
                  const displayArtist = row.matched
                    ? getArtistName(row.matched.artists || row.matched.artist)
                    : row.query.artist || 'Unknown Artist';
                  const durSec =
                    row.matched?.duration ||
                    (row.matched?.durationMs ? Math.round(row.matched.durationMs / 1000) : null) ||
                    row.query.durationSec ||
                    null;
                  const showAltDrawer = expandedAltKey === row.rowKey;
                  const showManualEditor = editingRowKey === row.rowKey;
                  const isTitleDifferent =
                    row.matched &&
                    row.matched.title.toLowerCase().trim() !== row.query.title.toLowerCase().trim();

                  return (
                    <div
                      key={row.rowKey}
                      className="rounded-2xl border transition-colors overflow-hidden"
                      style={{
                        backgroundColor: 'var(--systemQuinary)',
                        borderColor: row.matched && row.selected ? 'var(--border-subtle)' : 'var(--labelDivider)',
                      }}
                    >
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-3">
                        {/* Selection / Index */}
                        <div className="flex items-center justify-center w-6 shrink-0">
                          {row.status === 'resolving' ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--keyColor)' }} />
                          ) : row.status === 'pending' ? (
                            <span className="text-[11px] font-mono" style={{ color: 'var(--systemTertiary)' }}>
                              {rowIndex + 1}
                            </span>
                          ) : row.matched ? (
                            <button
                              type="button"
                              aria-label={row.selected ? 'Exclude track' : 'Include track'}
                              onClick={() =>
                                setRows((prev) =>
                                  prev.map((r) => (r.rowKey === row.rowKey ? { ...r, selected: !r.selected } : r))
                                )
                              }
                              className="w-5 h-5 rounded-md border flex items-center justify-center cursor-pointer transition-colors"
                              style={
                                row.selected
                                  ? {
                                      backgroundColor: 'var(--keyColorBG)',
                                      borderColor: 'var(--keyColorBG)',
                                      color: 'var(--keyColorText)',
                                    }
                                  : { borderColor: 'var(--border-subtle)', backgroundColor: 'transparent' }
                              }
                            >
                              {row.selected && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-amber-400" />
                          )}
                        </div>

                        {/* Artwork */}
                        {displayArt ? (
                          <img
                            src={displayArt}
                            alt=""
                            className="w-11 h-11 rounded-xl object-cover shrink-0 ring-1 ring-white/10"
                          />
                        ) : (
                          <div
                            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: 'var(--systemQuaternary)' }}
                          >
                            <Music className="h-4 w-4" style={{ color: 'var(--systemTertiary)' }} />
                          </div>
                        )}

                        {/* Metadata */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs sm:text-sm font-bold truncate">{displayTitle}</span>
                            {durSec && (
                              <span className="hidden sm:inline text-[10px] font-mono shrink-0" style={{ color: 'var(--systemTertiary)' }}>
                                {formatDurationShort(durSec)}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--systemSecondary)' }}>
                            {displayArtist}
                            {row.status === 'done' && !row.matched ? ' • No playable match found' : ''}
                          </div>
                          {isTitleDifferent && (
                            <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--systemTertiary)' }}>
                              Query: {row.query.title} {row.query.artist ? `— ${row.query.artist}` : ''}
                            </div>
                          )}
                        </div>

                        {/* Badges + Actions */}
                        {row.status === 'done' && (
                          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end shrink-0">
                            {row.matched && (
                              <span
                                className="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                                style={{
                                  backgroundColor: 'var(--surface-elevated)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--systemSecondary)',
                                }}
                              >
                                {row.sourceLabel}
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}>
                              {row.matched && row.score > 0 ? `${badge.label} ${row.score}%` : badge.label}
                            </span>

                            {row.alternatives.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedAltKey(showAltDrawer ? null : row.rowKey)}
                                title="Swap match"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold border hover:bg-white/10 transition-colors cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--systemSecondary)' }}
                              >
                                <ArrowLeftRight className="h-3 w-3" />
                                Swap
                                {showAltDrawer ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (showManualEditor) {
                                  setEditingRowKey(null);
                                } else {
                                  setEditingRowKey(row.rowKey);
                                  setManualQuery(`${row.query.title}${row.query.artist ? ` - ${row.query.artist}` : ''}`);
                                }
                              }}
                              title="Edit search query and retry"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold border hover:bg-white/10 transition-colors cursor-pointer"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--systemSecondary)' }}
                            >
                              <Search className="h-3 w-3" />
                              {row.matched ? 'Fix' : 'Retry'}
                            </button>

                            {row.matched && (
                              <NeoButton
                                variant="primary"
                                size="sm"
                                className="!min-h-[30px] !px-3 !py-1 !text-[11px]"
                                onClick={() => playTrack(row.matched!, allMatchedTracks)}
                              >
                                <Play className="h-3 w-3 fill-current" />
                                Play
                              </NeoButton>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Inline Manual Retry Editor */}
                      <AnimatePresence>
                        {showManualEditor && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="border-t px-3 py-2.5 flex items-center gap-2"
                            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(0,0,0,0.18)' }}
                          >
                            <input
                              value={manualQuery}
                              onChange={(e) => setManualQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRetryRow(row, manualQuery);
                              }}
                              placeholder="Title - Artist"
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border text-xs outline-none"
                              style={{
                                backgroundColor: 'var(--systemQuinary)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--systemPrimary)',
                              }}
                            />
                            <NeoButton
                              variant="primary"
                              size="sm"
                              className="!min-h-[30px]"
                              isLoading={retryingKey === row.rowKey}
                              onClick={() => handleRetryRow(row, manualQuery)}
                            >
                              Match
                            </NeoButton>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Inline Alternatives Drawer */}
                      <AnimatePresence>
                        {showAltDrawer && row.alternatives.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="border-t px-3 py-2.5 space-y-1.5"
                            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(0,0,0,0.18)' }}
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--systemTertiary)' }}>
                              Choose another playable match
                            </p>
                            {row.alternatives.map((alt) => (
                              <div
                                key={alt.id}
                                className="flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 border"
                                style={{
                                  backgroundColor: 'var(--systemQuinary)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {alt.artworkUrl ? (
                                    <img src={alt.artworkUrl} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                                  ) : (
                                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                                      <Music className="h-3.5 w-3.5 opacity-50" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-bold truncate">{alt.title}</div>
                                    <div className="text-[10px] truncate" style={{ color: 'var(--systemSecondary)' }}>
                                      {getArtistName(alt.artists || alt.artist)} • {getSourceDisplayLabel(alt)}
                                      {alt.duration ? ` • ${formatDurationShort(alt.duration)}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <NeoButton
                                  variant="secondary"
                                  size="sm"
                                  className="!min-h-[26px] !px-2.5 !py-0.5 !text-[10px]"
                                  onClick={() => handleSwapAlternative(row.rowKey, alt)}
                                >
                                  Use This
                                </NeoButton>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </NeoCard>
          </motion.div>
        )}

        {/* How It Works Empty Strip */}
        {rows.length === 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              {
                step: '01',
                title: 'Paste or Drop Anything',
                desc: 'Public Spotify, YouTube Music, or Deezer links, Exportify CSVs, M3U playlists, JSON, or plain text.',
              },
              {
                step: '02',
                title: 'Multi-Catalog Fuzzy Match',
                desc: 'Scores titles, artists, versions, and duration across JioSaavn 320k, YTM, Deezer, iTunes & YouTube.',
              },
              {
                step: '03',
                title: 'Play Ad-Free or Export',
                desc: 'Listen instantly with synced lyrics, swap versions, save to Playlists, or export to CSV, M3U & JSON.',
              },
            ].map((item) => (
              <NeoCard key={item.step} className="p-4 space-y-1.5">
                <span
                  className="text-[11px] font-mono font-extrabold tracking-widest"
                  style={{ color: 'var(--keyColor)' }}
                >
                  STEP {item.step}
                </span>
                <h3 className="text-sm font-bold">{item.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--systemSecondary)' }}>
                  {item.desc}
                </p>
              </NeoCard>
            ))}
          </div>
        )}
      </div>
    </FeatureErrorBoundary>
  );
}
