import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Download,
  Globe,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import NeoTuneLogo from '@/components/navigation/NeoTuneLogo';
import GetExtras from './GetExtras';

export const revalidate = 300;

const REPO = 'codgamerofficial/Neotunes';
const LATEST_RELEASE_PAGE = `https://github.com/${REPO}/releases/latest`;
const FALLBACK_VERSION = 'v1.1.2';
const ANDROID_LATEST_APK = `https://github.com/${REPO}/releases/latest/download/app-release.apk`;
const FALLBACK_WIN10_SETUP = `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/NeoTunes-Setup-1.1.2-Win10-11-Universal.exe`;
const FALLBACK_WIN7_SETUP = `https://github.com/${REPO}/releases/download/${FALLBACK_VERSION}/NeoTunes-Setup-1.1.2-Win7-8-Universal.exe`;

export const metadata: Metadata = {
  title: 'Download NeoTunes — Android, Windows & Web',
  description:
    'Stream lossless music ad-free with beat-synced word lyrics across Android, Windows, and Web. Free direct downloads.',
  openGraph: {
    title: 'NeoTunes — Lossless Music. Zero Ads.',
    description:
      'Download NeoTunes for Android & Windows, or stream instantly on the Web.',
    url: 'https://neotunes.vercel.app/get',
    siteName: 'NeoTunes',
    images: [{ url: '/images/welcome-headphones.jpg', width: 1080, height: 1920, alt: 'NeoTunes' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Download NeoTunes — Android, Windows & Web',
    description: 'Lossless audio, zero ads, and beat-synced lyrics on every device.',
    images: ['/images/welcome-headphones.jpg'],
  },
};

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface LatestReleaseInfo {
  tagName: string;
  androidUrl: string;
  androidSizeLabel: string;
  win10Url: string;
  win10SizeLabel: string;
  win7Url: string;
}

function formatMb(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

async function getLatestReleaseInfo(): Promise<LatestReleaseInfo> {
  const fallback: LatestReleaseInfo = {
    tagName: FALLBACK_VERSION,
    androidUrl: ANDROID_LATEST_APK,
    androidSizeLabel: '106 MB',
    win10Url: FALLBACK_WIN10_SETUP,
    win10SizeLabel: '252 MB',
    win7Url: FALLBACK_WIN7_SETUP,
  };

  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NeoTunes-Web' },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { tag_name?: string; assets?: ReleaseAsset[] };
    const assets = Array.isArray(data.assets) ? data.assets : [];

    const apk = assets.find((a) => a.name === 'app-release.apk' || a.name.endsWith('.apk'));
    const win10 = assets.find((a) => /NeoTunes-Setup-.*-Win10-11-Universal\.exe$/i.test(a.name));
    const win7 = assets.find((a) => /NeoTunes-Setup-.*-Win7-8-Universal\.exe$/i.test(a.name));

    return {
      tagName: data.tag_name || FALLBACK_VERSION,
      androidUrl: apk?.browser_download_url ? ANDROID_LATEST_APK : fallback.androidUrl,
      androidSizeLabel: formatMb(apk?.size) || fallback.androidSizeLabel,
      win10Url: win10?.browser_download_url || fallback.win10Url,
      win10SizeLabel: formatMb(win10?.size) || fallback.win10SizeLabel,
      win7Url: win7?.browser_download_url || fallback.win7Url,
    };
  } catch {
    return fallback;
  }
}

export default async function GetNeoTunesPage() {
  const release = await getLatestReleaseInfo();

  return (
    <div className="relative min-h-dvh w-full bg-[#06070C] text-white overflow-x-hidden flex flex-col justify-between font-sans">
      {/* Full-Bleed Photorealistic Studio Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src="/images/welcome-headphones.jpg"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-[66%_18%] opacity-45 scale-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06070C]/80 via-[#06070C]/62 to-[#06070C]" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 80% at 50% 45%, transparent 25%, #06070C 92%)',
          }}
        />
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 h-[380px] w-[520px] rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #FA586A 0%, #00E5FF 55%, transparent 78%)' }}
        />
      </div>

      {/* Clean Top Header */}
      <header className="relative z-10 w-full max-w-2xl mx-auto px-5 pt-6 flex items-center justify-between">
        <NeoTuneLogo size="md" showText href="/" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-1 text-[11px] font-bold tracking-wider uppercase text-white/90 backdrop-blur-xl">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {release.tagName}
        </span>
      </header>

      {/* Main Bio Link Card */}
      <main className="relative z-10 w-full max-w-lg mx-auto px-5 py-10 flex flex-col items-center">
        <div className="w-full rounded-[32px] border border-white/15 bg-[#0A0C14]/72 p-6 sm:p-8 backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
          <div className="text-center space-y-2.5 mb-7">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FA586A]/40 bg-[#FA586A]/15 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-[#FF8C9A]">
              <Sparkles className="h-3 w-3" />
              Lossless • Zero Ads
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-[1.1]">
              Get NeoTunes
            </h1>

            <p className="text-sm text-white/70 leading-relaxed max-w-sm mx-auto">
              Studio-grade music with beat-synced word lyrics on every device. Free direct download.
            </p>
          </div>

          {/* 3 Primary Download / Launch Buttons */}
          <div className="space-y-3">
            {/* 1. Download Android */}
            <a
              href={release.androidUrl}
              className="group flex w-full items-center gap-4 rounded-2xl bg-white px-5 py-4 text-[#06070C] shadow-[0_14px_40px_rgba(255,255,255,0.16)] transition-transform duration-150 hover:scale-[1.015] active:scale-[0.985]"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#06070C] text-white">
                <Smartphone className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="text-base font-black tracking-tight leading-tight">
                  Download Android
                </div>
                <div className="mt-0.5 text-xs font-semibold text-[#06070C]/65 truncate">
                  Direct APK • {release.tagName} • {release.androidSizeLabel}
                </div>
              </div>
              <Download className="h-5 w-5 shrink-0 text-[#06070C]/80 transition-transform duration-150 group-hover:translate-y-0.5" />
            </a>

            {/* 2. Download Windows */}
            <a
              href={release.win10Url}
              className="group flex w-full items-center gap-4 rounded-2xl border border-white/20 bg-white/[0.10] px-5 py-4 text-white backdrop-blur-xl transition-all duration-150 hover:bg-white/[0.15] hover:border-white/30 hover:scale-[1.015] active:scale-[0.985]"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300">
                <Monitor className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="text-base font-extrabold tracking-tight leading-tight">
                  Download Windows
                </div>
                <div className="mt-0.5 text-xs font-medium text-white/65 truncate">
                  Win 10 / 11 Universal Setup • {release.win10SizeLabel}
                </div>
              </div>
              <Download className="h-5 w-5 shrink-0 text-white/80 transition-transform duration-150 group-hover:translate-y-0.5" />
            </a>

            {/* 3. Open Web */}
            <Link
              href="/"
              className="group flex w-full items-center gap-4 rounded-2xl border border-white/15 bg-white/[0.05] px-5 py-4 text-white backdrop-blur-xl transition-all duration-150 hover:bg-white/[0.11] hover:border-[#FA586A]/45 hover:scale-[1.015] active:scale-[0.985]"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FA586A]/20 border border-[#FA586A]/35 text-[#FF8C9A]">
                <Globe className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1 text-left">
                <div className="text-base font-extrabold tracking-tight leading-tight">
                  Open Web
                </div>
                <div className="mt-0.5 text-xs font-medium text-white/65 truncate">
                  Stream instantly in browser • Zero install
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-white/80 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Secondary Platform Options */}
          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-semibold text-white/60">
            <a
              href={release.win7Url}
              className="hover:text-white transition-colors"
            >
              Windows 7 / 8 / 8.1
            </a>
            <span className="text-white/25">•</span>
            <a
              href={LATEST_RELEASE_PAGE}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Portable &amp; All Releases
            </a>
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-white/45">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400/90" />
            Official signed builds via GitHub Releases
          </div>

          <GetExtras />
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 w-full max-w-2xl mx-auto px-5 pb-6 flex items-center justify-center gap-5 text-xs font-medium text-white/45">
        <Link href="/about" className="hover:text-white transition-colors">
          About
        </Link>
        <Link href="/privacy" className="hover:text-white transition-colors">
          Privacy
        </Link>
        <Link href="/welcome" className="hover:text-white transition-colors">
          Preview
        </Link>
      </footer>
    </div>
  );
}
