/// Pure Swift, unit-tested with XCTest through Swift Package Manager.
public enum Ping {
  public static let module = "earshot-now-playing"

  public static func answer(platform: String) -> String {
    "pong:\(module):\(platform)"
  }
}
