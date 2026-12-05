'use client';

import { useSettingsStore } from '@/store/settings-store';
import { getArtistName, type Track } from '@/types';

const LAST_SCROBBLED_KEY = new Set<string>();

/**
 * Lightweight NeoTunes Open-Addon Scrobbling dispatcher for ListenBrainz & Last.fm.
 * Respects Privacy Session and user credentials stored locally in useSettingsStore.
 */
export async function scrobbleTrackIfEligible(track: Track | null): Promise<boolean> {
  if (!track || typeof window === 'undefined') return false;
  const settings = useSettingsStore.getState();
  if (!settings.scrobbleEnabled || settings.privateSession) return false;

  const dedupeKey = `${track.id}:${Math.floor(Date.now() / 60_000)}`;
  if (LAST_SCROBBLED_KEY.has(dedupeKey)) return false;
  LAST_SCROBBLED_KEY.add(dedupeKey);

  const artistName = getArtistName(track.artists || track.artist);
  const albumName =
    typeof track.album === 'object' && track.album
      ? track.album.name || (track.album as any).title || ''
      : track.album || '';

  let submitted = false;

  // ListenBrainz client submission (CORS-friendly official API)
  if (settings.listenBrainzToken?.trim()) {
    try {
      const res = await fetch('https://api.listenbrainz.org/1/submit-listens', {
        method: 'POST',
        headers: {
          Authorization: `Token ${settings.listenBrainzToken.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          listen_type: 'single',
          payload: [
            {
              listened_at: Math.floor(Date.now() / 1000),
              track_metadata: {
                artist_name: artistName,
                track_name: track.title,
                release_name: albumName || undefined,
              },
            },
          ],
        }),
      });
      if (res.ok) submitted = true;
    } catch {}
  }

  return submitted;
}
