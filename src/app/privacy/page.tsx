'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldCheck, Trash2, Lock, Smartphone, Mail } from 'lucide-react';

export default function PrivacyPage() {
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
          <ShieldCheck className="h-3.5 w-3.5" /> PRIVACY POLICY
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight">NeoTunes Privacy Policy</h1>
        <p className="text-xs text-[var(--systemSecondary)]">
          Effective Date: December 2026 • Developer: NeoTunes Studio (Saswata Dey / codgamerofficial) • App ID: com.neotunes.app
        </p>
      </div>

      {/* Google Play Data Safety Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl neo-glass border border-[var(--border-subtle)] space-y-1.5">
          <Lock className="h-4 w-4 text-emerald-400" />
          <div className="text-xs font-bold">Zero Third-Party Ads</div>
          <p className="text-[11px] text-[var(--systemSecondary)]">
            No advertising SDKs, no ad tracking IDs, and no selling of personal data.
          </p>
        </div>
        <div className="p-4 rounded-2xl neo-glass border border-[var(--border-subtle)] space-y-1.5">
          <Smartphone className="h-4 w-4 text-[var(--keyColor)]" />
          <div className="text-xs font-bold">On-Device First</div>
          <p className="text-[11px] text-[var(--systemSecondary)]">
            Replay stats, EQ profiles, local tracks, and guest playlists stay locally on your device.
          </p>
        </div>
        <div className="p-4 rounded-2xl neo-glass border border-[var(--border-subtle)] space-y-1.5">
          <Trash2 className="h-4 w-4 text-rose-400" />
          <div className="text-xs font-bold">Full Data Deletion</div>
          <p className="text-[11px] text-[var(--systemSecondary)]">
            Delete local caches and account data anytime from the{' '}
            <Link href="/delete-account" className="underline text-[var(--systemPrimary)]">
              Account Deletion portal
            </Link>
            .
          </p>
        </div>
      </div>

      <div className="space-y-6 text-xs sm:text-sm text-[var(--systemSecondary)] leading-relaxed neo-glass p-6 sm:p-8 rounded-3xl border border-[var(--border-subtle)]">
        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">1. Who We Are</h2>
          <p>
            NeoTunes Studio (&ldquo;NeoTunes&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) provides the NeoTunes open-source music streaming and high-resolution audio studio application across Web, Desktop PWA, and Android (<code className="text-[var(--systemPrimary)]">com.neotunes.app</code>). This Privacy Policy describes what information is processed, how it is safeguarded, and your rights under applicable privacy standards and Google Play Data Safety guidelines.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">2. Information We Collect &amp; Process</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[var(--systemPrimary)]">Optional Account Information:</strong> If you voluntarily sign up or sign in (email address or OAuth display name via Supabase Authentication), that information is used solely to authenticate your session and sync your saved playlists and favorites. You can also browse and listen in Guest Mode without creating an account.
            </li>
            <li>
              <strong className="text-[var(--systemPrimary)]">On-Device Preferences &amp; Audio Vault:</strong> Equalizer curves, Spatial Audio / AutoMix settings, listening history, Replay statistics (IndexedDB <code className="text-[var(--systemPrimary)]">neotunes-replay</code>), custom addons, and user-imported local audio files (<code className="text-[var(--systemPrimary)]">.flac</code>, <code className="text-[var(--systemPrimary)]">.mp3</code>, <code className="text-[var(--systemPrimary)]">.wav</code>) are stored directly on your device unless synced under your signed-in account. Private Session mode pauses local history and Replay tracking completely.
            </li>
            <li>
              <strong className="text-[var(--systemPrimary)]">Search &amp; Playback Metadata Queries:</strong> When you search for tracks, lyrics, or AI Copilot music requests, the search phrase is sent over encrypted HTTPS to resolve song metadata, album art, and playable streams.
            </li>
            <li>
              <strong className="text-[var(--systemPrimary)]">No Microphone / Location / Contacts Harvesting:</strong> NeoTunes does not record microphone audio, does not read contacts, SMS, call logs, or GPS location data.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">3. Android Permissions Transparency</h2>
          <p>The Android build (<code className="text-[var(--systemPrimary)]">com.neotunes.app</code>) requests only essential permissions required for core music playback:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong className="text-[var(--systemPrimary)]">INTERNET:</strong> Streams audio, fetches track artwork, lyrics, and metadata.</li>
            <li><strong className="text-[var(--systemPrimary)]">WAKE_LOCK:</strong> Prevents uninterrupted audio streams from pausing when the screen turns off.</li>
            <li><strong className="text-[var(--systemPrimary)]">MODIFY_AUDIO_SETTINGS:</strong> Enables the Web Audio 10-band equalizer, compressor limiter, and device audio focus handling.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">4. Third-Party Services &amp; External Addons</h2>
          <p>
            NeoTunes queries public music metadata providers, YouTube IFrame Player API, and user-enabled open addons (such as Archive.org FLAC and Audius Open Network). External stream hosts receive standard network request headers (such as IP address) needed to deliver audio packets. Optional scrobbling (Last.fm / ListenBrainz) is disabled by default and only activates if you explicitly enter your own token in Settings.
          </p>
        </section>

        <section id="delete-account" className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">5. Data Retention &amp; Account Deletion</h2>
          <p>
            You retain full control of your data at all times. You may reset preferences, clear local caches, or request complete deletion of your signed-in NeoTunes account and synchronized library records directly inside the app or via our dedicated{' '}
            <Link href="/delete-account" className="font-semibold text-[var(--keyColor)] underline">
              Account &amp; Data Deletion Page (/delete-account)
            </Link>
            . Account deletion requests remove associated playlists, liked songs, listening history, and session data.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">6. Children&apos;s Privacy</h2>
          <p>
            NeoTunes is designed for general audiences aged 13 and older and does not knowingly collect personal information from children under 13 (or under the applicable digital consent age in your jurisdiction). If you believe a child has submitted personal data, contact us immediately for prompt deletion.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-extrabold text-[var(--systemPrimary)]">7. Contact &amp; Updates</h2>
          <p className="flex flex-wrap items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--keyColor)] shrink-0" />
            <span>
              Privacy questions or data deletion support:{' '}
              <a href="mailto:support@neotunes.app" className="text-[var(--systemPrimary)] underline font-semibold">
                support@neotunes.app
              </a>{' '}
              or via{' '}
              <a
                href="https://github.com/codgamerofficial/Neotunes/issues"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--systemPrimary)] underline font-semibold"
              >
                github.com/codgamerofficial/Neotunes
              </a>
              .
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}
