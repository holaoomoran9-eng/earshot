package com.earshot.radio

import android.content.Context
import com.earshot.radio.core.ConnectGate
import com.earshot.radio.core.Payload
import com.earshot.radio.core.Session
import com.earshot.radio.core.SightingQueue
import com.earshot.radio.core.TokenEntry
import java.io.File

/**
 * Process-wide radio state shared by the Expo module and the foreground service. Everything that
 * must outlive JavaScript (session, tokens, sightings, config) is persisted to app-private files.
 */
object RadioEngine {
  @Volatile var session: Session = Session()
    private set
  @Volatile var config: RadioConfig? = null
    private set
  private var queue: SightingQueue = SightingQueue(7_200_000)
  @Volatile var gate: ConnectGate? = null
    private set
  private lateinit var dir: File
  private var loaded = false

  val counters = LinkedHashMap<String, Long>()
  @Volatile var lastError: String? = null
  @Volatile var advertising = false
  @Volatile var scanning = false
  @Volatile var canAdvertise = true

  /** Set by the module while JavaScript is loaded. */
  @Volatile var listener: Listener? = null

  interface Listener {
    fun onSighting(token: String, seenAtMs: Long, rssi: Int)
    fun onStateChange()
  }

  @Synchronized
  fun load(context: Context) {
    if (loaded) return
    dir = File(context.filesDir, "earshot-radio").apply { mkdirs() }
    config = RadioConfig.parse(read("config"))
    session = Session.parse(read("session"))
    queue = SightingQueue.parse(read("sightings"), config?.sightingMaxAgeMs ?: 7_200_000)
    config?.let { gate = ConnectGate(it.maxConnectsPerMinute, it.slotMs, it.connectRetries) }
    loaded = true
  }

  private fun read(name: String): String? = File(dir, name).takeIf { it.exists() }?.readText()

  private fun write(name: String, text: String) {
    val tmp = File(dir, "$name.tmp")
    tmp.writeText(text)
    tmp.renameTo(File(dir, name))
  }

  fun count(name: String, by: Long = 1) {
    synchronized(counters) { counters[name] = (counters[name] ?: 0) + by }
  }

  @Synchronized
  fun setConfig(c: RadioConfig) {
    config = c
    gate = ConnectGate(c.maxConnectsPerMinute, c.slotMs, c.connectRetries)
    write("config", c.serialize())
  }

  @Synchronized
  fun updateSession(transform: (Session) -> Session) {
    session = transform(session)
    write("session", session.serialize())
  }

  fun setTokens(tokens: List<TokenEntry>, offsetMs: Long) =
    updateSession { it.copy(tokens = tokens, serverOffsetMs = offsetMs).withoutExpired(System.currentTimeMillis()) }

  fun payload(): Payload? = config?.let { Payload(it.payloadVersion, it.payloadLength) }

  /** The payload to broadcast or serve right now, or null (stopped, past sharingUntil, no token). */
  fun currentPayload(): ByteArray? {
    val token = session.currentToken(System.currentTimeMillis()) ?: return null
    return payload()?.encode(token.token)
  }

  fun serverNow(): Long = session.serverNow(System.currentTimeMillis())

  @Synchronized
  fun addSighting(token: String, rssi: Int, seenAtMs: Long = serverNow()) {
    val added = queue.add(token, seenAtMs, rssi, session.ownTokens())
    if (!added) return
    count("sightingsQueued")
    write("sightings", queue.serialize())
    listener?.onSighting(token, seenAtMs, rssi)
  }

  @Synchronized
  fun drain(max: Int): List<com.earshot.radio.core.Sighting> {
    val out = queue.drain(max, serverNow())
    write("sightings", queue.serialize())
    return out
  }

  @Synchronized
  fun queueSize(): Int {
    queue.expire(serverNow())
    return queue.size
  }

  /** Delete my data: forget the session, tokens and queue. */
  @Synchronized
  fun wipe() {
    session = Session()
    queue.clear()
    write("session", session.serialize())
    write("sightings", queue.serialize())
  }

  fun notifyState() = listener?.onStateChange()
}
