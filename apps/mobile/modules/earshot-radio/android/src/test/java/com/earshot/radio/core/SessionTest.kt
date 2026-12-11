package com.earshot.radio.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionTest {
  private val slot = 900_000L
  private val t0 = 1_796_817_600_000L // 2026-12-09T12:00:00Z, a slot boundary
  private val tokens = (0 until 4).map { i ->
    TokenEntry("%020x".format(i + 1), t0 + i * slot, t0 + (i + 1) * slot)
  }
  private val session = Session(active = true, sharingUntilMs = t0 + 3 * slot, tokens = tokens, advertising = true)

  @Test
  fun choosesTheTokenOfTheCurrentSlot() {
    assertEquals(tokens[0], session.currentToken(t0))
    assertEquals(tokens[0], session.currentToken(t0 + slot - 1))
    assertEquals(tokens[1], session.currentToken(t0 + slot))
    assertEquals(tokens[2], session.currentToken(t0 + 2 * slot + 5_000))
  }

  @Test
  fun usesServerTimeThroughTheOffset() {
    // The device clock runs 2 minutes behind the server.
    val s = session.copy(serverOffsetMs = 120_000)
    assertEquals(tokens[1], s.currentToken(t0 + slot - 60_000))
    assertEquals(t0 + slot - 120_000, s.nextBoundaryDeviceMs(t0))
  }

  @Test
  fun cutsOffAtSharingUntilEvenWithTokensLeft() {
    assertTrue(session.isSharing(t0 + 3 * slot - 1))
    assertFalse(session.isSharing(t0 + 3 * slot))
    assertNull(session.currentToken(t0 + 3 * slot))
  }

  @Test
  fun noLimitWhenSharingUntilIsNull() {
    val s = session.copy(sharingUntilMs = null)
    assertEquals(tokens[3], s.currentToken(t0 + 3 * slot))
  }

  @Test
  fun servesNothingWhenStoppedOrNotPublishedOrOutOfTokens() {
    assertNull(session.copy(active = false).currentToken(t0))
    assertNull(session.copy(advertising = false).currentToken(t0))
    assertNull(session.copy(sharingUntilMs = null).currentToken(t0 + 4 * slot))
    assertNull(session.currentToken(t0 - 1))
  }

  @Test
  fun countsCoveredSlotsAndDropsExpired() {
    assertEquals(4, session.slotsCovered(t0 + 1))
    assertEquals(2, session.slotsCovered(t0 + 2 * slot))
    assertEquals(2, session.withoutExpired(t0 + 2 * slot).tokens.size)
  }

  @Test
  fun persistsAndRestores() {
    val s = session.copy(serverOffsetMs = -1_500)
    assertEquals(s, Session.parse(s.serialize()))
    assertEquals(Session(), Session.parse(null))
    assertEquals(Session(), Session.parse("garbage"))
    val noLimit = s.copy(sharingUntilMs = null)
    assertEquals(noLimit, Session.parse(noLimit.serialize()))
  }

  @Test fun pausedServesNoTokenButKeepsTheSession() {
    val paused = session.copy(paused = true)
    assertTrue(paused.isSharing(t0))
    assertFalse(paused.isLive(t0))
    assertNull(paused.currentToken(t0))
    assertEquals(tokens[0], paused.copy(paused = false).currentToken(t0))
    assertEquals(paused, Session.parse(paused.serialize()))
    // The cut-off still applies while paused.
    assertFalse(paused.isSharing(t0 + 3 * slot))
  }
}
