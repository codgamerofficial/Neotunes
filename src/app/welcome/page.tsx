'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import NeoTuneLogo from '@/components/navigation/NeoTuneLogo';
import { createClientBrowser } from '@/lib/supabase-browser';

interface EditorialSlide {
  id: 'studio' | 'stage';
  image: string;
  alt: string;
  label: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  objectPositionClass: string;
}

const SLIDES: EditorialSlide[] = [
  {
    id: 'studio',
    image: '/images/welcome-headphones.jpg',
    alt: 'Audiophile listening on matte-black over-ear headphones in moody studio lighting',
    label: 'Studio',
    eyebrow: 'HI-RES • ZERO ADS',
    headline: 'Sound,\nwithout limits.',
    subtitle:
      'Stream studio-grade audio ad-free, synced seamlessly across Android, Windows & Web.',
    objectPositionClass: 'object-[68%_16%] lg:object-[72%_18%]',
  },
  {
    id: 'stage',
    image: '/images/welcome-concert.jpg',
    alt: 'Solitary singer silhouetted against volumetric stage spotlights at a live concert',
    label: 'Live Stage',
    eyebrow: 'SYNCED LYRICS STAGE',
    headline: 'Feel every\nsingle word.',
    subtitle:
      'Word-synced kinetic lyrics, instant Spotify playlist import, and background playback everywhere.',
    objectPositionClass: 'object-[50%_24%] lg:object-[62%_26%]',
  },
];

const SLIDE_DURATION_MS = 8500;

export default function WelcomePage() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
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
    if (carouselPaused) return;
    const id = setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => clearTimeout(id);
  }, [activeIndex, carouselPaused]);

  const current = SLIDES[activeIndex] ?? SLIDES[0]!;

  return (
    <div className="relative min-h-dvh w-full bg-[#06070C] text-white overflow-hidden flex flex-col justify-between font-sans select-none">
      {/* Full-Bleed Editorial Background Photography */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <AnimatePresence mode="sync">
          <motion.img
            key={current.id}
            src={current.image}
            alt={current.alt}
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1.0 }}
            exit={{ opacity: 0 }}
            transition={{ opacity: { duration: 0.9, ease: 'easeInOut' }, scale: { duration: 7, ease: 'easeOut' } }}
            className={`absolute inset-0 h-full w-full object-cover ${current.objectPositionClass}`}
          />
        </AnimatePresence>

        {/* Subtle Top Legibility Scrim */}
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#06070C]/70 via-[#06070C]/25 to-transparent" />

        {/* Desktop Left-to-Right Editorial Fade + Mobile Bottom Fade */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#06070C] via-[#06070C]/72 via-42% to-transparent lg:bg-gradient-to-r lg:from-[#06070C] lg:from-18% lg:via-[#06070C]/72 lg:via-48% lg:to-transparent" />
        <div className="hidden lg:block absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#06070C] to-transparent" />
      </div>

      {/* Minimal Luxury Header (Windows Caption-Overlay Safe) */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-[max(20px,var(--desktop-caption-top,20px))] pr-[max(20px,var(--desktop-caption-right,20px))] flex items-center justify-between gap-4">
        <NeoTuneLogo size="md" showText onClick={() => router.push('/welcome')} />

        <div className="flex items-center gap-2.5">
          {authChecked && signedInName ? (
            <button
              type="button"
              onClick={() => router.push('/')}
              className="px-4 py-2 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Open Studio
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => router.push('/auth?mode=signin')}
                className="px-3.5 py-2 rounded-full text-xs font-semibold text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                className="px-4 py-2 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md border border-white/18 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Skip
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Editorial Hero Block */}
      <main
        onMouseEnter={() => setCarouselPaused(true)}
        onMouseLeave={() => setCarouselPaused(false)}
        className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-36 sm:pt-48 lg:pt-0 pb-8 lg:pb-0 lg:my-auto flex flex-col justify-end lg:justify-center"
      >
        <div className="max-w-[490px] space-y-6">
          {/* 2-Segment Story Progress Bars */}
          <div className="flex items-center gap-2 w-28" role="tablist" aria-label="Welcome highlights">
            {SLIDES.map((slide, idx) => {
              const isDone = idx < activeIndex;
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  aria-label={`Show ${slide.label} slide`}
                  onClick={() => setActiveIndex(idx)}
                  className="relative h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                >
                  {isDone && <span className="absolute inset-0 bg-white rounded-full" />}
                  {isCurrent && (
                    <motion.span
                      key={`bar-${slide.id}-${activeIndex}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: SLIDE_DURATION_MS / 1000, ease: 'linear' }}
                      style={{ transformOrigin: 'left' }}
                      className="absolute inset-0 bg-white rounded-full block"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Animated Editorial Headline & Copy */}
          <div className="min-h-[175px] sm:min-h-[195px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.38, ease: 'easeOut' }}
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FA586A]" />
                  <span>{current.eyebrow}</span>
                </div>

                <h1 className="text-[42px] sm:text-6xl lg:text-[64px] font-black tracking-[-0.035em] leading-[1.02] text-white whitespace-pre-line">
                  {current.headline}
                </h1>

                <p className="text-[15px] sm:text-base text-white/74 leading-relaxed max-w-md">
                  {current.subtitle}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Luxury Monochrome + Frosted Glass CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            {authChecked && signedInName ? (
              <>
                <button
                  type="button"
                  onClick={() => router.push('/')}
                  className="h-[54px] px-7 rounded-full bg-white hover:bg-white/92 text-[#06070C] font-extrabold text-[15px] inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.985] cursor-pointer shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
                >
                  <span className="truncate max-w-[230px]">Continue as {signedInName}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/auth?mode=signin')}
                  className="h-[54px] px-6 rounded-full bg-white/[0.10] hover:bg-white/[0.16] backdrop-blur-md border border-white/20 text-white font-semibold text-sm inline-flex items-center justify-center transition-all cursor-pointer"
                >
                  Switch Account
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => router.push('/auth?mode=signup')}
                  className="h-[54px] px-8 rounded-full bg-white hover:bg-white/92 text-[#06070C] font-extrabold text-[15px] inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.985] cursor-pointer shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
                >
                  <span>Get Started Free</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => router.push('/auth?mode=signin')}
                  className="h-[54px] px-7 rounded-full bg-white/[0.10] hover:bg-white/[0.16] backdrop-blur-md border border-white/20 text-white font-semibold text-[15px] inline-flex items-center justify-center transition-all active:scale-[0.985] cursor-pointer"
                >
                  Sign In
                </button>
              </>
            )}
          </div>

          {!signedInName && (
            <button
              type="button"
              onClick={() => router.push('/')}
              className="text-xs font-semibold text-white/60 hover:text-white transition-colors cursor-pointer"
            >
              Continue as Guest
            </button>
          )}
        </div>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pb-6 flex items-center justify-between gap-4 text-[11px] font-medium tracking-[0.08em] text-white/45">
        <span>Android • Windows • Web</span>
        <div className="flex items-center gap-4">
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`transition-colors cursor-pointer ${
                idx === activeIndex ? 'text-white' : 'text-white/40 hover:text-white/75'
              }`}
            >
              {slide.label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
