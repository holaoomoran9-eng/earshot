package com.earshot.nowplaying.core

/** What one media session reports, already read from the platform objects. Pure Kotlin. */
data class PlayerSnapshot(
  val packageName: String,
  val title: String?,
  val artist: String?,
  val albumArtist: String?,
  val album: String?,
  val durationMs: Long?,
  val positionMs: Long?,
  val isPlaying: Boolean,
  /** Monotonic time at which this player last entered PLAYING; 0 if never seen playing. */
  val playingSince: Long,
  val isAdvertisement: Boolean,
)

/** The reading handed to TypeScript. Filters (duration, ads, 10 s) are applied there. */
data class Reading(
  val title: String?,
  val artist: String?,
  val album: String?,
  val durationMs: Long?,
  val positionMs: Long?,
  val isPlaying: Boolean,
  val isAdvertisement: Boolean,
  val source: String,
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "title" to title,
    "artist" to artist,
    "album" to album,
    "durationMs" to durationMs?.toDouble(),
    "positionMs" to positionMs?.toDouble(),
    "isPlaying" to isPlaying,
    "isAdvertisement" to isAdvertisement,
    "source" to source,
  )
}

/** Chooses the current track among the media sessions (SPEC §6, Android mechanism). */
object TrackPicker {
  /**
   * Only allowlisted players count. The current track comes from the player in PLAYING; with
   * several playing, the one that started most recently. With none playing, the player that
   * played last is reported as paused, so the state machine sees a pause, not a stop.
   */
  fun pick(players: List<PlayerSnapshot>, allowed: Set<String>): Reading? {
    val candidates = players.filter { it.packageName in allowed }
    val chosen = candidates.filter { it.isPlaying }.maxByOrNull { it.playingSince }
      ?: candidates.filter { it.playingSince > 0 }.maxByOrNull { it.playingSince }
      ?: return null
    return read(chosen)
  }

  fun read(p: PlayerSnapshot): Reading {
    val artist = clean(p.artist) ?: clean(p.albumArtist)
    return Reading(
      title = clean(p.title),
      artist = artist,
      album = clean(p.album),
      durationMs = p.durationMs?.takeIf { it > 0 },
      positionMs = p.positionMs?.takeIf { it >= 0 },
      isPlaying = p.isPlaying,
      isAdvertisement = p.isAdvertisement,
      source = p.packageName,
    )
  }

  /** Trim whitespace; blank becomes null. */
  fun clean(s: String?): String? = s?.trim()?.takeIf { it.isNotEmpty() }

  /** Position now, extrapolated from the player's last report while it plays. */
  fun positionNow(
    reported: Long,
    reportedAt: Long,
    now: Long,
    speed: Float,
    playing: Boolean,
  ): Long {
    if (reported < 0) return -1
    if (!playing || reportedAt <= 0) return reported
    return reported + ((now - reportedAt) * speed).toLong().coerceAtLeast(0)
  }
}
