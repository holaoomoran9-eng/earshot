import XCTest

@testable import EarshotRadioCore

final class SightingQueueTests: XCTestCase {
  let twoHours: Int64 = 7_200_000
  let a = "aaaaaaaaaaaaaaaaaaaa"
  let b = "bbbbbbbbbbbbbbbbbbbb"

  func testKeepsFirstTimeAndStrongestSignal() {
    let q = SightingQueue(maxAgeMs: twoHours)
    XCTAssertTrue(q.add(token: a, seenAtMs: 1_000, rssi: -80, own: []))
    XCTAssertFalse(q.add(token: a, seenAtMs: 2_000, rssi: -60, own: []))
    XCTAssertEqual(q.drain(max: 20, nowMs: 3_000), [Sighting(token: a, seenAtMs: 1_000, rssi: -60)])
  }

  func testIgnoresOwnTokensAndDrainedTokens() {
    let q = SightingQueue(maxAgeMs: twoHours)
    XCTAssertFalse(q.add(token: a, seenAtMs: 0, rssi: -50, own: [a]))
    q.add(token: b, seenAtMs: 0, rssi: -50, own: [])
    _ = q.drain(max: 20, nowMs: 0)
    XCTAssertFalse(q.add(token: b, seenAtMs: 10, rssi: -50, own: []))
  }

  func testDrainsInOrderUpToMaxAndExpires() {
    let q = SightingQueue(maxAgeMs: twoHours)
    for i in 0..<25 { q.add(token: String(format: "%020x", i), seenAtMs: Int64(i), rssi: -70, own: []) }
    XCTAssertEqual(q.drain(max: 20, nowMs: 100).count, 20)
    XCTAssertEqual(q.drain(max: 20, nowMs: twoHours + 30).count, 0, "older than the window")
  }

  func testPersistsAndRestores() {
    let q = SightingQueue(maxAgeMs: twoHours)
    q.add(token: a, seenAtMs: 1_000, rssi: -70, own: [])
    q.add(token: b, seenAtMs: 2_000, rssi: -65, own: [])
    _ = q.drain(max: 1, nowMs: 2_000)
    let r = SightingQueue.parse(q.serialize(), maxAgeMs: twoHours)
    XCTAssertFalse(r.add(token: a, seenAtMs: 3_000, rssi: -70, own: []))
    XCTAssertEqual(r.drain(max: 20, nowMs: 3_000), [Sighting(token: b, seenAtMs: 2_000, rssi: -65)])
  }
}
