// swift-tools-version:5.9
// The Bluetooth half of the Mac test peer: a macOS command-line program driven over stdin/stdout by
// tools/ble-peer/peer.ts. Reuses the app's pure-Swift radio core.
import PackageDescription

let package = Package(
  name: "BlePeerRadio",
  platforms: [.macOS(.v13)],
  dependencies: [.package(path: "../../../apps/mobile/modules/earshot-radio/ios/Core")],
  targets: [
    .executableTarget(
      name: "BlePeerRadio",
      dependencies: [.product(name: "EarshotRadioCore", package: "Core")],
      linkerSettings: [
        // Embed an Info.plist with the Bluetooth usage string, required by macOS privacy checks.
        .unsafeFlags([
          "-Xlinker", "-sectcreate", "-Xlinker", "__TEXT", "-Xlinker", "__info_plist",
          "-Xlinker", "Sources/BlePeerRadio/Info.plist",
        ])
      ]
    )
  ]
)
