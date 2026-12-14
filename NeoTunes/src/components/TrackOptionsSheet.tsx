import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ACCENT_PRESETS, COLORS } from '@/constants/design';
import { usePlayerStore } from '@/store/playerStore';
import { pushAlbumScreen, pushArtistScreen } from '@/utils/navigation';

export function TrackOptionsSheet() {
  const router = useRouter();
  const actionTrack = usePlayerStore((s) => s.actionTrack);
  const closeTrackActions = usePlayerStore((s) => s.closeTrackActions);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const startTrackRadio = usePlayerStore((s) => s.startTrackRadio);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const toggleLike = usePlayerStore((s) => s.toggleLike);
  const likedTracks = usePlayerStore((s) => s.likedTracks);
  const playlists = usePlayerStore((s) => s.playlists);
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const addTrackToPlaylist = usePlayerStore((s) => s.addTrackToPlaylist);
  const accentKey = usePlayerStore((s) => s.accentKey);
  const accent = ACCENT_PRESETS[accentKey];

  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [newPlName, setNewPlName] = useState('');

  if (!actionTrack) return null;

  const isLiked = likedTracks.some((t) => t.id === actionTrack.id);

  const handleClose = () => {
    setShowPlaylistPicker(false);
    setNewPlName('');
    closeTrackActions();
  };

  const handleShare = async () => {
    Haptics.selectionAsync().catch(() => {});
    const shareUrl = actionTrack.youtubeId
      ? `https://neotunes.vercel.app/track/${actionTrack.id}`
      : 'https://neotunes.vercel.app';
    try {
      await Share.share({
        message: `Listening to "${actionTrack.title}" by ${actionTrack.artist} on NeoTunes — ${shareUrl}`,
        title: actionTrack.title,
      });
    } catch {
      // Cancelled or unsupported
    }
    handleClose();
  };

  const handleCreateAndAdd = () => {
    if (!newPlName.trim()) return;
    const pl = createPlaylist(newPlName.trim());
    addTrackToPlaylist(pl.id, actionTrack);
    setNewPlName('');
    handleClose();
  };

  return (
    <Modal
      transparent
      visible={!!actionTrack}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <TouchableWithoutFeedback onPress={handleClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.handle} />

              {/* Track Identity Header */}
              <View style={styles.trackHeader}>
                <View style={styles.thumbWrap}>
                  {actionTrack.coverUrl ? (
                    <Image
                      source={{ uri: actionTrack.coverUrl }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons name="musical-notes" size={20} color={accent.primary} />
                  )}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.title} numberOfLines={1}>
                    {actionTrack.title}
                  </Text>
                  <Text style={styles.artist} numberOfLines={1}>
                    {actionTrack.artist}
                    {actionTrack.album && actionTrack.album !== 'Single'
                      ? ` • ${actionTrack.album}`
                      : ''}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
                  <Ionicons name="close" size={18} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>

              {!showPlaylistPicker ? (
                <View style={styles.actionsList}>
                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      playTrack(actionTrack);
                      handleClose();
                    }}
                  >
                    <Ionicons name="play-circle-outline" size={22} color={accent.primary} />
                    <Text style={styles.actionText}>Play Now</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      playNext(actionTrack);
                      handleClose();
                    }}
                  >
                    <Ionicons name="return-up-forward-outline" size={22} color={COLORS.textPrimary} />
                    <Text style={styles.actionText}>Play Next</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      addToQueue(actionTrack);
                      handleClose();
                    }}
                  >
                    <Ionicons name="list-outline" size={22} color={COLORS.textPrimary} />
                    <Text style={styles.actionText}>Add to Queue</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      toggleLike(actionTrack);
                      handleClose();
                    }}
                  >
                    <Ionicons
                      name={isLiked ? 'heart' : 'heart-outline'}
                      size={22}
                      color={isLiked ? accent.primary : COLORS.textPrimary}
                    />
                    <Text style={styles.actionText}>
                      {isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      startTrackRadio(actionTrack);
                      handleClose();
                    }}
                  >
                    <Ionicons name="radio-outline" size={22} color={accent.primary} />
                    <Text style={styles.actionText}>Start Track Radio</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      const primaryArtist = actionTrack.artist.split(/,|&|\bfeat\.?/i)[0]?.trim() || actionTrack.artist;
                      handleClose();
                      pushArtistScreen(router, primaryArtist, primaryArtist);
                    }}
                  >
                    <Ionicons name="person-outline" size={22} color={COLORS.textPrimary} />
                    <Text style={styles.actionText}>View Artist</Text>
                  </TouchableOpacity>

                  {!!actionTrack.album && actionTrack.album !== 'Single' && (
                    <TouchableOpacity
                      style={styles.actionRow}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        const albTitle = actionTrack.album;
                        const albArt = actionTrack.artist.split(/,|&|\bfeat\.?/i)[0]?.trim() || actionTrack.artist;
                        handleClose();
                        pushAlbumScreen(router, albTitle, albTitle, albArt);
                      }}
                    >
                      <Ionicons name="disc-outline" size={22} color={COLORS.textPrimary} />
                      <Text style={styles.actionText}>View Album</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.actionRow}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setShowPlaylistPicker(true);
                    }}
                  >
                    <Ionicons name="folder-open-outline" size={22} color={COLORS.textPrimary} />
                    <Text style={styles.actionText}>Add to Playlist</Text>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={COLORS.textMuted}
                      style={{ marginLeft: 'auto' }}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.actionRow} onPress={handleShare}>
                    <Ionicons name="share-social-outline" size={22} color={COLORS.textPrimary} />
                    <Text style={styles.actionText}>Share Track</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.pickerWrap}>
                  <View style={styles.pickerHeader}>
                    <TouchableOpacity
                      onPress={() => setShowPlaylistPicker(false)}
                      style={styles.backPill}
                    >
                      <Ionicons name="chevron-back" size={16} color={COLORS.textPrimary} />
                      <Text style={styles.backText}>Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.pickerTitle}>Choose Playlist</Text>
                    <View style={{ width: 52 }} />
                  </View>

                  <View style={styles.inlineCreate}>
                    <TextInput
                      style={styles.input}
                      placeholder="New playlist name..."
                      placeholderTextColor={COLORS.textMuted}
                      value={newPlName}
                      onChangeText={setNewPlName}
                      returnKeyType="done"
                      onSubmitEditing={handleCreateAndAdd}
                    />
                    <TouchableOpacity
                      onPress={handleCreateAndAdd}
                      style={[styles.createBtn, { backgroundColor: accent.primary }]}
                    >
                      <Ionicons name="add" size={18} color={accent.onPrimary} />
                    </TouchableOpacity>
                  </View>

                  <ScrollView style={styles.plList} showsVerticalScrollIndicator={false}>
                    {playlists.length === 0 ? (
                      <Text style={styles.emptyPl}>
                        No playlists yet — type a name above to create one and add this track.
                      </Text>
                    ) : (
                      playlists.map((pl) => {
                        const already = pl.tracks.some((t) => t.id === actionTrack.id);
                        return (
                          <TouchableOpacity
                            key={pl.id}
                            onPress={() => {
                              Haptics.selectionAsync().catch(() => {});
                              addTrackToPlaylist(pl.id, actionTrack);
                              handleClose();
                            }}
                            style={styles.plRow}
                          >
                            <View style={[styles.plIcon, { backgroundColor: accent.soft }]}>
                              <Ionicons name="musical-notes" size={16} color={accent.primary} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.plName} numberOfLines={1}>
                                {pl.name}
                              </Text>
                              <Text style={styles.plCount}>{pl.tracks.length} tracks</Text>
                            </View>
                            {already && (
                              <Ionicons name="checkmark-circle" size={18} color={accent.primary} />
                            )}
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </ScrollView>
                </View>
              )}
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#12151E',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 18,
    paddingBottom: 30,
    paddingTop: 10,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  trackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  thumbWrap: {
    width: 48,
    height: 48,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 15.5,
    fontWeight: '800',
  },
  artist: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.glassLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsList: {
    paddingTop: 8,
    gap: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  actionText: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  pickerWrap: {
    paddingTop: 12,
    gap: 12,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  backText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  pickerTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  inlineCreate: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    color: COLORS.textPrimary,
    fontSize: 13.5,
  },
  createBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plList: {
    maxHeight: 240,
  },
  emptyPl: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
  plRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  plIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  plCount: {
    color: COLORS.textMuted,
    fontSize: 11.5,
  },
});
