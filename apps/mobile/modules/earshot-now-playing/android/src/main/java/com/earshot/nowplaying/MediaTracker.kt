package com.earshot.nowplaying

import android.content.ComponentName
import android.content.Context
import android.app.NotificationManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.earshot.nowplaying.core.PlayerSnapshot
import com.earshot.nowplaying.core.Reading
import com.earshot.nowplaying.core.TrackPicker

/**
 * Follows the active media sessions of allowlisted players (SPEC §6). Callbacks are registered
 * only for packages the user left enabled; other players' metadata is never read.
 * All state is touched on the main thread.
 */
class MediaTracker private constructor(private val context: Context) {
  companion object {
    private const val PREFS = "earshot.nowplaying"
    private const val KEY_ALLOWED = "allowed"
    private const val KEY_ASKED = "asked"
    private const val AD_KEY = "android.media.metadata.ADVERTISEMENT"

    @Volatile private var instance: MediaTracker? = null

    fun get(context: Context): MediaTracker =
      instance ?: synchronized(this) {
        instance ?: MediaTracker(context.applicationContext).also { instance = it }
      }
  }

  private val main = Handler(Looper.getMainLooper())
  private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private val manager = context.getSystemService(MediaSessionManager::class.java)
  private val component = ComponentName(context, EarshotNotificationListener::class.java)
  private val controllers = mutableMapOf<String, Pair<MediaController, MediaController.Callback>>()
  /** Package → monotonic time it last entered PLAYING. */
  private val playingSince = mutableMapOf<String, Long>()
  /** Packages whose last known state is PLAYING. */
  private val playingNow = mutableSetOf<String>()
  private var sessionsListener: MediaSessionManager.OnActiveSessionsChangedListener? = null

  /** Called when the track or playback state changes. */
  var onChange: (() -> Unit)? = null

  private val notifications = context.getSystemService(NotificationManager::class.java)

  fun hasAccess(): Boolean = notifications.isNotificationListenerAccessGranted(component)

  fun access(): String = when {
    hasAccess() -> "granted"
    prefs.getBoolean(KEY_ASKED, false) -> "denied"
    else -> "undetermined"
  }

  fun markAsked() = prefs.edit().putBoolean(KEY_ASKED, true).apply()

  /** Delete my data: forget the allowlist and the access-asked flag. */
  fun wipe() {
    prefs.edit().clear().apply()
    main.post { refresh() }
  }

  fun allowed(): Set<String> = prefs.getStringSet(KEY_ALLOWED, emptySet())!!.toSet()

  fun setAllowed(packages: List<String>) {
    prefs.edit().putStringSet(KEY_ALLOWED, packages.toSet()).apply()
    main.post { refresh() }
  }

  /** (Re)registers the session listener and the per-player callbacks. Main thread. */
  fun refresh() {
    if (Looper.myLooper() != Looper.getMainLooper()) {
      main.post { refresh() }
      return
    }
    if (!hasAccess()) {
      clear()
      return
    }
    try {
      if (sessionsListener == null) {
        val l = MediaSessionManager.OnActiveSessionsChangedListener { list -> track(list ?: emptyList()) }
        manager.addOnActiveSessionsChangedListener(l, component, main)
        sessionsListener = l
      }
      track(manager.getActiveSessions(component))
    } catch (e: SecurityException) {
      // Access was revoked between the check and the call.
      clear()
    }
  }

  private fun clear() {
    sessionsListener?.let { runCatching { manager.removeOnActiveSessionsChangedListener(it) } }
    sessionsListener = null
    controllers.values.forEach { (c, cb) -> c.unregisterCallback(cb) }
    controllers.clear()
  }

  private fun track(sessions: List<MediaController>) {
    val allowed = allowed()
    val wanted = sessions.filter { it.packageName in allowed }.associateBy { it.packageName }
    // Drop players that left or were switched off.
    controllers.keys.filter { it !in wanted }.forEach { pkg ->
      controllers.remove(pkg)?.let { (c, cb) -> c.unregisterCallback(cb) }
    }
    for ((pkg, controller) in wanted) {
      val existing = controllers[pkg]
      if (existing != null && existing.first.sessionToken == controller.sessionToken) continue
      existing?.let { (c, cb) -> c.unregisterCallback(cb) }
      val cb = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) {
          notePlaying(pkg, state)
          onChange?.invoke()
        }

        override fun onMetadataChanged(metadata: MediaMetadata?) {
          onChange?.invoke()
        }

        override fun onSessionDestroyed() {
          controllers.remove(pkg)
          playingNow.remove(pkg)
          onChange?.invoke()
        }
      }
      controller.registerCallback(cb, main)
      controllers[pkg] = controller to cb
      notePlaying(pkg, controller.playbackState)
    }
    onChange?.invoke()
  }

  /** Records the moment a player enters PLAYING, so the most recent one wins. */
  private fun notePlaying(pkg: String, state: PlaybackState?) {
    if (state?.state == PlaybackState.STATE_PLAYING) {
      if (playingNow.add(pkg)) playingSince[pkg] = SystemClock.elapsedRealtime()
    } else {
      playingNow.remove(pkg)
    }
  }

  /** The current track among allowlisted players. Main thread. */
  fun current(): Reading? {
    if (!hasAccess()) return null
    if (controllers.isEmpty()) refresh()
    val now = SystemClock.elapsedRealtime()
    val snaps = controllers.map { (pkg, pair) -> snapshot(pkg, pair.first, now) }
    return TrackPicker.pick(snaps, allowed())
  }

  private fun snapshot(pkg: String, c: MediaController, now: Long): PlayerSnapshot {
    val m = c.metadata
    val s = c.playbackState
    val playing = s?.state == PlaybackState.STATE_PLAYING
    notePlaying(pkg, s)
    return PlayerSnapshot(
      packageName = pkg,
      title = m?.getString(MediaMetadata.METADATA_KEY_TITLE),
      artist = m?.getString(MediaMetadata.METADATA_KEY_ARTIST),
      albumArtist = m?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST),
      album = m?.getString(MediaMetadata.METADATA_KEY_ALBUM),
      durationMs = m?.getLong(MediaMetadata.METADATA_KEY_DURATION),
      positionMs = s?.let {
        TrackPicker.positionNow(it.position, it.lastPositionUpdateTime, now, it.playbackSpeed, playing)
      },
      isPlaying = playing,
      playingSince = playingSince[pkg] ?: 0,
      isAdvertisement = (m?.getLong(AD_KEY) ?: 0L) == 1L,
    )
  }
}
