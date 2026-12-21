'use client';

import { openDB, type IDBPDatabase } from 'idb';
import { getArtistName, type Track } from '@/types';
import { resolveArtwork } from '@/utils/artwork';
import { scrobbleTrackIfEligible } from './scrobbler';

export interface ReplayTrackEntry {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  art: string;
  ms: number;
  plays: number;
  lastPlayedAt: number;
}

export interface ReplayNameEntry {
  name: string;
  ms: number;
  plays: number;
  art?: string;
}

export interface ReplayDayStats {
  ms: number;
  plays: number;
}

export interface ReplayMonthBucket {
  month: string; // YYYY-MM
  totalMs: number;
  totalPlays: number;
  hours: number[]; // length 24
  days: Record<string, ReplayDayStats>;
  tracks: Record<string, ReplayTrackEntry>;
  artists: Record<string, ReplayNameEntry>;
  albums: Record<string, ReplayNameEntry>;
  genres: Record<string, ReplayNameEntry>;
}

export type ReplayPeriod = 'month' | 'year' | 'all';

export interface ReplaySummary {
  period: ReplayPeriod;
  totalMs: number;
  totalPlays: number;
  uniqueTracks: number;
  uniqueArtists: number;
  streakDays: number;
  topHour: number;
  biggestDay: { date: string; ms: number; plays: number } | null;
  topTracks: ReplayTrackEntry[];
  topArtists: ReplayNameEntry[];
  topAlbums: ReplayNameEntry[];
  topGenres: ReplayNameEntry[];
  hourlyDistribution: number[];
  milestones: string[];
}

const DB_NAME = 'neotunes-replay';
const STORE_NAME = 'buckets';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'month' });
        }
      },
    });
  }
  return dbPromise;
}

function emptyBucket(month: string): ReplayMonthBucket {
  return {
    month,
    totalMs: 0,
    totalPlays: 0,
    hours: Array(24).fill(0),
    days: {},
    tracks: {},
    artists: {},
    albums: {},
    genres: {},
  };
}

