package com.earshot.nowplaying

/** Pure Kotlin, unit-tested without a device. */
object Ping {
  const val MODULE = "earshot-now-playing"

  fun answer(platform: String): String = "pong:$MODULE:$platform"
}
