import CoreBluetooth
import Foundation
import UIKit

/// Process-wide radio state (SPEC §5, §9). The Core Bluetooth managers are created at launch,
/// before JavaScript, when a sharing session was active, so a background relaunch can answer a read
/// at once. Everything that must outlive JavaScript is persisted in Application Support.
final class RadioEngine: NSObject {
  static let shared = RadioEngine()

  private let queue = DispatchQueue(label: "earshot.radio")
  private var central: CBCentralManager?
  private var peripheralManager: CBPeripheralManager?
  private(set) var config: RadioConfig?
  private(set) var session = Session()
  private var sightings = SightingQueue(maxAgeMs: 7_200_000)
  private var gate: ConnectGate?
  private var serviceAdded = false
  private var isAdvertising = false
  private var isScanning = false
  private var connecting: CBPeripheral?
  private var connectTimer: DispatchWorkItem?
  private var connectRssi = 0
  private var readSucceeded = false
  private var hellos: [UUID: Int64] = [:]  // central -> slot of its accepted hello
  private var counters: [String: Double] = [:]
  private var lastError: String?
  private var lastWakeAt: Double?
  private var loaded = false

  /// Set by the Expo module while JavaScript is loaded.
  var onEvent: ((String, [String: Any]) -> Void)?

  private static let centralRestoreId = "earshot.central"
  private static let peripheralRestoreId = "earshot.peripheral"

  // MARK: persistence

  private lazy var dir: URL = {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let d = base.appendingPathComponent("earshot-radio", isDirectory: true)
    try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
    return d
  }()

  private func read(_ name: String) -> String? {
    try? String(contentsOf: dir.appendingPathComponent(name), encoding: .utf8)
  }

  private func write(_ name: String, _ text: String) {
    try? text.write(to: dir.appendingPathComponent(name), atomically: true, encoding: .utf8)
  }

  private func loadIfNeeded() {
    if loaded { return }
    loaded = true
    if let c = read("config").flatMap({ $0.data(using: .utf8) }) {
      config = try? JSONDecoder().decode(RadioConfig.self, from: c)
    }
    session = Session.parse(read("session"))
    sightings = SightingQueue.parse(read("sightings"), maxAgeMs: Int64(config?.sightingMaxAgeMs ?? 7_200_000))
    if let c = config { gate = ConnectGate(maxPerMinute: c.maxConnectsPerMinute, slotMs: Int64(c.slotMs), retries: c.connectRetries) }
  }

  private func saveSession() { write("session", session.serialize()) }
  private func saveSightings() { write("sightings", sightings.serialize()) }

