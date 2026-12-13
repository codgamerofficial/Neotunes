import type { Track } from '@/types';

export const STAGE_SYNC_CHANNEL_NAME = 'neotunes_stage_sync_v1';
const SNAPSHOT_STORAGE_KEY = 'neotunes_stage_snapshot_v1';

export interface StageSyncSnapshot {
  version: 1;
  senderId: string;
  sentAt: number;
  track: Track | null;
  isPlaying: boolean;
  progress: number;
  progressUpdatedAt: number;
  duration: number;
  playbackRate: number;
  seekNonce: number;
  bpm: number | null;
  sourceName: string;
}

export type StageRemoteCommand =
  | { kind: 'STAGE_CMD'; command: 'TOGGLE_PLAY' | 'NEXT' | 'PREV'; senderId: string; sentAt: number }
  | { kind: 'STAGE_CMD'; command: 'SEEK'; seekTime: number; senderId: string; sentAt: number }
  | { kind: 'STAGE_CMD'; command: 'REQUEST_SNAPSHOT'; senderId: string; sentAt: number };

type ChannelMessage = ({ kind: 'STAGE_SNAPSHOT' } & StageSyncSnapshot) | StageRemoteCommand;

const TAB_SENDER_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Math.random().toString(36).slice(2, 10)}`;

export function getTabSenderId(): string {
  return TAB_SENDER_ID;
}

export function publishStageSnapshot(snapshot: Omit<StageSyncSnapshot, 'version' | 'senderId' | 'sentAt'>): void {
  if (typeof window === 'undefined') return;
  const payload: { kind: 'STAGE_SNAPSHOT' } & StageSyncSnapshot = {
    kind: 'STAGE_SNAPSHOT',
    version: 1,
    senderId: TAB_SENDER_ID,
    sentAt: Date.now(),
    ...snapshot,
  };

  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(payload));
  } catch {}

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(STAGE_SYNC_CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    } catch {}
  }
}

export function readLastStageSnapshot(): StageSyncSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StageSyncSnapshot;
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function sendStageCommand(
  cmd:
    | { command: 'TOGGLE_PLAY' | 'NEXT' | 'PREV' | 'REQUEST_SNAPSHOT' }
    | { command: 'SEEK'; seekTime: number }
): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(STAGE_SYNC_CHANNEL_NAME);
    const msg: StageRemoteCommand = {
      kind: 'STAGE_CMD',
      senderId: TAB_SENDER_ID,
      sentAt: Date.now(),
      ...cmd,
    };
    ch.postMessage(msg);
    ch.close();
  } catch {}
}

export function subscribeStageSync(handlers: {
  onSnapshot?: (snapshot: StageSyncSnapshot) => void;
  onCommand?: (cmd: StageRemoteCommand) => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(STAGE_SYNC_CHANNEL_NAME);
      ch.onmessage = (ev: MessageEvent<ChannelMessage>) => {
        const msg = ev.data;
        if (!msg || msg.senderId === TAB_SENDER_ID) return;
        if (msg.kind === 'STAGE_SNAPSHOT') {
          handlers.onSnapshot?.(msg);
        } else if (msg.kind === 'STAGE_CMD') {
          handlers.onCommand?.(msg);
        }
      };
    } catch {}
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== SNAPSHOT_STORAGE_KEY || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue) as StageSyncSnapshot;
      if (parsed && parsed.senderId !== TAB_SENDER_ID) {
        handlers.onSnapshot?.(parsed);
      }
    } catch {}
  };

  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      ch?.close();
    } catch {}
  };
}
