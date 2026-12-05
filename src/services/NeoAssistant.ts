'use client';

import { Track, getArtistName } from '@/types';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { realDeviceManager } from './realDeviceService';
import { likedSongsService } from './likedSongsService';

export type NeoIntent =
  | 'SEARCH_TRACK'
  | 'SEARCH_ARTIST'
  | 'SEARCH_ALBUM'
  | 'DISCOVER_MUSIC'
  | 'PLAY_TRACK'
  | 'PLAY_ARTIST'
  | 'PLAY_ALBUM'
  | 'PLAYLIST_CREATE'
  | 'PLAYLIST_ADD'
  | 'PLAYLIST_REMOVE'
  | 'PLAYLIST_PLAY'
  | 'QUEUE_ADD'
  | 'QUEUE_REMOVE'
  | 'QUEUE_CLEAR'
  | 'NEXT_TRACK'
  | 'PREVIOUS_TRACK'
  | 'PAUSE'
  | 'RESUME'
  | 'SHUFFLE_ON'
  | 'SHUFFLE_OFF'
  | 'REPEAT_ON'
  | 'REPEAT_OFF'
  | 'SHOW_LIBRARY'
  | 'SHOW_LIKED'
  | 'SHOW_HISTORY'
  | 'SHOW_DOWNLOADS'
  | 'SHOW_LYRICS'
  | 'RECOMMEND'
  | 'EXPLAIN_RECOMMENDATION'
  | 'UNKNOWN';

export interface PendingActionInfo {
  actionId: string;
  tool: string;
  arguments: Record<string, any>;
  summary: string;
  expiresAt: number;
}

export interface NeoAssistantResponse {
  intent: NeoIntent;
  reply: string;
  tracks?: Track[];
  executedTools?: Array<{ name: string; source: string; success: boolean }>;
  pendingAction?: PendingActionInfo | null;
  suggestedPrompts?: string[];
  tags?: string[];
  modelId?: string;
  latencyMs?: number;
}