  private func nowMs() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }
  private func count(_ k: String) { counters[k, default: 0] += 1 }

  // MARK: lifecycle

  /// Called from the app delegate at launch. Creates the managers only if a session was active,
  /// so the Bluetooth prompt never appears before the user starts sharing.
  func launch() {
    queue.async {
      self.loadIfNeeded()
      if self.session.active && self.config != nil { self.createManagers() }
    }
  }

  /// Force-quit ends Bluetooth relaunches: remember it so the app can say so (SPEC §5).
  func willTerminate() {
    queue.sync {
      if session.isSharing(nowMs()) { UserDefaults.standard.set(true, forKey: "earshot.terminatedWhileSharing") }
    }
  }

  func consumeTerminatedWhileSharing() -> Bool {
    let v = UserDefaults.standard.bool(forKey: "earshot.terminatedWhileSharing")
    UserDefaults.standard.removeObject(forKey: "earshot.terminatedWhileSharing")
    return v
  }

  private func createManagers() {
    if central == nil {
      central = CBCentralManager(
        delegate: self, queue: queue,
        options: [CBCentralManagerOptionRestoreIdentifierKey: Self.centralRestoreId])
    }
    if peripheralManager == nil {
      peripheralManager = CBPeripheralManager(
        delegate: self, queue: queue,
        options: [CBPeripheralManagerOptionRestoreIdentifierKey: Self.peripheralRestoreId])
    }
  }

  // MARK: commands from TypeScript

  func startSharing(config: RadioConfig, sharingUntil: Double?) {
    queue.async {
      self.loadIfNeeded()
      self.config = config
      self.gate = ConnectGate(maxPerMinute: config.maxConnectsPerMinute, slotMs: Int64(config.slotMs), retries: config.connectRetries)
      if let data = try? JSONEncoder().encode(config) { self.write("config", String(decoding: data, as: UTF8.self)) }
      self.session.active = true
      self.session.paused = false
      self.session.sharingUntilMs = sharingUntil.map { Int64($0) }
      self.saveSession()
      self.createManagers()
      self.refresh()
    }
  }

  func stopSharing() {
    queue.async {
      self.session.active = false
      self.session.advertising = false
      self.session.paused = false
      self.saveSession()
      self.refresh()
    }
  }

  func setTokens(_ tokens: [TokenEntry], offsetMs: Int64) {
    queue.async {
      self.session.tokens = tokens
      self.session.serverOffsetMs = offsetMs
      self.session = self.session.withoutExpired(self.nowMs())
      self.saveSession()
      self.refresh()
    }
  }

  func setPaused(_ paused: Bool) {
    queue.async {
      self.session.paused = paused
      self.saveSession()
      self.refresh()
    }
  }

  func setAdvertising(_ enabled: Bool) {
    queue.async {
      self.session.advertising = enabled
      self.saveSession()
      self.refresh()
    }
  }

  func drain(max: Int) -> [[String: Any]] {
    queue.sync {
      loadIfNeeded()
      let out = sightings.drain(max: max, nowMs: session.serverNow(nowMs()))
      saveSightings()
      return out.map { ["token": $0.token, "seenAt": Double($0.seenAtMs), "rssi": $0.rssi] }
    }
  }

  func inject(token: String, rssi: Int) {
    queue.async { self.addSighting(token, rssi: rssi) }
  }

  func wipe() {
    queue.sync {
      session = Session()
      sightings.clear()
      UserDefaults.standard.removeObject(forKey: "earshot.terminatedWhileSharing")
      saveSession()
      saveSightings()
      refresh()
    }
  }

  func state() -> [String: Any] {
    queue.sync {
      loadIfNeeded()
      let now = nowMs()
      let bt: String
      switch central?.state ?? .unknown {
      case .poweredOn: bt = "on"
      case .poweredOff: bt = "off"
      case .unauthorized: bt = "unauthorized"
      case .unsupported: bt = "unsupported"
      default: bt = central == nil ? "idle" : "unknown"
      }
      let auth: String
      switch CBManager.authorization {
      case .allowedAlways: auth = "granted"
      case .notDetermined: auth = "undetermined"
      default: auth = "denied"
      }
      sightings.expire(nowMs: session.serverNow(now))
      return [
        "bluetooth": bt,
        "permission": auth,
        "sharing": session.isSharing(now),
        "paused": session.paused,
        "sharingUntil": session.sharingUntilMs.map { Double($0) } as Any,
        "advertisingEnabled": session.advertising,
        "advertising": isAdvertising,
        "scanning": isScanning,
        "canAdvertise": true,
        "currentToken": session.currentToken(now)?.token as Any,
        "slotsCovered": session.slotsCovered(now),
        "queueSize": sightings.count,
        "serverOffsetMs": Double(session.serverOffsetMs),
        "lastError": lastError as Any,
        "lastWakeAt": lastWakeAt as Any,
        "counters": counters,
      ]
    }
  }

  // MARK: internals (on `queue`)

  private func payloadCodec() -> Payload? {
    config.map { Payload(version: UInt8($0.payloadVersion), length: $0.payloadLength) }
  }

  private func currentPayload() -> Data? {
    guard let token = session.currentToken(nowMs()) else { return nil }
    return payloadCodec()?.encode(token.token)
  }

  private func addSighting(_ token: String, rssi: Int) {
    let seen = session.serverNow(nowMs())
    guard sightings.add(token: token, seenAtMs: seen, rssi: rssi, own: session.ownTokens()) else { return }
    count("sightingsQueued")
    saveSightings()
    emit("sighting", ["token": token, "seenAt": Double(seen), "rssi": rssi])
  }

  private func emit(_ name: String, _ body: [String: Any]) {
    let cb = onEvent
    DispatchQueue.main.async { cb?(name, body) }
  }

  /// Every Bluetooth event in the background is a chance for JavaScript to run tick().
  private func wake(_ reason: String) {
    lastWakeAt = Date().timeIntervalSince1970 * 1000
    count("wakes")
    // Ask for a few seconds so tick() can finish (SPEC §5: a wake must fit in that time).
    DispatchQueue.main.async {
      guard UIApplication.shared.applicationState != .active else { return }
      var task: UIBackgroundTaskIdentifier = .invalid
      task = UIApplication.shared.beginBackgroundTask(withName: "earshot.tick") {
        UIApplication.shared.endBackgroundTask(task)
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 9) { UIApplication.shared.endBackgroundTask(task) }
    }
    emit("wake", ["reason": reason])
  }

  /// Applies the session: advertise, scan, or stop, according to sharing and sharingUntil.
  private func refresh() {
    // Paused: nothing is advertised, scanned or answered (SPEC §3 item 8).
    let sharing = session.isLive(nowMs())
    if let pm = peripheralManager, pm.state == .poweredOn {
      if sharing && !serviceAdded, let c = config {
        let service = CBMutableService(type: c.service, primary: true)
        service.characteristics = [
          // Value nil: every read reaches the app, so iOS wakes it to answer (SPEC §5).
          CBMutableCharacteristic(type: c.tokenChar, properties: [.read], value: nil, permissions: [.readable]),
          CBMutableCharacteristic(type: c.helloChar, properties: [.write], value: nil, permissions: [.writeable]),
        ]
        pm.add(service)
        serviceAdded = true
      }
      let shouldAdvertise = sharing && currentPayload() != nil
      if shouldAdvertise && !pm.isAdvertising, let c = config {
        pm.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [c.service]])
        count("advertisingStarts")
      } else if !shouldAdvertise && pm.isAdvertising {
        pm.stopAdvertising()
      }
      if !sharing && serviceAdded {
        pm.removeAllServices()
        serviceAdded = false
      }
      isAdvertising = shouldAdvertise
    }
    if let cm = central, cm.state == .poweredOn, let c = config {
      if sharing && !cm.isScanning {
        cm.scanForPeripherals(withServices: [c.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
      } else if !sharing && cm.isScanning {
        cm.stopScan()
      }
      isScanning = sharing
    }
    emit("stateChange", [:])
  }

  private func finishConnection(success: Bool) {
    guard let p = connecting else { return }
    connectTimer?.cancel()
    connectTimer = nil
    connecting = nil
    central?.cancelPeripheralConnection(p)
    gate?.finish(p.identifier.uuidString, success: success, nowMs: nowMs())
    if success { count("connectSuccesses") }
  }
}

