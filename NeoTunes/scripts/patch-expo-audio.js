/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

// Idempotently upgrades expo-audio's Android Media3 lock-screen & notification controls
// to render flagship MediaStyle controls:
//   [Previous |◁]  [Animated Squiggly Seekbar]  [Next ▷|]  [Favorite ♡/♥]  [Shuffle ⇄]
// plus a crisp NeoTunes monochrome 'N' small icon and live two-way JS sync.

const root = path.join(__dirname, '..');
const androidJava = path.join(
  root,
  'node_modules',
  'expo-audio',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'audio'
);
const androidResDrawable = path.join(
  root,
  'node_modules',
  'expo-audio',
  'android',
  'src',
  'main',
  'res',
  'drawable'
);

if (!fs.existsSync(androidJava)) {
  console.log('[patch-expo-audio] expo-audio Android source not found; skipping.');
  process.exit(0);
}

const MARKER = '// NEOTUNES_MEDIA3_CONTROLS_V1';

// 0. Disable precompiled AAR publication so Expo Autolinking compiles expo-audio from patched source
const moduleConfigPath = path.join(root, 'node_modules', 'expo-audio', 'expo-module.config.json');
if (fs.existsSync(moduleConfigPath)) {
  const moduleCfg = JSON.parse(fs.readFileSync(moduleConfigPath, 'utf8'));
  if (moduleCfg.android && moduleCfg.android.publication) {
    delete moduleCfg.android.publication;
    fs.writeFileSync(moduleConfigPath, JSON.stringify(moduleCfg, null, 2) + '\n', 'utf8');
    console.log('[patch-expo-audio] Disabled precompiled publication in expo-module.config.json');
  }
}

// 1. Add crisp monochrome NeoTunes 'N' vector drawable for notification small icon
fs.mkdirSync(androidResDrawable, { recursive: true });
const iconXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M5,3.5h3.6l6.8,10.8V3.5H19v17h-3.4L8.6,9.4v11.1H5V3.5z" />
</vector>
`;
fs.writeFileSync(path.join(androidResDrawable, 'ic_stat_neotunes.xml'), iconXml, 'utf8');

// 2. Patch AudioRecords.kt (add durationMs to Metadata + NeoTunes lock-screen flags)
const recordsPath = path.join(androidJava, 'AudioRecords.kt');
let records = fs.readFileSync(recordsPath, 'utf8');
if (!records.includes(MARKER)) {
  const nextRecords = records
    .replace(
      /@OptimizedRecord\s*class Metadata\([\s\S]*?\)\s*:\s*Record/,
      `${MARKER}
@OptimizedRecord
class Metadata(
  @Field val title: String?,
  @Field val artist: String?,
  @Field val albumTitle: String?,
  @Field val artworkUrl: URL?,
  @Field val durationMs: Double? = null
) : Record`
    )
    .replace(
      /@OptimizedRecord\s*class AudioLockScreenOptions\([\s\S]*?\)\s*:\s*Record/,
      `@OptimizedRecord
