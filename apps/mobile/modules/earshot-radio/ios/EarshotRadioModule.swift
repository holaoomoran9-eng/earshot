import ExpoModulesCore

public class EarshotRadioModule: Module {
  public func definition() -> ModuleDefinition {
    Name("EarshotRadio")
    Events("stateChange", "sighting", "wake")

    OnCreate {
      RadioEngine.shared.onEvent = { [weak self] name, body in
        guard let self else { return }
        if name == "stateChange" {
          self.sendEvent(name, RadioEngine.shared.state())
        } else {
          self.sendEvent(name, body)
        }
      }
    }

    Function("ping") { Ping.answer(platform: "ios") }

    Function("getState") { RadioEngine.shared.state() }

    Function("startSharing") { (config: [String: Any], sharingUntil: Double?, _: String) in
      RadioEngine.shared.startSharing(config: try RadioConfig.from(config), sharingUntil: sharingUntil)
    }

    Function("stopSharing") { RadioEngine.shared.stopSharing() }

    Function("setTokens") { (tokens: [[String: Any]], serverOffsetMs: Double) in
      let entries = tokens.compactMap { t -> TokenEntry? in
        guard let token = t["token"] as? String, let from = t["validFrom"] as? Double,
          let to = t["validTo"] as? Double
        else { return nil }
        return TokenEntry(token: token, validFromMs: Int64(from), validToMs: Int64(to))
      }
      RadioEngine.shared.setTokens(entries, offsetMs: Int64(serverOffsetMs))
    }

    Function("setAdvertising") { (enabled: Bool, _: String) in RadioEngine.shared.setAdvertising(enabled) }

    Function("drainSightings") { (max: Int) in RadioEngine.shared.drain(max: max) }

    Function("injectSighting") { (token: String, rssi: Int) in RadioEngine.shared.inject(token: token, rssi: rssi) }

    Function("wipe") { RadioEngine.shared.wipe() }

    /// True once after the app was force-quit while sharing (SPEC §5: the app must say so).
    Function("consumeTerminatedWhileSharing") { RadioEngine.shared.consumeTerminatedWhileSharing() }
  }
}
