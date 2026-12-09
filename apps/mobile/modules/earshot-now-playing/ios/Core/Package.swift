// swift-tools-version:5.9
// Pure-Swift core of the module, compiled into the app by the podspec and tested on its own
// with `swift test` (no simulator, no radio).
import PackageDescription

let package = Package(
  name: "EarshotNowPlayingCore",
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [.library(name: "EarshotNowPlayingCore", targets: ["EarshotNowPlayingCore"])],
  targets: [
    .target(name: "EarshotNowPlayingCore"),
    .testTarget(name: "EarshotNowPlayingCoreTests", dependencies: ["EarshotNowPlayingCore"]),
  ]
)
