'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileText, Scale, Copyright } from 'lucide-react';

export default function TermsPage() {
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
          <FileText className="h-3.5 w-3.5" /> TERMS &amp; COPYRIGHT
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">Terms of Service &amp; DMCA</h1>
        <p className="text-xs text-[var(--systemSecondary)]">
          Effective Date: December 2026 • Brand: NeoTunes Studio • Licensed under MIT
        </p>
      </div>

      <div className="space-y-6 text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed neo-glass p-6 sm:p-8 rounded-3xl border border-[var(--border-subtle)]">
        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">1. Acceptance of Terms</h2>
          <p>
            By installing or using the NeoTunes web application, Progressive Web App, Desktop client, or Android application (<code className="text-[var(--systemPrimary)]">com.neotunes.app</code>), you agree to these Terms of Service and our{' '}
            <Link href="/privacy" className="text-[var(--keyColor)] underline font-semibold">
              Privacy Policy
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)] flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--keyColor)]" /> 2. Open-Source Software License (MIT)
          </h2>
          <p>
            NeoTunes Studio client software is open-source and released under the{' '}
            <Link href="/licenses" className="text-[var(--keyColor)] underline font-semibold">
              MIT License
            </Link>
            . You are free to inspect, fork, and contribute to the source code in accordance with the MIT License terms, while respecting third-party trademarks and brand identity rules.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">3. Brand Independence &amp; Trademarks</h2>
          <p>
            NeoTunes Studio is an independent open-source media player and discovery platform. NeoTunes is <strong className="text-[var(--systemPrimary)]">not affiliated with, endorsed by, or sponsored by</strong> Google LLC / YouTube, Spotify AB, Apple Inc., Audius Inc., or Internet Archive. All third-party product names, logos, and trademarks remain the property of their respective owners and are used purely for compatibility identification.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">4. Acceptable Use &amp; Local Audio Vault</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              NeoTunes streams authorized public playback embeds (such as the official YouTube IFrame Player API) and open-license community/public-domain audio indexes alongside user-imported personal local files (<code className="text-[var(--systemPrimary)]">.flac</code>, <code className="text-[var(--systemPrimary)]">.mp3</code>, <code className="text-[var(--systemPrimary)]">.wav</code>).
            </li>
            <li>
              You are solely responsible for any local audio files you import or third-party addon manifest URLs you choose to install in Settings/Addons. You must not use NeoTunes to infringe copyright or redistribute protected copyrighted works.
            </li>
            <li>
              You agree not to abuse API rate limits, inject malicious prompts or scripts, or attempt to compromise NeoTunes servers or other users&apos; sessions.
            </li>
          </ul>
        </section>

        <section id="dmca" className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)] flex items-center gap-2">
            <Copyright className="h-4 w-4 text-[var(--keyColor)]" /> 5. Copyright &amp; DMCA Takedown Policy
          </h2>
          <p>
            NeoTunes acts solely as a search and playback interface and does not host copyrighted third-party commercial music files on NeoTunes servers. If you are a copyright owner or authorized agent and believe any indexed metadata, artwork link, or user-hosted content violates your copyright, please notify{' '}
            <a href="mailto:legal@neotunes.app" className="text-[var(--systemPrimary)] underline font-semibold">
              legal@neotunes.app
            </a>{' '}
            or open a formal report at{' '}
            <a
              href="https://github.com/codgamerofficial/Neotunes/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--systemPrimary)] underline font-semibold"
            >
              github.com/codgamerofficial/Neotunes
            </a>{' '}
            with the specific track identifier and ownership documentation so we can promptly block or remove the reference.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">6. Disclaimer of Warranty &amp; Liability</h2>
          <p>
            THE SOFTWARE IS PROVIDED &ldquo;AS IS&rdquo;, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER LIABILITY ARISING FROM USE OF THE SOFTWARE.
          </p>
        </section>
      </div>
    </div>
  );
}
