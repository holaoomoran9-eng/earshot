package com.earshot.radio.core

data class TokenEntry(val token: String, val validFromMs: Long, val validToMs: Long)

/**
 * Sharing session state that must survive while JavaScript is not running (SPEC §9):
 * own tokens, server-time offset, the sharingUntil cut-off and whether a play is published.
 * Times in TokenEntry and sharingUntil are server times; callers pass device time.
 */
data class Session(
  val active: Boolean = false,
  /** Server time in ms after which nothing is advertised or answered; null = until turned off. */
  val sharingUntilMs: Long? = null,
  val serverOffsetMs: Long = 0,
  val tokens: List<TokenEntry> = emptyList(),
  /** A play is published (or within its pause grace): advertise and answer reads. */
  val advertising: Boolean = false,
  /** Paused by the user: the session and its timer go on, but nothing is sent or received. */
  val paused: Boolean = false,
) {
  fun serverNow(deviceNowMs: Long): Long = deviceNowMs + serverOffsetMs

  /** Sharing is on and its cut-off has not passed. */
  fun isSharing(deviceNowMs: Long): Boolean =
    active && (sharingUntilMs == null || serverNow(deviceNowMs) < sharingUntilMs)

  /** Sharing and not paused: the radio advertises, scans and answers. */
  fun isLive(deviceNowMs: Long): Boolean = isSharing(deviceNowMs) && !paused

  /** The token for the current slot, only while live with a published play. */
  fun currentToken(deviceNowMs: Long): TokenEntry? {
    if (!isLive(deviceNowMs) || !advertising) return null
    val t = serverNow(deviceNowMs)
    return tokens.firstOrNull { t >= it.validFromMs && t < it.validToMs }
  }

  /** Device time of the next slot boundary, to restart advertising with the next payload. */
  fun nextBoundaryDeviceMs(deviceNowMs: Long): Long? {
    val t = serverNow(deviceNowMs)
    val current = tokens.firstOrNull { t >= it.validFromMs && t < it.validToMs } ?: return null
    return current.validToMs - serverOffsetMs
  }

  fun ownTokens(): Set<String> = tokens.mapTo(HashSet()) { it.token }

  /** Future slots covered, counting the current one. */
  fun slotsCovered(deviceNowMs: Long): Int {
    val t = serverNow(deviceNowMs)
    return tokens.count { it.validToMs > t }
  }

  fun withoutExpired(deviceNowMs: Long): Session {
    val t = serverNow(deviceNowMs)
    return copy(tokens = tokens.filter { it.validToMs > t })
  }

  fun serialize(): String = buildString {
    appendLine("v1")
    appendLine("active=$active")
    appendLine("until=${sharingUntilMs ?: "-"}")
    appendLine("offset=$serverOffsetMs")
    appendLine("advertising=$advertising")
    appendLine("paused=$paused")
    for (e in tokens) appendLine("${e.token},${e.validFromMs},${e.validToMs}")
  }

  companion object {
    fun parse(text: String?): Session {
      val lines = text?.lines()?.filter { it.isNotBlank() } ?: return Session()
      if (lines.firstOrNull() != "v1") return Session()
      var s = Session()
      val tokens = ArrayList<TokenEntry>()
      for (line in lines.drop(1)) {
        val eq = line.indexOf('=')
        if (eq > 0) {
          val (k, v) = line.substring(0, eq) to line.substring(eq + 1)
          s = when (k) {
            "active" -> s.copy(active = v == "true")
            "until" -> s.copy(sharingUntilMs = v.toLongOrNull())
            "offset" -> s.copy(serverOffsetMs = v.toLongOrNull() ?: 0)
            "advertising" -> s.copy(advertising = v == "true")
            "paused" -> s.copy(paused = v == "true")
            else -> s
          }
        } else {
          val p = line.split(',')
          val from = p.getOrNull(1)?.toLongOrNull()
          val to = p.getOrNull(2)?.toLongOrNull()
          if (p.size == 3 && from != null && to != null) tokens.add(TokenEntry(p[0], from, to))
        }
      }
      return s.copy(tokens = tokens)
    }
  }
}
