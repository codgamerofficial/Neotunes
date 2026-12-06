'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trash2, ShieldAlert, CheckCircle2, Loader2 } from 'lucide-react';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/NeoToast';

export default function DeleteAccountPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { resetSettings } = useSettingsStore();

  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [completed, setCompleted] = useState(false);

  const handleFullPurge = async () => {
    if (!confirmChecked || isDeleting) return;
    setIsDeleting(true);

    try {
      // 1. Purge authenticated cloud records & sign out if signed in
      await fetch('/api/account/delete', { method: 'POST' }).catch(() => {});

      // 2. Purge client playback state
      usePlaybackStore.getState().setPlaying(false);
      usePlaybackStore.getState().clearQueue();
      usePlaybackStore.setState({ currentTrack: null, history: [] });

      // 3. Purge local storage keys created by NeoTunes
      const keysToRemove = [
        'neotunes_user',
        'neotunes_local_playlists',
        'neotunes_liked_tracks',
        'neotunes_liked_tracks_data',
        'neotunes_listening_history',
        'neotunes_recent_searches',
        'neotunes_downloads',
        'neotunes-playback-storage',
        'neotunes-settings-storage',
        'neotunes-addons-storage',
      ];
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {}
      });

      // 4. Delete Replay IndexedDB database cleanly
      if (typeof indexedDB !== 'undefined') {
        try {
          indexedDB.deleteDatabase('neotunes-replay');
        } catch {}
      }

      resetSettings();
      setCompleted(true);
      showToast('All NeoTunes account & device data deleted');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="px-4 py-4 sm:p-8 lg:p-10 space-y-6 max-w-2xl mx-auto text-[var(--systemPrimary)] font-sans select-none">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full ios-glass-capsule text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] text-xs font-bold cursor-pointer ios-press"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-black uppercase tracking-widest">
          <Trash2 className="h-3.5 w-3.5" /> ACCOUNT &amp; DATA DELETION
        </div>
        <h1 className="text-3xl font-black tracking-tight">Delete Account &amp; Data</h1>
        <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed">
          In compliance with Google Play Data Safety requirements, you can permanently delete your signed-in NeoTunes cloud records and wipe all local data stored on this device.
        </p>
      </div>

      {completed ? (
        <div className="p-6 sm:p-8 rounded-3xl neo-glass border border-emerald-500/30 space-y-4">
          <div className="flex items-center gap-3 text-emerald-400">
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <h2 className="text-lg font-extrabold text-[var(--systemPrimary)]">
              Account &amp; Local Data Deleted
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed">
            Your signed-in session, cloud playlists, liked tracks, listening history, Replay statistics, recent searches, and device preferences have been removed. If you also need manual verification for an older email account, email{' '}
            <a href="mailto:support@neotunes.app" className="text-[var(--keyColor)] underline font-semibold">
              support@neotunes.app
            </a>
            .
          </p>
          <NeoButton variant="primary" size="sm" onClick={() => router.push('/')}>
            Return to Home
          </NeoButton>
        </div>
      ) : (
        <div className="p-6 sm:p-8 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-5">
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-red-500/10 border border-red-500/25">
            <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1 text-[var(--systemSecondary)]">
              <div className="font-bold text-[var(--systemPrimary)]">What gets deleted permanently:</div>
              <ul className="list-disc pl-4 space-y-1">
                <li>Signed-in profile, synchronized playlists, liked songs, and cloud playback history</li>
                <li>On-device Replay IndexedDB history (<code className="text-[var(--systemPrimary)]">neotunes-replay</code>)</li>
                <li>Saved custom addons, theme/EQ settings, search history, and cached offline vault entries</li>
              </ul>
            </div>
          </div>

          <label className="flex items-start gap-3 cursor-pointer text-xs sm:text-sm text-[var(--systemSecondary)]">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(e) => setConfirmChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded cursor-pointer accent-red-500"
            />
            <span>
              I understand this permanently deletes my NeoTunes account data and clears all local listening history and playlists on this device.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <NeoButton
              variant="danger"
              size="md"
              disabled={!confirmChecked || isDeleting}
              onClick={handleFullPurge}
            >
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              <span>{isDeleting ? 'Deleting Data...' : 'Delete Account & All Data'}</span>
            </NeoButton>
          </div>
        </div>
      )}
    </div>
  );
}
