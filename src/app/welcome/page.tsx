'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Sparkles,
  ArrowRight,
  Monitor,
  Smartphone,
  Tablet,
  Radio,
  Users,
  Mic2,
  Sliders,
  Play,
} from 'lucide-react';
import NeoTuneLogo from '@/components/navigation/NeoTuneLogo';
import { Artwork } from '@/components/ui/Artwork';
import { createClientBrowser } from '@/lib/supabase-browser';

type PlatformTab = 'all' | 'android' | 'ios' | 'windows' | 'web';

const PLATFORM_INFO: Record<
  PlatformTab,
  {
    label: string;
    badge: string;
    title: string;
    desc: string;
    cover: string;
  }
> = {
  all: {
    label: 'All Platforms',
    badge: 'ANDROID • iOS • WINDOWS • WEB',
    title: 'One Sound Universe Everywhere',
    desc: 'Your library, queues, kinetic lyrics, and listening stats move effortlessly across Android phones, iPhones, Windows PCs, and Desktop browsers.',
    cover: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=700&q=80',
  },
  android: {
    label: 'Android App',
    badge: 'BACKGROUND DAC SERVICE',
    title: 'Screen-Off Lockscreen Studio',
    desc: 'Native foreground audio service, drag-to-seek scrubber, song radio, sleep timer, and native Kinetic Lyrics Stage built for Android.',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/bf/25/11/bf251147-9759-994c-83b6-12a819b1f24d/24UMGIM86307.rgb.jpg/600x600bb.jpg',
  },
  ios: {
    label: 'iOS App',
    badge: 'AVAUDIO • AIRPLAY READY',
    title: 'Spatial Apple Glass Fluidity',
    desc: 'Buttery Reanimated springs, Dynamic Lockscreen media controls, AirPlay fidelity, and haptic transport tuned for iOS.',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/c3/97/35/c39735d1-9252-09fb-628d-19446d1490ee/8902894354222.jpg/600x600bb.jpg',
  },
  windows: {
    label: 'Windows Desktop',
    badge: 'WIN 7 / 8 / 10 / 11 • MULTI-SCREEN',
    title: 'Native Windows Studio & 2nd Screen',
    desc: 'System tray player, Taskbar ThumbBar transport, global media keys, and dedicated 2nd-screen Kinetic Lyrics Stage for every Windows PC.',
    cover: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=700&q=80',
  },
  web: {
    label: 'Web Studio',
    badge: 'DUAL-DECK DSP & POP-OUT STAGE',
    title: 'Browser Audio Lab & 2nd Screen',
    desc: 'Dual-Deck AutoMix transitions, 7-band Tone Pad EQ, Whisper/Karaoke vocal focus, Live Jam rooms, and a synced 2nd-screen Lyrics Stage.',
    cover: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=700&q=80',
  },
};

