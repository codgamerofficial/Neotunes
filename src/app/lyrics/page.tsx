'use client';

import React from 'react';
import KineticLyricsStage from '@/components/player/KineticLyricsStage';
import { FeatureErrorBoundary } from '@/components/common/FeatureErrorBoundary';

export default function LyricsPage() {
  return (
    <FeatureErrorBoundary featureName="Kinetic Lyrics Stage">
      <div className="w-full h-[calc(100dvh-64px)] min-h-[520px] overflow-hidden">
        <KineticLyricsStage mode="standalone" />
      </div>
    </FeatureErrorBoundary>
  );
}
