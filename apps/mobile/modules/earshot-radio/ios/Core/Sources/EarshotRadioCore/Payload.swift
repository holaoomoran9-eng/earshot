import Foundation

/// The Bluetooth payload: one version byte, then the token. Version and length come from
/// TypeScript (packages/protocol); nothing here is a protocol constant.
public struct Payload {
  public let version: UInt8
  public let length: Int

  public init(version: UInt8, length: Int) {
    self.version = version
    self.length = length
  }

  public func encode(_ tokenHex: String) -> Data? {
    guard let token = Hex.decode(tokenHex), token.count == length - 1 else { return nil }
    return Data([version]) + token
  }

  /// Token hex for a valid payload; nil for a wrong length or an unknown version.
  public func decode(_ bytes: Data?) -> String? {
    guard let bytes, bytes.count == length, bytes.first == version else { return nil }
    return Hex.encode(bytes.dropFirst())
  }
}

public enum Hex {
  public static func encode<D: DataProtocol>(_ bytes: D) -> String {
    bytes.map { String(format: "%02x", $0) }.joined()
  }

  public static func decode(_ hex: String) -> Data? {
    let chars = Array(hex.utf8)
    guard chars.count % 2 == 0,
      chars.allSatisfy({ ($0 >= 48 && $0 <= 57) || ($0 >= 97 && $0 <= 102) })
    else { return nil }
    var out = Data(capacity: chars.count / 2)
    var i = 0
    while i < chars.count {
      out.append(UInt8(String(bytes: chars[i..<i + 2], encoding: .ascii)!, radix: 16)!)
      i += 2
    }
    return out
  }
}