// MARK: - Central: scanning and the connection path

extension RadioEngine: CBCentralManagerDelegate, CBPeripheralDelegate {
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if central.state != .poweredOn { isScanning = false }
    refresh()
  }

  func centralManager(_ central: CBCentralManager, willRestoreState dict: [String: Any]) {
    loadIfNeeded()
    wake("restore-central")
  }

  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any], rssi RSSI: NSNumber
  ) {
    guard let c = config, session.isLive(nowMs()), RSSI.intValue >= c.minRssi, RSSI.intValue < 0 else { return }
    count("scanResults")
    wake("discover")
    let serviceData = advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data]
    if let token = payloadCodec()?.decode(serviceData?[c.service]) {
      addSighting(token, rssi: RSSI.intValue)
      return
    }
    // No payload readable (another iPhone, or an Android phone seen while the screen is off).
    let id = peripheral.identifier.uuidString
    guard let gate, gate.canConnect(id, nowMs: nowMs()) else { return }
    gate.begin(id, nowMs: nowMs())
    count("connectAttempts")
    connecting = peripheral
    connectRssi = RSSI.intValue
    readSucceeded = false
    peripheral.delegate = self
    central.connect(peripheral)
    let timer = DispatchWorkItem { [weak self] in self?.finishConnection(success: false) }
    connectTimer = timer
    queue.asyncAfter(deadline: .now() + c.connectTimeoutMs / 1000, execute: timer)
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    peripheral.discoverServices(config.map { [$0.service] })
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    finishConnection(success: false)
  }

  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    if connecting == peripheral { finishConnection(success: readSucceeded) }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard let c = config, let s = peripheral.services?.first(where: { $0.uuid == c.service }) else {
      return finishConnection(success: false)
    }
    peripheral.discoverCharacteristics([c.tokenChar, c.helloChar], for: s)
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    guard let c = config, let ch = service.characteristics?.first(where: { $0.uuid == c.tokenChar }) else {
      return finishConnection(success: false)
    }
    peripheral.readValue(for: ch)
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
    guard let c = config, characteristic.uuid == c.tokenChar else { return }
    if error == nil, let token = payloadCodec()?.decode(characteristic.value) {
      addSighting(token, rssi: connectRssi)
      readSucceeded = true
    }
    // Write our own payload only when we have a published play (SPEC §5).
    if let mine = currentPayload(),
      let hello = characteristic.service?.characteristics?.first(where: { $0.uuid == c.helloChar })
    {
      peripheral.writeValue(mine, for: hello, type: .withResponse)
    } else {
      finishConnection(success: readSucceeded)
    }
  }

  func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
    finishConnection(success: readSucceeded)
  }
}

