import XCTest

@testable import EarshotRadioCore

final class ConnectGateTests: XCTestCase {
  let slot: Int64 = 900_000

  func testLimits() {
    let g = ConnectGate(maxPerMinute: 6, slotMs: slot, retries: 1)
    g.begin("p0", nowMs: 0)
    XCTAssertFalse(g.canConnect("p1", nowMs: 1), "one at a time")
    g.finish("p0", success: true, nowMs: 2)
    XCTAssertFalse(g.canConnect("p0", nowMs: 3), "one exchange per slot")
    for i in 1..<6 {
      g.begin("p\(i)", nowMs: Int64(i))
      g.finish("p\(i)", success: true, nowMs: Int64(i))
    }
    XCTAssertFalse(g.canConnect("p9", nowMs: 10_000), "six per minute")
    XCTAssertTrue(g.canConnect("p9", nowMs: 60_006))
    XCTAssertTrue(g.canConnect("p0", nowMs: slot), "next slot")
  }

  func testOneRetry() {
    let g = ConnectGate(maxPerMinute: 6, slotMs: slot, retries: 1)
    g.begin("p", nowMs: 0)
    g.finish("p", success: false, nowMs: 1)
    XCTAssertTrue(g.canConnect("p", nowMs: 2))
    g.begin("p", nowMs: 2)
    g.finish("p", success: false, nowMs: 3)
    XCTAssertFalse(g.canConnect("p", nowMs: 4))
  }
}
