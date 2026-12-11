package com.earshot.nowplaying

import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EarshotNowPlayingModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext) { "No React context" }
  private val tracker get() = MediaTracker.get(context)

  override fun definition() = ModuleDefinition {
    Name("EarshotNowPlaying")

    Events("change")

    OnCreate {
      tracker.onChange = { sendEvent("change", emptyMap<String, Any>()) }
      tracker.refresh()
    }

    OnDestroy {
      tracker.onChange = null
    }

    Function("ping") { Ping.answer("android") }

    AsyncFunction("getCurrent") { promise: Promise ->
      promise.resolve(tracker.current()?.toMap())
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("getAccess") { tracker.access() }

    AsyncFunction("requestAccess") {
      // The app shows the disclosure (SPEC §9) before calling this.
      tracker.markAsked()
      openListenerSettings()
      tracker.access()
    }

    AsyncFunction("openSettings") { openListenerSettings() }

    Function("getAllowedApps") { tracker.allowed().toList() }

    Function("setAllowedApps") { packages: List<String> -> tracker.setAllowed(packages) }

    Function("wipe") { tracker.wipe() }

    Function("getInstalledApps") { packages: List<String> ->
      packages.filter { isInstalled(it) }
    }
  }

  private fun openListenerSettings() {
    val component = android.content.ComponentName(context, EarshotNotificationListener::class.java)
    val intent =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, component.flattenToString())
      } else {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      }
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(intent)
    } catch (e: android.content.ActivityNotFoundException) {
      context.startActivity(
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
  }

  private fun isInstalled(pkg: String): Boolean =
    try {
      context.packageManager.getPackageInfo(pkg, 0)
      true
    } catch (e: PackageManager.NameNotFoundException) {
      false
    }
}
