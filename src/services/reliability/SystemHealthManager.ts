'use client';

import { SubsystemName, SubsystemState, SystemHealthReport } from '@/types/reliability';
import { usePlaybackStore } from '@/store/playback-store';
import { useAddonsStore } from '@/store/addons-store';
import { neoAudioGraph } from '@/services/neocore/audioGraph';

const START_TIME = Date.now();

export class SystemHealthManager {
  private static subsystemStates: Map<SubsystemName, SubsystemState> = new Map([
    ['PLAYER', 'HEALTHY'],
    ['NETWORK', 'HEALTHY'],
    ['DATABASE', 'HEALTHY'],
    ['SYNC', 'HEALTHY'],
    ['AUTH', 'HEALTHY'],
    ['DOWNLOADS', 'HEALTHY'],
    ['RECOMMENDATIONS', 'HEALTHY'],
    ['AI', 'HEALTHY'],
    ['SOCIAL', 'HEALTHY'],
    ['REALTIME', 'HEALTHY'],
    ['AUDIO', 'HEALTHY'],
    ['CACHE', 'HEALTHY'],
    ['STORAGE', 'HEALTHY'],
  ]);

  public static setStatus(subsystem: SubsystemName, state: SubsystemState): void {
    SystemHealthManager.subsystemStates.set(subsystem, state);
  }

  public static getStatus(subsystem: SubsystemName): SubsystemState {
    return SystemHealthManager.subsystemStates.get(subsystem) || 'HEALTHY';
  }

  /**
   * Generates a real telemetry-derived system health report from browser APIs & active stores.
   */
  public static getHealthReport(): SystemHealthReport {
    const store = usePlaybackStore.getState();
    const addons = useAddonsStore.getState().addons;

    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    SystemHealthManager.setStatus('NETWORK', online ? 'HEALTHY' : 'OFFLINE');
    SystemHealthManager.setStatus('PLAYER', store ? 'HEALTHY' : 'DEGRADED');

    const hasStorage = typeof indexedDB !== 'undefined' && typeof localStorage !== 'undefined';
    SystemHealthManager.setStatus('STORAGE', hasStorage ? 'HEALTHY' : 'DEGRADED');
    SystemHealthManager.setStatus('DOWNLOADS', hasStorage ? 'HEALTHY' : 'DEGRADED');

    const hasAudioCtx =
      typeof window !== 'undefined' &&
      Boolean((window as any).AudioContext || (window as any).webkitAudioContext);
    SystemHealthManager.setStatus(
      'AUDIO',
      !hasAudioCtx
        ? 'DEGRADED'
        : neoAudioGraph.isCorsFallback()
          ? 'DEGRADED'
          : 'HEALTHY'
    );

    const erroredAddon = addons.some((a) => a.enabled && a.status === 'error');
    SystemHealthManager.setStatus('REALTIME', erroredAddon ? 'DEGRADED' : 'HEALTHY');

    const subsystemsObj: Record<string, SubsystemState> = {};
    let hasError = false;
    let hasDegraded = false;

    SystemHealthManager.subsystemStates.forEach((state, key) => {
      subsystemsObj[key] = state;
      if (state === 'ERROR' || state === 'OFFLINE') hasError = true;
      if (state === 'DEGRADED') hasDegraded = true;
    });

    let overallStatus: SubsystemState = 'HEALTHY';
    if (hasError) overallStatus = 'ERROR';
    else if (hasDegraded) overallStatus = 'DEGRADED';

    return {
      overallStatus,
      subsystems: subsystemsObj as SystemHealthReport['subsystems'],
      uptimeSeconds: Math.floor((Date.now() - START_TIME) / 1000),
      lastAuditTimestamp: Date.now(),
    };
  }
}