class AudioLockScreenOptions(
  @Field val showSeekForward: Boolean = false,
  @Field val showSeekBackward: Boolean = false,
  @Field val isLiveStream: Boolean? = null,
  @Field val showNextPrevious: Boolean? = true,
  @Field val showFavorite: Boolean? = true,
  @Field val showShuffle: Boolean? = true,
  @Field val isFavorite: Boolean? = false,
  @Field val isShuffled: Boolean? = false
) : Record`
    );

  if (nextRecords === records) {
    throw new Error('[patch-expo-audio] Failed to patch AudioRecords.kt');
  }
  fs.writeFileSync(recordsPath, nextRecords, 'utf8');
  console.log('[patch-expo-audio] Patched AudioRecords.kt');
}

// 3. Patch AudioPlayer.kt (emit lockScreenAction + update control states without recreating MediaSession)
const playerPath = path.join(androidJava, 'AudioPlayer.kt');
let playerKt = fs.readFileSync(playerPath, 'utf8');
if (!playerKt.includes(MARKER)) {
  const target = `  fun clearLockScreenControls() {
    if (isActiveForLockScreen) {
      serviceConnection.playbackServiceBinder?.service?.unregisterPlayer()
    }
  }`;
  const replacement = `  ${MARKER}
  internal fun sendLockScreenAction(action: String) {
    emit("lockScreenAction", mapOf("action" to action))
  }

  fun updateLockScreenControlsState(isFavorite: Boolean, isShuffled: Boolean) {
    val existing = lockScreenOptions ?: AudioLockScreenOptions()
    val updated = AudioLockScreenOptions(
      showSeekForward = existing.showSeekForward,
      showSeekBackward = existing.showSeekBackward,
      isLiveStream = existing.isLiveStream,
      showNextPrevious = existing.showNextPrevious,
      showFavorite = existing.showFavorite,
      showShuffle = existing.showShuffle,
      isFavorite = isFavorite,
      isShuffled = isShuffled
    )
    this.lockScreenOptions = updated

    if (isActiveForLockScreen) {
      serviceConnection.playbackServiceBinder?.service?.setPlayerControlStates(this, isFavorite, isShuffled)
    }
  }

  fun clearLockScreenControls() {
    if (isActiveForLockScreen) {
      serviceConnection.playbackServiceBinder?.service?.unregisterPlayer()
    }
  }`;

  if (!playerKt.includes(target)) {
    throw new Error('[patch-expo-audio] Failed to locate clearLockScreenControls in AudioPlayer.kt');
  }
  playerKt = playerKt.replace(target, replacement);
  fs.writeFileSync(playerPath, playerKt, 'utf8');
  console.log('[patch-expo-audio] Patched AudioPlayer.kt');
}

// 4. Patch AudioModule.kt (expose updateLockScreenControlsState on AudioPlayer)
const modulePath = path.join(androidJava, 'AudioModule.kt');
let moduleKt = fs.readFileSync(modulePath, 'utf8');
if (!moduleKt.includes(MARKER)) {
  const target = `      Function("updateLockScreenMetadata") { ref: AudioPlayer, metadata: Metadata ->
        runOnMain {
          ref.updateLockScreenMetadata(metadata)
        }
      }`;
  const replacement = `      Function("updateLockScreenMetadata") { ref: AudioPlayer, metadata: Metadata ->
        runOnMain {
          ref.updateLockScreenMetadata(metadata)
        }
      }

      ${MARKER}
      Function("updateLockScreenControlsState") { ref: AudioPlayer, isFavorite: Boolean, isShuffled: Boolean ->
        runOnMain {
          ref.updateLockScreenControlsState(isFavorite, isShuffled)
        }
      }`;

  if (!moduleKt.includes(target)) {
    throw new Error('[patch-expo-audio] Failed to locate updateLockScreenMetadata in AudioModule.kt');
  }
  moduleKt = moduleKt.replace(target, replacement);
  fs.writeFileSync(modulePath, moduleKt, 'utf8');
  console.log('[patch-expo-audio] Patched AudioModule.kt');
}

// 5. Rewrite MetadataInjectingPlayer.kt to expose Next/Previous commands, fallback duration for seekbar, and live metadata updates
const metadataPlayerPath = path.join(androidJava, 'service', 'MetadataInjectingPlayer.kt');
const newMetadataPlayerKt = `package expo.modules.audio.service

${MARKER}
import android.os.Handler
import android.os.Looper
import androidx.core.net.toUri
import androidx.media3.common.C
import androidx.media3.common.FlagSet
import androidx.media3.common.ForwardingPlayer
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import expo.modules.audio.Metadata
import java.util.IdentityHashMap

