import { Track } from '@/types';

export interface JamMember {
  id: string;
  name: string;
  avatarUrl: string;
  isHost: boolean;
  joinedAt: string;
}

export interface JamChatMessage {
  id: string;
  userId: string;
  userName: string;
  avatarUrl: string;
  message: string;
  timestamp: number;
}

export interface JamReaction {
  id: string;
  userName: string;
  emoji: string;
  timestamp: number;
}

export interface JamSession {
  id: string;
  roomName: string;
  genre: string;
  hostId: string;
  hostName: string;
  inviteCode: string;
  isPrivate: boolean;
  allowGuestQueue: boolean;
  hostOnlyControl?: boolean;
  members: JamMember[];
  currentTrack: Track | null;
  positionMs: number;
  anchorServerMs?: number;
  anchorPosMs?: number;
  isPlaying: boolean;
  queueSeq?: number;
  queue: Track[];
  chatMessages: JamChatMessage[];
  reactions: JamReaction[];
}

class JamSessionManager {
  private sessions: Map<string, JamSession> = new Map();
  private activeSessionId: string | null = null;
  private channel: BroadcastChannel | null = null;
  private subscribers: Set<(session: JamSession) => void> = new Set();

  constructor() {
    if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel('neotunes_jam_sync');
        this.channel.onmessage = (event) => {
          const updated = event.data as JamSession | undefined;
          if (updated?.id) {
            this.sessions.set(updated.id, updated);
            this.notifySubscribers(updated);
          }
        };
      } catch {
        this.channel = null;
      }
    }
  }

  private notifySubscribers(session: JamSession) {
    for (const cb of this.subscribers) {
      try {
        cb(session);
      } catch { }
    }
  }

  private broadcastSession(session: JamSession) {
    this.sessions.set(session.id, session);
    try {
      this.channel?.postMessage(session);
    } catch { }
    this.notifySubscribers(session);
  }

  public subscribe(cb: (session: JamSession) => void): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  /**
   * NeoTunes 4-sample RTT-min NTP clock offset estimator.
   * Returns offsetMs to add to Date.now() to approximate serverTimeMs.
   */
  public async estimateServerClockOffset(): Promise<{ offsetMs: number; rttMs: number }> {
    let bestRtt = Number.POSITIVE_INFINITY;
    let bestOffset = 0;

    for (let i = 0; i < 2; i++) {
      try {
        const t0 = Date.now();
        const res = await fetch('/api/jam?action=time', {
          cache: 'no-store',
          signal: AbortSignal.timeout(2500),
        });
        const t3 = Date.now();
        if (!res.ok) continue;
        const data = await res.json();
        const serverMs = Number(data?.serverTimeMs);
        if (!Number.isFinite(serverMs)) continue;
        const rtt = Math.max(0, t3 - t0);
        const estimatedClientAtServer = t0 + rtt / 2;
        if (rtt < bestRtt) {
          bestRtt = rtt;
          bestOffset = Math.round(serverMs - estimatedClientAtServer);
        }
      } catch { }
    }

    return {
      offsetMs: bestOffset,
      rttMs: Number.isFinite(bestRtt) ? bestRtt : 0,
    };
  }

  /**
   * Computes current live playback position using anchor-and-offset extrapolation.
   */
  public computeLivePositionMs(session: JamSession, serverClockOffsetMs = 0): number {
    const basePos = session.anchorPosMs ?? session.positionMs ?? 0;
    if (!session.isPlaying || !session.anchorServerMs) return basePos;
    const approxServerNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, approxServerNow - session.anchorServerMs);
    return basePos + elapsed;
  }

  public getPublicSessions(): JamSession[] {
    return Array.from(this.sessions.values()).filter((s) => !s.isPrivate);
  }

  public async fetchRemoteSessions(): Promise<JamSession[]> {
    try {
      const res = await fetch('/api/jam', { cache: 'no-store' });
      if (!res.ok) return this.getPublicSessions();
      const data = await res.json();
      if (Array.isArray(data?.sessions)) {
        for (const s of data.sessions) {
          this.sessions.set(s.id, s);
        }
        return data.sessions;
      }
    } catch { }
    return this.getPublicSessions();
  }

  public async fetchRemoteSession(idOrCode: string): Promise<JamSession | null> {
    try {
      const res = await fetch(`/api/jam?id=${encodeURIComponent(idOrCode)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.sessions.set(data.session.id, data.session);
          return data.session;
        }
      }
    } catch { }
    return this.getSession(idOrCode);
  }

  public getSession(idOrCode: string): JamSession | null {
    if (this.sessions.has(idOrCode)) return this.sessions.get(idOrCode)!;
    const upper = idOrCode.toUpperCase();
    for (const session of this.sessions.values()) {
      if (session.inviteCode.toUpperCase() === upper || session.id.toUpperCase() === upper) {
        return session;
      }
    }
    return null;
  }

  public async createRemoteSession(params: {
    roomName: string;
    hostName: string;
    genre: string;
    isPrivate?: boolean;
    allowGuestQueue?: boolean;
    hostOnlyControl?: boolean;
    currentTrack?: Track | null;
  }): Promise<JamSession> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', ...params }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.activeSessionId = data.session.id;
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    return this.createSession(
      params.roomName,
      params.hostName,
      params.genre,
      params.isPrivate,
      params.allowGuestQueue
    );
  }

  public async joinRemoteSession(idOrCode: string, memberName: string): Promise<JamSession> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'join', id: idOrCode, memberName }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.activeSessionId = data.session.id;
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    return this.joinSession(idOrCode, memberName);
  }

  public async syncPlayback(
    sessionId: string,
    patch: {
      currentTrack?: Track | null;
      positionMs?: number;
      isPlaying?: boolean;
      hostOnlyControl?: boolean;
    }
  ): Promise<JamSession | null> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'syncPlayback', id: sessionId, ...patch }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    const local = this.getSession(sessionId);
    if (local) {
      Object.assign(local, patch, {
        anchorServerMs: Date.now(),
        anchorPosMs: patch.positionMs ?? local.positionMs,
      });
      this.broadcastSession(local);
      return local;
    }
    return null;
  }

  public async pushChatMessage(sessionId: string, userName: string, message: string): Promise<JamSession | null> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'chat', id: sessionId, userName, message }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    this.sendChatMessage(sessionId, userName, message);
    return this.getSession(sessionId);
  }

  public async pushReaction(sessionId: string, userName: string, emoji: string): Promise<JamSession | null> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'react', id: sessionId, userName, emoji }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    this.sendReaction(sessionId, userName, emoji);
    return this.getSession(sessionId);
  }

  public async pushQueueTrack(sessionId: string, track: Track): Promise<JamSession | null> {
    try {
      const res = await fetch('/api/jam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'enqueue', id: sessionId, track }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.session) {
          this.broadcastSession(data.session);
          return data.session;
        }
      }
    } catch { }
    this.addTrackToQueue(sessionId, track);
    return this.getSession(sessionId);
  }

  public createSession(
    roomName: string,
    hostName: string,
    genre: string = 'General Jam',
    isPrivate: boolean = false,
    allowGuestQueue: boolean = true
  ): JamSession {
    const id = 'JAM-' + Math.random().toString(36).substring(2, 7).toUpperCase();
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const now = Date.now();
    const host: JamMember = {
      id: 'usr_' + now,
      name: hostName || 'Jam Host',
      avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&q=80',
      isHost: true,
      joinedAt: new Date(now).toISOString(),
    };

    const newSession: JamSession = {
      id,
      roomName: roomName.trim() || `${hostName}'s Jam`,
      genre,
      hostId: host.id,
      hostName,
      inviteCode,
      isPrivate,
      allowGuestQueue,
      hostOnlyControl: false,
      members: [host],
      currentTrack: null,
      positionMs: 0,
      anchorServerMs: now,
      anchorPosMs: 0,
      isPlaying: false,
      queueSeq: 1,
      queue: [],
      chatMessages: [
        {
          id: 'sys_' + now,
          userId: 'system',
          userName: 'NeoTunes',
          avatarUrl: '',
          message: `Room "${roomName}" created! Share invite code ${inviteCode} with friends.`,
          timestamp: now,
        },
      ],
      reactions: [],
    };

    this.activeSessionId = id;
    this.broadcastSession(newSession);
    return newSession;
  }

  public joinSession(idOrCode: string, memberName: string): JamSession {
    let session = this.getSession(idOrCode);
    if (!session) {
      session = this.createSession(`${memberName}'s Jam Room`, memberName);
    }

    const existing = session.members.find((m) => m.name.toLowerCase() === memberName.toLowerCase());
    if (!existing) {
      session.members.push({
        id: 'usr_' + Date.now() + Math.random().toString(36).substring(2, 4),
        name: memberName || 'Guest Listener',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&q=80',
        isHost: false,
        joinedAt: new Date().toISOString(),
      });
      session.chatMessages.push({
        id: 'sys_join_' + Date.now(),
        userId: 'system',
        userName: 'NeoTunes',
        avatarUrl: '',
        message: `${memberName} tuned into the jam!`,
        timestamp: Date.now(),
      });
    }

    this.activeSessionId = session.id;
    this.broadcastSession(session);
    return session;
  }

  public addTrackToQueue(sessionId: string, track: Track): void {
    const session = this.getSession(sessionId);
    if (session) {
      session.queue.push(track);
      this.broadcastSession(session);
    }
  }

  public sendChatMessage(sessionId: string, userName: string, message: string): void {
    const session = this.getSession(sessionId);
    if (session && message.trim()) {
      session.chatMessages.push({
        id: 'chat_' + Date.now(),
        userId: 'usr_active',
        userName,
        avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&q=80',
        message: message.trim(),
        timestamp: Date.now(),
      });
      this.broadcastSession(session);
    }
  }

  public sendReaction(sessionId: string, userName: string, emoji: string): void {
    const session = this.getSession(sessionId);
    if (session) {
      session.reactions.push({
        id: 'react_' + Date.now(),
        userName,
        emoji,
        timestamp: Date.now(),
      });
      this.broadcastSession(session);
    }
  }

  public getActiveSession(): JamSession | null {
    return this.activeSessionId ? this.sessions.get(this.activeSessionId) || null : null;
  }
}

export const jamSessionManager = new JamSessionManager();
