// swift-tools-version:5.9
// Pure-Swift core of the module, compiled into the app by the podspec and tested on its own
// with `swift test` (no simulator, no radio).
import PackageDescription

let package = Package(
  name: "EarshotRadioCore",
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [.library(name: "EarshotRadioCore", targets: ["EarshotRadioCore"])],
  targets: [
    .target(name: "EarshotRadioCore"),
    .testTarget(name: "EarshotRadioCoreTests", dependencies: ["EarshotRadioCore"]),
  ]
)
