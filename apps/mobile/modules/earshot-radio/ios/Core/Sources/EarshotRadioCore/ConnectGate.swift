import Foundation

/// Limits on the connection path (SPEC §5): one connection at a time, at most `maxPerMinute`
/// attempts per minute, one exchange per peripheral per slot, one retry.
public final class ConnectGate {
  private let maxPerMinute: Int
  private let slotMs: Int64
  private let retries: Int
  private var busy: String?
  private var attempts: [Int64] = []
  private var done: [String: Int64] = [:]  // key -> slot
  private var failures: [String: (slot: Int64, count: Int)] = [:]

  public init(maxPerMinute: Int, slotMs: Int64, retries: Int) {
    self.maxPerMinute = maxPerMinute
    self.slotMs = slotMs
    self.retries = retries
  }

  private func key(_ peripheral: String, _ nowMs: Int64) -> String { "\(peripheral)@\(nowMs / slotMs)" }

  public var isBusy: Bool { busy != nil }

  public func canConnect(_ peripheral: String, nowMs: Int64) -> Bool {
    if busy != nil { return false }
    attempts.removeAll { nowMs - $0 >= 60_000 }
    if attempts.count >= maxPerMinute { return false }
    let k = key(peripheral, nowMs)
    if done[k] != nil { return false }
    return (failures[k]?.count ?? 0) <= retries
  }

  public func begin(_ peripheral: String, nowMs: Int64) {
    busy = peripheral
    attempts.append(nowMs)
  }

  public func finish(_ peripheral: String, success: Bool, nowMs: Int64) {
    if busy == peripheral { busy = nil }
    let slot = nowMs / slotMs
    let k = key(peripheral, nowMs)
    if success {
      done[k] = slot
    } else {
      failures[k] = (slot, (failures[k]?.count ?? 0) + 1)
    }
    done = done.filter { $0.value >= slot }
    failures = failures.filter { $0.value.slot >= slot }
  }
}
