'use client';

import React from 'react';
import Link from 'next/link';
import { Disc3, Home, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[var(--pageBG)] text-[var(--systemPrimary)] flex flex-col items-center justify-center p-6 text-center select-none font-sans">
      <div className="max-w-md w-full p-8 rounded-3xl bg-white/[0.045] border border-[var(--border-subtle)] shadow-2xl relative overflow-hidden backdrop-blur-xl space-y-6">
        <div className="relative z-10 flex flex-col items-center space-y-4">
          <div className="p-4 rounded-2xl bg-[var(--keyColorBG)] text-[var(--keyColorText)]">
            <Disc3 className="h-8 w-8 text-black animate-spin-slow" />
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight text-[var(--systemPrimary)]">404</h1>
          <h2 className="text-lg font-bold text-[var(--keyColor)]">
            Page Not Found
          </h2>

          <p className="text-xs text-[var(--systemSecondary)] leading-relaxed">
            The page or frequency you are looking for shifted or doesn't exist.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row gap-3 w-full">
            <Link
              href="/"
              className="py-3 px-5 text-xs font-mono font-bold uppercase tracking-wider rounded-full bg-[var(--keyColorBG)] text-[var(--keyColorText)] flex items-center justify-center gap-2 w-full hover:scale-105 transition-all cursor-pointer shadow-md"
            >
              <Home className="h-4 w-4" /> Return Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
