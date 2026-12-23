import type { AccentThemeKey } from '@/types/music';

export const ACCENT_PRESETS: Record<
  AccentThemeKey,
  { name: string; primary: string; onPrimary: string; soft: string; glow: string }
> = {
  crimson: {
    name: 'Apple Crimson',
    primary: '#FA586A',
    onPrimary: '#FFFFFF',
    soft: 'rgba(250, 88, 106, 0.16)',
    glow: 'rgba(250, 88, 106, 0.35)',
  },
  aurora27: {
    name: "Aurora '27 Gold",
    primary: '#F5C451',
    onPrimary: '#080A10',
    soft: 'rgba(245, 196, 81, 0.18)',
    glow: 'rgba(245, 196, 81, 0.42)',
  },
  lime: {
    name: 'Electric Lime',
    primary: '#DFFF00',
    onPrimary: '#05070B',
    soft: 'rgba(223, 255, 0, 0.16)',
    glow: 'rgba(223, 255, 0, 0.35)',
  },
  cyan: {
    name: 'Cyan Glow',
    primary: '#00E5FF',
    onPrimary: '#05070B',
    soft: 'rgba(0, 229, 255, 0.16)',
    glow: 'rgba(0, 229, 255, 0.35)',
  },
  violet: {
    name: 'Cyber Violet',
    primary: '#9D4EDD',
    onPrimary: '#FFFFFF',
    soft: 'rgba(157, 78, 221, 0.18)',
    glow: 'rgba(157, 78, 221, 0.35)',
  },
  pink: {
    name: 'Neon Rose',
    primary: '#FF2D95',
    onPrimary: '#FFFFFF',
    soft: 'rgba(255, 45, 149, 0.16)',
    glow: 'rgba(255, 45, 149, 0.35)',
  },
  emerald: {
    name: 'Hi-Res Emerald',
    primary: '#10B981',
    onPrimary: '#05070B',
    soft: 'rgba(16, 185, 129, 0.16)',
    glow: 'rgba(16, 185, 129, 0.35)',
  },
};

export const COLORS = {
  bg: '#06070C',
  surface: '#11131C',
  surfaceElevated: '#1A1E2C',
  glass: 'rgba(15, 18, 28, 0.84)',
  glassLight: 'rgba(255, 255, 255, 0.065)',
  border: 'rgba(255, 255, 255, 0.09)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  textPrimary: '#F7F8FC',
  textSecondary: 'rgba(218, 224, 240, 0.72)',
  textMuted: 'rgba(170, 179, 204, 0.52)',
  auroraGold: '#F5C451',
  auroraCyan: '#00E5FF',
  auroraRose: '#FA586A',
  auroraEmerald: '#10B981',
  danger: '#FF453A',
  success: '#32D74B',
} as const;

export const LAYOUT = {
  tabBarHeight: 64,
  miniPlayerHeight: 62,
  screenPadding: 16,
} as const;