function monthKeyOf(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function dayKeyOf(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

class ListeningStatsService {
  private openBucket: ReplayMonthBucket | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSessionTrackId: string | null = null;
  private activeSessionMs = 0;
  private activeSessionCounted = false;
  private lastTickMs = 0;

  private async ensureBucket(month: string): Promise<ReplayMonthBucket> {
    if (this.openBucket && this.openBucket.month === month) return this.openBucket;
    if (typeof window === 'undefined') return emptyBucket(month);
    try {
      const db = await getDb();
      const existing = (await db.get(STORE_NAME, month)) as ReplayMonthBucket | undefined;
      this.openBucket = existing || emptyBucket(month);
      return this.openBucket;
    } catch {
      this.openBucket = emptyBucket(month);
      return this.openBucket;
    }
  }

  private scheduleFlush(): void {
    if (this.flushTimer || !this.openBucket) return;
    this.flushTimer = setTimeout(async () => {
      this.flushTimer = null;
      if (!this.openBucket || typeof window === 'undefined') return;
      try {
        const db = await getDb();
        await db.put(STORE_NAME, this.openBucket);
      } catch {}
    }, 1500);
  }

  public onTrackChanged(track: Track | null): void {
    this.activeSessionTrackId = track?.id || null;
    this.activeSessionMs = 0;
    this.activeSessionCounted = false;
    this.lastTickMs = performance.now();
  }

  public async recordTick(track: Track | null, isPlaying: boolean, durationSec: number, isPrivateSession: boolean): Promise<void> {
    if (typeof window === 'undefined' || isPrivateSession || !track?.id) return;
    const nowPerf = performance.now();
    if (!isPlaying) {
      this.lastTickMs = nowPerf;
      return;
    }

    if (this.activeSessionTrackId !== track.id) {
      this.onTrackChanged(track);
      return;
    }

    const deltaMs = Math.min(2000, Math.max(0, nowPerf - this.lastTickMs));
    this.lastTickMs = nowPerf;
    if (deltaMs < 50) return;

    this.activeSessionMs += deltaMs;
    const thresholdMs = durationSec > 0 && durationSec < 60 ? (durationSec * 1000) * 0.5 : 30_000;
    let countsAsPlay = false;
    if (!this.activeSessionCounted && this.activeSessionMs >= thresholdMs) {
      this.activeSessionCounted = true;
      countsAsPlay = true;
      void scrobbleTrackIfEligible(track);
    }

    await this.recordSample(track, Math.round(deltaMs), countsAsPlay);
  }

  public async recordSample(track: Track, playedMs: number, countsAsPlay: boolean): Promise<void> {
    const now = new Date();
    const month = monthKeyOf(now);
    const day = dayKeyOf(now);
    const hour = now.getHours();
    const bucket = await this.ensureBucket(month);

    const artist = getArtistName(track.artists || track.artist) || 'Unknown Artist';
    const album = typeof track.album === 'object' ? (track.album as any)?.name || 'Single' : (track.album || 'Single');
    const genre = (track.genre || 'Music').trim() || 'Music';
    const art = resolveArtwork(track);

    bucket.totalMs += playedMs;
    if (countsAsPlay) bucket.totalPlays += 1;
    bucket.hours[hour] = (bucket.hours[hour] || 0) + playedMs;

    const dEntry = bucket.days[day] || { ms: 0, plays: 0 };
    dEntry.ms += playedMs;
    if (countsAsPlay) dEntry.plays += 1;
    bucket.days[day] = dEntry;

    const tEntry = bucket.tracks[track.id] || {
      id: track.id,
      title: track.title,
      artist,
      album,
      genre,
      art,
      ms: 0,
      plays: 0,
      lastPlayedAt: Date.now(),
    };
    tEntry.ms += playedMs;
    if (countsAsPlay) tEntry.plays += 1;
    tEntry.lastPlayedAt = Date.now();
    if (!tEntry.art && art) tEntry.art = art;
    bucket.tracks[track.id] = tEntry;

    const aEntry = bucket.artists[artist] || { name: artist, ms: 0, plays: 0, art };
    aEntry.ms += playedMs;
    if (countsAsPlay) aEntry.plays += 1;
    if (!aEntry.art && art) aEntry.art = art;
    bucket.artists[artist] = aEntry;

    if (album && album !== 'Single' && album !== 'YouTube Video') {
      const alEntry = bucket.albums[album] || { name: album, ms: 0, plays: 0, art };
      alEntry.ms += playedMs;
      if (countsAsPlay) alEntry.plays += 1;
      bucket.albums[album] = alEntry;
    }

    const gEntry = bucket.genres[genre] || { name: genre, ms: 0, plays: 0 };
    gEntry.ms += playedMs;
    if (countsAsPlay) gEntry.plays += 1;
    bucket.genres[genre] = gEntry;

    this.scheduleFlush();
  }

  public async getSummary(period: ReplayPeriod = 'all'): Promise<ReplaySummary> {
    if (typeof window === 'undefined') {
      return {
        period,
        totalMs: 0,
        totalPlays: 0,
        uniqueTracks: 0,
        uniqueArtists: 0,
        streakDays: 0,
        topHour: 20,
        biggestDay: null,
        topTracks: [],
        topArtists: [],
        topAlbums: [],
        topGenres: [],
        hourlyDistribution: Array(24).fill(0),
        milestones: [],
      };
    }

    const db = await getDb();
    let buckets = (await db.getAll(STORE_NAME)) as ReplayMonthBucket[];
    if (this.openBucket) {
      buckets = [...buckets.filter((b) => b.month !== this.openBucket!.month), this.openBucket];
    }

    const now = new Date();
    const curMonth = monthKeyOf(now);
    const curYear = String(now.getFullYear());

    const filtered = buckets.filter((b) => {
      if (period === 'month') return b.month === curMonth;
      if (period === 'year') return b.month.startsWith(curYear);
      return true;
    });

    const normArtistKey = (name: string): string =>
      (name || 'Unknown Artist')
        .toLowerCase()
        .replace(/\s*(?:&|,|\band\b|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/g, ', ')
        .replace(/\s+/g, ' ')
        .replace(/,\s*$/g, '')
        .trim();

    const normTrackKey = (entry: ReplayTrackEntry): string =>
      `${(entry.title || '').toLowerCase().trim()}::${normArtistKey(entry.artist)}`;

    const tracks = new Map<string, ReplayTrackEntry>();
    const artists = new Map<string, ReplayNameEntry>();
    const albums = new Map<string, ReplayNameEntry>();
    const genres = new Map<string, ReplayNameEntry>();
    const allDays = new Map<string, ReplayDayStats>();
    const hours = Array(24).fill(0);
    let totalMs = 0;
    let totalPlays = 0;

    for (const b of filtered) {
      totalMs += b.totalMs;
      totalPlays += b.totalPlays;
      b.hours.forEach((h, i) => {
        hours[i] = (hours[i] || 0) + (h || 0);
      });
      for (const [dk, dv] of Object.entries(b.days || {})) {
        const cur = allDays.get(dk) || { ms: 0, plays: 0 };
        allDays.set(dk, { ms: cur.ms + dv.ms, plays: cur.plays + dv.plays });
      }
      for (const [, v] of Object.entries(b.tracks || {})) {
        const tk = normTrackKey(v);
        const cur = tracks.get(tk);
        if (cur) {
          cur.ms += v.ms;
          cur.plays += v.plays;
          cur.lastPlayedAt = Math.max(cur.lastPlayedAt, v.lastPlayedAt);
          if (!cur.art && v.art) cur.art = v.art;
        } else {
          tracks.set(tk, { ...v });
        }
      }
      for (const [k, v] of Object.entries(b.artists || {})) {
        const ak = normArtistKey(v.name || k);
        const cur = artists.get(ak);
        if (cur) {
          cur.ms += v.ms;
          cur.plays += v.plays;
          if (!cur.art && v.art) cur.art = v.art;
        } else {
          artists.set(ak, { ...v });
        }
      }
      for (const [k, v] of Object.entries(b.albums || {})) {
        const cur = albums.get(k);
        if (cur) {
          cur.ms += v.ms;
          cur.plays += v.plays;
        } else {
          albums.set(k, { ...v });
        }
      }
      for (const [k, v] of Object.entries(b.genres || {})) {
        const cur = genres.get(k);
        if (cur) {
          cur.ms += v.ms;
          cur.plays += v.plays;
        } else {
          genres.set(k, { ...v });
        }
      }
    }

    const sortedTracks = Array.from(tracks.values()).sort((a, b) => b.ms - a.ms || b.plays - a.plays);
    const sortedArtists = Array.from(artists.values()).sort((a, b) => b.ms - a.ms || b.plays - a.plays);
    const sortedAlbums = Array.from(albums.values()).sort((a, b) => b.ms - a.ms || b.plays - a.plays);
    const sortedGenres = Array.from(genres.values()).sort((a, b) => b.ms - a.ms || b.plays - a.plays);

    let biggestDay: ReplaySummary['biggestDay'] = null;
    for (const [date, stats] of allDays.entries()) {
      if (!biggestDay || stats.ms > biggestDay.ms) {
        biggestDay = { date, ms: stats.ms, plays: stats.plays };
      }
    }

    // Streak calculation
    const sortedDates = Array.from(allDays.keys()).sort();
    let streakDays = sortedDates.length > 0 ? 1 : 0;
    let bestStreak = streakDays;
    for (let i = 1; i < sortedDates.length; i++) {
      const prev = new Date(sortedDates[i - 1]!);
      const curr = new Date(sortedDates[i]!);
      const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
      if (diffDays === 1) {
        streakDays += 1;
        bestStreak = Math.max(bestStreak, streakDays);
      } else {
        streakDays = 1;
      }
    }

    let topHour = 20;
    let topHourMs = -1;
    hours.forEach((ms, hr) => {
      if (ms > topHourMs) {
        topHourMs = ms;
        topHour = hr;
      }
    });

    const milestones: string[] = [];
    if (totalPlays >= 100) milestones.push('100+ Plays Unlocked');
    else if (totalPlays >= 50) milestones.push('50+ Plays Milestone');
    else if (totalPlays >= 10) milestones.push('10+ Plays Started');
    if (totalMs >= 3600_000) milestones.push(`${Math.floor(totalMs / 3600_000)}h+ Pure Listening`);
    if (bestStreak >= 3) milestones.push(`${bestStreak}-Day Listening Streak`);
    if (sortedArtists.length >= 10) milestones.push(`${sortedArtists.length} Artists Explored`);

    return {
      period,
      totalMs,
      totalPlays,
      uniqueTracks: sortedTracks.length,
      uniqueArtists: sortedArtists.length,
      streakDays: bestStreak,
      topHour,
      biggestDay,
      topTracks: sortedTracks.slice(0, 20),
      topArtists: sortedArtists.slice(0, 15),
      topAlbums: sortedAlbums.slice(0, 15),
      topGenres: sortedGenres.slice(0, 10),
      hourlyDistribution: hours,
      milestones,
    };
  }

  public async exportBackupJson(): Promise<string> {
    const db = await getDb();
    const buckets = await db.getAll(STORE_NAME);
    return JSON.stringify(
      {
        app: 'NeoTunes',
        version: 1,
        exportedAt: new Date().toISOString(),
        buckets,
      },
      null,
      2
    );
  }

  public async importBackupJson(rawJson: string): Promise<number> {
    const parsed = JSON.parse(rawJson);
    const buckets: ReplayMonthBucket[] = Array.isArray(parsed?.buckets)
      ? parsed.buckets
      : Array.isArray(parsed)
        ? parsed
        : [];
    const db = await getDb();
    let count = 0;
    for (const b of buckets) {
      if (b?.month) {
        await db.put(STORE_NAME, b);
        if (this.openBucket?.month === b.month) this.openBucket = b;
        count++;
      }
    }
    return count;
  }
}

export const listeningStatsService = new ListeningStatsService();
