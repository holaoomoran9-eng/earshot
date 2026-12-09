import ExpoModulesCore
import UIKit

/// Creates the Core Bluetooth managers at launch, before JavaScript loads, so a background
/// relaunch for a Bluetooth event can answer a read at once (SPEC §9).
public class EarshotRadioAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    RadioEngine.shared.launch()
    return true
  }

  public func applicationWillTerminate(_ application: UIApplication) {
    RadioEngine.shared.willTerminate()
  }
}
