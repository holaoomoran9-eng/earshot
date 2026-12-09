package com.earshot.nowplaying

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EarshotNowPlayingModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("EarshotNowPlaying")

    Function("ping") { Ping.answer("android") }
  }
}
