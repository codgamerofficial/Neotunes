import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { isLockScreenSupported } from '@/services/audioEngine';
import { checkForNeoTunesUpdate } from '@/services/updateCheck';
import { usePlayerStore } from '@/store/playerStore';
import type { AccentThemeKey, AudioQuality, SoundPresetKey } from '@/types/music';

const QUALITY_OPTIONS: Array<{ id: AudioQuality; label: string; desc: string }> = [
  { id: 'lossless', label: 'Lossless Studio', desc: 'Highest available AAC / FLAC source' },
  { id: 'very_high', label: 'Very High', desc: '256-320 kbps AAC-LC stream' },
  { id: 'high', label: 'High Efficiency', desc: 'Smooth mobile streaming' },
  { id: 'normal', label: 'Data Saver', desc: 'Low bandwidth cellular mode' },
];

const SOUND_PROFILES: Array<{ id: SoundPresetKey; label: string }> = [
  { id: 'studio', label: 'Studio Flat' },
  { id: 'bass', label: 'Deep Bass' },
  { id: 'vocal', label: 'Vocal Focus' },
  { id: 'treble', label: 'Airy Hi-Fi' },
  { id: 'club', label: 'Club Space' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const profile = usePlayerStore((s) => s.profile);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const audioQuality = usePlayerStore((s) => s.audioQuality);
  const soundPreset = usePlayerStore((s) => s.soundPreset);
  const spatialMode = usePlayerStore((s) => s.spatialMode);
  const autoplay = usePlayerStore((s) => s.autoplay);
  const history = usePlayerStore((s) => s.history);
  const likedTracks = usePlayerStore((s) => s.likedTracks);

  const setAccentKey = usePlayerStore((s) => s.setAccentKey);
  const setAudioQuality = usePlayerStore((s) => s.setAudioQuality);
  const setSoundPreset = usePlayerStore((s) => s.setSoundPreset);
  const setSpatialMode = usePlayerStore((s) => s.setSpatialMode);
  const setAutoplay = usePlayerStore((s) => s.setAutoplay);
  const clearHistory = usePlayerStore((s) => s.clearHistory);
  const showToast = usePlayerStore((s) => s.showToast);
  const signOut = usePlayerStore((s) => s.signOut);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [latestApkUrl, setLatestApkUrl] = useState<string | null>(null);
  const appVersion = Constants.expoConfig?.version || '1.1.2';

  const handleCheckUpdate = async () => {
    Haptics.selectionAsync().catch(() => {});
    setCheckingUpdate(true);
    setUpdateStatus(null);
    setLatestApkUrl(null);
    try {
      const info = await checkForNeoTunesUpdate();
      if (info.hasUpdate) {
        setUpdateStatus(`New version v${info.latestVersion} available — tap to download`);
        setLatestApkUrl(info.apkUrl);
        showToast(`Update v${info.latestVersion} available`);
      } else {
        setUpdateStatus(`Up to date (v${info.currentVersion})`);
        showToast(`NeoTunes v${info.currentVersion} is up to date`);
      }
    } catch {
      setUpdateStatus('Unable to check updates right now');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const accent = ACCENT_PRESETS[accentKey];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(250, 88, 106, 0.14)', 'rgba(0, 229, 255, 0.08)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 240 }}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Profile &amp; Audio</Text>
          <View style={{ width: 64 }} />
        </View>

        {/* Identity Card */}
        <View style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: accent.soft, borderColor: accent.primary }]}>
            {profile.avatarUrl ? (
              <Image
                source={{ uri: profile.avatarUrl }}
                style={{ width: '100%', height: '100%', borderRadius: 999 }}
              />
            ) : (
              <Text style={[styles.avatarInitial, { color: accent.primary }]}>
                {(profile.name || 'N').charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.userName} numberOfLines={1}>
                {profile.name}
              </Text>
              {profile.signedIn && (
                <Ionicons name="checkmark-circle" size={16} color="#00E5FF" />
              )}
            </View>
            <Text style={styles.userHandle} numberOfLines={1}>
              {profile.signedIn && profile.email
                ? `@${profile.handle} • ${profile.email}`
                : 'Guest Session • Local Device Only'}
            </Text>
            <View style={styles.miniStats}>
              <Text style={[styles.miniStatText, { color: accent.primary }]}>
                {likedTracks.length} Liked • {history.length} Played
              </Text>
            </View>
          </View>
        </View>

        {/* Native Platform Capability Card */}
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Ionicons name="phone-portrait-outline" size={18} color={accent.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                Cross-Platform Expo ({Platform.OS === 'ios' ? 'iOS AVAudioSession' : Platform.OS === 'android' ? 'Android Media Service' : 'Web'})
              </Text>
              <Text style={styles.rowSub}>
                {isLockScreenSupported
                  ? 'Lock-screen controls and screen-off background audio are active.'
                  : 'Running inside Expo Go: background playback works, while lock-screen media controls require a Development or EAS build.'}
              </Text>
            </View>
          </View>
        </View>

        {/* Accent Theme Selector */}
        <Text style={[styles.sectionKicker, { color: accent.primary }]}>ACCENT THEME</Text>
        <View style={styles.accentGrid}>
          {(Object.keys(ACCENT_PRESETS) as AccentThemeKey[]).map((key) => {
            const preset = ACCENT_PRESETS[key];
            const active = key === accentKey;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setAccentKey(key);
                }}
                style={[
                  styles.accentChip,
                  active && { borderColor: preset.primary, backgroundColor: preset.soft },
                ]}
              >
                <View style={[styles.accentDot, { backgroundColor: preset.primary }]} />
                <Text style={styles.accentName} numberOfLines={1}>
                  {preset.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Audio Quality */}
        <Text style={[styles.sectionKicker, { color: accent.primary }]}>STREAMING QUALITY</Text>
        <View style={styles.card}>
          {QUALITY_OPTIONS.map((opt, idx) => {
            const active = audioQuality === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => setAudioQuality(opt.id)}
                style={[styles.qualityRow, idx > 0 && styles.dividerTop]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{opt.label}</Text>
                  <Text style={styles.rowSub}>{opt.desc}</Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={accent.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Sound Profile Presets */}
        <Text style={[styles.sectionKicker, { color: accent.primary }]}>SOUND PROFILE &amp; EQ</Text>
        <View style={styles.presetGrid}>
          {SOUND_PROFILES.map((p) => {
            const active = soundPreset === p.id;
            return (
              <TouchableOpacity
                key={p.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSoundPreset(p.id);
                }}
                style={[
                  styles.presetChip,
                  active && { borderColor: accent.primary, backgroundColor: accent.soft },
                ]}
              >
                <Text style={[styles.presetText, active && { color: accent.primary }]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Playback Toggles */}
        <Text style={[styles.sectionKicker, { color: accent.primary }]}>ENGINE CONTROLS</Text>
        <View style={styles.card}>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>N/OS Spatial Soundstage</Text>
              <Text style={styles.rowSub}>Enhanced stereo width for headphones</Text>
            </View>
            <Switch
              value={spatialMode}
              onValueChange={setSpatialMode}
              trackColor={{ false: '#2A2D38', true: accent.primary }}
              thumbColor="#FFF"
            />
          </View>

          <View style={[styles.toggleRow, styles.dividerTop]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Continuous Radio Autoplay</Text>
              <Text style={styles.rowSub}>Auto-queue similar songs when queue ends</Text>
            </View>
            <Switch
              value={autoplay}
              onValueChange={setAutoplay}
              trackColor={{ false: '#2A2D38', true: accent.primary }}
              thumbColor="#FFF"
            />
          </View>

          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              clearHistory();
            }}
            style={[styles.toggleRow, styles.dividerTop]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Clear Listening History</Text>
              <Text style={styles.rowSub}>Reset recent playback entries on this device</Text>
            </View>
            <Ionicons name="trash-outline" size={18} color="#FF9F9A" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              if (latestApkUrl) {
                Linking.openURL(latestApkUrl).catch(() => {});
              } else {
                handleCheckUpdate();
              }
            }}
            style={[styles.toggleRow, styles.dividerTop]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                {latestApkUrl ? 'Download Latest Update' : 'Check for Updates'}
              </Text>
              <Text style={styles.rowSub}>
                {updateStatus || `Installed: v${appVersion} • Official GitHub Releases`}
              </Text>
            </View>
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={accent.primary} />
            ) : (
              <Ionicons
                name={latestApkUrl ? 'cloud-download-outline' : 'refresh-outline'}
                size={18}
                color={latestApkUrl ? COLORS.auroraEmerald : accent.primary}
              />
            )}
          </TouchableOpacity>
        </View>

        {/* Account Action */}
        {profile.signedIn ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              signOut();
              router.replace('/auth');
            }}
            style={styles.signOutBtn}
          >
            <Ionicons name="log-out-outline" size={18} color="#FF9F9A" />
            <Text style={styles.signOutText}>SIGN OUT</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push('/auth')}
            style={[
              styles.signOutBtn,
              {
                backgroundColor: accent.soft,
                borderColor: accent.primary,
              },
            ]}
          >
            <Ionicons name="person-add-outline" size={18} color={accent.primary} />
            <Text style={[styles.signOutText, { color: accent.primary }]}>
              SIGN IN OR CREATE ACCOUNT
            </Text>
          </TouchableOpacity>
        )}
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
    paddingTop: 8,
    paddingBottom: 34,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: COLORS.glassLight,
  },
  backText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 24,
    fontWeight: '900',
  },
  userName: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  userHandle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  miniStats: {
    marginTop: 6,
  },
  miniStatText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginTop: 18,
    marginBottom: 10,
  },
  card: {
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  accentChip: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  accentDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  accentName: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
  },
  qualityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerTop: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  rowSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  signOutBtn: {
    marginTop: 24,
    height: 50,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.35)',
  },
  signOutText: {
    color: '#FF9F9A',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
});
