import ExpoModulesCore

public class EarshotNowPlayingModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EarshotNowPlaying")

    Function("ping") { Ping.answer(platform: "ios") }
  }
}
