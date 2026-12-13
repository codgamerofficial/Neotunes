'use client';

import React, { useEffect, useState } from 'react';
import KineticLyricsStage from '@/components/player/KineticLyricsStage';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';
import {
  readLastStageSnapshot,
  sendStageCommand,
  subscribeStageSync,
  type StageSyncSnapshot,
} from '@/services/neocore/stageSyncChannel';
import { usePlaybackStore } from '@/store/playback-store';

export default function LyricsSecondScreenPage() {
  const localTrack = usePlaybackStore((s) => s.currentTrack);
  const [snapshot, setSnapshot] = useState<StageSyncSnapshot | null>(() => readLastStageSnapshot());
  const [hasRemoteMaster, setHasRemoteMaster] = useState(false);

  useEffect(() => {
    const initial = readLastStageSnapshot();
    if (initial && Date.now() - initial.sentAt < 60_000) {
      setSnapshot(initial);
      setHasRemoteMaster(true);
    }

    const unsubscribe = subscribeStageSync({
      onSnapshot: (incoming) => {
        setSnapshot(incoming);
        setHasRemoteMaster(true);
      },
    });

    sendStageCommand({ command: 'REQUEST_SNAPSHOT' });
    return unsubscribe;
  }, []);

  const useSecondScreenMode = hasRemoteMaster || (!localTrack && Boolean(snapshot?.track));

  return (
    <FeatureErrorBoundary featureName="Kinetic Stage Second Screen">
      <div className="w-screen h-dvh overflow-hidden bg-[#05060a]">
        <KineticLyricsStage
          mode={useSecondScreenMode ? 'second-screen' : 'standalone'}
          syncedSnapshot={useSecondScreenMode ? snapshot : null}
        />
      </div>
    </FeatureErrorBoundary>
  );
}
