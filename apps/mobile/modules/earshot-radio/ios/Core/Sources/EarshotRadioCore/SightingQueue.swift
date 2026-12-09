import Foundation

public struct Sighting: Equatable {
  public let token: String
  public let seenAtMs: Int64
  public var rssi: Int

  public init(token: String, seenAtMs: Int64, rssi: Int) {
    self.token = token
    self.seenAtMs = seenAtMs
    self.rssi = rssi
  }
}

/// Sightings waiting for TypeScript to resolve them (SPEC §5). One per token: the first-seen
/// server time and the strongest signal. A drained token is not queued again while it could
/// still be resolved.
public final class SightingQueue {
  private let maxAgeMs: Int64
  private var order: [String] = []
  private var queued: [String: Sighting] = [:]
  private var drained: [String: Int64] = [:]

  public init(maxAgeMs: Int64) { self.maxAgeMs = maxAgeMs }

  public var count: Int { queued.count }

  /// Returns true when this is a new sighting.
  @discardableResult
  public func add(token: String, seenAtMs: Int64, rssi: Int, own: Set<String>) -> Bool {
    if own.contains(token) || drained[token] != nil { return false }
    if var existing = queued[token] {
      if rssi > existing.rssi {
        existing.rssi = rssi
        queued[token] = existing
      }
      return false
    }
    queued[token] = Sighting(token: token, seenAtMs: seenAtMs, rssi: rssi)
    order.append(token)
    return true
  }

  public func drain(max: Int, nowMs: Int64) -> [Sighting] {
    expire(nowMs: nowMs)
    let take = Array(order.prefix(max))
    order.removeFirst(take.count)
    return take.compactMap { t in
      let s = queued.removeValue(forKey: t)
      if let s { drained[t] = s.seenAtMs }
      return s
    }
  }

  public func expire(nowMs: Int64) {
    for (t, s) in queued where nowMs - s.seenAtMs > maxAgeMs { queued[t] = nil }
    order = order.filter { queued[$0] != nil }
    drained = drained.filter { nowMs - $0.value <= maxAgeMs }
  }

  public func clear() {
    order = []
    queued = [:]
    drained = [:]
  }

  public func serialize() -> String {
    var lines = ["v1"]
    lines += order.compactMap { queued[$0] }.map { "q,\($0.token),\($0.seenAtMs),\($0.rssi)" }
    lines += drained.map { "d,\($0.key),\($0.value)" }
    return lines.joined(separator: "\n") + "\n"
  }

  public static func parse(_ text: String?, maxAgeMs: Int64) -> SightingQueue {
    let q = SightingQueue(maxAgeMs: maxAgeMs)
    guard let text else { return q }
    let lines = text.split(separator: "\n").map(String.init).filter { !$0.isEmpty }
    guard lines.first == "v1" else { return q }
    for line in lines.dropFirst() {
      let p = line.split(separator: ",").map(String.init)
      if p.count == 4, p[0] == "q", let at = Int64(p[2]), let rssi = Int(p[3]) {
        q.queued[p[1]] = Sighting(token: p[1], seenAtMs: at, rssi: rssi)
        q.order.append(p[1])
      } else if p.count == 3, p[0] == "d", let at = Int64(p[2]) {
        q.drained[p[1]] = at
      }
    }
    return q
  }
}