@UnstableApi
internal class MetadataInjectingPlayer(
  player: Player,
  private val isLiveOverride: Boolean = false,
  private val showNextPrevious: Boolean = true,
  private val onLockScreenAction: ((String) -> Unit)? = null
) : ForwardingPlayer(player) {
  private val handler = Handler(applicationLooper)
  private val listeners = IdentityHashMap<Player.Listener, Player.Listener>()
  private var injectedMetadata: Metadata? = null

  override fun addListener(listener: Player.Listener) {
    val forwardingListener = synchronized(listeners) {
      listeners.getOrPut(listener) { MetadataForwardingListener(listener) }
    }
    super.addListener(forwardingListener)
  }

  override fun removeListener(listener: Player.Listener) {
    val forwardingListener = synchronized(listeners) {
      listeners.remove(listener)
    }
    super.removeListener(forwardingListener ?: listener)
  }

  private fun fallbackDurationMs(): Long {
    val ms = injectedMetadata?.durationMs?.toLong() ?: 0L
    return if (ms > 0L) ms else C.TIME_UNSET
  }

  override fun getDuration(): Long {
    val actual = super.getDuration()
    if (actual != C.TIME_UNSET && actual > 0L) {
      return actual
    }
    return fallbackDurationMs()
  }

  override fun isCurrentMediaItemLive(): Boolean {
    return isLiveOverride
  }

  override fun isCurrentMediaItemDynamic(): Boolean {
    return isLiveOverride
  }

  override fun isCurrentMediaItemSeekable(): Boolean {
    if (isLiveOverride) return false
    return super.isCurrentMediaItemSeekable() || duration > 0L
  }

  override fun hasNextMediaItem(): Boolean = showNextPrevious

  override fun hasPreviousMediaItem(): Boolean = showNextPrevious

  override fun getAvailableCommands(): Player.Commands {
    val builder = super.getAvailableCommands().buildUpon()
    if (isLiveOverride) {
      builder.remove(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
    } else {
      builder.add(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
    }
    if (showNextPrevious) {
      builder
        .add(Player.COMMAND_SEEK_TO_NEXT)
        .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
        .add(Player.COMMAND_SEEK_TO_PREVIOUS)
        .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
    }
    return builder.build()
  }

  override fun seekToNext() {
    if (showNextPrevious) {
      onLockScreenAction?.invoke("next")
    } else {
      super.seekToNext()
    }
  }

  override fun seekToNextMediaItem() {
    if (showNextPrevious) {
      onLockScreenAction?.invoke("next")
    } else {
      super.seekToNextMediaItem()
    }
  }

  override fun seekToPrevious() {
    if (showNextPrevious) {
      onLockScreenAction?.invoke("previous")
    } else {
      super.seekToPrevious()
    }
  }

  override fun seekToPreviousMediaItem() {
    if (showNextPrevious) {
      onLockScreenAction?.invoke("previous")
    } else {
      super.seekToPreviousMediaItem()
    }
  }

  override fun getMediaMetadata(): MediaMetadata {
    val metadata = injectedMetadata
    val builder = super.getMediaMetadata()
      .buildUpon()
      .setTitle(metadata?.title)
      .setArtist(metadata?.artist)
      .setAlbumTitle(metadata?.albumTitle)
      .setArtworkUri(metadata?.artworkUrl?.toString()?.toUri())
      .setArtworkData(null, null)

    val dur = duration
    if (dur != C.TIME_UNSET && dur > 0L) {
      builder.setDurationMs(dur)
    }
    return builder.build()
  }

  fun notifyDurationAndCommandsChanged() {
    if (Looper.myLooper() != applicationLooper) {
      handler.post { notifyDurationAndCommandsChanged() }
      return
    }
    val currentListeners = synchronized(listeners) { listeners.keys.toList() }
    val newMetadata = mediaMetadata
    val commands = availableCommands
    val events = Player.Events(
      FlagSet.Builder()
        .add(Player.EVENT_MEDIA_METADATA_CHANGED)
        .add(Player.EVENT_AVAILABLE_COMMANDS_CHANGED)
        .add(Player.EVENT_TIMELINE_CHANGED)
        .build()
    )
    currentListeners.forEach { it.onMediaMetadataChanged(newMetadata) }
    currentListeners.forEach { it.onAvailableCommandsChanged(commands) }
    currentListeners.forEach { it.onEvents(this, events) }
  }

  fun updateMetadata(metadata: Metadata?) {
    if (Looper.myLooper() != applicationLooper) {
      handler.post { updateMetadata(metadata) }
      return
    }

    injectedMetadata = metadata
    notifyDurationAndCommandsChanged()
  }

  private inner class MetadataForwardingListener(
    private val listener: Player.Listener
  ) : Player.Listener by listener {
    override fun onMediaMetadataChanged(mediaMetadata: MediaMetadata) {
      listener.onMediaMetadataChanged(this@MetadataInjectingPlayer.mediaMetadata)
    }

    override fun onAvailableCommandsChanged(availableCommands: Player.Commands) {
      listener.onAvailableCommandsChanged(this@MetadataInjectingPlayer.availableCommands)
    }

    override fun onEvents(player: Player, events: Player.Events) {
      listener.onEvents(this@MetadataInjectingPlayer, events)
    }
  }
}
`;
fs.writeFileSync(metadataPlayerPath, newMetadataPlayerKt, 'utf8');
console.log('[patch-expo-audio] Patched MetadataInjectingPlayer.kt');

// 6. Rewrite AudioMediaSessionCallback.kt to allow Next/Previous + Favorite + Shuffle + Seek
const callbackPath = path.join(androidJava, 'service', 'AudioMediaSessionCallback.kt');
const newCallbackKt = `package expo.modules.audio.service

${MARKER}
import android.os.Bundle
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaSession
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

@OptIn(UnstableApi::class)
class AudioMediaSessionCallback(
  private val onCustomAction: ((String) -> Unit)? = null
) : MediaSession.Callback {
  override fun onConnect(
    session: MediaSession,
    controller: MediaSession.ControllerInfo
  ): MediaSession.ConnectionResult {
    try {
      return MediaSession.ConnectionResult.AcceptedResultBuilder(session)
        .setAvailablePlayerCommands(
          MediaSession.ConnectionResult.DEFAULT_PLAYER_COMMANDS.buildUpon()
            .add(Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM)
            .add(Player.COMMAND_SEEK_FORWARD)
            .add(Player.COMMAND_SEEK_BACK)
            .add(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
            .add(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
            .add(Player.COMMAND_SEEK_TO_PREVIOUS)
            .add(Player.COMMAND_SEEK_TO_NEXT)
            .build()
        )
        .setAvailableSessionCommands(
          MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
            .add(SessionCommand(AudioControlsService.ACTION_SEEK_BACKWARD, Bundle.EMPTY))
            .add(SessionCommand(AudioControlsService.ACTION_SEEK_FORWARD, Bundle.EMPTY))
            .add(SessionCommand(AudioControlsService.ACTION_PREVIOUS, Bundle.EMPTY))
            .add(SessionCommand(AudioControlsService.ACTION_NEXT, Bundle.EMPTY))
            .add(SessionCommand(AudioControlsService.ACTION_TOGGLE_FAVORITE, Bundle.EMPTY))
            .add(SessionCommand(AudioControlsService.ACTION_TOGGLE_SHUFFLE, Bundle.EMPTY))
            .build()
        )
        .build()
    } catch (e: Exception) {
      return MediaSession.ConnectionResult.reject()
    }
  }

  override fun onCustomCommand(
    session: MediaSession,
    controller: MediaSession.ControllerInfo,
    command: SessionCommand,
    args: Bundle
  ): ListenableFuture<SessionResult> {
    when (command.customAction) {
      AudioControlsService.ACTION_SEEK_FORWARD -> {
        session.player.seekTo(session.player.currentPosition + AudioControlsService.SEEK_INTERVAL_MS)
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_SEEK_BACKWARD -> {
        session.player.seekTo(session.player.currentPosition - AudioControlsService.SEEK_INTERVAL_MS)
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_PREVIOUS -> {
        onCustomAction?.invoke("previous")
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_NEXT -> {
        onCustomAction?.invoke("next")
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_TOGGLE_FAVORITE -> {
        onCustomAction?.invoke("favorite")
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
      AudioControlsService.ACTION_TOGGLE_SHUFFLE -> {
        onCustomAction?.invoke("shuffle")
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
      }
    }
    return super.onCustomCommand(session, controller, command, args)
  }
}
`;
fs.writeFileSync(callbackPath, newCallbackKt, 'utf8');
console.log('[patch-expo-audio] Patched AudioMediaSessionCallback.kt');

// 7. Rewrite AudioControlsService.kt with NeoTunes icon, Next/Prev, Favorite, Shuffle, and live state updates
const servicePath = path.join(androidJava, 'service', 'AudioControlsService.kt');
const newServiceKt = `package expo.modules.audio.service

${MARKER}
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import androidx.annotation.OptIn
import androidx.core.app.NotificationCompat
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.CommandButton
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.MediaStyleNotificationHelper
import androidx.media3.session.SessionCommand
import expo.modules.audio.AudioLockScreenOptions
import expo.modules.audio.AudioPlayer
import expo.modules.audio.Metadata
import expo.modules.audio.getPlaybackServiceErrorMessage
import expo.modules.kotlin.AppContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.lang.ref.WeakReference
import java.net.URL

@OptIn(UnstableApi::class)
class AudioControlsService : MediaSessionService() {
  private lateinit var audioManager: AudioManager
  private val binder = AudioPlaybackServiceBinder(this)
  private var mediaSession: MediaSession? = null
  private var sessionMetadataPlayer: MetadataInjectingPlayer? = null
  private var currentMetadata: Metadata? = null
  private var currentPlayer: AudioPlayer? = null
  private var currentOptions: AudioLockScreenOptions? = null
  private var currentIsFavorite: Boolean = false
  private var currentIsShuffled: Boolean = false
  private val scope = CoroutineScope(Dispatchers.IO)
  private var currentArtworkUrl: URL? = null
  private var currentArtwork: Bitmap? = null
  private var artworkLoadJob: Job? = null
  private val notificationId: Int
    get() = currentPlayer?.hashCode() ?: CHANNEL_ID.hashCode()

  private var weakContext: WeakReference<AppContext>? = null
  var appContext: AppContext?
    get() = weakContext?.get()
    set(value) {
      weakContext = value?.let { WeakReference(it) }
    }

  var playsInSilentMode: Boolean = true
  var playbackListener: Player.Listener? = null

  private fun resolveSmallIcon(): Int {
    val id = resources.getIdentifier("ic_stat_neotunes", "drawable", packageName)
    return if (id != 0) id else androidx.media3.session.R.drawable.media3_icon_circular_play
  }

  private fun dispatchLockScreenAction(action: String) {
    currentPlayer?.sendLockScreenAction(action)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    ensureForegroundNotification()

    val currentPlayerRef = currentPlayer?.ref
    val context = appContext
    if (currentPlayerRef == null || context == null) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      return super.onStartCommand(intent, flags, startId)
    }

    context.mainQueue.launch {
      when (intent?.action) {
        ACTION_PLAY -> {
          if (shouldPlayInSilentMode()) {
            currentPlayerRef.play()
          }
        }
        ACTION_PAUSE -> currentPlayerRef.pause()
        ACTION_TOGGLE ->
          if (currentPlayerRef.isPlaying) {
            currentPlayerRef.pause()
          } else if (shouldPlayInSilentMode()) {
            currentPlayerRef.play()
          }
        ACTION_SEEK_FORWARD -> currentPlayerRef.seekTo(currentPlayerRef.currentPosition + SEEK_INTERVAL_MS)
        ACTION_SEEK_BACKWARD -> currentPlayerRef.seekTo(currentPlayerRef.currentPosition - SEEK_INTERVAL_MS)
        ACTION_PREVIOUS -> dispatchLockScreenAction("previous")
        ACTION_NEXT -> dispatchLockScreenAction("next")
        ACTION_TOGGLE_FAVORITE -> dispatchLockScreenAction("favorite")
        ACTION_TOGGLE_SHUFFLE -> dispatchLockScreenAction("shuffle")
      }
    }

    postOrStartForegroundNotification(startInForeground = false)
    return super.onStartCommand(intent, flags, startId)
  }

  private fun ensureForegroundNotification() {
    val notification = buildNotification() ?: buildPlaceholderNotification()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        startForeground(
          notificationId,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        )
      } else {
        startForeground(notificationId, notification)
      }
    } catch (e: Exception) {
      appContext?.jsLogger?.error(
        getPlaybackServiceErrorMessage("Failed to promote the expo-audio playback service to foreground"),
        e
      )
    }
  }

  private fun buildPlaceholderNotification(): Notification =
    NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(resolveSmallIcon())
      .setContentTitle("\u200E")
      .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
      .setSilent(true)
      .setShowWhen(false)
      .build()

  override fun onCreate() {
    super.onCreate()
    audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
    createNotificationChannelIfNeeded()
  }

  private fun shouldPlayInSilentMode(): Boolean {
    return playsInSilentMode || audioManager.ringerMode == AudioManager.RINGER_MODE_NORMAL
  }

  private fun createNotificationChannelIfNeeded() {
    val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      if (notificationManager.getNotificationChannel(CHANNEL_ID) == null) {
        notificationManager.createNotificationChannel(
          NotificationChannel(
            CHANNEL_ID,
            "NeoTunes Playback",
            NotificationManager.IMPORTANCE_LOW
          )
        )
      }
    }
  }

  private fun buildContentIntent(): PendingIntent? {
    val appIntent = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    return PendingIntent.getActivity(
      this,
      0,
      appIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun buildActionPendingIntent(action: String): PendingIntent {
    val intent = Intent(this, AudioControlsService::class.java).setAction(action)
    return PendingIntent.getService(
      this,
      action.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun buildNotification(): Notification? {
    val session = mediaSession ?: return null

    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(resolveSmallIcon())
      .setContentTitle(currentMetadata?.title ?: "\u200E")
      .setContentText(currentMetadata?.artist)
      .setSubText(currentMetadata?.albumTitle)
      .setLargeIcon(currentArtwork)
      .setContentIntent(buildContentIntent())
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      .setOngoing(session.player.isPlaying)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setCategory(NotificationCompat.CATEGORY_TRANSPORT)

    val style = MediaStyleNotificationHelper.MediaStyle(session)

    // Android 12 and below read explicit NotificationCompat.Action buttons.
    if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.S_V2) {
      val compactViewIndices = mutableListOf<Int>()
      var currentIndex = 0
      val showNextPrev = currentOptions?.showNextPrevious != false

      if (showNextPrev) {
        builder.addAction(
          NotificationCompat.Action(
            androidx.media3.session.R.drawable.media3_icon_previous,
            "Previous",
            buildActionPendingIntent(ACTION_PREVIOUS)
          )
        )
        compactViewIndices.add(currentIndex++)
      } else if (currentOptions?.showSeekBackward == true) {
        builder.addAction(
          NotificationCompat.Action(
            androidx.media3.session.R.drawable.media3_icon_skip_back,
            "Seek Backward",
            buildActionPendingIntent(ACTION_SEEK_BACKWARD)
          )
        )
        compactViewIndices.add(currentIndex++)
      }

      builder.addAction(
        NotificationCompat.Action(
          if (session.player.isPlaying) {
            androidx.media3.session.R.drawable.media3_icon_pause
          } else {
            androidx.media3.session.R.drawable.media3_icon_play
          },
          if (session.player.isPlaying) "Pause" else "Play",
          buildActionPendingIntent(if (session.player.isPlaying) ACTION_PAUSE else ACTION_PLAY)
        )
      )
      compactViewIndices.add(currentIndex++)

      if (showNextPrev) {
        builder.addAction(
          NotificationCompat.Action(
            androidx.media3.session.R.drawable.media3_icon_next,
            "Next",
            buildActionPendingIntent(ACTION_NEXT)
          )
        )
        compactViewIndices.add(currentIndex++)
      } else if (currentOptions?.showSeekForward == true) {
        builder.addAction(
          NotificationCompat.Action(
            androidx.media3.session.R.drawable.media3_icon_skip_forward,
            "Seek Forward",
            buildActionPendingIntent(ACTION_SEEK_FORWARD)
          )
        )
        compactViewIndices.add(currentIndex++)
      }

      if (currentOptions?.showFavorite != false) {
        builder.addAction(
          NotificationCompat.Action(
            if (currentIsFavorite) {
              androidx.media3.session.R.drawable.media3_icon_heart_filled
            } else {
              androidx.media3.session.R.drawable.media3_icon_heart_unfilled
            },
            if (currentIsFavorite) "Remove Favorite" else "Favorite",
            buildActionPendingIntent(ACTION_TOGGLE_FAVORITE)
          )
        )
      }

      if (currentOptions?.showShuffle != false) {
        builder.addAction(
          NotificationCompat.Action(
            if (currentIsShuffled) {
              androidx.media3.session.R.drawable.media3_icon_shuffle_on
            } else {
              androidx.media3.session.R.drawable.media3_icon_shuffle_off
            },
            if (currentIsShuffled) "Shuffle On" else "Shuffle Off",
            buildActionPendingIntent(ACTION_TOGGLE_SHUFFLE)
          )
        )
      }

      style.setShowActionsInCompactView(*compactViewIndices.toIntArray())
    }

    builder.setStyle(style)
    return builder.build()
  }

  private fun updateSessionCustomLayout(isPlaying: Boolean) {
    val session = mediaSession ?: return
    val mediaButtons = mutableListOf<CommandButton>()
    val showNextPrev = currentOptions?.showNextPrevious != false

    if (showNextPrev) {
      mediaButtons.add(
        CommandButton.Builder(CommandButton.ICON_PREVIOUS)
          .setDisplayName("Previous")
          .setEnabled(true)
          .setPlayerCommand(Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM)
          .setSlots(CommandButton.SLOT_BACK)
          .build()
      )
    } else if (currentOptions?.showSeekBackward == true) {
      mediaButtons.add(
        CommandButton.Builder(CommandButton.ICON_SKIP_BACK_10)
          .setDisplayName("Seek Backward")
          .setEnabled(true)
          .setSessionCommand(SessionCommand(ACTION_SEEK_BACKWARD, Bundle.EMPTY))
          .setSlots(CommandButton.SLOT_BACK)
          .build()
      )
    }

    mediaButtons.add(
      CommandButton.Builder(if (isPlaying) CommandButton.ICON_PAUSE else CommandButton.ICON_PLAY)
        .setDisplayName(if (isPlaying) "Pause" else "Play")
        .setEnabled(true)
        .setPlayerCommand(Player.COMMAND_PLAY_PAUSE)
        .setSlots(CommandButton.SLOT_CENTRAL)
        .build()
    )

    if (showNextPrev) {
      mediaButtons.add(
        CommandButton.Builder(CommandButton.ICON_NEXT)
          .setDisplayName("Next")
          .setEnabled(true)
          .setPlayerCommand(Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM)
          .setSlots(CommandButton.SLOT_FORWARD)
          .build()
      )
    } else if (currentOptions?.showSeekForward == true) {
      mediaButtons.add(
        CommandButton.Builder(CommandButton.ICON_SKIP_FORWARD_10)
          .setDisplayName("Seek Forward")
          .setEnabled(true)
          .setSessionCommand(SessionCommand(ACTION_SEEK_FORWARD, Bundle.EMPTY))
          .setSlots(CommandButton.SLOT_FORWARD)
          .build()
      )
    }

    if (currentOptions?.showFavorite != false) {
      mediaButtons.add(
        CommandButton.Builder(
          if (currentIsFavorite) CommandButton.ICON_HEART_FILLED else CommandButton.ICON_HEART_UNFILLED
        )
          .setDisplayName(if (currentIsFavorite) "Remove Favorite" else "Favorite")
          .setEnabled(true)
          .setSessionCommand(SessionCommand(ACTION_TOGGLE_FAVORITE, Bundle.EMPTY))
          .setSlots(CommandButton.SLOT_FORWARD_SECONDARY, CommandButton.SLOT_OVERFLOW)
          .build()
      )
    }

    if (currentOptions?.showShuffle != false) {
      mediaButtons.add(
        CommandButton.Builder(
          if (currentIsShuffled) CommandButton.ICON_SHUFFLE_ON else CommandButton.ICON_SHUFFLE_OFF
        )
          .setDisplayName(if (currentIsShuffled) "Shuffle On" else "Shuffle Off")
          .setEnabled(true)
          .setSessionCommand(SessionCommand(ACTION_TOGGLE_SHUFFLE, Bundle.EMPTY))
          .setSlots(CommandButton.SLOT_OVERFLOW)
          .build()
      )
    }

    session.setCustomLayout(mediaButtons)
    session.setMediaButtonPreferences(mediaButtons)
  }

  private fun postOrStartForegroundNotification(startInForeground: Boolean) {
    if (startInForeground) {
      postOrStartForegroundNotificationNow(startInForeground = true)
      return
    }
    appContext?.let {
      it.mainQueue.launch {
        postOrStartForegroundNotificationNow(startInForeground = false)
      }
    } ?: postOrStartForegroundNotificationNow(startInForeground = false)
  }

  private fun postOrStartForegroundNotificationNow(startInForeground: Boolean) {
    val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    val notification = buildNotification() ?: return

    if (startInForeground) {
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          startForeground(
            notificationId,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
          )
        } else {
          startForeground(notificationId, notification)
        }
      } catch (e: Exception) {
        appContext?.jsLogger?.error(
          getPlaybackServiceErrorMessage("Failed to start the expo-audio foreground service for lock screen controls"),
          e
        )
      }
    } else {
      notificationManager.notify(notificationId, notification)
    }
  }

  override fun onUpdateNotification(session: MediaSession, startInForegroundRequired: Boolean) {
    postOrStartForegroundNotification(startInForegroundRequired)
  }

  private fun buildSessionPlayer(player: AudioPlayer, options: AudioLockScreenOptions?): MetadataInjectingPlayer {
    val isLive = options?.isLiveStream ?: player.isLive
    val showNextPrev = options?.showNextPrevious != false
    return MetadataInjectingPlayer(
      player = player.ref,
      isLiveOverride = isLive,
      showNextPrevious = showNextPrev,
      onLockScreenAction = { action -> dispatchLockScreenAction(action) }
    )
  }

  private fun setActivePlayerInternal(
    player: AudioPlayer?,
    metadata: Metadata? = null,
    options: AudioLockScreenOptions? = null
  ) {
    appContext?.mainQueue?.launch {
      val existingListener = playbackListener ?: return@launch
      currentPlayer?.ref?.removeListener(existingListener)
    }

    playbackListener = null
    currentPlayer?.isActiveForLockScreen = false
    hideNotification()

    currentPlayer = player
    currentMetadata = metadata
    currentOptions = options
    currentIsFavorite = options?.isFavorite == true
    currentIsShuffled = options?.isShuffled == true

    metadata?.artworkUrl?.let {
      loadArtworkFromUrl(it) { bitmap ->
        currentArtwork = bitmap
        postOrStartForegroundNotification(startInForeground = false)
      }
    }
    player?.isActiveForLockScreen = true

    if (player != null) {
      mediaSession?.release()
      sessionMetadataPlayer = null

      appContext?.mainQueue?.launch {
        val context = appContext?.reactContext ?: return@launch
        val sessionPlayer = buildSessionPlayer(player, options).apply {
          updateMetadata(metadata)
        }
        val session = MediaSession.Builder(context, sessionPlayer)
          .setCallback(AudioMediaSessionCallback { action -> dispatchLockScreenAction(action) })
          .build()

        player.mediaSession.release()
        player.mediaSession = session

        addSession(session)
        mediaSession = session
        sessionMetadataPlayer = sessionPlayer

        updateSessionCustomLayout(player.ref.isPlaying)
        postOrStartForegroundNotification(startInForeground = true)
        addPlayerListener(player)
        postOrStartForegroundNotification(startInForeground = false)
      }
    } else {
      clearSessionInternal()
    }
  }

  private fun updateMetadataInternal(player: AudioPlayer, metadata: Metadata?) {
    if (player != currentPlayer) {
      return
    }
    currentMetadata = metadata
    sessionMetadataPlayer?.updateMetadata(metadata)
    currentMetadata?.artworkUrl?.let {
      loadArtworkFromUrl(it) { bitmap ->
        currentArtwork = bitmap
        postOrStartForegroundNotification(startInForeground = false)
      }
    } ?: postOrStartForegroundNotification(startInForeground = false)
  }

  fun setPlayerControlStates(player: AudioPlayer, isFavorite: Boolean, isShuffled: Boolean) {
    if (player != currentPlayer) return
    currentIsFavorite = isFavorite
    currentIsShuffled = isShuffled
    val existing = currentOptions ?: AudioLockScreenOptions()
    currentOptions = AudioLockScreenOptions(
      showSeekForward = existing.showSeekForward,
      showSeekBackward = existing.showSeekBackward,
      isLiveStream = existing.isLiveStream,
      showNextPrevious = existing.showNextPrevious,
      showFavorite = existing.showFavorite,
      showShuffle = existing.showShuffle,
      isFavorite = isFavorite,
      isShuffled = isShuffled
    )
    appContext?.mainQueue?.launch {
      updateSessionCustomLayout(player.ref.isPlaying)
      postOrStartForegroundNotification(startInForeground = false)
    }
  }

  private fun clearSessionInternal() {
    val previousPlayer = currentPlayer
    previousPlayer?.isActiveForLockScreen = false
    removePlayerListener()
    currentPlayer = null
    currentMetadata = null
    mediaSession?.release()
    mediaSession = null
    sessionMetadataPlayer = null
    previousPlayer?.assignBasicMediaSession()
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? {
    return mediaSession
  }

  override fun onBind(intent: Intent?): IBinder {
    super.onBind(intent)
    return binder
  }

  fun setPlayerMetadata(player: AudioPlayer, metadata: Metadata?) {
    updateMetadataInternal(player, metadata)
  }

  fun setPlayerOptions(
    player: AudioPlayer,
    metadata: Metadata?,
    options: AudioLockScreenOptions?
  ) {
    if (player == currentPlayer) {
      currentMetadata = metadata
      currentOptions = options
      currentIsFavorite = options?.isFavorite == true
      currentIsShuffled = options?.isShuffled == true

      mediaSession?.release()
      sessionMetadataPlayer = null
      appContext?.mainQueue?.launch {
        val context = appContext?.reactContext ?: return@launch
        val sessionPlayer = buildSessionPlayer(player, options).apply {
          updateMetadata(metadata)
        }
        val session = MediaSession.Builder(context, sessionPlayer)
          .setCallback(AudioMediaSessionCallback { action -> dispatchLockScreenAction(action) })
          .build()

        player.mediaSession.release()
        player.mediaSession = session

        addSession(session)
        mediaSession = session
        sessionMetadataPlayer = sessionPlayer

        updateSessionCustomLayout(player.ref.isPlaying)
        postOrStartForegroundNotification(startInForeground = false)
      }

      metadata?.artworkUrl?.let {
        loadArtworkFromUrl(it) { bitmap ->
          currentArtwork = bitmap
          postOrStartForegroundNotification(startInForeground = false)
        }
      }
    } else {
      setActivePlayerInternal(player, metadata, options)
    }
  }

  fun unregisterPlayer() {
    clearSessionInternal()
  }

  private fun loadArtworkFromUrl(url: URL, callback: (Bitmap?) -> Unit) {
    if (url != currentArtworkUrl) {
      currentArtworkUrl = url
      artworkLoadJob?.cancel()

      artworkLoadJob = scope.launch {
        try {
          val inputStream = url.openConnection().getInputStream()
          val bitmap = BitmapFactory.decodeStream(inputStream)

          if (isActive) {
            callback(bitmap)
          }
        } catch (e: Exception) {
          if (isActive) {
            callback(null)
          }
        }
      }
    }
  }

  private fun hideNotification() {
    val notificationManager: NotificationManager =
      getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    notificationManager.cancel(notificationId)
  }

  override fun onDestroy() {
    super.onDestroy()

    artworkLoadJob?.cancel()
    artworkLoadJob = null
    scope.cancel()
    mediaSession?.release()
    mediaSession = null
    sessionMetadataPlayer = null
    currentPlayer = null
    currentMetadata = null
    currentOptions = null
    currentArtwork = null
    currentArtworkUrl = null
    removePlayerListener()
  }

  private fun addPlayerListener(player: AudioPlayer) {
    val listener = object : Player.Listener {
      override fun onIsPlayingChanged(isPlaying: Boolean) {
        updateSessionCustomLayout(isPlaying)
        postOrStartForegroundNotification(startInForeground = false)
      }

      override fun onPlaybackStateChanged(playbackState: Int) {
        if (playbackState == Player.STATE_READY) {
          sessionMetadataPlayer?.notifyDurationAndCommandsChanged()
        }
        postOrStartForegroundNotification(startInForeground = false)
      }
    }
    playbackListener = listener
    player.ref.addListener(listener)
  }

  private fun removePlayerListener() {
    appContext?.mainQueue?.launch {
      val listener = playbackListener ?: return@launch
      currentPlayer?.ref?.removeListener(listener)
      playbackListener = null
    }
  }

  companion object {
    private const val CHANNEL_ID = "expo_audio_channel"
    private const val ACTION_PLAY = "expo.modules.audio.action.PLAY"
    private const val ACTION_PAUSE = "expo.modules.audio.action.PAUSE"
    private const val ACTION_TOGGLE = "expo.modules.audio.action.TOGGLE"

    const val ACTION_SEEK_FORWARD = "expo.modules.audio.action.SEEK_FORWARD"
    const val ACTION_SEEK_BACKWARD = "expo.modules.audio.action.SEEK_BACKWARD"
    const val ACTION_PREVIOUS = "expo.modules.audio.action.PREVIOUS"
    const val ACTION_NEXT = "expo.modules.audio.action.NEXT"
    const val ACTION_TOGGLE_FAVORITE = "expo.modules.audio.action.TOGGLE_FAVORITE"
    const val ACTION_TOGGLE_SHUFFLE = "expo.modules.audio.action.TOGGLE_SHUFFLE"

    const val SEEK_INTERVAL_MS = 10000L
  }
}
`;
fs.writeFileSync(servicePath, newServiceKt, 'utf8');
console.log('[patch-expo-audio] Patched AudioControlsService.kt');
