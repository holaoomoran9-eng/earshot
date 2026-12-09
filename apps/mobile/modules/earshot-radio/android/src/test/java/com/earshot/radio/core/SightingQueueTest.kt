package com.earshot.radio.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SightingQueueTest {
  private val twoHours = 7_200_000L
  private val a = "aaaaaaaaaaaaaaaaaaaa"
  private val b = "bbbbbbbbbbbbbbbbbbbb"
  private val own = "0000000000000000000a"

  @Test
  fun keepsOneSightingPerTokenWithFirstTimeAndStrongestSignal() {
    val q = SightingQueue(twoHours)
    assertTrue(q.add(a, 1_000, -80, emptySet()))
    assertFalse(q.add(a, 2_000, -60, emptySet()))
    assertFalse(q.add(a, 3_000, -90, emptySet()))
    assertEquals(listOf(Sighting(a, 1_000, -60)), q.drain(20, 3_000))
  }

  @Test
  fun ignoresOwnTokens() {
    val q = SightingQueue(twoHours)
    assertFalse(q.add(own, 1_000, -50, setOf(own)))
    assertEquals(0, q.size)
  }

  @Test
  fun drainsInOrderUpToMax() {
    val q = SightingQueue(twoHours)
    for (i in 0 until 25) q.add("%020x".format(i), i.toLong(), -70, emptySet())
    val first = q.drain(20, 100)
    assertEquals(20, first.size)
    assertEquals("%020x".format(0), first[0].token)
    assertEquals(5, q.drain(20, 100).size)
    assertEquals(0, q.drain(20, 100).size)
  }

  @Test
  fun doesNotQueueADrainedTokenAgain() {
    val q = SightingQueue(twoHours)
    q.add(a, 1_000, -70, emptySet())
    q.drain(20, 1_000)
    assertFalse(q.add(a, 5_000, -70, emptySet()))
  }

  @Test
  fun dropsSightingsOlderThanTheResolveWindow() {
    val q = SightingQueue(twoHours)
    q.add(a, 0, -70, emptySet())
    q.add(b, twoHours, -70, emptySet())
    assertEquals(listOf(b), q.drain(20, twoHours + 1).map { it.token })
  }

  @Test
  fun persistsAndRestores() {
    val q = SightingQueue(twoHours)
    q.add(a, 1_000, -70, emptySet())
    q.add(b, 2_000, -65, emptySet())
    q.drain(1, 2_000)
    val restored = SightingQueue.parse(q.serialize(), twoHours)
    assertFalse("drained token remembered", restored.add(a, 3_000, -70, emptySet()))
    assertEquals(listOf(Sighting(b, 2_000, -65)), restored.drain(20, 3_000))
  }
}
