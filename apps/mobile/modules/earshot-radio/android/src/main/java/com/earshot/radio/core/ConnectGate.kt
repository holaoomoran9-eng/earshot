package com.earshot.radio.core

/**
 * Limits on the connection path (SPEC §5): one connection at a time, at most
 * [maxPerMinute] attempts per minute, one exchange per peripheral per slot, one retry.
 */
class ConnectGate(private val maxPerMinute: Int, private val slotMs: Long, private val retries: Int) {
  private var busy: String? = null
  private val attempts = ArrayDeque<Long>()
  private val done = HashSet<String>()
  private val failures = HashMap<String, Int>()

  private fun key(peripheral: String, nowMs: Long) = "$peripheral@${nowMs / slotMs}"

  fun canConnect(peripheral: String, nowMs: Long): Boolean {
    if (busy != null) return false
    while (attempts.isNotEmpty() && nowMs - attempts.first() >= 60_000) attempts.removeFirst()
    if (attempts.size >= maxPerMinute) return false
    val k = key(peripheral, nowMs)
    if (k in done) return false
    return (failures[k] ?: 0) <= retries
  }

  fun begin(peripheral: String, nowMs: Long) {
    busy = peripheral
    attempts.addLast(nowMs)
  }

  fun finish(peripheral: String, success: Boolean, nowMs: Long) {
    if (busy == peripheral) busy = null
    val k = key(peripheral, nowMs)
    if (success) done.add(k) else failures[k] = (failures[k] ?: 0) + 1
    // Forget slots older than the current one.
    val slot = nowMs / slotMs
    done.removeAll { it.substringAfterLast('@').toLong() < slot }
    failures.keys.removeAll { it.substringAfterLast('@').toLong() < slot }
  }

  val isBusy: Boolean get() = busy != null
}
