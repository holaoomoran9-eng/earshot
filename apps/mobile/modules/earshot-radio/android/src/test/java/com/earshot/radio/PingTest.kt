package com.earshot.radio

import org.junit.Assert.assertEquals
import org.junit.Test

class PingTest {
  @Test
  fun answersWithModuleAndPlatform() {
    assertEquals("pong:earshot-radio:android", Ping.answer("android"))
  }
}
