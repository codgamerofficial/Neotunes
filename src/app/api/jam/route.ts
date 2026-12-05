import { NextResponse } from 'next/server';
import type { Track } from '@/types';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const revalidate = 0;

export interface JamServerMember {
  id: string;
  name: string;
  avatarUrl: string;
  isHost: boolean;
  joinedAt: string;
}

export interface JamServerChat {
  id: string;
  userId: string;
  userName: string;
  avatarUrl: string;
  message: string;
  timestamp: number;
}

export interface JamServerReaction {
  id: string;
  userName: string;
  emoji: string;
  timestamp: number;
}

export interface JamServerSession {
  id: string;
  roomName: string;
  genre: string;
  hostId: string;
  hostName: string;
  inviteCode: string;
  isPrivate: boolean;
  allowGuestQueue: boolean;
  hostOnlyControl: boolean;
  members: JamServerMember[];
  currentTrack: Track | null;
  positionMs: number;
  anchorServerMs: number;
  anchorPosMs: number;
  isPlaying: boolean;
  queueSeq: number;
  queue: Track[];
  chatMessages: JamServerChat[];
  reactions: JamServerReaction[];
}

declare global {
  // eslint-disable-next-line no-var
  var __neotunesJamStore: Map<string, JamServerSession> | undefined;
}

function getInitialRooms(): JamServerSession[] {
  const now = Date.now();
  return [
    {
      id: 'JAM-NEO-01',
      roomName: 'Late Night Multiverse Chill',
      genre: 'Lo-Fi & Ambient',
      hostId: 'host_1',
      hostName: 'Aarav',
      inviteCode: 'CHILL26',
      isPrivate: false,
      allowGuestQueue: true,
      hostOnlyControl: false,
      members: [
        {
          id: 'm1',
          name: 'Aarav',
          avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&q=80',
          isHost: true,
          joinedAt: new Date(now - 300_000).toISOString(),
        },
        {
          id: 'm2',
          name: 'Rohan',
          avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&q=80',
          isHost: false,
          joinedAt: new Date(now - 180_000).toISOString(),
        },
      ],
      currentTrack: {
        id: 'jfKfPfyJRdk',
        canonicalId: 'youtube:video:jfKfPfyJRdk',
        title: 'Lofi Hip Hop Radio - Beats to Relax/Study',
        artist: 'Lofi Girl',
        artists: ['Lofi Girl'],
        album: 'Late Night Sessions',
        artworkUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80',
        duration: 215,
        durationMs: 215_000,
        source: 'youtube',
        sourceId: 'jfKfPfyJRdk',
        youtubeVideoId: 'jfKfPfyJRdk',
        playable: true,
      },
      positionMs: 18_000,
      anchorServerMs: now,
      anchorPosMs: 18_000,
      isPlaying: true,
      queueSeq: 1,
      queue: [],
      chatMessages: [
        {
          id: 'c1',
          userId: 'm1',
          userName: 'Aarav',
          avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&q=80',
          message: 'Welcome to the live clock-synced room! Drop tracks in the queue.',
          timestamp: now - 60_000,
        },
      ],
      reactions: [],
    },
    {
      id: 'JAM-BOLLYWOOD-02',
      roomName: 'Arijit Singh & Pritam Acoustic',
      genre: 'Bollywood & Hindi',
      hostId: 'host_2',
      hostName: 'Priya',
      inviteCode: 'ARIJIT26',
      isPrivate: false,
      allowGuestQueue: true,
      hostOnlyControl: false,
      members: [
        {
          id: 'm4',
          name: 'Priya',
          avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&q=80',
          isHost: true,
          joinedAt: new Date(now - 600_000).toISOString(),
        },
      ],
      currentTrack: {
        id: 'BddP6PYo2gs',
        canonicalId: 'youtube:video:BddP6PYo2gs',
        title: 'Kesariya (From "Brahmastra")',
        artist: 'Pritam, Arijit Singh',
        artists: ['Pritam', 'Arijit Singh'],
        album: 'Brahmastra',
        artworkUrl: 'https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg',
        duration: 268,
        durationMs: 268_000,
        source: 'youtube',
        sourceId: 'BddP6PYo2gs',
        youtubeVideoId: 'BddP6PYo2gs',
        playable: true,
      },
      positionMs: 32_000,
      anchorServerMs: now,
      anchorPosMs: 32_000,
      isPlaying: true,
      queueSeq: 1,
      queue: [],
      chatMessages: [
        {
          id: 'c2',
          userId: 'm4',
          userName: 'Priya',
          avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&q=80',
          message: 'Enjoy lossless synced Bollywood acoustics!',
          timestamp: now - 40_000,
        },
      ],
      reactions: [],
    },
    {
      id: 'JAM-SYNTH-03',
      roomName: 'After Hours & Synthwave Drive',
      genre: 'Electronic & Synth',
      hostId: 'host_3',
      hostName: 'Kiran',
      inviteCode: 'SYNTH88',
      isPrivate: false,
      allowGuestQueue: true,
      hostOnlyControl: false,
      members: [
        {
          id: 'm6',
          name: 'Kiran',
          avatarUrl: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&q=80',
          isHost: true,
          joinedAt: new Date(now - 240_000).toISOString(),
        },
      ],
      currentTrack: {
        id: '4NRXx6U8ABQ',
        canonicalId: 'youtube:video:4NRXx6U8ABQ',
        title: 'Blinding Lights',
        artist: 'The Weeknd',
        artists: ['The Weeknd'],
        album: 'After Hours',
        artworkUrl: 'https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg',
        duration: 200,
        durationMs: 200_000,
        source: 'youtube',
        sourceId: '4NRXx6U8ABQ',
        youtubeVideoId: '4NRXx6U8ABQ',
        playable: true,
      },
      positionMs: 12_000,
      anchorServerMs: now,
      anchorPosMs: 12_000,
      isPlaying: true,
      queueSeq: 1,
      queue: [],
      chatMessages: [],
      reactions: [],
    },
  ];
}

