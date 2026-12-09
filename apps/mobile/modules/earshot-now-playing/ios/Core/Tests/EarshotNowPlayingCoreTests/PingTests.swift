import XCTest
@testable import EarshotNowPlayingCore

final class PingTests: XCTestCase {
  func testAnswersWithModuleAndPlatform() {
    XCTAssertEqual(Ping.answer(platform: "ios"), "pong:earshot-now-playing:ios")
  }
}
