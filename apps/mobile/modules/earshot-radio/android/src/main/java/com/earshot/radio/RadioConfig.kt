package com.earshot.radio

import java.util.UUID

/**
 * Everything the radio needs, sent from TypeScript (packages/protocol) and persisted so the
 * foreground service can restart without JavaScript. Native code defines no protocol constants.
 */
data class RadioConfig(
  val serviceUuid: UUID,
  val tokenCharUuid: UUID,
  val helloCharUuid: UUID,
  val payloadVersion: Int,
  val payloadLength: Int,
  val minRssi: Int,
  val connectTimeoutMs: Long,
  val maxConnectsPerMinute: Int,
  val connectRetries: Int,
  val slotMs: Long,
  val sightingMaxAgeMs: Long,
  val scanRestartMs: Long,
  val tickIntervalMs: Long,
  val notificationTitle: String,
  val notificationStop: String,
  val channelName: String,
  val notificationPause: String = "Pause",
  val notificationResume: String = "Resume",
  val notificationPaused: String = "Paused",
) {
  fun serialize(): String = listOf(
    "serviceUuid=$serviceUuid", "tokenCharUuid=$tokenCharUuid", "helloCharUuid=$helloCharUuid",
    "payloadVersion=$payloadVersion", "payloadLength=$payloadLength", "minRssi=$minRssi",
    "connectTimeoutMs=$connectTimeoutMs", "maxConnectsPerMinute=$maxConnectsPerMinute",
    "connectRetries=$connectRetries", "slotMs=$slotMs", "sightingMaxAgeMs=$sightingMaxAgeMs",
    "scanRestartMs=$scanRestartMs", "tickIntervalMs=$tickIntervalMs",
    "notificationTitle=${notificationTitle.replace("\n", " ")}",
    "notificationStop=${notificationStop.replace("\n", " ")}",
    "channelName=${channelName.replace("\n", " ")}",
    "notificationPause=${notificationPause.replace("\n", " ")}",
    "notificationResume=${notificationResume.replace("\n", " ")}",
    "notificationPaused=${notificationPaused.replace("\n", " ")}",
  ).joinToString("\n")

  companion object {
    fun fromMap(m: Map<String, Any?>): RadioConfig {
      fun s(k: String) = m[k] as? String ?: error("radio config: $k missing")
      fun n(k: String) = (m[k] as? Number ?: error("radio config: $k missing"))
      return RadioConfig(
        UUID.fromString(s("serviceUuid")), UUID.fromString(s("tokenCharUuid")),
        UUID.fromString(s("helloCharUuid")), n("payloadVersion").toInt(), n("payloadLength").toInt(),
        n("minRssi").toInt(), n("connectTimeoutMs").toLong(), n("maxConnectsPerMinute").toInt(),
        n("connectRetries").toInt(), n("slotMs").toLong(), n("sightingMaxAgeMs").toLong(),
        n("scanRestartMs").toLong(), n("tickIntervalMs").toLong(), s("notificationTitle"),
        s("notificationStop"), s("channelName"),
        // Optional: a config saved by an older build lacks them.
        m["notificationPause"] as? String ?: "Pause",
        m["notificationResume"] as? String ?: "Resume",
        m["notificationPaused"] as? String ?: "Paused",
      )
    }

    fun parse(text: String?): RadioConfig? = try {
      val map = text?.lines()?.filter { '=' in it }?.associate {
        val i = it.indexOf('=')
        val k = it.substring(0, i)
        val v = it.substring(i + 1)
        k to (if (k.endsWith("Uuid") || k.startsWith("notification") || k == "channelName") v else v.toLong())
      } ?: emptyMap()
      if (map.isEmpty()) null else fromMap(map)
    } catch (_: Exception) {
      null
    }
  }
}
