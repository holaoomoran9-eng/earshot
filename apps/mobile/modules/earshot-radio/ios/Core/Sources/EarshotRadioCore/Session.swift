import Foundation

public struct TokenEntry: Equatable {
  public let token: String
  public let validFromMs: Int64
  public let validToMs: Int64

  public init(token: String, validFromMs: Int64, validToMs: Int64) {
    self.token = token
    self.validFromMs = validFromMs
    self.validToMs = validToMs
  }
}

/// Sharing session state that must survive while JavaScript is not running (SPEC §9):
/// own tokens, server-time offset, the sharingUntil cut-off and whether a play is published.
/// Times in tokens and sharingUntil are server times; callers pass device time.
public struct Session: Equatable {
  public var active = false
  /// Server time in ms after which nothing is advertised or answered; nil = until turned off.
  public var sharingUntilMs: Int64?
  public var serverOffsetMs: Int64 = 0
  public var tokens: [TokenEntry] = []
  /// A play is published (or within its pause grace): advertise and answer reads.
  public var advertising = false
  /// Paused by the user: the session and its timer go on, but nothing is sent or received.
  public var paused = false

  public init(
    active: Bool = false, sharingUntilMs: Int64? = nil, serverOffsetMs: Int64 = 0,
    tokens: [TokenEntry] = [], advertising: Bool = false, paused: Bool = false
  ) {
    self.paused = paused
    self.active = active
    self.sharingUntilMs = sharingUntilMs
    self.serverOffsetMs = serverOffsetMs
    self.tokens = tokens
    self.advertising = advertising
  }

  public func serverNow(_ deviceNowMs: Int64) -> Int64 { deviceNowMs + serverOffsetMs }

  public func isSharing(_ deviceNowMs: Int64) -> Bool {
    guard active else { return false }
    guard let until = sharingUntilMs else { return true }
    return serverNow(deviceNowMs) < until
  }

  /// Sharing and not paused: the radio advertises, scans and answers.
  public func isLive(_ deviceNowMs: Int64) -> Bool { isSharing(deviceNowMs) && !paused }

  /// The token for the current slot, only while live with a published play.
  public func currentToken(_ deviceNowMs: Int64) -> TokenEntry? {
    guard isLive(deviceNowMs), advertising else { return nil }
    let t = serverNow(deviceNowMs)
    return tokens.first { t >= $0.validFromMs && t < $0.validToMs }
  }

  public func ownTokens() -> Set<String> { Set(tokens.map(\.token)) }

  public func slotsCovered(_ deviceNowMs: Int64) -> Int {
    let t = serverNow(deviceNowMs)
    return tokens.filter { $0.validToMs > t }.count
  }

  public func withoutExpired(_ deviceNowMs: Int64) -> Session {
    var s = self
    let t = serverNow(deviceNowMs)
    s.tokens = tokens.filter { $0.validToMs > t }
    return s
  }

  public func serialize() -> String {
    var lines = [
      "v1", "active=\(active)", "until=\(sharingUntilMs.map(String.init) ?? "-")",
      "offset=\(serverOffsetMs)", "advertising=\(advertising)", "paused=\(paused)",
    ]
    lines += tokens.map { "\($0.token),\($0.validFromMs),\($0.validToMs)" }
    return lines.joined(separator: "\n") + "\n"
  }

  public static func parse(_ text: String?) -> Session {
    guard let text else { return Session() }
    let lines = text.split(separator: "\n").map(String.init).filter { !$0.isEmpty }
    guard lines.first == "v1" else { return Session() }
    var s = Session()
    for line in lines.dropFirst() {
      if let eq = line.firstIndex(of: "=") {
        let k = String(line[..<eq])
        let v = String(line[line.index(after: eq)...])
        switch k {
        case "active": s.active = v == "true"
        case "until": s.sharingUntilMs = Int64(v)
        case "offset": s.serverOffsetMs = Int64(v) ?? 0
        case "advertising": s.advertising = v == "true"
        case "paused": s.paused = v == "true"
        default: break
        }
      } else {
        let p = line.split(separator: ",").map(String.init)
        if p.count == 3, let from = Int64(p[1]), let to = Int64(p[2]) {
          s.tokens.append(TokenEntry(token: p[0], validFromMs: from, validToMs: to))
        }
      }
    }
    return s
  }
}
