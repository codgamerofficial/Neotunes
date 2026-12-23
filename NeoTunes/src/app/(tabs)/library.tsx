import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrackRow } from '@/components/TrackRow';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { useContentBottomInset } from '@/hooks/useBottomInset';
import { usePlayerStore } from '@/store/playerStore';

export default function LibraryScreen() {
  const router = useRouter();
  const bottomInset = useContentBottomInset();
  const accentKey = usePlayerStore((s) => s.accentKey);
  const likedTracks = usePlayerStore((s) => s.likedTracks);
  const history = usePlayerStore((s) => s.history);
  const playlists = usePlayerStore((s) => s.playlists);
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const deletePlaylist = usePlayerStore((s) => s.deletePlaylist);
  const removeTrackFromPlaylist = usePlayerStore((s) => s.removeTrackFromPlaylist);
  const clearHistory = usePlayerStore((s) => s.clearHistory);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const accent = ACCENT_PRESETS[accentKey];

  const [sectionTab, setSectionTab] = useState<'liked' | 'history' | 'playlists'>('liked');
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [filterText, setFilterText] = useState('');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) || null,
    [playlists, selectedPlaylistId]
  );

  const filteredLiked = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return likedTracks;
    return likedTracks.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
    );
  }, [likedTracks, filterText]);

  const filteredHistory = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q)
    );
  }, [history, filterText]);

  const handleCreatePlaylist = () => {
    if (!newName.trim()) return;
    createPlaylist(newName.trim());
    setNewName('');
    setModalOpen(false);
    setSectionTab('playlists');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(147, 51, 234, 0.15)', 'rgba(16, 185, 129, 0.07)', 'transparent']}
        locations={[0, 0.35, 1]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }}
      />
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Library</Text>
          <View style={styles.headerBtns}>
            <TouchableOpacity
              onPress={() => router.push('/import')}
              style={styles.importBtn}
              accessibilityLabel="Import Spotify or Playlist"
            >
              <Ionicons name="cloud-download-outline" size={15} color={COLORS.auroraCyan} />
              <Text style={styles.importBtnText}>Import</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setModalOpen(true)}
              style={[styles.newBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="add" size={16} color={accent.onPrimary} />
              <Text style={[styles.newBtnText, { color: accent.onPrimary }]}>New</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/profile')}
              style={styles.settingsBtn}
            >
              <Ionicons name="settings-outline" size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Highlight Summary Tiles */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            activeOpacity={0.86}
            onPress={() => setSectionTab('liked')}
            style={styles.statCard}
          >
            <LinearGradient
              colors={['#9333EA', '#4C1D95', '#0B0D14']}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="heart" size={22} color="#FFF" />
            <Text style={styles.statVal}>{likedTracks.length}</Text>
            <Text style={styles.statLabel}>Liked Songs</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            onPress={() => setSectionTab('history')}
            style={styles.statCard}
          >
            <LinearGradient
              colors={['#0E7490', '#164E63', '#0B0D14']}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="time" size={22} color="#FFF" />
            <Text style={styles.statVal}>{history.length}</Text>
            <Text style={styles.statLabel}>Recent Plays</Text>
          </TouchableOpacity>
        </View>

        {/* Section Tabs */}
        <View style={styles.tabSwitch}>
          {(
            [
              { id: 'liked', label: `Liked (${likedTracks.length})` },
              { id: 'playlists', label: `Playlists (${playlists.length})` },
              { id: 'history', label: `History (${history.length})` },
            ] as const
          ).map((tab) => {
            const active = sectionTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSectionTab(tab.id);
                }}
                style={[
                  styles.tabItem,
                  active && { backgroundColor: accent.primary },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    active && { color: accent.onPrimary, fontWeight: '800' },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Tab Body */}
        {(sectionTab === 'liked' || sectionTab === 'history') &&
          ((sectionTab === 'liked' ? likedTracks.length : history.length) > 0) && (
            <View style={styles.filterBar}>
              <Ionicons name="search" size={15} color={COLORS.textMuted} />
              <TextInput
                style={styles.filterInput}
                placeholder={`Filter ${sectionTab === 'liked' ? 'liked songs' : 'history'}...`}
                placeholderTextColor={COLORS.textMuted}
                value={filterText}
                onChangeText={setFilterText}
              />
              {filterText.length > 0 && (
                <TouchableOpacity onPress={() => setFilterText('')}>
                  <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
                </TouchableOpacity>
              )}
            </View>
          )}

        {sectionTab === 'liked' && (
          <View style={styles.bodyList}>
            {likedTracks.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="heart-outline" size={34} color={accent.primary} />
                <Text style={styles.emptyTitle}>No Liked Songs Yet</Text>
                <Text style={styles.emptyDesc}>
                  Tap the heart icon on any track to keep it synced here across your devices.
                </Text>
              </View>
            ) : (
              <>
                {likedTracks.length > 1 && (
                  <TouchableOpacity
                    onPress={() => {
                      const shuffled = [...likedTracks].sort(() => Math.random() - 0.5);
                      if (shuffled[0]) playTrack(shuffled[0], shuffled);
                    }}
                    style={[styles.playBarBtn, { backgroundColor: accent.soft, borderColor: accent.primary + '55' }]}
                  >
                    <Ionicons name="shuffle" size={16} color={accent.primary} />
                    <Text style={[styles.playBarText, { color: accent.primary }]}>Shuffle Liked Songs</Text>
                  </TouchableOpacity>
                )}
                {filteredLiked.map((trk, idx) => (
                  <TrackRow
                    key={`lib_liked_${trk.id}_${idx}`}
                    track={trk}
                    index={idx}
                    showIndex
                    contextQueue={filteredLiked}
                  />
                ))}
              </>
            )}
          </View>
        )}

        {sectionTab === 'playlists' && (
          <View style={styles.bodyList}>
            {playlists.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="albums-outline" size={34} color={accent.primary} />
                <Text style={styles.emptyTitle}>Create Your First Mix</Text>
                <Text style={styles.emptyDesc}>
                  Tap + New above to organize your favorite tracks into a playlist.
                </Text>
              </View>
            ) : (
              playlists.map((pl) => (
                <TouchableOpacity
                  key={pl.id}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedPlaylistId(pl.id);
                  }}
                  style={styles.playlistRow}
                >
                  <View style={[styles.playlistIcon, { backgroundColor: accent.soft }]}>
                    <Ionicons name="musical-notes" size={20} color={accent.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.playlistName}>{pl.name}</Text>
                    <Text style={styles.playlistMeta}>{pl.tracks.length} tracks</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {sectionTab === 'history' && (
          <View style={styles.bodyList}>
            {history.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="time-outline" size={34} color={accent.primary} />
                <Text style={styles.emptyTitle}>Clean Slate</Text>
                <Text style={styles.emptyDesc}>
                  Tracks you stream will appear here automatically.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.histBar}>
                  <Text style={styles.histCount}>{filteredHistory.length} tracks</Text>
                  <TouchableOpacity onPress={clearHistory} style={styles.clearHistBtn}>
                    <Ionicons name="trash-outline" size={14} color="#FF9F9A" />
                    <Text style={styles.clearHistText}>Clear History</Text>
                  </TouchableOpacity>
                </View>
                {filteredHistory.map((trk, idx) => (
                  <TrackRow
                    key={`lib_hist_${trk.id}_${idx}`}
                    track={trk}
                    index={idx}
                    showIndex
                    contextQueue={filteredHistory}
                  />
                ))}
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* Playlist Detail Modal */}
      <Modal
        transparent
        visible={!!selectedPlaylist}
        animationType="slide"
        onRequestClose={() => setSelectedPlaylistId(null)}
      >
        {selectedPlaylist && (
          <View style={styles.detailModal}>
            <SafeAreaView style={styles.detailSafe} edges={['top', 'bottom']}>
              <View style={styles.detailTop}>
                <TouchableOpacity onPress={() => setSelectedPlaylistId(null)} style={styles.backCircle}>
                  <Ionicons name="chevron-down" size={22} color={COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.detailTitle} numberOfLines={1}>
                  {selectedPlaylist.name}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    deletePlaylist(selectedPlaylist.id);
                    setSelectedPlaylistId(null);
                  }}
                  style={styles.deleteCircle}
                  accessibilityLabel="Delete playlist"
                >
                  <Ionicons name="trash-outline" size={18} color="#FF9F9A" />
                </TouchableOpacity>
              </View>

              <View style={styles.detailActions}>
                <TouchableOpacity
                  disabled={selectedPlaylist.tracks.length === 0}
                  onPress={() => {
                    if (selectedPlaylist.tracks[0]) {
                      playTrack(selectedPlaylist.tracks[0], selectedPlaylist.tracks);
                    }
                  }}
                  style={[
                    styles.detailBtn,
                    { backgroundColor: accent.primary, opacity: selectedPlaylist.tracks.length ? 1 : 0.45 },
                  ]}
                >
                  <Ionicons name="play" size={16} color={accent.onPrimary} />
                  <Text style={[styles.detailBtnText, { color: accent.onPrimary }]}>Play All</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={selectedPlaylist.tracks.length === 0}
                  onPress={() => {
                    if (selectedPlaylist.tracks.length > 0) {
                      const shuf = [...selectedPlaylist.tracks].sort(() => Math.random() - 0.5);
                      playTrack(shuf[0], shuf);
                    }
                  }}
                  style={[styles.detailBtnOutline, { opacity: selectedPlaylist.tracks.length ? 1 : 0.45 }]}
                >
                  <Ionicons name="shuffle" size={16} color={COLORS.textPrimary} />
                  <Text style={styles.detailBtnOutlineText}>Shuffle</Text>
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={{ padding: 16, gap: 4 }}>
                {selectedPlaylist.tracks.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="musical-notes-outline" size={32} color={accent.primary} />
                    <Text style={styles.emptyTitle}>Playlist is Empty</Text>
                    <Text style={styles.emptyDesc}>
                      Tap the 3-dot button on any song across Home, Explore, or Search to add it here.
                    </Text>
                  </View>
                ) : (
                  selectedPlaylist.tracks.map((trk, idx) => (
                    <View key={`pl_${selectedPlaylist.id}_${trk.id}_${idx}`} style={styles.plTrackRow}>
                      <View style={{ flex: 1 }}>
                        <TrackRow
                          track={trk}
                          index={idx}
                          showIndex
                          contextQueue={selectedPlaylist.tracks}
                        />
                      </View>
                      <TouchableOpacity
                        onPress={() => removeTrackFromPlaylist(selectedPlaylist.id, trk.id)}
                        style={{ padding: 8 }}
                        accessibilityLabel={`Remove ${trk.title}`}
                      >
                        <Ionicons name="remove-circle-outline" size={18} color="#FF9F9A" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>
            </SafeAreaView>
          </View>
        )}
      </Modal>

      {/* New Playlist Modal */}
      <Modal
        transparent
        visible={modalOpen}
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Playlist</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Late Night Synth..."
              placeholderTextColor={COLORS.textMuted}
              value={newName}
              onChangeText={setNewName}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreatePlaylist}
                style={[styles.createBtn, { backgroundColor: accent.primary }]}
              >
                <Text style={[styles.createText, { color: accent.onPrimary }]}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  headerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.30)',
  },
  importBtnText: {
    color: COLORS.auroraCyan,
    fontSize: 12.5,
    fontWeight: '800',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  newBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.glassLight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  statCard: {
    flex: 1,
    height: 118,
    borderRadius: 22,
    overflow: 'hidden',
    padding: 15,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  statVal: {
    color: '#FFF',
    fontSize: 26,
    fontWeight: '900',
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '700',
  },
  tabSwitch: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  bodyList: {
    gap: 4,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 42,
    paddingHorizontal: 22,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  emptyDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  playlistIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistName: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  playlistMeta: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 24,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 20,
    gap: 14,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  modalInput: {
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    color: COLORS.textPrimary,
    fontSize: 14.5,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  cancelText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  createBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  createText: {
    fontSize: 13,
    fontWeight: '800',
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  filterInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13.5,
  },
  playBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  playBarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  histBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  histCount: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  clearHistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
  },
  clearHistText: {
    color: '#FF9F9A',
    fontSize: 11.5,
    fontWeight: '700',
  },
  detailModal: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  detailSafe: {
    flex: 1,
  },
  detailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: {
    flex: 1,
    textAlign: 'center',
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    paddingHorizontal: 10,
  },
  deleteCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 69, 58, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  detailBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 999,
  },
  detailBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  detailBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  detailBtnOutlineText: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  plTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
