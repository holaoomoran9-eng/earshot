package com.earshot.nowplaying

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Exists only so MediaSessionManager.getActiveSessions() accepts our component (SPEC §6).
 * Every notification callback is empty: Earshot never reads notification content.
 */
class EarshotNotificationListener : NotificationListenerService() {
  override fun onListenerConnected() {
    MediaTracker.get(applicationContext).refresh()
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) = Unit

  override fun onNotificationRemoved(sbn: StatusBarNotification?) = Unit
}
