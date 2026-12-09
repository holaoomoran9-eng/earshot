import ExpoModulesCore

public class EarshotRadioModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EarshotRadio")

    Function("ping") { Ping.answer(platform: "ios") }
  }
}
