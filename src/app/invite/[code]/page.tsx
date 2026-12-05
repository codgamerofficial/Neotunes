'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Radio, Loader2 } from 'lucide-react';
import { jamSessionManager } from '@/services/jamSessionManager';
import { useSettingsStore } from '@/store/settings-store';

export default function InviteRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const code = decodeURIComponent((params?.code as string) || '').trim();
  const displayName = useSettingsStore((s) => s.displayName) || 'Listener';
  const [status, setStatus] = useState('Resolving Listen Together invite...');

  useEffect(() => {
    let active = true;
    (async () => {
      if (!code) {
        router.replace('/jam');
        return;
      }
      setStatus(`Joining room ${code.toUpperCase()}...`);
      const session = await jamSessionManager.joinRemoteSession(code, displayName);
      if (active) {
        router.replace(`/jam/${encodeURIComponent(session.id)}`);
      }
    })();
    return () => {
      active = false;
    };
  }, [code, displayName, router]);

  return (
    <div
      className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center space-y-4"
      style={{ color: 'var(--textPrimary)' }}
    >
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
        style={{ backgroundColor: 'color-mix(in srgb, var(--keyColor) 16%, transparent)', color: 'var(--keyColor)' }}
      >
        <Radio className="h-8 w-8 animate-pulse" />
      </div>
      <div className="space-y-1">
        <h1 className="text-lg font-extrabold">{status}</h1>
        <p className="text-xs flex items-center justify-center gap-2" style={{ color: 'var(--textSecondary)' }}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calibrating NTP clock offset &amp; room state...
        </p>
      </div>
    </div>
  );
}
