'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, HelpCircle, Mail, ShieldCheck, FileText, Trash2, Scale } from 'lucide-react';

export default function HelpPage() {
  const router = useRouter();

  const faqs = [
    {
      q: 'How does song search & ranking work?',
      a: 'NeoTunes resolves exact titles, artists, and regional/romanized queries across live InnerTube and open catalog providers with high-resolution artwork verification.',
    },
    {
      q: 'What is Ask Neo AI Copilot?',
      a: 'Ask Neo lets you play tracks, generate custom mixes, inspect your queue, or control Studio DSP settings using natural language.',
    },
    {
      q: 'How do synced lyrics & Studio EQ work?',
      a: 'Open the full-screen player to view word-level SyllaSync lyrics with one-tap translation, or open Studio EQ / Audio Lab for the 10-band equalizer, Spatial crossfeed, and Karaoke vocal cut.',
    },
    {
      q: 'How do I delete my account or clear app data?',
      a: 'Visit Account & Data Deletion (/delete-account) anytime to purge your signed-in cloud library and clear all on-device caches, playlists, and Replay statistics.',
    },
  ];

  return (
    <div className="px-4 py-4 sm:p-8 lg:p-10 space-y-6 max-w-4xl mx-auto text-[var(--systemPrimary)] font-sans select-none">
      <button
        onClick={() => router.back()}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-full ios-glass-capsule text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] text-xs font-bold cursor-pointer ios-press"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[rgba(var(--keyColor-rgb),0.12)] border border-[rgba(var(--keyColor-rgb),0.28)] text-[var(--keyColor)] text-[10px] font-black uppercase tracking-widest">
          <HelpCircle className="h-3.5 w-3.5" /> SUPPORT &amp; HELP
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">How can we help?</h1>
        <p className="text-xs sm:text-sm text-[var(--systemSecondary)]">
          Quick answers for NeoTunes Studio playback, DSP audio, privacy, and Google Play app support.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {faqs.map((item) => (
          <div key={item.q} className="p-5 sm:p-6 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-2">
            <h3 className="text-sm font-extrabold text-[var(--systemPrimary)]">{item.q}</h3>
            <p className="text-xs text-[var(--systemSecondary)] leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>

      {/* Contact & Legal Links */}
      <div className="p-6 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold">Developer Support Contact</h2>
            <p className="text-xs text-[var(--systemSecondary)]">
              Reach NeoTunes Studio for bug reports, copyright/DMCA inquiries, or data requests.
            </p>
          </div>
          <a
            href="mailto:support@neotunes.app"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-bold ios-press"
          >
            <Mail className="h-3.5 w-3.5" /> support@neotunes.app
          </a>
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--labelDivider)] text-xs font-semibold">
          <Link href="/privacy" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Privacy Policy
          </Link>
          <Link href="/terms" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12]">
            <FileText className="h-3.5 w-3.5 text-[var(--keyColor)]" /> Terms &amp; DMCA
          </Link>
          <Link href="/licenses" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12]">
            <Scale className="h-3.5 w-3.5 text-cyan-400" /> MIT License
          </Link>
          <Link href="/delete-account" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12]">
            <Trash2 className="h-3.5 w-3.5 text-rose-400" /> Delete Account
          </Link>
        </div>
      </div>
    </div>
  );
}
