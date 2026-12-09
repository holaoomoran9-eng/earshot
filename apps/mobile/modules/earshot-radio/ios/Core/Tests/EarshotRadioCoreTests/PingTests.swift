import XCTest
@testable import EarshotRadioCore

final class PingTests: XCTestCase {
  func testAnswersWithModuleAndPlatform() {
    XCTAssertEqual(Ping.answer(platform: "ios"), "pong:earshot-radio:ios")
  }
}
