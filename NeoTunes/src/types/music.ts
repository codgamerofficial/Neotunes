export type RepeatMode = 'off' | 'all' | 'one';
export type AudioQuality = 'lossless' | 'very_high' | 'high' | 'normal';
export type AccentThemeKey = 'crimson' | 'lime' | 'cyan' | 'violet' | 'pink' | 'emerald';
export type SoundPresetKey = 'studio' | 'bass' | 'vocal' | 'treble' | 'club';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  coverUrl: string;
  sourceId?: string;
  youtubeId?: string;
  previewUrl?: string;
  explicit?: boolean;
  isLossless?: boolean;
}

export interface YtmShelfItem {
  kind: 'song' | 'video' | 'album' | 'playlist' | 'artist' | 'unknown';
  id: string;
  title: string;
  subtitle: string;
  artists: Array<{ name: string; id: string | null }>;
  album: { name: string; id: string | null } | null;
  thumbnail: string | null;
  wide: boolean;
  durationSec: number | null;
  explicit: boolean;
}

export interface YtmShelf {
  title: string;
  strapline: string | null;
  layout: 'tracks' | 'square' | 'video' | 'circle';
  items: YtmShelfItem[];
}

export interface YtmCategoryGroup {
  title: string;
  categories: Array<{
    title: string;
    color: string;
    browseId: string;
    params: string | null;
  }>;
}

export interface LyricLine {
  timeSec: number;
  text: string;
  words?: Array<{ startSec: number; endSec: number; text: string }>;
}

export interface LyricsResult {
  providerLabel: string | null;
  isSynced: boolean;
  timingKind: 'syllable' | 'line' | 'plain';
  lines: LyricLine[];
}

export interface UserPlaylist {
  id: string;
  name: string;
  description?: string;
  tracks: Track[];
  createdAt: string;
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  bio: string;
  signedIn: boolean;
}
