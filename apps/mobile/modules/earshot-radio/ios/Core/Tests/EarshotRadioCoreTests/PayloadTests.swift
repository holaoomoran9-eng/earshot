import Foundation
import XCTest

@testable import EarshotRadioCore

/// Checks the Swift payload bytes against packages/protocol/test-vectors.json (SPEC §5).
final class PayloadTests: XCTestCase {
  // Version and length as TypeScript passes them (PROTOCOL_VERSION, PAYLOAD_BYTES).
  let payload = Payload(version: 0x01, length: 11)

  struct Vectors: Decodable {
    struct Valid: Decodable { let token: String; let payload: String }
    struct Invalid: Decodable { let bytes: String; let reason: String }
    let payloads: [Valid]
    let invalid: [Invalid]
  }

  func vectors() throws -> Vectors {
    // PayloadTests.swift -> EarshotRadioCoreTests -> Tests -> Core -> ios -> earshot-radio -> modules
    // -> mobile -> apps -> repository root
    var url = URL(fileURLWithPath: #filePath)
    for _ in 0..<9 { url.deleteLastPathComponent() }
    url.appendPathComponent("packages/protocol/test-vectors.json")
    return try JSONDecoder().decode(Vectors.self, from: Data(contentsOf: url))
  }

  func testEncodesAndDecodesEveryVector() throws {
    let v = try vectors()
    XCTAssertGreaterThanOrEqual(v.payloads.count, 3)
    for p in v.payloads {
      XCTAssertEqual(payload.encode(p.token), Hex.decode(p.payload))
      XCTAssertEqual(payload.decode(Hex.decode(p.payload)), p.token)
    }
  }

  func testRejectsEveryInvalidVector() throws {
    let v = try vectors()
    XCTAssertEqual(v.invalid.count, 3)
    for i in v.invalid { XCTAssertNil(payload.decode(Hex.decode(i.bytes)), i.reason) }
  }

  func testRefusesMalformedTokens() {
    XCTAssertNil(payload.encode("ABCDEF0123456789ABCD"))
    XCTAssertNil(payload.encode("0123"))
    XCTAssertNil(payload.decode(nil))
  }
}
