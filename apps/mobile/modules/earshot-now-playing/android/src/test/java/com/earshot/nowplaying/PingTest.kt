package com.earshot.nowplaying

import org.junit.Assert.assertEquals
import org.junit.Test

class PingTest {
  @Test
  fun answersWithModuleAndPlatform() {
    assertEquals("pong:earshot-now-playing:android", Ping.answer("android"))
  }
}
