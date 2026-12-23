import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { searchMusic } from '@/services/api';
import { usePlayerStore } from '@/store/playerStore';

interface RadioStation {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  gradient: [string, string];
  badge: string;
}

const STATIONS: RadioStation[] = [
  {
    id: 'supermix',
    title: 'My Supermix',
    subtitle: 'Arijit Singh, Pritam & Trending Hits',
    query: 'Arijit Singh Pritam Trending Hits',
    gradient: ['#0E7490', '#0F172A'],
    badge: 'ENDLESS',
  },
  {
    id: 'bengali_mix',
    title: 'Bengali Acoustics',
    subtitle: 'Anupam Roy, Arijit Bangla & Indie',
    query: 'Anupam Roy Bengali Melodies',
    gradient: ['#6D28D9', '#1E1B4B'],
    badge: 'CURATED',
  },
  {
    id: 'punjabi_wave',
    title: 'Punjabi Wave Radio',
    subtitle: 'Karan Aujla, Diljit, Shubh',
    query: 'Karan Aujla Diljit Dosanjh Punjabi Hits',
    gradient: ['#BE123C', '#18181B'],
    badge: 'HIGH ENERGY',
  },
  {
    id: 'lofi_midnight',
    title: 'Midnight Focus Lo-Fi',
    subtitle: 'Ambient study beats & rain textures',
    query: 'Midnight Lofi Focus Chill Beats',
    gradient: ['#065F46', '#09090B'],
    badge: 'CHILL',
  },
  {
    id: 'global_pulse',
    title: 'Global Synth Pulse',
    subtitle: 'The Weeknd, M83, Daft Punk',
    query: 'The Weeknd Starboy Blinding Lights Synthwave',
    gradient: ['#9D174D', '#09090B'],
    badge: 'SPATIAL',
  },
];

export default function RadioScreen() {
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const likedTracks = usePlayerStore((s) => s.likedTracks);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);
  const accent = ACCENT_PRESETS[accentKey];

  const [loadingId, setLoadingId] = useState<string | null>(null);

  const startStation = async (station: RadioStation) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setLoadingId(station.id);
    try {
      const res = await searchMusic(station.query);
      if (res.songs.length > 0) {
        await playTrack(res.songs[0], res.songs);
      } else {
        showToast('No tracks found for this station right now');
      }
    } catch {
      showToast('Unable to start radio — check connection');
    } finally {
      setLoadingId(null);
    }
  };

  const startLikedMix = async () => {
    Haptics.selectionAsync().catch(() => {});
    if (likedTracks.length > 0) {
      const shuffled = [...likedTracks].sort(() => Math.random() - 0.5);
      await playTrack(shuffled[0], shuffled);
      return;
    }
    await startStation(STATIONS[0]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(190, 18, 60, 0.16)', 'rgba(0, 229, 255, 0.08)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }}
      />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Radio</Text>
        <Text style={styles.subtitle}>Personalized continuous mixes powered by NeoTunes Engine</Text>

        {/* Quick Picks 2 Cards */}
        <View style={styles.quickPair}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => startStation(STATIONS[0])}
            style={styles.pairCard}
          >
            <LinearGradient
              colors={['#06B6D4', '#0E7490', '#0F172A']}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="radio" size={32} color="#FFF" />
            <View>
              <Text style={styles.pairTitle}>My Supermix</Text>
              <Text style={styles.pairSub}>Auto-updating queue</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.88}
            onPress={startLikedMix}
            style={styles.pairCard}
          >
            <LinearGradient
              colors={['#C084FC', '#7E22CE', '#2E1065']}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="heart" size={32} color="#FFF" />
            <View>
              <Text style={styles.pairTitle}>Liked Radio</Text>
              <Text style={styles.pairSub}>
                {likedTracks.length > 0 ? `${likedTracks.length} saved songs` : 'Tap to discover'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <Text style={[styles.kicker, { color: accent.primary }]}>STATIONS &amp; MIXES</Text>

        <View style={styles.stationList}>
          {STATIONS.map((st) => {
            const busy = loadingId === st.id;
            return (
              <TouchableOpacity
                key={st.id}
                activeOpacity={0.85}
                onPress={() => startStation(st)}
                style={styles.stationCard}
              >
                <LinearGradient
                  colors={st.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.stationArt}
                >
                  <Ionicons name="disc-outline" size={26} color="#FFF" />
                </LinearGradient>

                <View style={styles.stationInfo}>
                  <Text style={[styles.stationBadge, { color: accent.primary }]}>{st.badge}</Text>
                  <Text style={styles.stationTitle}>{st.title}</Text>
                  <Text style={styles.stationSub} numberOfLines={1}>
                    {st.subtitle}
                  </Text>
                </View>

                <View style={[styles.playCircle, { backgroundColor: accent.soft }]}>
                  {busy ? (
                    <ActivityIndicator size="small" color={accent.primary} />
                  ) : (
                    <Ionicons name="play" size={18} color={accent.primary} style={{ marginLeft: 2 }} />
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 20,
  },
  quickPair: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  pairCard: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 24,
    overflow: 'hidden',
    padding: 16,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  pairTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '900',
  },
  pairSub: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11.5,
    marginTop: 2,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 12,
  },
  stationList: {
    gap: 10,
  },
  stationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 12,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stationArt: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  stationBadge: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  stationTitle: {
    color: COLORS.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  stationSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  playCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
