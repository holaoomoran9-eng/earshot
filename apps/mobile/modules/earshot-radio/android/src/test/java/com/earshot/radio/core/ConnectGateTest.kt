package com.earshot.radio.core

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ConnectGateTest {
  private val slot = 900_000L

  @Test
  fun oneConnectionAtATime() {
    val g = ConnectGate(6, slot, 1)
    g.begin("p1", 0)
    assertFalse(g.canConnect("p2", 1))
    g.finish("p1", true, 2)
    assertTrue(g.canConnect("p2", 3))
  }

  @Test
  fun atMostSixAttemptsPerMinute() {
    val g = ConnectGate(6, slot, 1)
    for (i in 0 until 6) {
      assertTrue(g.canConnect("p$i", i * 1_000L))
      g.begin("p$i", i * 1_000L)
      g.finish("p$i", true, i * 1_000L + 500)
    }
    assertFalse(g.canConnect("p7", 10_000))
    assertTrue(g.canConnect("p7", 60_000))
  }

  @Test
  fun oneExchangePerPeripheralPerSlot() {
    val g = ConnectGate(6, slot, 1)
    g.begin("p1", 0)
    g.finish("p1", true, 10)
    assertFalse(g.canConnect("p1", 120_000))
    assertTrue(g.canConnect("p1", slot))
  }

  @Test
  fun oneRetryAfterAFailure() {
    val g = ConnectGate(6, slot, 1)
    g.begin("p1", 0)
    g.finish("p1", false, 10)
    assertTrue(g.canConnect("p1", 20))
    g.begin("p1", 20)
    g.finish("p1", false, 30)
    assertFalse(g.canConnect("p1", 40))
  }
}
