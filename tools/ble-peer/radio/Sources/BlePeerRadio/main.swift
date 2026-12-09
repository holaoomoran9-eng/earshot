import CoreBluetooth
import EarshotRadioCore
import Foundation

// Line protocol (JSON, one object per line).
// stdin:  {"cmd":"config", ...radio config...} | {"cmd":"start","sharingUntil":ms|null} | {"cmd":"stop"}
//         {"cmd":"tokens","tokens":[{token,validFrom,validTo}],"offsetMs":n} | {"cmd":"advertise","enabled":bool}
// stdout: {"event":"state",...} | {"event":"sighting","token","seenAt","rssi","via"} | {"event":"log","msg"}

struct Config: Decodable {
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
}

func emit(_ obj: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: obj) else { return }
  FileHandle.standardOutput.write(data + Data("\n".utf8))
}

func log(_ msg: String) { emit(["event": "log", "msg": msg]) }

final class MacRadio: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
  var config: Config?
  var session = Session()
  var gate: ConnectGate?
  var central: CBCentralManager!
  var peripheralManager: CBPeripheralManager!
  var serviceAdded = false
  var connecting: CBPeripheral?
  var connectTimer: DispatchWorkItem?
  var readOk = false
  var connectRssi = 0
  var hellos: [UUID: Int64] = [:]
  var counters: [String: Int] = [:]
  var scanRestartTimer: Timer?

  func nowMs() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }
  func count(_ k: String) { counters[k, default: 0] += 1 }
  var service: CBUUID { CBUUID(string: config!.serviceUuid) }
  var tokenChar: CBUUID { CBUUID(string: config!.tokenCharUuid) }
  var helloChar: CBUUID { CBUUID(string: config!.helloCharUuid) }
  var codec: Payload? { config.map { Payload(version: UInt8($0.payloadVersion), length: $0.payloadLength) } }

  func setUp() {
    central = CBCentralManager(delegate: self, queue: .main)
    peripheralManager = CBPeripheralManager(delegate: self, queue: .main)
  }

  func handle(_ line: String) {
    guard let data = line.data(using: .utf8),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let cmd = obj["cmd"] as? String
    else { return log("bad command: \(line)") }
    switch cmd {
    case "config":
      config = try? JSONDecoder().decode(Config.self, from: data)
      if let c = config { gate = ConnectGate(maxPerMinute: c.maxConnectsPerMinute, slotMs: Int64(c.slotMs), retries: c.connectRetries) }
    case "start":
      session.active = true
      session.sharingUntilMs = (obj["sharingUntil"] as? Double).map { Int64($0) }
    case "stop":
      session.active = false
      session.advertising = false
    case "tokens":
      let list = (obj["tokens"] as? [[String: Any]]) ?? []
      session.tokens = list.compactMap { t in
        guard let tok = t["token"] as? String, let f = t["validFrom"] as? Double, let to = t["validTo"] as? Double else { return nil }
        return TokenEntry(token: tok, validFromMs: Int64(f), validToMs: Int64(to))
      }
      session.serverOffsetMs = Int64((obj["offsetMs"] as? Double) ?? 0)
    case "advertise":
      session.advertising = (obj["enabled"] as? Bool) ?? false
    default:
      log("unknown command \(cmd)")
    }
    refresh()
  }

  func currentPayload() -> Data? {
    guard let t = session.currentToken(nowMs()) else { return nil }
    return codec?.encode(t.token)
  }

  func refresh() {
    let sharing = session.isSharing(nowMs()) && config != nil
    if peripheralManager.state == .poweredOn, config != nil {
      if sharing && !serviceAdded {
        let s = CBMutableService(type: service, primary: true)
        s.characteristics = [
          CBMutableCharacteristic(type: tokenChar, properties: [.read], value: nil, permissions: [.readable]),
          CBMutableCharacteristic(type: helloChar, properties: [.write], value: nil, permissions: [.writeable]),
        ]
        peripheralManager.add(s)
        serviceAdded = true
      }
      let adv = sharing && currentPayload() != nil
      if adv && !peripheralManager.isAdvertising {
        peripheralManager.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [service]])
        count("advertisingStarts")
      } else if !adv && peripheralManager.isAdvertising {
        peripheralManager.stopAdvertising()
      }
      if !sharing && serviceAdded {
        peripheralManager.removeAllServices()
        serviceAdded = false
      }
    }
    if central.state == .poweredOn, config != nil {
      if sharing && !central.isScanning { startScan() }
      if !sharing && central.isScanning { central.stopScan() }
    }
    emitState()
  }

  func startScan() {
    // Duplicates on, so a phone whose token changed is reported again; dedupe happens in the queue.
    central.scanForPeripherals(withServices: [service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
  }

  func emitState() {
    emit([
      "event": "state",
      "bluetooth": central.state == .poweredOn ? "on" : (central.state == .unauthorized ? "unauthorized" : "off"),
      "sharing": session.isSharing(nowMs()),
      "advertising": peripheralManager.isAdvertising,
      "scanning": central.isScanning,
      "currentToken": session.currentToken(nowMs())?.token as Any,
      "slotsCovered": session.slotsCovered(nowMs()),
      "counters": counters,
    ])
  }

  func sighting(_ token: String, rssi: Int, via: String) {
    if session.ownTokens().contains(token) { return }
    emit(["event": "sighting", "token": token, "seenAt": Double(session.serverNow(nowMs())), "rssi": rssi, "via": via])
  }

  // MARK: central

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    log("central state \(central.state.rawValue)")
    refresh()
  }

  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber
  ) {
    guard let c = config, session.isSharing(nowMs()), RSSI.intValue >= c.minRssi, RSSI.intValue < 0 else { return }
    count("scanResults")
    let sd = advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data]
    if let token = codec?.decode(sd?[service]) { return sighting(token, rssi: RSSI.intValue, via: "broadcast") }
    let id = peripheral.identifier.uuidString
    guard let gate, gate.canConnect(id, nowMs: nowMs()) else { return }
    gate.begin(id, nowMs: nowMs())
    count("connectAttempts")
    log("connecting to \(id.prefix(8)) rssi \(RSSI)")
    connecting = peripheral
    connectRssi = RSSI.intValue
    readOk = false
    peripheral.delegate = self
    central.connect(peripheral)
    let t = DispatchWorkItem { [weak self] in
      log("connection timed out")
      self?.finish(false)
    }
    connectTimer = t
    DispatchQueue.main.asyncAfter(deadline: .now() + c.connectTimeoutMs / 1000, execute: t)
  }

  func finish(_ ok: Bool) {
    guard let p = connecting else { return }
    connectTimer?.cancel()
    connecting = nil
    central.cancelPeripheralConnection(p)
    gate?.finish(p.identifier.uuidString, success: ok, nowMs: nowMs())
    if ok { count("connectSuccesses") }
    emitState()
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    peripheral.discoverServices([service])
  }

  func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
    log("connect failed: \(error?.localizedDescription ?? "?")")
    finish(false)
  }

  func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
    if connecting == peripheral { finish(readOk) }
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard let s = peripheral.services?.first(where: { $0.uuid == service }) else { return finish(false) }
    peripheral.discoverCharacteristics([tokenChar, helloChar], for: s)
  }

  func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    guard let ch = s.characteristics?.first(where: { $0.uuid == tokenChar }) else { return finish(false) }
    peripheral.readValue(for: ch)
  }

  func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor ch: CBCharacteristic, error: Error?) {
    if let error { log("read refused: \(error.localizedDescription)") }
    if error == nil, let token = codec?.decode(ch.value) {
      readOk = true
      sighting(token, rssi: connectRssi, via: "read")
    }
    if let mine = currentPayload(), let hello = ch.service?.characteristics?.first(where: { $0.uuid == helloChar }) {
      peripheral.writeValue(mine, for: hello, type: .withResponse)
    } else {
      finish(readOk)
    }
  }

  func peripheral(_ peripheral: CBPeripheral, didWriteValueFor ch: CBCharacteristic, error: Error?) {
    log(error == nil ? "hello written" : "hello refused: \(error!.localizedDescription)")
    finish(readOk)
  }

  // MARK: peripheral

  func peripheralManagerDidUpdateState(_ p: CBPeripheralManager) {
    log("peripheral state \(p.state.rawValue)")
    if p.state != .poweredOn { serviceAdded = false }
    refresh()
  }

  func peripheralManager(_ p: CBPeripheralManager, didReceiveRead request: CBATTRequest) {
    guard request.characteristic.uuid == tokenChar, let payload = currentPayload(), request.offset <= payload.count else {
      count("readsRefused")
      return p.respond(to: request, withResult: .readNotPermitted)
    }
    request.value = payload.subdata(in: request.offset..<payload.count)
    count("readsServed")
    log("token read by \(request.central.identifier.uuidString.prefix(8))")
    p.respond(to: request, withResult: .success)
  }

  func peripheralManager(_ p: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
    guard let c = config, let first = requests.first else { return }
    let slot = nowMs() / Int64(c.slotMs)
    var ok = false
    if requests.count == 1, first.characteristic.uuid == helloChar, first.offset == 0, session.isSharing(nowMs()),
      hellos[first.central.identifier] != slot, let token = codec?.decode(first.value)
    {
      hellos[first.central.identifier] = slot
      count("hellosReceived")
      sighting(token, rssi: c.minRssi, via: "hello")
      ok = true
    }
    p.respond(to: first, withResult: ok ? .success : .writeNotPermitted)
  }
}

let radio = MacRadio()
radio.setUp()

// Slot boundaries: restart advertising state so a new token is served; also re-report state.
Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in radio.refresh() }

// Read commands from stdin on a background thread; handle them on the main queue.
Thread.detachNewThread {
  while let line = readLine() {
    DispatchQueue.main.async { radio.handle(line) }
  }
  exit(0)
}

RunLoop.main.run()
