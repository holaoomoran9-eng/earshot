package com.earshot.radio

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * The foreground service that keeps sharing alive while the phone is locked (SPEC §9). Started
 * only from a user action in the app, after the Nearby devices permission; never at boot.
 */
class RadioService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var radio: BleRadio? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    RadioEngine.load(this)
    ContextCompat.registerReceiver(
      this,
      bluetoothReceiver,
      IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      // Stop from the ongoing notification: off means off (SPEC §10 rule 1).
      RadioEngine.updateSession { it.copy(active = false, advertising = false) }
      RadioEngine.notifyState()
      shutdown()
      return START_NOT_STICKY
    }
    // Pause and Resume from the ongoing notification or the app (SPEC §3 item 8).
    when (intent?.action) {
      ACTION_PAUSE -> RadioEngine.updateSession { it.copy(paused = true) }
      ACTION_RESUME -> RadioEngine.updateSession { it.copy(paused = false) }
    }
    val config = RadioEngine.config
    if (config == null || !RadioEngine.session.isSharing(System.currentTimeMillis()) || !hasPermissions()) {
      shutdown()
      return START_NOT_STICKY
    }
    startForeground(
      NOTIFICATION_ID,
      buildNotification(config, intent?.getStringExtra(EXTRA_TEXT) ?: lastText),
      ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE,
    )
    if (RadioEngine.session.paused) {
      // Paused: nothing is advertised, scanned or answered; the session timer goes on.
      radio?.stop()
      radio = null
      RadioEngine.notifyState()
    } else if (intent?.action == ACTION_REFRESH) {
      radio?.refreshAdvertising() ?: startRadio(config)
    } else {
      startRadio(config)
    }
    scheduleCutoff()
    handler.removeCallbacks(tick)
    handler.postDelayed(tick, config.tickIntervalMs)
    return START_STICKY
  }

  private fun startRadio(config: RadioConfig) {
    if (radio != null) return
    radio = BleRadio(this, config).also { it.start() }
    RadioEngine.notifyState()
  }

  private val cutoff = Runnable {
    if (!RadioEngine.session.isSharing(System.currentTimeMillis())) {
      RadioEngine.notifyState()
      shutdown()
    }
  }

  /** Stop at sharingUntil even if JavaScript never runs again (SPEC §5). */
  private fun scheduleCutoff() {
    handler.removeCallbacks(cutoff)
    val s = RadioEngine.session
    val until = s.sharingUntilMs ?: return
    val delay = until - s.serverNow(System.currentTimeMillis())
    handler.postDelayed(cutoff, delay.coerceAtLeast(0) + 50)
  }

  /** Runs tick() through Headless JS every 30 seconds while sharing (SPEC §9). */
  private val tick = object : Runnable {
    override fun run() {
      val config = RadioEngine.config ?: return
      if (!RadioEngine.session.isSharing(System.currentTimeMillis())) return shutdown()
      try {
        EarshotTickService.start(this@RadioService)
      } catch (e: Exception) {
        RadioEngine.lastError = "tick start failed: ${e.javaClass.simpleName}"
      }
      handler.postDelayed(this, config.tickIntervalMs)
    }
  }

  private val bluetoothReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      when (intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1)) {
        BluetoothAdapter.STATE_OFF, BluetoothAdapter.STATE_TURNING_OFF -> {
          radio?.stop()
          radio = null
          RadioEngine.notifyState()
        }
        BluetoothAdapter.STATE_ON -> {
          // Resume without user action (SPEC §5), unless the user paused.
          if (!RadioEngine.session.paused) RadioEngine.config?.let { startRadio(it) }
        }
      }
    }
  }

  private fun hasPermissions(): Boolean =
    listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT)
      .all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

  private fun buildNotification(config: RadioConfig, text: String): Notification {
    val nm = getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(CHANNEL_ID) == null) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL_ID, config.channelName, NotificationManager.IMPORTANCE_LOW))
    }
    val stop = PendingIntent.getService(
      this,
      1,
      Intent(this, RadioService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
    }
    lastText = text
    val paused = RadioEngine.session.paused
    val toggle = PendingIntent.getService(
      this,
      2,
      Intent(this, RadioService::class.java).setAction(if (paused) ACTION_RESUME else ACTION_PAUSE),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(config.notificationTitle)
      .setContentText(if (paused) config.notificationPaused else text)
      .setSmallIcon(R.drawable.ic_stat_vice_versa)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(open)
      .addAction(0, if (paused) config.notificationResume else config.notificationPause, toggle)
      .addAction(0, config.notificationStop, stop)
      .build()
  }

  private fun shutdown() {
    handler.removeCallbacksAndMessages(null)
    radio?.stop()
    radio = null
    RadioEngine.notifyState()
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    unregisterReceiver(bluetoothReceiver)
    handler.removeCallbacksAndMessages(null)
    radio?.stop()
    radio = null
    super.onDestroy()
  }

  companion object {
    const val ACTION_STOP = "com.earshot.radio.STOP"
    const val ACTION_REFRESH = "com.earshot.radio.REFRESH"
    const val ACTION_PAUSE = "com.earshot.radio.PAUSE"
    const val ACTION_RESUME = "com.earshot.radio.RESUME"
    const val EXTRA_TEXT = "text"
    private const val CHANNEL_ID = "earshot-sharing-status"
    private const val NOTIFICATION_ID = 4411
    @Volatile private var lastText = ""

    fun start(context: Context, text: String? = null) {
      val i = Intent(context, RadioService::class.java)
      text?.let { i.putExtra(EXTRA_TEXT, it) }
      ContextCompat.startForegroundService(context, i)
    }

    /** Session changed (tokens, advertising, notification text): update the running service. */
    fun refresh(context: Context, text: String? = null) {
      val i = Intent(context, RadioService::class.java).setAction(ACTION_REFRESH)
      text?.let { i.putExtra(EXTRA_TEXT, it) }
      ContextCompat.startForegroundService(context, i)
    }

    fun setPaused(context: Context, paused: Boolean) {
      val i = Intent(context, RadioService::class.java).setAction(if (paused) ACTION_PAUSE else ACTION_RESUME)
      ContextCompat.startForegroundService(context, i)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, RadioService::class.java))
    }
  }
}
