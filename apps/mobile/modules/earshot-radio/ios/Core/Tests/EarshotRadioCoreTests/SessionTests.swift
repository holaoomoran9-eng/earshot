import XCTest

@testable import EarshotRadioCore

final class SessionTests: XCTestCase {
  let slot: Int64 = 900_000
  let t0: Int64 = 1_796_817_600_000  // 2026-12-09T12:00:00Z
  lazy var tokens = (0..<4).map { i in
    TokenEntry(
      token: String(format: "%020x", i + 1), validFromMs: t0 + Int64(i) * slot,
      validToMs: t0 + Int64(i + 1) * slot)
  }
  lazy var session = Session(active: true, sharingUntilMs: t0 + 3 * slot, tokens: tokens, advertising: true)

  func testChoosesTheTokenOfTheCurrentSlot() {
    XCTAssertEqual(session.currentToken(t0), tokens[0])
    XCTAssertEqual(session.currentToken(t0 + slot - 1), tokens[0])
    XCTAssertEqual(session.currentToken(t0 + slot), tokens[1])
  }

  func testUsesServerTimeThroughTheOffset() {
    var s = session
    s.serverOffsetMs = 120_000
    XCTAssertEqual(s.currentToken(t0 + slot - 60_000), tokens[1])
  }

  func testCutsOffAtSharingUntilEvenWithTokensLeft() {
    XCTAssertTrue(session.isSharing(t0 + 3 * slot - 1))
    XCTAssertFalse(session.isSharing(t0 + 3 * slot))
    XCTAssertNil(session.currentToken(t0 + 3 * slot))
  }

  func testServesNothingWhenStoppedOrNotPublished() {
    var s = session
    s.active = false
    XCTAssertNil(s.currentToken(t0))
    s = session
    s.advertising = false
    XCTAssertNil(s.currentToken(t0))
  }

  func testPersistsAndRestores() {
    var s = session
    s.serverOffsetMs = -1_500
    XCTAssertEqual(Session.parse(s.serialize()), s)
    s.sharingUntilMs = nil
    XCTAssertEqual(Session.parse(s.serialize()), s)
    XCTAssertEqual(Session.parse("garbage"), Session())
  }

  func testPausedServesNoTokenButKeepsTheSession() {
    var paused = session
    paused.paused = true
    XCTAssertTrue(paused.isSharing(t0))
    XCTAssertFalse(paused.isLive(t0))
    XCTAssertNil(paused.currentToken(t0))
    XCTAssertEqual(Session.parse(paused.serialize()), paused)
    // The cut-off still applies while paused.
    XCTAssertFalse(paused.isSharing(t0 + 3 * slot))
  }
}
