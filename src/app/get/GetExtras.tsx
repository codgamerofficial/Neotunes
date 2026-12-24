'use client';

import React, { useState } from 'react';
import { Check, Copy, QrCode, Share2, X } from 'lucide-react';

const SHARE_URL = 'https://neotunes.vercel.app/get';

export default function GetExtras() {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored on restricted webviews
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'NeoTunes — Lossless Music & Word-Synced Lyrics',
          text: 'Download NeoTunes for Android & Windows, or stream ad-free on the Web.',
          url: SHARE_URL,
        });
        return;
      } catch {
        // User dismissed share sheet
      }
    }
    await handleCopy();
  };

  return (
    <div className="mt-5 space-y-3">
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-white/85 hover:bg-white/[0.12] hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Link
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-white/85 hover:bg-white/[0.12] hover:text-white transition-colors"
        >
          <Share2 className="h-3.5 w-3.5" />
          Share
        </button>

        <button
          type="button"
          onClick={() => setShowQr((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-white/85 hover:bg-white/[0.12] hover:text-white transition-colors"
        >
          {showQr ? (
            <>
              <X className="h-3.5 w-3.5" />
              Hide QR
            </>
          ) : (
            <>
              <QrCode className="h-3.5 w-3.5" />
              QR Code
            </>
          )}
        </button>
      </div>

      {showQr && (
        <div className="mx-auto flex w-fit flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white p-4 shadow-2xl">
          <img
            src="/images/neotunes-get-qr.svg"
            alt="QR code to download NeoTunes"
            width={180}
            height={180}
            className="h-44 w-44"
          />
          <p className="text-[11px] font-bold tracking-tight text-[#06070C]/80">
            Scan on phone to open /get
          </p>
        </div>
      )}
    </div>
  );
}
