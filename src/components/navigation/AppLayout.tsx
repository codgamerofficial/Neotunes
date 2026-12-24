'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import NeoHeader from './NeoHeader';
import NeoSidebar from './NeoSidebar';
import NeoBottomNav from './NeoBottomNav';
import MiniPlayer from '@/components/player/MiniPlayer';
import RightSidePanel from '@/components/studio/RightSidePanel';
import FullScreenPlayerModal from '@/components/studio/FullScreenPlayerModal';
import AskNeoModal from '@/components/ai/AskNeoModal';
import CommandPaletteModal from '@/components/navigation/CommandPaletteModal';
import KeyboardShortcutsModal from '@/components/navigation/KeyboardShortcutsModal';
import ToastProvider from '@/components/ui/NeoToast';
import { useLayoutStore } from '@/store/layout-store';
import { usePlaybackStore } from '@/store/playback-store';
import { useSettingsStore } from '@/store/settings-store';
import { createClientBrowser } from '@/lib/supabase-browser';
import dynamic from 'next/dynamic';
import { setupPlayer } from '@/audio/setupPlayer';
import { registerAudioEvents } from '@/audio/audioEvents';
import {
  X,
  Home,
  Search,
  Compass,
  Library,
  User,
  Heart,
  Download,
  History,
  Settings,
  Sparkles,
  LogOut,
  BarChart3,
  Plug,
  Radio,
  Sliders,
  Disc3,
  Info,
  HelpCircle,
  Mic2,
} from 'lucide-react';
import NeoTuneLogo from './NeoTuneLogo';
import Link from 'next/link';

