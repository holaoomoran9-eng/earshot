import ExpoModulesCore
import MediaPlayer
import UIKit

/// Reads Apple Music's system player (SPEC §6, iPhone mechanism). Other players are invisible
/// to iOS apps. Playback notifications arrive only while the app runs; TypeScript also calls
/// getCurrent() on every wake.
public class EarshotNowPlayingModule: Module {
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("EarshotNowPlaying")

    Events("change")

    OnDestroy {
      self.stopObserving()
    }

    Function("ping") { Ping.answer(platform: "ios") }

    AsyncFunction("getCurrent") { () -> [String: Any]? in
      guard MPMediaLibrary.authorizationStatus() == .authorized else { return nil }
      let player = MPMusicPlayerController.systemMusicPlayer
      self.startObserving(player)
      guard let item = player.nowPlayingItem else { return nil }
      return NowPlayingReading.make(
        title: item.title,
        artist: item.artist ?? item.albumArtist,
        album: item.albumTitle,
        durationSeconds: item.playbackDuration,
        positionSeconds: player.currentPlaybackTime,
        isPlaying: player.playbackState == .playing)
    }.runOnQueue(.main)

    AsyncFunction("getAccess") { () -> String in
      NowPlayingReading.access(rawStatus: MPMediaLibrary.authorizationStatus().rawValue)
    }

    AsyncFunction("requestAccess") { (promise: Promise) in
      MPMediaLibrary.requestAuthorization { status in
        promise.resolve(NowPlayingReading.access(rawStatus: status.rawValue))
      }
    }

    AsyncFunction("openSettings") {
      if let url = URL(string: UIApplication.openSettingsURLString) {
        UIApplication.shared.open(url)
      }
    }.runOnQueue(.main)

    // Android only.
    Function("getAllowedApps") { () -> [String] in [] }
    Function("setAllowedApps") { (_: [String]) in }
    Function("getInstalledApps") { (_: [String]) -> [String] in [] }
    /// Nothing is stored natively on iPhone.
    Function("wipe") {}
  }

  private func startObserving(_ player: MPMusicPlayerController) {
    guard observers.isEmpty else { return }
    player.beginGeneratingPlaybackNotifications()
    let center = NotificationCenter.default
    for name in [
      Notification.Name.MPMusicPlayerControllerNowPlayingItemDidChange,
      Notification.Name.MPMusicPlayerControllerPlaybackStateDidChange,
    ] {
      observers.append(
        center.addObserver(forName: name, object: player, queue: .main) { [weak self] _ in
          self?.sendEvent("change", [:])
        })
    }
  }

  private func stopObserving() {
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers.removeAll()
    MPMusicPlayerController.systemMusicPlayer.endGeneratingPlaybackNotifications()
  }
}
