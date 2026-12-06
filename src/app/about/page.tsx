'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  ShieldCheck,
  Zap,
  Disc3,
  ArrowLeft,
  Scale,
  FileText,
  Trash2,
  HelpCircle,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { NeoTunesMark } from '@/components/navigation/NeoTuneLogo';

export default function AboutPage() {
  const router = useRouter();

  const legalLinks = [
    {
      title: 'Privacy Policy & Data Safety',
      subtitle: 'Zero ad trackers, permissions breakdown & data rights',
      href: '/privacy',
      icon: ShieldCheck,
    },
    {
      title: 'Terms of Service & DMCA',
      subtitle: 'Service terms, trademark independence & copyright notice',
      href: '/terms',
      icon: FileText,
    },
    {
      title: 'MIT License & Open Source',
      subtitle: 'Full MIT license text and open-source attributions',
      href: '/licenses',
      icon: Scale,
    },
    {
      title: 'Account & Data Deletion',
      subtitle: 'Purge local Vault/Replay storage or delete account data',
      href: '/delete-account',
      icon: Trash2,
    },
    {
      title: 'Help & Support',
      subtitle: 'FAQs, troubleshooting, and developer contact channels',
      href: '/help',
      icon: HelpCircle,
    },
  ];

  return (
    <div className="px-4 py-4 sm:p-8 lg:p-10 space-y-7 max-w-4xl mx-auto text-[var(--systemPrimary)] font-sans select-none">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full ios-glass-capsule text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] text-xs font-bold cursor-pointer ios-press"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      {/* Brand Hero Banner */}
      <div className="p-6 sm:p-8 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <NeoTunesMark size={30} />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[var(--keyColor)]">
                <Sparkles className="h-3 w-3" /> NEOTUNES STUDIO
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">NeoTunes</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="px-3 py-1 rounded-full bg-white/[0.08] border border-[var(--border-subtle)]">
              v1.0.0
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              MIT Open Source
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed">
          NeoTunes is a free, open-source, ad-free Hi-Res music streaming &amp; studio audio player built by{' '}
          <strong className="text-[var(--systemPrimary)]">Saswata Dey (codgamerofficial)</strong>. Engineered with an Apple Liquid Glass interface, a real-time 10-band Web Audio DSP engine, lossless addon support, synchronized word-level lyrics, and gapless Smart AutoMix transitions.
        </p>

        <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-[var(--systemSecondary)]">
          <span>
            <strong className="text-[var(--systemPrimary)]">Package ID:</strong> com.neotunes.app
          </span>
          <span>
            <strong className="text-[var(--systemPrimary)]">Support:</strong>{' '}
            <a href="mailto:support@neotunes.app" className="underline text-[var(--keyColor)]">
              support@neotunes.app
            </a>
          </span>
          <a
            href="https://github.com/codgamerofficial/Neotunes"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline text-[var(--systemPrimary)]"
          >
            GitHub Source <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Architecture Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-2">
          <Zap className="h-5 w-5 text-[var(--keyColor)]" />
          <h3 className="text-sm font-extrabold">Zero-Ad Audio Studio</h3>
          <p className="text-xs text-[var(--systemSecondary)] leading-relaxed">
            Pure ad-free background playback with Dual-Deck crossfade, Tone Pad EQ, Spatial crossfeed, and dynamics limiter.
          </p>
        </div>

        <div className="p-5 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-2">
          <Disc3 className="h-5 w-5 text-cyan-400" />
          <h3 className="text-sm font-extrabold">Open Lossless &amp; Local Vault</h3>
          <p className="text-xs text-[var(--systemSecondary)] leading-relaxed">
            Play FLAC / WAV / MP3 local files or user-configured open addons alongside instant InnerTube discovery.
          </p>
        </div>

        <div className="p-5 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h3 className="text-sm font-extrabold">Privacy First</h3>
          <p className="text-xs text-[var(--systemSecondary)] leading-relaxed">
            No third-party ad trackers or data brokers. Private Session &amp; one-tap account deletion built in.
          </p>
        </div>
      </div>

      {/* Brand Legal & Compliance Directory */}
      <div className="rounded-3xl neo-glass border border-[var(--border-subtle)] divide-y divide-[var(--labelDivider)] overflow-hidden">
        {legalLinks.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center justify-between gap-3 p-4 hover:bg-white/[0.04] transition-colors group"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--systemQuinary)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--keyColor)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--systemPrimary)] truncate">{item.title}</div>
                  <div className="text-xs text-[var(--systemSecondary)] truncate">{item.subtitle}</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--systemTertiary)] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
