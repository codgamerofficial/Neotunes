import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LAYOUT } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';

export function useTabBarHeight(): number {
  const insets = useSafeAreaInsets();
  return LAYOUT.tabBarHeight + Math.max(insets.bottom, 10);
}

export function useContentBottomInset(): number {
  const tabHeight = useTabBarHeight();
  const hasTrack = usePlayerStore((s) => Boolean(s.currentTrack));
  return tabHeight + (hasTrack ? LAYOUT.miniPlayerHeight + 22 : 20);
}
