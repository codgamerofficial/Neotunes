'use client';

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Keyboard } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string[]; label: string; group: string }> = [
  { group: 'Playback', keys: ['Space'], label: 'Play / Pause current track' },
  { group: 'Playback', keys: ['→'], label: 'Seek forward 10 seconds' },
  { group: 'Playback', keys: ['←'], label: 'Seek backward 10 seconds' },
  { group: 'Playback', keys: ['N'], label: 'Next track' },
  { group: 'Playback', keys: ['P'], label: 'Previous track' },
  { group: 'Playback', keys: ['M'], label: 'Mute / Unmute audio' },
  { group: 'Playback', keys: ['Ctrl / ⌘', '↑ / ↓'], label: 'Adjust volume up / down' },
  { group: 'Navigation', keys: ['Ctrl / ⌘', 'K'], label: 'Open Command Search Palette' },
  { group: 'Navigation', keys: ['?'], label: 'Toggle this shortcuts sheet' },
  { group: 'Lyrics Stage', keys: ['F'], label: 'Toggle fullscreen lyrics stage' },
  { group: 'Lyrics Stage', keys: ['C'], label: 'Toggle ambient lock-screen clock' },
  { group: 'Lyrics Stage', keys: ['E'], label: 'Toggle contextual lyric emojis' },
  { group: 'Lyrics Stage', keys: ['G'], label: 'Toggle warp streaks & rim glow' },
];

export default function KeyboardShortcutsModal({
  isOpen,
  onClose,
}: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const groups = ['Playback', 'Navigation', 'Lyrics Stage'];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md select-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl neo-glass-modal border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5 max-h-[84vh] overflow-y-auto scrollbar-none"
          >
            <div className="flex items-center justify-between border-b border-[var(--labelDivider)] pb-3">
              <div className="flex items-center gap-2.5">
                <Keyboard className="h-5 w-5 text-[var(--keyColor)]" />
                <div>
                  <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">
                    Keyboard Shortcuts
                  </h2>
                  <p className="text-[11px] text-[var(--systemSecondary)]">
                    Quick controls across NeoTunes Studio
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close shortcuts"
                className="p-2 rounded-full hover:bg-white/10 text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5">
              {groups.map((grp) => (
                <div key={grp} className="space-y-2">
                  <h3 className="text-[10px] font-black uppercase tracking-widest text-[var(--keyColor)]">
                    {grp}
                  </h3>
                  <div className="space-y-1.5">
                    {SHORTCUTS.filter((s) => s.group === grp).map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-3 py-2 px-3 rounded-xl bg-[var(--systemQuinary)]/60 border border-[var(--border-subtle)]"
                      >
                        <span className="text-xs font-medium text-[var(--systemPrimary)]">
                          {item.label}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k) => (
                            <kbd
                              key={k}
                              className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-black/40 border border-white/15 text-white"
                            >
                              {k}
                            </kbd>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
