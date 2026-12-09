package com.earshot.radio

import android.Manifest
import android.bluetooth.BluetoothManager
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import com.earshot.radio.core.TokenEntry
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EarshotRadioModule : Module() {
  private val context get() = appContext.reactContext ?: throw IllegalStateException("no React context")

  private val listener = object : RadioEngine.Listener {
    override fun onSighting(token: String, seenAtMs: Long, rssi: Int) {
      sendEvent("sighting", mapOf("token" to token, "seenAt" to seenAtMs.toDouble(), "rssi" to rssi))
    }

    override fun onStateChange() {
      sendEvent("stateChange", state())
    }
  }

  override fun definition() = ModuleDefinition {
    Name("EarshotRadio")
    Events("stateChange", "sighting", "wake")

    OnCreate {
      RadioEngine.load(context)
      RadioEngine.listener = listener
    }
    OnDestroy { if (RadioEngine.listener === listener) RadioEngine.listener = null }

    Function("ping") { Ping.answer("android") }

    Function("getState") { state() }

    /** Starts a sharing session. sharingUntil is server time in ms, or null for no limit. */
    Function("startSharing") { config: Map<String, Any?>, sharingUntil: Double?, notificationText: String ->
      RadioEngine.setConfig(RadioConfig.fromMap(config))
      RadioEngine.updateSession { it.copy(active = true, sharingUntilMs = sharingUntil?.toLong()) }
      RadioService.start(context, notificationText)
    }

    Function("stopSharing") {
      RadioEngine.updateSession { it.copy(active = false, advertising = false) }
      RadioService.stop(context)
      RadioEngine.notifyState()
    }

    Function("setTokens") { tokens: List<Map<String, Any?>>, serverOffsetMs: Double ->
      val entries = tokens.map {
        TokenEntry(it["token"] as String, (it["validFrom"] as Number).toLong(), (it["validTo"] as Number).toLong())
      }
      RadioEngine.setTokens(entries, serverOffsetMs.toLong())
      if (RadioEngine.session.active) RadioService.refresh(context)
    }

    Function("setAdvertising") { enabled: Boolean, notificationText: String ->
      RadioEngine.updateSession { it.copy(advertising = enabled) }
      if (RadioEngine.session.active) RadioService.refresh(context, notificationText)
    }

    Function("drainSightings") { max: Int ->
      RadioEngine.drain(max).map { mapOf("token" to it.token, "seenAt" to it.seenAtMs.toDouble(), "rssi" to it.rssi) }
    }

    /** Diagnostics only: queue a sighting as if it had been received over Bluetooth. */
    Function("injectSighting") { token: String, rssi: Int ->
      RadioEngine.addSighting(token, rssi)
    }

    /** iPhone only: force-quit stops Bluetooth relaunches. Android keeps a foreground service. */
    Function("consumeTerminatedWhileSharing") { false }

    /** Delete my data: stop and forget the session, tokens and queue. */
    Function("wipe") {
      RadioService.stop(context)
      RadioEngine.wipe()
      RadioEngine.notifyState()
    }
  }

  private fun state(): Map<String, Any?> {
    val ctx = appContext.reactContext
    val adapter = ctx?.getSystemService(BluetoothManager::class.java)?.adapter
    val granted = ctx != null &&
      listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT)
        .all { ContextCompat.checkSelfPermission(ctx, it) == PackageManager.PERMISSION_GRANTED }
    val now = System.currentTimeMillis()
    val s = RadioEngine.session
    return mapOf(
      "bluetooth" to when {
        adapter == null -> "unsupported"
        !adapter.isEnabled -> "off"
        else -> "on"
      },
      "permission" to if (granted) "granted" else "denied",
      "sharing" to s.isSharing(now),
      "sharingUntil" to s.sharingUntilMs?.toDouble(),
      "advertisingEnabled" to s.advertising,
      "advertising" to RadioEngine.advertising,
      "scanning" to RadioEngine.scanning,
      "canAdvertise" to (adapter?.isMultipleAdvertisementSupported ?: false),
      "currentToken" to s.currentToken(now)?.token,
      "slotsCovered" to s.slotsCovered(now),
      "queueSize" to RadioEngine.queueSize(),
      "serverOffsetMs" to s.serverOffsetMs.toDouble(),
      "lastError" to RadioEngine.lastError,
      "counters" to synchronized(RadioEngine.counters) { RadioEngine.counters.mapValues { it.value.toDouble() } },
    )
  }
}
