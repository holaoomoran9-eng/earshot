package com.earshot.radio

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Runs the JavaScript task "EarshotTick" (registered in the app) so tick() keeps running with the
 * screen off (SPEC §9). Milestone 2 confirms on real phones that this works while locked.
 */
class EarshotTickService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
    HeadlessJsTaskConfig(TASK_NAME, Arguments.createMap(), TIMEOUT_MS, true)

  companion object {
    const val TASK_NAME = "EarshotTick"
    private const val TIMEOUT_MS = 20_000L

    fun start(context: Context) {
      context.startService(Intent(context, EarshotTickService::class.java))
      HeadlessJsTaskService.acquireWakeLockNow(context)
    }
  }
}
