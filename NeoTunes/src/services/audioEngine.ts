import { Platform } from 'react-native';
import Constants, { AppOwnership, ExecutionEnvironment } from 'expo-constants';
import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';
import type { Track } from '@/types/music';

// Android Expo Go APK does not bundle expo-audio's foreground AudioControlsService
// (only prebuilt / dev-client / EAS builds include the config-plugin manifest entry).
// Note: Do NOT check Boolean(Constants.expoGoConfig), which is also truthy in standalone embedded manifests.
export const isExpoGoClient =
  Constants.appOwnership === AppOwnership.Expo ||
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const isLockScreenSupported =
  Platform.OS !== 'web' && !(Platform.OS === 'android' && isExpoGoClient);

export type LockScreenAction = 'previous' | 'next' | 'favorite' | 'shuffle';

export interface LockScreenControlState {
  isFavorite?: boolean;
  isShuffled?: boolean;
}

type StatusCallback = (status: AudioStatus) => void;
type ActionCallback = (action: LockScreenAction) => void;

class NativeAudioEngine {
  private player: AudioPlayer | null = null;
  private initialized = false;
  private lockScreenActive = false;
  private statusCallbacks = new Set<StatusCallback>();
  private actionHandler: ActionCallback | null = null;
  private lastFinishedTrackKey: string | null = null;
  private currentTrackKey: string | null = null;

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        // Must be 'doNotMix' so OS grants background & lock screen media controls on iOS and Android
        interruptionMode: 'doNotMix',
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });
    } catch (err) {
      console.warn('[NeoAudio] Failed to set audio mode:', err);
    }

    if (Platform.OS === 'android' && !isExpoGoClient) {
      try {
        await requestNotificationPermissionsAsync();
      } catch {
        // Ignore on Android < 13 or when prompt dismissed
      }
    }
  }

  private getOrCreatePlayer(): AudioPlayer {
    if (!this.player) {
      this.player = createAudioPlayer(null, { updateInterval: 50 });
      this.player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish && this.currentTrackKey === this.lastFinishedTrackKey) {
          return;
        }
        if (status.didJustFinish) {
          this.lastFinishedTrackKey = this.currentTrackKey;
        }
        this.statusCallbacks.forEach((cb) => cb(status));
      });
      // Emitted by NeoTunes' patched expo-audio Media3 service when the user taps
      // Previous, Next, Favorite, or Shuffle on the notification, lock screen, or headset.
      (this.player as any).addListener?.('lockScreenAction', (event: { action?: string }) => {
        const action = event?.action;
        if (
          action === 'previous' ||
          action === 'next' ||
          action === 'favorite' ||
          action === 'shuffle'
        ) {
          this.actionHandler?.(action);
        }
      });
    }
    return this.player;
  }

  subscribe(callback: StatusCallback): () => void {
    this.statusCallbacks.add(callback);
    return () => {
      this.statusCallbacks.delete(callback);
    };
  }

  setActionHandler(handler: ActionCallback | null): void {
    this.actionHandler = handler;
  }

  syncLockScreenControls(isFavorite: boolean, isShuffled: boolean): void {
    if (!this.player || !isLockScreenSupported || !this.lockScreenActive) return;
    try {
      (this.player as any).updateLockScreenControlsState?.(isFavorite, isShuffled);
    } catch {
      // Safe no-op on platforms/runtimes without patched native extension
    }
  }

  async loadAndPlay(
    track: Track,
    streamUrl: string,
    rate = 1.0,
    volume = 1.0,
    headers?: Record<string, string>,
    controlState?: LockScreenControlState
  ): Promise<void> {
    await this.ensureInitialized();
    const player = this.getOrCreatePlayer();
    this.currentTrackKey = `${track.id}:${Date.now()}`;
    this.lastFinishedTrackKey = null;

    player.replace({
      uri: streamUrl,
      name: track.title,
      ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    });
    player.volume = Math.max(0, Math.min(1, volume));
    player.setPlaybackRate(Math.max(0.5, Math.min(2.0, rate)), 'high');

    if (isLockScreenSupported) {
      const durationMs =
        typeof track.durationSec === 'number' && track.durationSec > 0
          ? Math.round(track.durationSec * 1000)
          : undefined;
      const isFavorite = Boolean(controlState?.isFavorite);
      const isShuffled = Boolean(controlState?.isShuffled);
      const metadata: Record<string, unknown> = {
        title: track.title,
        artist: track.artist,
        albumTitle: track.album || 'NeoTunes Studio',
        artworkUrl: track.coverUrl,
        ...(durationMs ? { durationMs } : {}),
      };

      try {
        if (!this.lockScreenActive) {
          player.setActiveForLockScreen(
            true,
            metadata as any,
            {
              showSeekForward: false,
              showSeekBackward: false,
              isLiveStream: false,
              showNextPrevious: true,
              showFavorite: true,
              showShuffle: true,
              isFavorite,
              isShuffled,
            } as any
          );
          this.lockScreenActive = true;
        } else {
          player.updateLockScreenMetadata(metadata as any);
          (player as any).updateLockScreenControlsState?.(isFavorite, isShuffled);
        }
      } catch {
        // Lock screen controls unavailable
      }
    }

    player.play();
  }

  play(): void {
    this.player?.play();
  }

  pause(): void {
    this.player?.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    if (!this.player) return;
    await this.player.seekTo(Math.max(0, seconds));
  }

  setVolume(volume: number): void {
    if (!this.player) return;
    this.player.volume = Math.max(0, Math.min(1, volume));
  }

  setPlaybackRate(rate: number): void {
    if (!this.player) return;
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    this.player.setPlaybackRate(clamped, 'high');
  }

  stopAndClear(): void {
    if (!this.player) return;
    this.player.pause();
    try {
      if (this.lockScreenActive) {
        this.player.clearLockScreenControls();
        this.lockScreenActive = false;
      }
    } catch {
      // Ignore on web
    }
  }
}

export const nativeAudioEngine = new NativeAudioEngine();
