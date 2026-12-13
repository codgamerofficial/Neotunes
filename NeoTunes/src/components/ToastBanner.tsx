import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';

export function ToastBanner() {
  const insets = useSafeAreaInsets();
  const toastMessage = usePlayerStore((s) => s.toastMessage);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const accent = ACCENT_PRESETS[accentKey];

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(-16);

  useEffect(() => {
    if (toastMessage) {
      opacity.value = withTiming(1, { duration: 180 });
      translateY.value = withSpring(0, { damping: 16, stiffness: 260, mass: 0.7 });
    } else {
      opacity.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(-16, { duration: 180 });
    }
  }, [toastMessage, opacity, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!toastMessage) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        { top: Math.max(insets.top + 8, 20) },
        animStyle,
      ]}
    >
      <View style={[styles.pill, { borderColor: accent.primary + '55' }]}>
        <Ionicons name="checkmark-circle" size={16} color={accent.primary} />
        <Text style={styles.text} numberOfLines={1}>
          {toastMessage}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    zIndex: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(18, 22, 31, 0.96)',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
    maxWidth: '94%',
  },
  text: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
