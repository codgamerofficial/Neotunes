'use client';

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Copy, Download, Sparkles, X } from 'lucide-react';
import { getArtistName, type Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';

interface LyricCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  track: Track | null;
  defaultQuote?: string;
}

const CARD_THEMES = [
  { id: 'obsidian', label: 'Obsidian', bgA: '#080A12', bgB: '#1E1B2E', accent: '#FA586A' },
  { id: 'cyan', label: 'Cyan Pulse', bgA: '#050B14', bgB: '#0E3548', accent: '#00E5FF' },
  { id: 'aurora', label: 'Aurora Gold', bgA: '#100D08', bgB: '#3A2811', accent: '#F5C451' },
  { id: 'emerald', label: 'Hi-Res Mint', bgA: '#05120D', bgB: '#0B3A2C', accent: '#10B981' },
] as const;

export default function LyricCardModal({ isOpen, onClose, track, defaultQuote = '' }: LyricCardModalProps) {
  const [quote, setQuote] = useState(defaultQuote);
  const [themeId, setThemeId] = useState<(typeof CARD_THEMES)[number]['id']>('obsidian');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  React.useEffect(() => {
    if (isOpen && defaultQuote && !quote) setQuote(defaultQuote);
  }, [isOpen, defaultQuote, quote]);

  const theme = useMemo(
    () => CARD_THEMES.find((t) => t.id === themeId) || CARD_THEMES[0],
    [themeId]
  );

  if (!track) return null;

  const artist = getArtistName(track.artists || track.artist) || 'NeoTunes Artist';
  const artUrl = resolveArtwork(track);
  const displayQuote = quote.trim() || `${track.title} — ${artist}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `“${displayQuote}”\n— ${track.title} • ${artist}\nListen ad-free on NeoTunes: https://neotunes.vercel.app/get`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Rich radial gradient background
      const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
      grad.addColorStop(0, theme.bgA);
      grad.addColorStop(1, theme.bgB);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Glow aura
      const aura = ctx.createRadialGradient(540, 460, 40, 540, 460, 540);
      aura.addColorStop(0, `${theme.accent}44`);
      aura.addColorStop(1, 'transparent');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, 1080, 1350);

      // Draw optional artwork safely
      if (artUrl) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(110, 110, 180, 180, 34);
            ctx.clip();
            ctx.drawImage(img, 110, 110, 180, 180);
            ctx.restore();
            resolve();
          };
          img.onerror = () => resolve();
          img.src = artUrl;
        });
      }

      // Header text
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 40px system-ui, -apple-system, sans-serif';
      ctx.fillText(track.title.slice(0, 28), 325, 182);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(artist.slice(0, 36), 325, 228);

      // Frosted quote card
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(96, 360, 888, 720, 48);
      ctx.fill();
      ctx.stroke();

      // Quote word wrap
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 62px system-ui, -apple-system, sans-serif';
      const words = `“${displayQuote}”`.split(/\s+/);
      let line = '';
      let y = 510;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > 740 && line) {
          ctx.fillText(line, 154, y);
          line = w;
          y += 84;
          if (y > 960) break;
        } else {
          line = test;
        }
      }
      if (line && y <= 1020) ctx.fillText(line, 154, y);

      // Footer branding
      ctx.fillStyle = theme.accent;
      ctx.font = '800 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('NEOTUNES ’27', 110, 1215);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('neotunes.vercel.app/get', 110, 1254);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `neotunes-lyric-${track.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] border border-white/15 bg-[#0B0D16]/95 p-5 shadow-[0_32px_90px_rgba(0,0,0,0.8)] backdrop-blur-2xl text-white"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#FA586A]">
                  <Sparkles className="h-3 w-3" /> Lyric Moment Card
                </div>
                <h3 className="text-base font-black tracking-tight">Create Shareable Poster</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close lyric card studio"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Card Preview */}
            <div
              className="rounded-2xl border border-white/15 p-5 mb-4 relative overflow-hidden"
              style={{
                background: `linear-gradient(145deg, ${theme.bgA}, ${theme.bgB})`,
              }}
            >
              <div className="flex items-center gap-3 mb-4">
                {artUrl && (
                  <img
                    src={artUrl}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-xl object-cover ring-1 ring-white/20"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{track.title}</div>
                  <div className="text-xs text-white/65 truncate">{artist}</div>
                </div>
              </div>
              <p className="text-xl font-black leading-snug tracking-tight text-white">
                “{displayQuote}”
              </p>
              <div className="mt-5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest">
                <span style={{ color: theme.accent }}>NeoTunes ’27</span>
                <span className="text-white/45">/get</span>
              </div>
            </div>

            {/* Theme Pills */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {CARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                    themeId === t.id
                      ? 'bg-white text-[#06070C] border-white'
                      : 'bg-white/[0.06] text-white/75 border-white/15 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <textarea
              id="lyric-card-quote"
              name="lyric-card-quote"
              aria-label="Lyric quote text"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={2}
              placeholder="Paste or type your favorite line from this song..."
              className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-white outline-none focus:border-white/35 resize-none mb-3"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={exporting}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-white text-[#06070C] py-2.5 text-xs font-black hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Rendering...' : 'Download PNG'}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/[0.08] px-4 py-2.5 text-xs font-bold hover:bg-white/[0.15] transition-colors cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
