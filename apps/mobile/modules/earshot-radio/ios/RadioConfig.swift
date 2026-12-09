import CoreBluetooth
import Foundation

/// Everything the radio needs, sent from TypeScript (packages/protocol) and persisted so a
/// background relaunch can answer before JavaScript loads. Native code defines no protocol constants.
struct RadioConfig: Codable {
  let serviceUuid: String
  let tokenCharUuid: String
  let helloCharUuid: String
  let payloadVersion: Int
  let payloadLength: Int
  let minRssi: Int
  let connectTimeoutMs: Double
  let maxConnectsPerMinute: Int
  let connectRetries: Int
  let slotMs: Double
  let sightingMaxAgeMs: Double

  var service: CBUUID { CBUUID(string: serviceUuid) }
  var tokenChar: CBUUID { CBUUID(string: tokenCharUuid) }
  var helloChar: CBUUID { CBUUID(string: helloCharUuid) }

  static func from(_ map: [String: Any]) throws -> RadioConfig {
    let data = try JSONSerialization.data(withJSONObject: map)
    return try JSONDecoder().decode(RadioConfig.self, from: data)
  }
}
