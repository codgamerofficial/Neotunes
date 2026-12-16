import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';

export default function NotFoundFallbackScreen() {
  const router = useRouter();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const signedIn = usePlayerStore((s) => s.profile.signedIn);
  const accent = ACCENT_PRESETS[accentKey];

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace(signedIn ? '/(tabs)' : '/');
    }, 600);
    return () => clearTimeout(timer);
  }, [router, signedIn]);

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={['#120B18', COLORS.bg, '#07131A']}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.card}>
        <BrandMark size={48} />
        <Text style={styles.title}>Opening NeoTunes Studio…</Text>
        <Text style={styles.subtitle}>
          Syncing your audio stage and routing back to your library.
        </Text>
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.replace(signedIn ? '/(tabs)' : '/')}
          style={[styles.btn, { backgroundColor: accent.primary }]}
        >
          <Ionicons name="musical-notes" size={16} color={accent.onPrimary} />
          <Text style={[styles.btnText, { color: accent.onPrimary }]}>Go to Studio</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    padding: 28,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 12,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    marginTop: 4,
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  btn: {
    marginTop: 8,
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
