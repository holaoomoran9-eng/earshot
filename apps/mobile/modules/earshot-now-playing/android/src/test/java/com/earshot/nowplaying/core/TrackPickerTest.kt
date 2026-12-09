package com.earshot.nowplaying.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class TrackPickerTest {
  private val spotify = "com.spotify.music"
  private val deezer = "deezer.android.app"
  private val chrome = "com.android.chrome"
  private val allowed = setOf(spotify, deezer)

  private fun snap(
    pkg: String,
    title: String? = "Song",
    playing: Boolean = true,
    since: Long = 1,
    artist: String? = "Band",
    albumArtist: String? = null,
  ) = PlayerSnapshot(pkg, title, artist, albumArtist, "Album", 200_000, 1_000, playing, since, false)

  @Test fun ignoresPlayersNotOnTheAllowlist() {
    assertNull(TrackPicker.pick(listOf(snap(chrome)), allowed))
    assertEquals(spotify, TrackPicker.pick(listOf(snap(chrome, since = 9), snap(spotify)), allowed)?.source)
  }

  @Test fun picksThePlayerThatStartedMostRecently() {
    val r = TrackPicker.pick(
      listOf(snap(spotify, "Old", since = 10), snap(deezer, "New", since = 20)),
      allowed,
    )
    assertEquals("New", r?.title)
  }

  @Test fun prefersAPlayingPlayerOverAMoreRecentPausedOne() {
    val r = TrackPicker.pick(
      listOf(snap(spotify, "Playing", since = 10), snap(deezer, "Paused", playing = false, since = 20)),
      allowed,
    )
    assertEquals("Playing", r?.title)
  }

  @Test fun reportsTheLastPlayerAsPausedWhenNothingPlays() {
    val r = TrackPicker.pick(listOf(snap(spotify, playing = false, since = 5)), allowed)
    assertEquals("Song", r?.title)
    assertFalse(r!!.isPlaying)
    assertNull(TrackPicker.pick(listOf(snap(spotify, playing = false, since = 0)), allowed))
  }

  @Test fun trimsTextAndFallsBackToAlbumArtist() {
    val r = TrackPicker.read(snap(spotify, title = "  Song \n", artist = "  ", albumArtist = " Band "))
    assertEquals("Song", r.title)
    assertEquals("Band", r.artist)
  }

  @Test fun unknownDurationBecomesNull() {
    val r = TrackPicker.read(snap(spotify).copy(durationMs = -1))
    assertNull(r.durationMs)
    assertNull(TrackPicker.read(snap(spotify).copy(durationMs = 0)).durationMs)
  }

  @Test fun extrapolatesThePositionWhilePlaying() {
    assertEquals(15_000, TrackPicker.positionNow(10_000, 1_000, 6_000, 1f, true))
    assertEquals(10_000, TrackPicker.positionNow(10_000, 1_000, 6_000, 1f, false))
    assertEquals(-1, TrackPicker.positionNow(-1, 1_000, 6_000, 1f, true))
  }

  @Test fun mapKeysMatchTheTypeScriptReading() {
    assertEquals(
      setOf("title", "artist", "album", "durationMs", "positionMs", "isPlaying", "isAdvertisement", "source"),
      TrackPicker.read(snap(spotify)).toMap().keys,
    )
  }
}
