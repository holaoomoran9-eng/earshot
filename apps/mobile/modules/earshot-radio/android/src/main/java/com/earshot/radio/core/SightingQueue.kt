package com.earshot.radio.core

data class Sighting(val token: String, val seenAtMs: Long, val rssi: Int)

/**
 * Sightings waiting for TypeScript to resolve them (SPEC §5). One per token: the first-seen
 * server time and the strongest signal. A drained token is not queued again while it could
 * still be resolved, so one encounter is not reported twice.
 */
class SightingQueue(private val maxAgeMs: Long) {
  private val queued = LinkedHashMap<String, Sighting>()
  private val drained = HashMap<String, Long>()

  val size: Int get() = queued.size

  /** Returns true when this is a new sighting. */
  fun add(token: String, seenAtMs: Long, rssi: Int, own: Set<String>): Boolean {
    if (token in own || token in drained) return false
    val existing = queued[token]
    if (existing != null) {
      if (rssi > existing.rssi) queued[token] = existing.copy(rssi = rssi)
      return false
    }
    queued[token] = Sighting(token, seenAtMs, rssi)
    return true
  }

  fun drain(max: Int, nowMs: Long): List<Sighting> {
    expire(nowMs)
    val out = queued.values.take(max)
    for (s in out) {
      queued.remove(s.token)
      drained[s.token] = s.seenAtMs
    }
    return out
  }

  fun expire(nowMs: Long) {
    queued.values.removeAll { nowMs - it.seenAtMs > maxAgeMs }
    drained.values.removeAll { nowMs - it > maxAgeMs }
  }

  fun clear() {
    queued.clear()
    drained.clear()
  }

  fun serialize(): String = buildString {
    appendLine("v1")
    for (s in queued.values) appendLine("q,${s.token},${s.seenAtMs},${s.rssi}")
    for ((t, at) in drained) appendLine("d,$t,$at")
  }

  companion object {
    fun parse(text: String?, maxAgeMs: Long): SightingQueue {
      val q = SightingQueue(maxAgeMs)
      val lines = text?.lines()?.filter { it.isNotBlank() } ?: return q
      if (lines.firstOrNull() != "v1") return q
      for (line in lines.drop(1)) {
        val p = line.split(',')
        when {
          p.size == 4 && p[0] == "q" -> {
            val at = p[2].toLongOrNull()
            val rssi = p[3].toIntOrNull()
            if (at != null && rssi != null) q.queued[p[1]] = Sighting(p[1], at, rssi)
          }
          p.size == 3 && p[0] == "d" -> p[2].toLongOrNull()?.let { q.drained[p[1]] = it }
        }
      }
      return q
    }
  }
}