export class NeoAssistant {
  /**
   * Fast Deterministic Local Short-Circuit for 0ms simple player controls
   */
  public static processQuery(query: string): { isDirectCommand: boolean; directResponse?: NeoAssistantResponse } {
    const clean = query.trim().toLowerCase();
    const store = usePlaybackStore.getState();

    if (clean === 'pause' || clean === 'stop') {
      store.setPlaying(false);
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'PAUSE',
          reply: 'Playback paused.',
          executedTools: [{ name: 'pausePlayback', source: 'NeoTunesGlobalPlayer', success: true }],
        },
      };
    }

    if (clean === 'play' || clean === 'resume' || clean === 'continue') {
      store.setPlaying(true);
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'RESUME',
          reply: 'Playback resumed.',
          executedTools: [{ name: 'resumePlayback', source: 'NeoTunesGlobalPlayer', success: true }],
        },
      };
    }

    if (clean === 'next' || clean === 'skip' || clean === 'next song') {
      store.nextTrack();
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'NEXT_TRACK',
          reply: 'Skipped to next track.',
          executedTools: [{ name: 'nextTrack', source: 'NeoTunesQueueController', success: true }],
        },
      };
    }

    if (clean === 'previous' || clean === 'prev' || clean === 'previous song') {
      store.prevTrack();
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'PREVIOUS_TRACK',
          reply: 'Returned to previous track.',
          executedTools: [{ name: 'prevTrack', source: 'NeoTunesQueueController', success: true }],
        },
      };
    }

    if (clean.includes('what\'s playing') || clean.includes('what song is this') || clean === 'current track') {
      const trk = store.currentTrack;
      if (trk) {
        const artistStr = getArtistName(trk.artists || trk.artist);
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'SHOW_LIBRARY',
            reply: `You're currently listening to "${trk.title}" by ${artistStr}.`,
            tracks: [trk],
            executedTools: [{ name: 'getCurrentTrack', source: 'NeoTunesGlobalPlayer', success: true }],
          },
        };
      } else {
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'SHOW_LIBRARY',
            reply: 'No track is currently playing.',
            executedTools: [{ name: 'getCurrentTrack', source: 'NeoTunesGlobalPlayer', success: true }],
          },
        };
      }
    }

    const settings = useSettingsStore.getState();

    // Instant NeoTunes Studio DSP & Theme Shortcuts
    if (/(enable|turn on)\s+karaoke/.test(clean) || clean === 'karaoke on') {
      settings.setKaraokeMode(true);
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'PLAY_TRACK',
          reply: 'Karaoke vocal suppressor enabled (mid-side lead vocal cut active).',
          executedTools: [{ name: 'setKaraokeMode', source: 'NeoAudioGraph', success: true }],
        },
      };
    }

    if (/(disable|turn off)\s+karaoke/.test(clean) || clean === 'karaoke off') {
      settings.setKaraokeMode(false);
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'PLAY_TRACK',
          reply: 'Karaoke mode disabled. Full stereo vocal mix restored.',
          executedTools: [{ name: 'setKaraokeMode', source: 'NeoAudioGraph', success: true }],
        },
      };
    }

    if (/smart dj|loop mix|bass boost|eq flat|vocal boost|spatial (on|off)/.test(clean)) {
      if (clean.includes('smart dj')) {
        settings.setAutomixEnabled(true);
        settings.setAutomixMode('smart_dj');
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'AutoMix switched to Smart DJ harmonic Camelot transition mode.',
            executedTools: [{ name: 'setAutomixMode', source: 'NeoTunesAutoMix', success: true }],
          },
        };
      }
      if (clean.includes('loop mix')) {
        settings.setAutomixEnabled(true);
        settings.setAutomixMode('loop_mix');
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'AutoMix switched to LoopMix phrase transitions.',
            executedTools: [{ name: 'setAutomixMode', source: 'NeoTunesAutoMix', success: true }],
          },
        };
      }
      if (clean.includes('bass boost')) {
        settings.setEqMode('manual');
        settings.setEqualizerPreset('bass_boost');
        settings.setEqualizerBands([5, 4, 1, 0, 0, 1, 2]);
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'Applied Studio Bass Boost curve (+5dB sub-bass shelf).',
            executedTools: [{ name: 'setEqualizerPreset', source: 'NeoAudioGraph', success: true }],
          },
        };
      }
      if (clean.includes('eq flat')) {
        settings.setEqualizerPreset('flat');
        settings.setEqualizerBands([0, 0, 0, 0, 0, 0, 0]);
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'Reset Equalizer curve to reference Flat (0dB).',
            executedTools: [{ name: 'setEqualizerPreset', source: 'NeoAudioGraph', success: true }],
          },
        };
      }
      if (clean.includes('spatial on')) {
        settings.setSpatialAudioEnabled(true);
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'Spatial Haas Wide Soundstage enabled.',
            executedTools: [{ name: 'setSpatialAudio', source: 'NeoAudioGraph', success: true }],
          },
        };
      }
      if (clean.includes('spatial off')) {
        settings.setSpatialAudioEnabled(false);
        return {
          isDirectCommand: true,
          directResponse: {
            intent: 'PLAY_TRACK',
            reply: 'Spatial Soundstage disabled.',
            executedTools: [{ name: 'setSpatialAudio', source: 'NeoAudioGraph', success: true }],
          },
        };
      }
    }

    if (clean === 'light mode' || clean === 'dark mode') {
      const nextTheme = clean === 'light mode' ? 'light' : 'dark';
      settings.setThemeMode(nextTheme);
      return {
        isDirectCommand: true,
        directResponse: {
          intent: 'PLAY_TRACK',
          reply: `Switched Apple Liquid Glass appearance to ${nextTheme} mode.`,
          executedTools: [{ name: 'setThemeMode', source: 'LiquidGlassTheme', success: true }],
        },
      };
    }

    return { isDirectCommand: false };
  }

  private static async applyClientDirectives(directives: any[]): Promise<void> {
    if (!Array.isArray(directives) || directives.length === 0) return;
    const playbackStore = usePlaybackStore.getState();
    const settingsStore = useSettingsStore.getState();

    for (const directive of directives) {
      switch (directive.type) {
        case 'PLAY_TRACK':
          if (directive.payload?.track) {
            playbackStore.playTrack(directive.payload.track, directive.payload.queue || [directive.payload.track]);
          }
          break;
        case 'PAUSE':
          playbackStore.setPlaying(false);
          break;
        case 'RESUME':
          playbackStore.setPlaying(true);
          break;
        case 'NEXT_TRACK':
          playbackStore.nextTrack();
          break;
        case 'PREVIOUS_TRACK':
          playbackStore.prevTrack();
          break;
        case 'SEEK':
          if (typeof directive.payload?.positionSeconds === 'number') {
            playbackStore.seekTo(directive.payload.positionSeconds);
          }
          break;
        case 'ADD_QUEUE':
          if (directive.payload?.track) {
            playbackStore.addToQueue(directive.payload.track);
          }
          break;
        case 'REMOVE_QUEUE':
          if (directive.payload?.trackId) {
            playbackStore.removeFromQueue(directive.payload.trackId);
          }
          break;
        case 'PLAY_NEXT':
          if (directive.payload?.track) {
            playbackStore.addNext(directive.payload.track);
          }
          break;
        case 'CLEAR_QUEUE':
          playbackStore.clearQueue();
          break;
        case 'LIKE_TRACK':
        case 'UNLIKE_TRACK':
          if (directive.payload?.track) {
            await likedSongsService.toggleLike(directive.payload.track);
          }
          break;
        case 'UPDATE_SETTINGS': {
          const p = directive.payload || {};
          if (p.crossfade !== undefined) settingsStore.setCrossfadeDuration(Number(p.crossfade) || 0);
          if (p.crossfadeDuration !== undefined) settingsStore.setCrossfadeDuration(Number(p.crossfadeDuration) || 0);
          if (p.gapless !== undefined || p.gaplessPlayback !== undefined) {
            settingsStore.setGaplessPlayback(Boolean(p.gapless ?? p.gaplessPlayback));
          }
          if (p.autoplay !== undefined) settingsStore.setAutoplay(Boolean(p.autoplay));
          if (p.privateSession !== undefined) settingsStore.setPrivateSession(Boolean(p.privateSession));
          if (p.soundstageMode) settingsStore.setSoundstagePreset(p.soundstageMode);
          if (p.audioQuality) settingsStore.setAudioQuality(p.audioQuality);
          break;
        }
        case 'PLAYLIST_CREATE':
          if (directive.payload?.name) {
            await likedSongsService.createPlaylist(directive.payload.name, directive.payload.description || '');
          }
          break;
        case 'PLAYLIST_DELETE':
          if (directive.payload?.playlistId) {
            try {
              const raw = localStorage.getItem('neotunes_local_playlists');
              if (raw) {
                const filtered = JSON.parse(raw).filter((p: any) => p.id !== directive.payload.playlistId);
                localStorage.setItem('neotunes_local_playlists', JSON.stringify(filtered));
              }
            } catch {}
          }
          break;
        case 'CLEAR_HISTORY':
          try {
            localStorage.removeItem('neotunes_listening_history');
            usePlaybackStore.setState({ history: [] });
          } catch {}
          break;
        case 'CLEAR_DOWNLOADS':
          try {
            localStorage.removeItem('neotunes_downloads');
          } catch {}
          break;
      }
    }
  }

  /**
   * Main Assistant Execution Engine connecting to Amazon Bedrock backend
   */
  public static async handleUserPrompt(
    prompt: string,
    history: any[] = [],
    confirmedActionId?: string
  ): Promise<NeoAssistantResponse> {
    // 1. Fast deterministic check
    if (!confirmedActionId) {
      const directCheck = NeoAssistant.processQuery(prompt);
      if (directCheck.isDirectCommand && directCheck.directResponse) {
        return directCheck.directResponse;
      }
    }

    // 2. Gather full real-time client state for tool execution
    const playbackStore = usePlaybackStore.getState();
    const settingsStore = useSettingsStore.getState();
    let activeDevice: any = null;

    try {
      activeDevice = await realDeviceManager.getCurrentAudioOutput();
    } catch {}

    let downloads: any[] = [];
    try {
      const storedDownloads = localStorage.getItem('neotunes_downloads');
      if (storedDownloads) {
        downloads = JSON.parse(storedDownloads);
      }
    } catch {}

    let likedIds: string[] = [];
    try {
      const storedLiked = localStorage.getItem('neotunes_liked_tracks');
      if (storedLiked) {
        likedIds = JSON.parse(storedLiked);
      }
    } catch {}

    const clientState = {
      currentTrack: playbackStore.currentTrack,
      playbackState: {
        isPlaying: playbackStore.isPlaying,
        progress: playbackStore.progress,
        duration: playbackStore.duration,
        volume: playbackStore.volume,
        playbackStatus: playbackStore.playbackStatus,
        shuffle: playbackStore.shuffle,
        repeatMode: playbackStore.repeatMode,
      },
      queue: playbackStore.queue,
      history: playbackStore.history,
      activeDevice,
      audioCapabilities: {
        spatialAudioAvailable: true,
        soundstageMode: playbackStore.soundstageMode,
        audioQuality: playbackStore.audioQuality,
        sampleRate: '96,000 Hz',
        bitDepth: '24-bit',
      },
      downloads,
      settings: settingsStore,
      likedTrackIds: likedIds,
    };

    // 3. Query Neo Bedrock API Route
    try {
      const res = await fetch('/api/neo/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: history.slice(-6).map((h) => ({
            role: h.role === 'user' || h.sender === 'user' ? 'user' : 'assistant',
            content: typeof h.content === 'string' ? h.content : h.text || '',
          })),
          clientState,
          confirmedActionId,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const tracks: Track[] = data.tracks || [];

        await NeoAssistant.applyClientDirectives(data.clientDirectives || []);

        return {
          intent: (data.clientDirectives?.[0]?.type as NeoIntent) || 'DISCOVER_MUSIC',
          reply: data.reply,
          tracks,
          executedTools: data.executedTools || [],
          pendingAction: data.pendingAction || null,
          tags: ['✨ Neo AI', '🎧 Verified Stream'],
          suggestedPrompts: ['Play something like this', 'What track is currently playing?', 'Show my queue'],
          modelId: data.modelId,
          latencyMs: data.latencyMs,
        };
      }
    } catch (err) {
      console.warn('[NeoAssistant] Remote Bedrock query failed:', err);
    }

    return {
      intent: 'UNKNOWN',
      reply: `I couldn't complete that action right now. Please check your connection.`,
      tracks: [],
    };
  }

  /**
   * Confirms and executes a pending destructive action (e.g. Delete Playlist, Clear History)
   */
  public static async confirmPendingAction(actionId: string): Promise<NeoAssistantResponse> {
    try {
      const res = await fetch('/api/neo/execute-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId }),
      });

      if (res.ok) {
        const result = await res.json();
        await NeoAssistant.applyClientDirectives(result.clientDirectives || []);
        return {
          intent: 'PLAYLIST_REMOVE',
          reply: result.message || 'Action executed successfully.',
          executedTools: [{ name: 'executePendingAction', source: result.source || 'NeoTunes', success: result.success }],
        };
      }
    } catch (err) {
      console.error('Failed to confirm action:', err);
    }

    return {
      intent: 'UNKNOWN',
      reply: 'Failed to execute confirmed action.',
    };
  }
}
