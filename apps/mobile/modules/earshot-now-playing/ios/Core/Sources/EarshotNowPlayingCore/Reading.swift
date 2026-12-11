import Foundation

/// Builds the reading handed to TypeScript from the system music player's values (SPEC §6).
/// Pure Swift so it is tested with `swift test`; the module passes MediaPlayer values in.
public enum NowPlayingReading {
  /// Trim whitespace; blank becomes nil.
  public static func clean(_ s: String?) -> String? {
    guard let t = s?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return nil }
    return t
  }

  /// - Parameters are in seconds, as MediaPlayer reports them. A duration of 0 or a NaN time means
  ///   unknown. iPhone reads Apple Music only, so `source` is always nil.
  public static func make(
    title: String?,
    artist: String?,
    album: String?,
    durationSeconds: Double,
    positionSeconds: Double,
    isPlaying: Bool
  ) -> [String: Any] {
    // NSNull marks a missing value so the bridge sends `null` to JavaScript.
    let null = NSNull()
    return [
      "title": clean(title) ?? null,
      "artist": clean(artist) ?? null,
      "album": clean(album) ?? null,
      "durationMs": ms(durationSeconds, allowZero: false) ?? null,
      "positionMs": ms(positionSeconds, allowZero: true) ?? null,
      "isPlaying": isPlaying,
      "isAdvertisement": false,
      "source": null,
    ]
  }

  static func ms(_ seconds: Double, allowZero: Bool) -> Double? {
    guard seconds.isFinite, seconds > 0 || (allowZero && seconds == 0) else { return nil }
    return (seconds * 1000).rounded()
  }

  /// Maps `MPMediaLibraryAuthorizationStatus.rawValue` (0 notDetermined, 1 denied, 2 restricted,
  /// 3 authorized) to the module's access answer.
  public static func access(rawStatus: Int) -> String {
    switch rawStatus {
    case 3: return "granted"
    case 0: return "undetermined"
    default: return "denied"
    }
  }
}