export default function WelcomePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PlatformTab>('all');

  useEffect(() => {
    const supabase = createClientBrowser();
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) {
        router.push('/');
      }
    });
  }, [router]);

  const currentInfo = PLATFORM_INFO[activeTab];

  return (
    <div className="relative flex flex-col justify-between min-h-screen w-full bg-[#05070B] text-[#F5F5F7] overflow-hidden select-none font-sans p-4 sm:p-8 md:p-10">
      {/* Ambient Animated Background Mesh */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 h-[420px] w-[420px] rounded-full bg-[var(--keyColor)]/16 blur-[140px] animate-pulse" />
        <div className="absolute bottom-10 left-[12%] h-72 w-72 rounded-full bg-[#00E5FF]/12 blur-[120px]" />
        <div className="absolute top-1/3 right-[8%] h-80 w-80 rounded-full bg-[#8B5CF6]/14 blur-[140px]" />
      </div>

      {/* Top Cross-Platform Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 w-full max-w-5xl mx-auto pt-[max(0.25rem,var(--desktop-caption-top,0px))] pr-[var(--desktop-caption-right,0px)] z-10 desktop-drag-region">
        <NeoTuneLogo size="md" showText onClick={() => router.push('/')} />

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-mono text-[var(--keyColor)] font-bold shadow-sm backdrop-blur-xl">
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>ANDROID • iOS • WINDOWS • WEB</span>
        </div>
      </header>

      {/* Main Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center my-auto py-8 z-10 max-w-4xl mx-auto w-full space-y-8">
        {/* Interactive Platform Switcher */}
        <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-full bg-white/[0.04] border border-white/10 backdrop-blur-xl">
          {(
            [
              { id: 'all', label: 'All Platforms', icon: Sparkles },
              { id: 'android', label: 'Android', icon: Smartphone },
              { id: 'ios', label: 'iOS', icon: Tablet },
              { id: 'windows', label: 'Windows', icon: Monitor },
              { id: 'web', label: 'Web Studio', icon: Monitor },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'text-[var(--keyColorText)]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="welcomePlatformPill"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-[var(--keyColorBG)] shadow-md pointer-events-none"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tri-Platform Orbital Card Showcase */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full grid grid-cols-1 md:grid-cols-2 gap-6 items-center p-6 sm:p-8 rounded-[32px] bg-white/[0.04] border border-white/12 backdrop-blur-2xl shadow-2xl"
        >
          {/* Left: Layered 3-Screen Composition */}
          <div className="relative h-60 sm:h-64 flex items-center justify-center">
            {/* Spinning Vinyl Accent Ring */}
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
              className="absolute w-52 h-52 rounded-full border border-dashed border-[var(--keyColor)]/35 flex items-start justify-center"
            >
              <span className="w-2.5 h-2.5 -mt-1.5 rounded-full bg-[var(--keyColor)] shadow-[0_0_12px_var(--keyColor)]" />
            </motion.div>

            {/* Floating Left Device Badge */}
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute left-1 sm:left-3 top-4 px-3 py-2.5 rounded-2xl bg-black/75 border border-white/15 backdrop-blur-xl shadow-xl text-left max-w-[140px] z-20"
            >
              <div className="text-[9px] font-mono font-bold text-[var(--keyColor)] uppercase tracking-wider">
                Kinetic Lyrics
              </div>
              <div className="text-xs font-bold text-white leading-snug mt-0.5">
                Word-level spotlight in sync ✨
              </div>
            </motion.div>

            {/* Focal Artwork */}
            <div className="relative z-10 w-36 h-36 sm:w-44 sm:h-44 rounded-3xl overflow-hidden border-2 border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.85)] ring-1 ring-[var(--keyColor)]/40">
              <Artwork
                source={currentInfo.cover}
                size="large"
                canonicalId={`welcome_${activeTab}`}
                type="album"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-2.5">
                <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/65 border border-white/15 text-[var(--keyColor)]">
                  24-Bit Studio
                </span>
              </div>
            </div>

            {/* Floating Right Cross-Device Pill */}
            <motion.div
              animate={{ y: [0, 7, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute right-1 sm:right-3 bottom-4 px-3 py-2.5 rounded-2xl bg-black/75 border border-white/15 backdrop-blur-xl shadow-xl flex items-center gap-2 z-20"
            >
              <div className="flex items-end gap-0.5 h-4">
                <span className="w-1 h-2.5 rounded-full bg-[var(--keyColor)] animate-pulse" />
                <span className="w-1 h-4 rounded-full bg-[#00E5FF] animate-pulse" />
                <span className="w-1 h-3 rounded-full bg-[#A855F7] animate-pulse" />
              </div>
              <div className="text-left">
                <div className="text-[9px] font-mono font-bold text-white/60 uppercase">Ecosystem</div>
                <div className="text-[11px] font-extrabold text-white">Android · iOS · Windows · Web</div>
              </div>
            </motion.div>
          </div>

          {/* Right: Copy & Actions */}
          <div className="text-center md:text-left space-y-5">
            <div className="space-y-2">
              <span className="text-[10px] font-mono font-black tracking-widest uppercase text-[var(--keyColor)]">
                {currentInfo.badge}
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-[1.08]">
                {currentInfo.title}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed">
                {currentInfo.desc}
              </p>
            </div>

            {/* Platform Highlights */}
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              {[
                { icon: Mic2, text: 'Kinetic Lyrics' },
                { icon: Sliders, text: 'Dual-Deck DSP' },
                { icon: Users, text: 'Jam Rooms' },
                { icon: Radio, text: 'Song Radio' },
              ].map((feat) => {
                const FIcon = feat.icon;
                return (
                  <span
                    key={feat.text}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-white/85"
                  >
                    <FIcon className="h-3 w-3 text-[var(--keyColor)]" />
                    {feat.text}
                  </span>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => router.push('/')}
                className="w-full h-12 rounded-2xl bg-[var(--keyColorBG)] text-[var(--keyColorText)] text-xs font-mono font-extrabold uppercase tracking-wider hover:scale-[1.01] active:scale-[0.98] transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start Listening Now</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => router.push('/auth?mode=signup')}
                  className="h-11 rounded-2xl bg-white/[0.07] border border-white/12 hover:bg-white/[0.12] text-xs font-bold text-white transition-all cursor-pointer"
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/auth?mode=signin')}
                  className="h-11 rounded-2xl bg-transparent border border-white/12 hover:bg-white/[0.06] text-xs font-bold text-white/80 hover:text-white transition-all cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="text-center text-[11px] text-[var(--systemSecondary)] pt-4 border-t border-white/5 max-w-5xl mx-auto w-full z-10">
        Available seamlessly on Android, iOS, Windows Desktop, and Web. By continuing, you agree to our{' '}
        <button
          type="button"
          onClick={() => router.push('/terms')}
          className="text-white underline cursor-pointer hover:text-[var(--keyColor)]"
        >
          Terms of Service
        </button>{' '}
        and{' '}
        <button
          type="button"
          onClick={() => router.push('/privacy')}
          className="text-white underline cursor-pointer hover:text-[var(--keyColor)]"
        >
          Privacy Policy
        </button>
        .
      </footer>
    </div>
  );
}
