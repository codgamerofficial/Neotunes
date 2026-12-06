'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Scale, Code2 } from 'lucide-react';

const OPEN_SOURCE_LIBS = [
  { name: 'Next.js', license: 'MIT', role: 'App Router web framework & SSR/API server' },
  { name: 'React & React DOM', license: 'MIT', role: 'Declarative user interface runtime' },
  { name: 'Framer Motion', license: 'MIT', role: 'iOS spring gestures & layout animations' },
  { name: 'Tailwind CSS', license: 'MIT', role: 'Liquid Glass design tokens & responsive utilities' },
  { name: 'Lucide React', license: 'ISC', role: 'Vector iconography' },
  { name: 'Zustand', license: 'MIT', role: 'Client playback & settings state management' },
  { name: 'TanStack Query', license: 'MIT', role: 'Data caching & background synchronization' },
  { name: 'Capacitor', license: 'MIT', role: 'Android native bridge & audio device integration' },
  { name: 'idb', license: 'ISC', role: 'IndexedDB offline audio & Replay storage' },
  { name: 'Supabase JS & SSR', license: 'MIT', role: 'Optional account authentication & cloud sync' },
];

export default function LicensesPage() {
  const router = useRouter();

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
          <Scale className="h-3.5 w-3.5" /> OPEN-SOURCE LICENSE
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">MIT License &amp; Attributions</h1>
        <p className="text-xs text-[var(--systemSecondary)]">
          NeoTunes Studio is free and open-source software licensed under the MIT License.
        </p>
      </div>

      {/* Verbatim MIT License */}
      <div className="p-6 sm:p-8 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-4">
        <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">MIT License</h2>
        <pre className="text-xs text-[var(--systemSecondary)] whitespace-pre-wrap font-mono leading-relaxed select-text">
{`MIT License

Copyright (c) 2026 Saswata Dey (codgamerofficial) — NeoTunes Studio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`}
        </pre>
      </div>

      {/* Third-Party Notices */}
      <div className="p-6 sm:p-8 rounded-3xl neo-glass border border-[var(--border-subtle)] space-y-4">
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <Code2 className="h-4 w-4 text-[var(--keyColor)]" /> Open-Source Dependencies
        </h2>
        <div className="divide-y divide-[var(--labelDivider)]">
          {OPEN_SOURCE_LIBS.map((lib) => (
            <div key={lib.name} className="py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs sm:text-sm font-bold">{lib.name}</div>
                <div className="text-[11px] text-[var(--systemSecondary)]">{lib.role}</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-[var(--border-subtle)] text-[10px] font-mono font-bold shrink-0">
                {lib.license}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