// MARK: - Peripheral: the GATT service

extension RadioEngine: CBPeripheralManagerDelegate {
  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    if peripheral.state != .poweredOn {
      serviceAdded = false
      isAdvertising = false
    }
    refresh()
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, willRestoreState dict: [String: Any]) {
    loadIfNeeded()
    serviceAdded = !((dict[CBPeripheralManagerRestoredStateServicesKey] as? [CBMutableService]) ?? []).isEmpty
    wake("restore-peripheral")
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didAdd service: CBService, error: Error?) {
    if let error { lastError = "add service: \(error.localizedDescription)" }
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveRead request: CBATTRequest) {
    wake("read")
    // Answered from the stored token table at the current time; refused after sharingUntil.
    guard let c = config, request.characteristic.uuid == c.tokenChar, let payload = currentPayload(),
      request.offset <= payload.count
    else {
      count("readsRefused")
      peripheral.respond(to: request, withResult: .readNotPermitted)
      refresh()
      return
    }
    request.value = payload.subdata(in: request.offset..<payload.count)
    count("readsServed")
    peripheral.respond(to: request, withResult: .success)
  }

  func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
    wake("write")
    guard let c = config, let first = requests.first else { return }
    let slot = nowMs() / Int64(c.slotMs)
    var accepted = false
    if requests.count == 1, first.characteristic.uuid == c.helloChar, first.offset == 0,
      session.isLive(nowMs()), hellos[first.central.identifier] != slot,
      let token = payloadCodec()?.decode(first.value)
    {
      // One hello per connecting phone per slot (iOS reports no per-connection disconnects).
      hellos[first.central.identifier] = slot
      hellos = hellos.filter { $0.value == slot }
      count("hellosReceived")
      addSighting(token, rssi: c.minRssi)
      accepted = true
    }
    peripheral.respond(to: first, withResult: accepted ? .success : .writeNotPermitted)
  }
}