const YouTubePlayer = dynamic(() => import('@/components/player/YouTubePlayer'), { ssr: false });

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    isSidebarOpen,
    toggleSidebar,
    neoSidePanel,
    fullScreenPlayerOpen,
    setFullScreenPlayerOpen,
  } = useLayoutStore();

  const { themeMode, accentColor, oledDarkMode, reduceMotion, reduceBlur } = useSettingsStore();

  const [isAskNeoOpen, setIsAskNeoOpen] = useState(false);
  const [isCmdKOpen, setIsCmdKOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<any>(null);

  // Apply NeoTunes Liquid Glass theme & accent tokens to <html>
  useEffect(() => {
    const root = document.documentElement;
    const resolveSystemDark = () =>
      window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const effective = themeMode === 'system' ? resolveSystemDark() : themeMode;
    root.setAttribute('data-theme', effective);
    root.classList.toggle('dark', effective === 'dark');
    root.setAttribute('data-accent', accentColor || 'crimson');
    root.setAttribute('data-oled', String(Boolean(oledDarkMode && effective === 'dark')));
    root.setAttribute('data-reduce-motion', String(Boolean(reduceMotion)));
    root.setAttribute('data-reduce-blur', String(Boolean(reduceBlur)));
    const desktop = (window as Window & {
      neotunesDesktop?: { hasTitleBarOverlay?: boolean; notifyTheme?: (theme: 'dark' | 'light') => void };
    }).neotunesDesktop;
    if (desktop?.hasTitleBarOverlay) {
      root.setAttribute('data-desktop-overlay', 'true');
    }
    desktop?.notifyTheme?.(effective);
  }, [themeMode, accentColor, oledDarkMode, reduceMotion, reduceBlur]);

  // Initialize global audio coordinator events once
  useEffect(() => {
    setupPlayer();
    const cleanupEvents = registerAudioEvents();
    return () => cleanupEvents();
  }, []);

  // Global App Modal shortcuts (Cmd/Ctrl+K search palette, Esc closes modals)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCmdKOpen(true);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        router.push('/search');
      } else if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '') && !(e.target as HTMLElement)?.isContentEditable) {
        e.preventDefault();
        setIsShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (isShortcutsOpen) setIsShortcutsOpen(false);
        if (fullScreenPlayerOpen) setFullScreenPlayerOpen(false);
        if (isMobileMenuOpen) setIsMobileMenuOpen(false);
        if (isCmdKOpen) setIsCmdKOpen(false);
        if (isAskNeoOpen) setIsAskNeoOpen(false);
      }
    };
    const handleGlobalEvents = (e: Event) => {
      if (e.type === 'neotunes:open-ask-neo') setIsAskNeoOpen(true);
      if (e.type === 'neotunes:open-mobile-menu') setIsMobileMenuOpen(true);
      if (e.type === 'neotunes:open-shortcuts') setIsShortcutsOpen(true);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('neotunes:open-ask-neo', handleGlobalEvents);
    window.addEventListener('neotunes:open-mobile-menu', handleGlobalEvents);
    window.addEventListener('neotunes:open-shortcuts', handleGlobalEvents);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('neotunes:open-ask-neo', handleGlobalEvents);
      window.removeEventListener('neotunes:open-mobile-menu', handleGlobalEvents);
      window.removeEventListener('neotunes:open-shortcuts', handleGlobalEvents);
    };
  }, [isMobileMenuOpen, isCmdKOpen, isAskNeoOpen, isShortcutsOpen, fullScreenPlayerOpen, setFullScreenPlayerOpen, router]);

  // Auth state listener
  useEffect(() => {
    const supabase = createClientBrowser();
    const syncAuthProfile = (authUser: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, any>;
    }) => {
      const displayName =
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        authUser.email?.split('@')[0] ||
        'Neo Member';
      const avatarUrl =
        authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '';
      const username =
        displayName
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '')
          .slice(0, 20) || 'listener';
      try {
        localStorage.setItem(
          'neotunes_user',
          JSON.stringify({
            id: authUser.id,
            email: authUser.email,
            name: displayName,
            avatar_url: avatarUrl,
          })
        );
      } catch {}
      try {
        const current = useSettingsStore.getState();
        const isDefaultName = !current.displayName || current.displayName === 'Music Listener';
        const isDefaultUser = !current.username || current.username === 'listener';
        const isDefaultAvatar = !current.avatarUrl;
        current.updateProfile({
          displayName: isDefaultName ? displayName : current.displayName,
          username: isDefaultUser ? username : current.username,
          avatarUrl: isDefaultAvatar ? avatarUrl : current.avatarUrl,
        });
      } catch {}
    };

    supabase.auth.getUser().then(({ data }) => {
      if (data?.user) {
        setUser(data.user);
        syncAuthProfile(data.user);
      } else {
        const localUser = localStorage.getItem('neotunes_user');
        if (localUser) {
          try {
            setUser(JSON.parse(localUser));
          } catch {}
        }
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        try {
          localStorage.removeItem('neotunes_user');
        } catch {}
        setUser(null);
        return;
      }
      if (session?.user) {
        setUser(session.user);
        syncAuthProfile(session.user);
      } else {
        const localUser = localStorage.getItem('neotunes_user');
        if (localUser) {
          try {
            setUser(JSON.parse(localUser));
          } catch {}
        } else {
          setUser(null);
        }
      }
    });

    return () => subscription.unsubscribe();
  }, [pathname]);

  const handleSignOut = async () => {
    try {
      usePlaybackStore.getState().setPlaying(false);
      const supabase = createClientBrowser();
      await supabase.auth.signOut();
    } catch { }
    localStorage.removeItem('neotunes_user');
    setUser(null);
    router.push('/welcome');
  };

  const isOnboardingRoute = ['/welcome', '/auth', '/onboarding', '/get'].some(
    (r) => pathname === r || pathname.startsWith(r)
  );

  if (isOnboardingRoute) {
    return (
      <ToastProvider>
        <div className="min-h-screen w-full bg-[var(--pageBG)] text-[var(--systemPrimary)]">{children}</div>
      </ToastProvider>
    );
  }

  const isPlayerView = pathname === '/player' || pathname === '/lyrics/stage';
  const isLyricsStageRoute = pathname === '/lyrics' || pathname === '/lyrics/stage';

  return (
    <ToastProvider>
      <div className="flex h-dvh w-full bg-[var(--pageBG)] text-[var(--systemPrimary)] overflow-hidden font-sans select-none relative">
        {/* Obsidian Prism '27 Ambient Atmosphere */}
        {!reduceMotion && (
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
            <div
              className="neo-aurora-orb -top-36 -left-24 w-[520px] h-[520px] opacity-[0.16]"
              style={{ background: 'radial-gradient(circle, rgba(var(--keyColor-rgb), 0.85), transparent 68%)' }}
            />
            <div
              className="neo-aurora-orb -bottom-44 right-[12%] w-[560px] h-[560px] opacity-[0.11]"
              style={{ background: 'radial-gradient(circle, #38bdf8, transparent 70%)' }}
            />
            <div
              className="neo-aurora-orb top-[28%] -right-28 w-[420px] h-[420px] opacity-[0.09]"
              style={{ background: 'radial-gradient(circle, #f5c451, transparent 70%)' }}
            />
          </div>
        )}

        <NeoSidebar
          isOpen={isSidebarOpen}
          onToggle={toggleSidebar}
          onOpenAskNeo={() => setIsAskNeoOpen(true)}
          user={user}
          onSignOut={handleSignOut}
        />

        {/* Mobile Drawer */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-[10002] md:hidden">
            <div className="absolute inset-0 bg-black/75 backdrop-blur-md" onClick={() => setIsMobileMenuOpen(false)} />
            <div className="absolute left-0 top-0 bottom-0 w-[82vw] max-w-xs glass-material border-r border-white/10 px-5 pt-[max(env(safe-area-inset-top,20px),20px)] pb-[max(env(safe-area-inset-bottom,20px),20px)] flex flex-col justify-between shadow-2xl overflow-y-auto scrollbar-none z-10">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <NeoTuneLogo
                    size="md"
                    showText
                    onClick={() => {
                      router.push('/');
                      setIsMobileMenuOpen(false);
                    }}
                  />
                  <button
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="p-2 rounded-full hover:bg-white/10 text-[var(--systemSecondary)]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="space-y-1">
                  {[
                    { label: 'Home', href: '/', icon: Home },
                    { label: 'New & Explore', href: '/browse', icon: Compass },
                    { label: 'Search', href: '/search', icon: Search },
                    { label: 'Library', href: '/library', icon: Library },
                    { label: 'Replay Stats', href: '/replay', icon: BarChart3 },
                    { label: 'Liked Songs', href: '/liked', icon: Heart },
                    { label: 'Downloads & Local', href: '/downloads', icon: Download },
                    { label: 'History', href: '/history', icon: History },
                    { label: 'Kinetic Lyrics Stage', href: '/lyrics', icon: Mic2 },
                    { label: 'Audio Lab & EQ', href: '/audio', icon: Sliders },
                    { label: 'Addons / Sources', href: '/addons', icon: Plug },
                    { label: 'Listen Together', href: '/jam', icon: Radio },
                    { label: 'Spotify Import', href: '/spotify', icon: Disc3 },
                    { label: 'Profile', href: '/profile', icon: User },
                    { label: 'About & Legal', href: '/about', icon: Info },
                    { label: 'Help & Support', href: '/help', icon: HelpCircle },
                    { label: 'Settings', href: '/settings', icon: Settings },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold ${active ? 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] font-bold' : 'text-[var(--systemSecondary)] hover:bg-white/5'
                          }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                  <button
                    onClick={() => {
                      setIsAskNeoOpen(true);
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-[var(--keyColor)] bg-white/5"
                  >
                    <Sparkles className="h-4 w-4" /> Ask Neo AI
                  </button>
                </nav>
              </div>

              <div className="pt-4 border-t border-white/10">
                <button
                  onClick={handleSignOut}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-500/15 text-red-400 font-bold text-xs cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Column */}
        <div
          id="scrollable-page"
          className={`flex-1 min-w-0 w-full flex flex-col h-full overflow-hidden relative z-10 transition-[padding-inline-end] duration-300 ease-[cubic-bezier(0.215,0.61,0.355,1)] ${neoSidePanel ? 'md:pr-[320px]' : ''
            }`}
        >
          {!isPlayerView && (
            <NeoHeader
              onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
              onOpenAskNeo={() => setIsAskNeoOpen(true)}
              onOpenCmdK={() => setIsCmdKOpen(true)}
            />
          )}

          <main
            className={`flex-1 relative ${isPlayerView || isLyricsStageRoute ? 'h-full min-h-0 overflow-hidden pb-0' : 'overflow-y-auto overflow-x-hidden scrollbar-none pb-[calc(160px+env(safe-area-inset-bottom,12px))] md:pb-36 overscroll-y-contain'
              }`}
          >
            {isPlayerView || reduceMotion ? (
              children
            ) : (
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="min-h-full"
              >
                {children}
              </motion.div>
            )}
          </main>

          {/* Bottom Safe-Area Gradient Scrim so scrolled content never peeks under the floating glass dock */}
          {!isPlayerView && !isLyricsStageRoute && (
            <div
              aria-hidden="true"
              className="md:hidden pointer-events-none fixed bottom-0 inset-x-0 h-[calc(88px+max(env(safe-area-inset-bottom,10px),10px))] z-30"
              style={{
                background:
                  'linear-gradient(to top, var(--pageBG) 34%, color-mix(in srgb, var(--pageBG) 82%, transparent) 68%, transparent 100%)',
              }}
            />
          )}

          {!isPlayerView && !isLyricsStageRoute && <MiniPlayer />}
          {!isPlayerView && <NeoBottomNav />}
        </div>

        <RightSidePanel />
        <FullScreenPlayerModal />
        <AskNeoModal isOpen={isAskNeoOpen} onClose={() => setIsAskNeoOpen(false)} />
        <CommandPaletteModal isOpen={isCmdKOpen} onClose={() => setIsCmdKOpen(false)} />
        <KeyboardShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />
        <YouTubePlayer />

        <div id="neotunes-overlay-root" className="relative z-[10050]" />
      </div>
    </ToastProvider>
  );
}
