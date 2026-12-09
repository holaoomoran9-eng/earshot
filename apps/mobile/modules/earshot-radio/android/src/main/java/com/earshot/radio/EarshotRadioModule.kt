package com.earshot.radio

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EarshotRadioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("EarshotRadio")

    Function("ping") { Ping.answer("android") }
  }
}
