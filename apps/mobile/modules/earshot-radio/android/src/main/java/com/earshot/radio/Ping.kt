package com.earshot.radio

/** Pure Kotlin, unit-tested without a device. */
object Ping {
  const val MODULE = "earshot-radio"

  fun answer(platform: String): String = "pong:$MODULE:$platform"
}
