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
      RadioEngine.updateSession { it.copy(active = true, paused = false, sharingUntilMs = sharingUntil?.toLong()) }
      RadioService.start(context, notificationText)
    }

    Function("stopSharing") {
      RadioEngine.updateSession { it.copy(active = false, advertising = false, paused = false) }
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

    /** A local notification for reactions (SPEC §9). Local only: Earshot has no push. */
    Function("notify") { channelName: String, title: String, body: String ->
      val nm = context.getSystemService(android.app.NotificationManager::class.java)
      if (nm.getNotificationChannel(REACTIONS_CHANNEL) == null) {
        nm.createNotificationChannel(
          android.app.NotificationChannel(REACTIONS_CHANNEL, channelName, android.app.NotificationManager.IMPORTANCE_DEFAULT),
        )
      }
      if (!nm.areNotificationsEnabled()) return@Function
      val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        android.app.PendingIntent.getActivity(context, 0, it, android.app.PendingIntent.FLAG_IMMUTABLE)
      }
      nm.notify(
        REACTIONS_NOTIFICATION_ID,
        androidx.core.app.NotificationCompat.Builder(context, REACTIONS_CHANNEL)
          .setContentTitle(title)
          .setContentText(body)
          .setSmallIcon(R.drawable.ic_stat_vice_versa)
          .setAutoCancel(true)
          .setContentIntent(open)
          .build(),
      )
    }

    /** iPhone only: Android shows the session in its ongoing notification instead. */
    Function("scheduleNotification") { _: String, _: Double, _: String, _: String -> }
    Function("cancelNotification") { _: String -> }

    /** Android asks POST_NOTIFICATIONS with the Nearby devices permission; this reports it. */
    AsyncFunction("requestNotifications") {
      val nm = context.getSystemService(android.app.NotificationManager::class.java)
      if (nm.areNotificationsEnabled()) "granted" else "denied"
    }

    /** Pause keeps the session and its timer, but nothing is sent or received. */
    Function("setPaused") { paused: Boolean ->
      RadioEngine.updateSession { it.copy(paused = paused) }
      if (RadioEngine.session.active) RadioService.setPaused(context, paused)
      RadioEngine.notifyState()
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

  companion object {
    private const val REACTIONS_CHANNEL = "earshot-reactions"
    private const val REACTIONS_NOTIFICATION_ID = 4412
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
      "paused" to s.paused,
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
