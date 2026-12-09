import ExpoModulesCore
import UserNotifications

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

    Function("setPaused") { (paused: Bool) in RadioEngine.shared.setPaused(paused) }

    Function("setAdvertising") { (enabled: Bool, _: String) in RadioEngine.shared.setAdvertising(enabled) }

    Function("drainSightings") { (max: Int) in RadioEngine.shared.drain(max: max) }

    Function("injectSighting") { (token: String, rssi: Int) in RadioEngine.shared.inject(token: token, rssi: rssi) }

    /// A local notification for reactions (SPEC §9). Shown when the app next runs; no push.
    Function("notify") { (_: String, title: String, body: String) in
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      UNUserNotificationCenter.current().add(
        UNNotificationRequest(identifier: "earshot.reactions", content: content, trigger: nil))
    }

    /// iPhone has no ongoing notification: a local notification tells the user when the
    /// session ends (SPEC §9). Scheduled at sharingUntil (device time), cancelled on stop.
    Function("scheduleNotification") { (id: String, atMs: Double, title: String, body: String) in
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = body
      let seconds = max(1, atMs / 1000 - Date().timeIntervalSince1970)
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
      UNUserNotificationCenter.current().add(
        UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }

    Function("cancelNotification") { (id: String) in
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }

    AsyncFunction("requestNotifications") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { ok, _ in
        promise.resolve(ok ? "granted" : "denied")
      }
    }

    Function("wipe") { RadioEngine.shared.wipe() }

    /// True once after the app was force-quit while sharing (SPEC §5: the app must say so).
    Function("consumeTerminatedWhileSharing") { RadioEngine.shared.consumeTerminatedWhileSharing() }
  }
}