function getStore(): Map<string, JamServerSession> {
  if (!globalThis.__neotunesJamStore) {
    globalThis.__neotunesJamStore = new Map();
    for (const room of getInitialRooms()) {
      globalThis.__neotunesJamStore.set(room.id, room);
    }
  }
  return globalThis.__neotunesJamStore;
}

function findSession(idOrCode: string): JamServerSession | null {
  const store = getStore();
  if (store.has(idOrCode)) return store.get(idOrCode)!;
  const upper = idOrCode.trim().toUpperCase();
  for (const s of store.values()) {
    if (s.id.toUpperCase() === upper || s.inviteCode.toUpperCase() === upper) {
      return s;
    }
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');

  if (action === 'time') {
    return NextResponse.json(
      { serverTimeMs: Date.now() },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const idOrCode = searchParams.get('id') || searchParams.get('code');
  if (idOrCode) {
    const session = findSession(idOrCode);
    if (!session) {
      return NextResponse.json({ error: 'Room not found', serverTimeMs: Date.now() }, { status: 404 });
    }
    return NextResponse.json(
      { session, serverTimeMs: Date.now() },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }

  const sessions = Array.from(getStore().values()).filter((s) => !s.isPrivate);
  return NextResponse.json(
    { sessions, serverTimeMs: Date.now() },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body?.action as string;
    const store = getStore();
    const now = Date.now();

    if (action === 'create') {
      const hostName = String(body.hostName || 'Host').trim() || 'Host';
      const roomName = String(body.roomName || `${hostName}'s Jam`).trim();
      const id = 'JAM-' + Math.random().toString(36).substring(2, 7).toUpperCase();
      const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const host: JamServerMember = {
        id: `usr_${now}`,
        name: hostName,
        avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&q=80',
        isHost: true,
        joinedAt: new Date(now).toISOString(),
      };
      const session: JamServerSession = {
        id,
        roomName,
        genre: String(body.genre || 'Lo-Fi & Ambient'),
        hostId: host.id,
        hostName,
        inviteCode,
        isPrivate: Boolean(body.isPrivate),
        allowGuestQueue: body.allowGuestQueue !== false,
        hostOnlyControl: Boolean(body.hostOnlyControl),
        members: [host],
        currentTrack: body.currentTrack || null,
        positionMs: 0,
        anchorServerMs: now,
        anchorPosMs: 0,
        isPlaying: Boolean(body.currentTrack),
        queueSeq: 1,
        queue: [],
        chatMessages: [
          {
            id: `sys_${now}`,
            userId: 'system',
            userName: 'NeoTunes Sync',
            avatarUrl: '',
            message: `Room "${roomName}" live! Invite code: ${inviteCode}`,
            timestamp: now,
          },
        ],
        reactions: [],
      };
      store.set(id, session);
      return NextResponse.json({ session, serverTimeMs: now });
    }

    const idOrCode = String(body.id || body.roomId || body.code || '');
    let session = findSession(idOrCode);

    if (action === 'join') {
      const memberName = String(body.memberName || 'Listener').trim() || 'Listener';
      if (!session) {
        const id = idOrCode.toUpperCase().startsWith('JAM-') ? idOrCode.toUpperCase() : `JAM-${idOrCode.toUpperCase().slice(0, 8)}`;
        const inviteCode = idOrCode.replace(/^JAM-/i, '').toUpperCase().slice(0, 8) || 'LIVE26';
        session = {
          id,
          roomName: `${memberName}'s Listening Room`,
          genre: 'Open Mix',
          hostId: `usr_${now}`,
          hostName: memberName,
          inviteCode,
          isPrivate: false,
          allowGuestQueue: true,
          hostOnlyControl: false,
          members: [],
          currentTrack: null,
          positionMs: 0,
          anchorServerMs: now,
          anchorPosMs: 0,
          isPlaying: false,
          queueSeq: 1,
          queue: [],
          chatMessages: [],
          reactions: [],
        };
        store.set(session.id, session);
      }
      if (!session.members.some((m) => m.name.toLowerCase() === memberName.toLowerCase())) {
        session.members.push({
          id: `usr_${now}_${Math.random().toString(36).slice(2, 5)}`,
          name: memberName,
          avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&q=80',
          isHost: session.members.length === 0,
          joinedAt: new Date(now).toISOString(),
        });
        session.chatMessages.push({
          id: `sys_join_${now}`,
          userId: 'system',
          userName: 'NeoTunes Sync',
          avatarUrl: '',
          message: `${memberName} joined in sync.`,
          timestamp: now,
        });
        session.queueSeq++;
      }
      return NextResponse.json({ session, serverTimeMs: now });
    }

    if (!session) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    if (action === 'syncPlayback') {
      if (body.currentTrack !== undefined) session.currentTrack = body.currentTrack;
      if (typeof body.isPlaying === 'boolean') session.isPlaying = body.isPlaying;
      const posMs = typeof body.positionMs === 'number' ? Math.max(0, body.positionMs) : session.anchorPosMs;
      session.positionMs = posMs;
      session.anchorPosMs = posMs;
      session.anchorServerMs = now;
      if (typeof body.hostOnlyControl === 'boolean') session.hostOnlyControl = body.hostOnlyControl;
      session.queueSeq++;
      return NextResponse.json({ session, serverTimeMs: now });
    }

    if (action === 'chat') {
      const msg = String(body.message || '').trim();
      const userName = String(body.userName || 'Listener');
      if (msg) {
        session.chatMessages.push({
          id: `chat_${now}_${Math.random().toString(36).slice(2, 5)}`,
          userId: String(body.userId || 'usr'),
          userName,
          avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&q=80',
          message: msg.slice(0, 500),
          timestamp: now,
        });
        if (session.chatMessages.length > 100) session.chatMessages.shift();
        session.queueSeq++;
      }
      return NextResponse.json({ session, serverTimeMs: now });
    }

    if (action === 'react') {
      const emoji = String(body.emoji || '🔥').slice(0, 8);
      const userName = String(body.userName || 'Listener');
      session.reactions.push({
        id: `react_${now}_${Math.random().toString(36).slice(2, 5)}`,
        userName,
        emoji,
        timestamp: now,
      });
      if (session.reactions.length > 50) session.reactions.shift();
      session.queueSeq++;
      return NextResponse.json({ session, serverTimeMs: now });
    }

    if (action === 'enqueue' && body.track) {
      session.queue.push(body.track);
      session.queueSeq++;
      return NextResponse.json({ session, serverTimeMs: now });
    }

    return NextResponse.json({ session, serverTimeMs: now });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Jam API error' }, { status: 500 });
  }
}
