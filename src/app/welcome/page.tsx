'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Sparkles,
  LogIn,
  Monitor,
  Smartphone,
  Globe,
  TabletSmartphone,
  Disc3,
  Radio,
  Waves,
  CheckCircle2,
} from 'lucide-react';
import NeoTuneLogo from '@/components/navigation/NeoTuneLogo';
import { createClientBrowser } from '@/lib/supabase-browser';

type PlatformKey = 'windows' | 'web' | 'android' | 'ios';

interface PlatformSpotlight {
  id: PlatformKey;
  label: string;
  tagline: string;
  track: string;
  artist: string;
  lyricPrev: string;
  lyricActive: string;
  lyricNext: string;
  accentHex: string;
  capability: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLATFORMS: PlatformSpotlight[] = [
  {
    id: 'windows',
    label: 'Windows App',
    tagline: 'DESKTOP • 2ND SCREEN',
    track: 'Glass Horizon',
    artist: 'NeoTunes Desktop Studio',
    lyricPrev: 'Synchronized across every monitor',
    lyricActive: 'Cinema-scale kinetic lyrics live',
    lyricNext: 'Global media keys & system tray dock',
    accentHex: '#00E5FF',
    capability: 'Detachable 2nd-Screen Stage & taskbar media controls',
    icon: Monitor,
  },
  {
    id: 'web',
    label: 'Web Studio',
    tagline: 'BROWSER • 7-BAND DSP',
    track: 'Aurora Pulse',
    artist: 'Cloud AutoMix',
    lyricPrev: 'Lossless playback straight from cloud',
    lyricActive: 'Real-time Jam rooms with friends',
    lyricNext: 'Seamless AutoMix transition engine',
    accentHex: '#FA586A',
    capability: 'Interactive Tone Pad, AutoMix DJ & live Jam rooms',
    icon: Globe,
  },
  {
    id: 'android',
    label: 'Android App',
    tagline: 'MOBILE • HI-RES DAC',
    track: 'Midnight Mirage',
    artist: 'NeoTunes Spatial Audio',
    lyricPrev: 'Neon silhouettes across the skyline',
    lyricActive: 'Feel every syllable in motion',
    lyricNext: 'Screen-off background lossless stream',
    accentHex: '#10B981',
    capability: 'Foreground media service & native lockscreen controls',
    icon: Smartphone,
  },
  {
    id: 'ios',
    label: 'iOS App',
    tagline: 'IPHONE • LIQUID GLASS',
    track: 'Silk Reverie',
    artist: 'Spatial CoreEngine',
    lyricPrev: 'Fluid tactile gestures on every card',
    lyricActive: 'Studio depth engineered for clarity',
    lyricNext: 'Continuous handoff from mobile to desk',
    accentHex: '#C77DFF',
    capability: 'AVAudioSession AirPlay & haptic lyric sync',
    icon: TabletSmartphone,
  },
];

const WAVE_HEIGHTS = [32, 68, 48, 92, 62, 100, 56, 84, 42, 74, 52, 88];

export default function WelcomePage() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [signedInName, setSignedInName] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    let alive = true;
    const supabase = createClientBrowser();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!alive) return;
        if (data?.user) {
          const display =
            data.user.user_metadata?.full_name ||
            data.user.user_metadata?.name ||
            data.user.email?.split('@')[0] ||
            'Member';
          setSignedInName(display);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setAuthChecked(true);
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PLATFORMS.length);
    }, 4800);
    return () => clearInterval(id);
  }, []);

  const current = PLATFORMS[activeIndex];

  return (
    <div className="relative min-h-dvh w-full bg-[#05070B] text-[#F7F8FA] overflow-x-hidden flex flex-col justify-between font-sans select-none">
      {/* Ambient Liquid Mesh */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10">
        <motion.div
          animate={{
            backgroundColor: current.accentHex,
          }}
          transition={{ duration: 0.9 }}
          className="absolute -top-40 -left-32 h-[520px] w-[520px] rounded-full opacity-[0.16] blur-[150px]"
        />
        <div className="absolute -bottom-44 -right-32 h-[540px] w-[540px] rounded-full bg-[#00E5FF]/14 blur-[160px]" />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.65) 1px, transparent 0)',
            backgroundSize: '30px 30px',
          }}
        />
      </div>

      {/* Top Navigation (Windows Caption-Overlay Safe) */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-[max(20px,var(--desktop-caption-top,20px))] pr-[max(20px,var(--desktop-caption-right,20px))] flex items-center justify-between gap-4 z-10">
        <div className="flex items-center gap-3">
          <NeoTuneLogo size="md" showText onClick={() => router.push('/welcome')} />
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-mono uppercase tracking-[0.18em] text-white/60">
            All-Platform Studio
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {authChecked && signedInName ? (
            <button
              type="button"
              onClick={() => router.push('/')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white transition-all cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Open Studio ({signedInName})</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => router.push('/auth?mode=signin')}
                className="px-4 py-2 rounded-full text-xs font-bold text-white/75 hover:text-white hover:bg-white/[0.07] transition-all cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="px-4 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 text-xs font-bold text-white transition-all cursor-pointer"
              >
                Guest Mode →
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Split Spatial Hero */}
      <main className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12 my-auto z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Editorial Messaging + Real Account CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 space-y-6 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/12 text-[11px] font-mono uppercase tracking-[0.18em] text-[#00E5FF]">
              <Waves className="h-3.5 w-3.5" />
              Android • Windows • iOS • Web
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-black tracking-tight leading-[1.04]">
              Sound, Sculpted <br />
              <span className="bg-gradient-to-r from-[#FA586A] via-[#FF7A8A] to-[#00E5FF] bg-clip-text text-transparent">
                For Every Screen.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-white/65 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Experience lossless streaming, syllable-synced lyrics, shared Jam rooms, and
              a 7-band studio DSP — seamlessly synced under one free NeoTunes account.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3 pt-1">
              {authChecked && signedInName ? (
                <>
                  <button
                    type="button"
                    onClick={() => router.push('/')}
                    className="min-h-[52px] px-7 py-3.5 rounded-full bg-[var(--keyColor)] hover:brightness-110 text-white font-black text-sm tracking-wide inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer shadow-[0_14px_38px_rgba(250,88,106,0.35)]"
                  >
                    <span>Enter Studio as {signedInName}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push('/auth?mode=signin')}
                    className="min-h-[52px] px-6 py-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/15 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    Switch Account
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => router.push('/auth?mode=signup')}
                    className="min-h-[52px] px-7 py-3.5 rounded-full bg-[var(--keyColor)] hover:brightness-110 text-white font-black text-sm tracking-wide inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer shadow-[0_14px_38px_rgba(250,88,106,0.35)]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Create Free Account</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => router.push('/auth?mode=signin')}
                    className="min-h-[52px] px-6 py-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/15 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Sign In</span>
                  </button>
                </>
              )}
            </div>

            {/* Guest Link & Quick Capabilities */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs text-white/50">
              {!signedInName && (
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="font-semibold text-white/70 hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  Continue without signing in →
                </button>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-[#00E5FF]" /> Google &amp; Email Auth
              </span>
              <span>Ad-Free Lossless Queue</span>
            </div>
          </motion.div>

          {/* Right Column: Holographic Vinyl & Kinetic Lyrics Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="lg:col-span-6 space-y-4"
          >
            <div className="relative rounded-[32px] bg-[#0D1019]/85 border border-white/[0.13] backdrop-blur-2xl p-6 sm:p-7 shadow-[0_32px_90px_rgba(0,0,0,0.65)] overflow-hidden">
              {/* Top Specular Gradient */}
              <div
                className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full blur-[90px] opacity-30 transition-colors duration-700"
                style={{ backgroundColor: current.accentHex }}
              />

              {/* Stage Meta Row */}
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.18em] mb-6">
                <span className="inline-flex items-center gap-2 text-white/75 font-bold">
                  <span
                    className="h-2 w-2 rounded-full animate-pulse"
                    style={{ backgroundColor: current.accentHex }}
                  />
                  {current.tagline}
                </span>
                <span className="text-[#00E5FF] font-bold">{current.label}</span>
              </div>

              {/* Rotating Spatial Vinyl + Live EQ */}
              <div className="flex flex-col items-center justify-center py-2 space-y-4">
                <div
                  className="relative h-40 w-40 sm:h-44 sm:w-44 rounded-full p-2 border transition-colors duration-700 flex items-center justify-center"
                  style={{ borderColor: `${current.accentHex}44` }}
                >
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 14, ease: 'linear' }}
                    className="relative h-full w-full rounded-full flex items-center justify-center border border-white/20 overflow-hidden shadow-2xl"
                    style={{
                      background: `conic-gradient(from 40deg, ${current.accentHex}, #171A26 32%, #090B12 64%, #00E5FF 88%, ${current.accentHex})`,
                    }}
                  >
                    <div className="absolute inset-3 rounded-full border border-white/15" />
                    <div className="h-14 w-14 rounded-full bg-[#05070B] border-2 border-white/25 flex items-center justify-center">
                      <Disc3 className="h-6 w-6 text-white/80" />
                    </div>
                  </motion.div>
                </div>

                {/* Spectrum Visualizer */}
                <div className="flex items-end justify-center gap-1.5 h-7">
                  {WAVE_HEIGHTS.map((pct, i) => (
                    <motion.span
                      key={i}
                      animate={{
                        scaleY: [0.45, pct / 100, 0.55],
                      }}
                      transition={{
                        repeat: Infinity,
                        duration: 1.1 + (i % 4) * 0.22,
                        ease: 'easeInOut',
                      }}
                      style={{
                        originY: 1,
                        backgroundColor: i % 2 === 0 ? current.accentHex : 'rgba(255,255,255,0.42)',
                      }}
                      className="w-1 h-7 rounded-full inline-block"
                    />
                  ))}
                </div>
              </div>

              {/* Animated Kinetic Lyrics Stage */}
              <div className="mt-4 text-center min-h-[82px] flex flex-col justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-1.5"
                  >
                    <p className="text-xs text-white/40 font-medium">{current.lyricPrev}</p>
                    <p className="text-lg sm:text-xl font-black text-white tracking-tight">
                      {current.lyricActive}
                    </p>
                    <p className="text-xs text-white/40 font-medium">{current.lyricNext}</p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Stage Footer */}
              <div className="mt-5 pt-4 border-t border-white/10 text-center space-y-1">
                <p className="text-xs font-bold text-white">
                  {current.track} • {current.artist}
                </p>
                <p className="text-[11px] text-white/55">{current.capability}</p>
              </div>
            </div>

            {/* 4-Platform Continuity Switcher */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PLATFORMS.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-white/[0.12] border-white/30 text-white shadow-lg'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/55 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label.replace(' App', '').replace(' Studio', '')}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="w-full max-w-6xl mx-auto px-5 sm:px-8 pb-5 text-center text-[11px] font-mono text-white/35">
        NeoTunes Unified Cloud • Same Account Across Windows, Web, Android &amp; iOS
      </footer>
    </div>
  );
}
