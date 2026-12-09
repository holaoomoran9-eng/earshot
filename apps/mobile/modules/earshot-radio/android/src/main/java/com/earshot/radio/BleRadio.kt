package com.earshot.radio

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid

/**
 * Advertising, scanning, the GATT server and the connection path (SPEC §5). Runs on the main
 * looper inside the foreground service. Every call needs the Nearby devices permission, which the
 * service checks before starting this class.
 */
@SuppressLint("MissingPermission")
class BleRadio(private val context: Context, private val config: RadioConfig) {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(BluetoothManager::class.java)
  private val adapter: BluetoothAdapter? = manager?.adapter
  private val serviceUuid = ParcelUuid(config.serviceUuid)
  private var gattServer: BluetoothGattServer? = null
  private var running = false
  private var advertisedPayload: ByteArray? = null
  private val helloWritten = HashSet<String>()
  private val scanStarts = ArrayDeque<Long>()

  fun start() {
    if (running || adapter?.isEnabled != true) return
    running = true
    RadioEngine.canAdvertise = adapter.isMultipleAdvertisementSupported
    openGattServer()
    startScan()
    refreshAdvertising()
    handler.postDelayed(scanRestart, config.scanRestartMs)
  }

  fun stop() {
    running = false
    handler.removeCallbacksAndMessages(null)
    stopAdvertising()
    stopScan()
    gattServer?.close()
    gattServer = null
    activeGatt?.close()
    activeGatt = null
    helloWritten.clear()
  }

  // ---------------------------------------------------------------- advertising

  private val advertiseCallback = object : AdvertiseCallback() {
    override fun onStartSuccess(settingsInEffect: AdvertiseSettings?) {
      RadioEngine.advertising = true
      RadioEngine.count("advertisingStarts")
      RadioEngine.notifyState()
    }

    override fun onStartFailure(errorCode: Int) {
      RadioEngine.advertising = false
      RadioEngine.lastError = "advertise failed: $errorCode"
      RadioEngine.notifyState()
    }
  }

  private val slotBoundary = Runnable { refreshAdvertising() }

  /**
   * Advertises the current payload, or stops when there is none. Called on start, when the
   * session changes, and at each slot boundary: restarting lets Android pick a new random address,
   * so address and token change together (SPEC §5).
   */
  fun refreshAdvertising() {
    handler.removeCallbacks(slotBoundary)
    if (!running) return
    val payload = RadioEngine.currentPayload()
    val advertiser = adapter?.bluetoothLeAdvertiser
    if (payload == null || !RadioEngine.canAdvertise || advertiser == null) {
      stopAdvertising()
    } else if (!payload.contentEquals(advertisedPayload)) {
      stopAdvertising()
      val settings = AdvertiseSettings.Builder()
        .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
        .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
        .setConnectable(true)
        .setTimeout(0)
        .build()
      val data = AdvertiseData.Builder()
        .addServiceUuid(serviceUuid)
        .setIncludeDeviceName(false)
        .setIncludeTxPowerLevel(false)
        .build()
      val scanResponse = AdvertiseData.Builder()
        .addServiceData(serviceUuid, payload)
        .setIncludeDeviceName(false)
        .setIncludeTxPowerLevel(false)
        .build()
      advertisedPayload = payload
      advertiser.startAdvertising(settings, data, scanResponse, advertiseCallback)
    }
    val now = System.currentTimeMillis()
    val boundary = RadioEngine.session.nextBoundaryDeviceMs(now)
    val until = RadioEngine.session.sharingUntilMs?.minus(RadioEngine.session.serverOffsetMs)
    val next = listOfNotNull(boundary, until).filter { it > now }.minOrNull()
    if (next != null) handler.postDelayed(slotBoundary, next - now + 50)
  }

  private fun stopAdvertising() {
    if (advertisedPayload != null) adapter?.bluetoothLeAdvertiser?.stopAdvertising(advertiseCallback)
    advertisedPayload = null
    if (RadioEngine.advertising) {
      RadioEngine.advertising = false
      RadioEngine.notifyState()
    }
  }

  // ---------------------------------------------------------------- scanning

  private val scanCallback = object : ScanCallback() {
    override fun onScanResult(callbackType: Int, result: ScanResult) = handleScanResult(result)

    override fun onBatchScanResults(results: MutableList<ScanResult>) = results.forEach(::handleScanResult)

    override fun onScanFailed(errorCode: Int) {
      RadioEngine.scanning = false
      RadioEngine.lastError = "scan failed: $errorCode"
      RadioEngine.notifyState()
    }
  }

  private val scanRestart = object : Runnable {
    override fun run() {
      // A scan running longer than about 30 minutes is downgraded: restart every 25 (SPEC §5).
      stopScan()
      startScan()
      RadioEngine.count("scanRestarts")
      handler.postDelayed(this, config.scanRestartMs)
    }
  }

  private fun startScan() {
    val scanner = adapter?.bluetoothLeScanner ?: return
    // Android silently ignores a 6th scan start within 30 s: never exceed 5 (SPEC §5).
    val now = System.currentTimeMillis()
    while (scanStarts.isNotEmpty() && now - scanStarts.first() > 30_000) scanStarts.removeFirst()
    if (scanStarts.size >= 5) {
      RadioEngine.lastError = "scan start skipped: 5 starts in 30 s"
      return
    }
    scanStarts.addLast(now)
    val filter = ScanFilter.Builder().setServiceUuid(serviceUuid).build()
    val settings = ScanSettings.Builder()
      .setScanMode(ScanSettings.SCAN_MODE_BALANCED)
      .setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES)
      .setLegacy(true)
      .build()
    scanner.startScan(listOf(filter), settings, scanCallback)
    RadioEngine.scanning = true
    RadioEngine.notifyState()
  }

  private fun stopScan() {
    if (adapter?.isEnabled == true) adapter.bluetoothLeScanner?.stopScan(scanCallback)
    RadioEngine.scanning = false
  }

  private fun handleScanResult(result: ScanResult) {
    if (result.rssi < config.minRssi) return
    RadioEngine.count("scanResults")
    val data = result.scanRecord?.getServiceData(serviceUuid)
    val token = RadioEngine.payload()?.decode(data)
    if (token != null) {
      RadioEngine.addSighting(token, result.rssi)
    } else {
      // No payload in the broadcast (an iPhone): fetch it over a short connection.
      connect(result.device, result.rssi)
    }
  }

  // ---------------------------------------------------------------- connection path (client)

  private var activeGatt: BluetoothGatt? = null

  private fun connect(device: BluetoothDevice, rssi: Int) {
    val gate = RadioEngine.gate ?: return
    val id = device.address
    val now = System.currentTimeMillis()
    if (!gate.canConnect(id, now)) return
    gate.begin(id, now)
    RadioEngine.count("connectAttempts")
    var finished = false
    lateinit var timeout: Runnable

    fun finish(gatt: BluetoothGatt?, success: Boolean) {
      if (finished) return
      finished = true
      handler.removeCallbacks(timeout)
      gatt?.disconnect()
      gatt?.close()
      if (activeGatt == gatt) activeGatt = null
      gate.finish(id, success, System.currentTimeMillis())
      if (success) RadioEngine.count("connectSuccesses")
    }

    val callback = object : BluetoothGattCallback() {
      override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
        handler.post {
          if (newState == BluetoothProfile.STATE_CONNECTED) gatt.discoverServices()
          else finish(gatt, false)
        }
      }

      override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
        handler.post {
          val ch = gatt.getService(config.serviceUuid)?.getCharacteristic(config.tokenCharUuid)
          if (ch == null || !gatt.readCharacteristic(ch)) finish(gatt, false)
        }
      }

      override fun onCharacteristicRead(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray,
        status: Int,
      ) {
        handler.post { onTokenRead(gatt, if (status == BluetoothGatt.GATT_SUCCESS) value else null) }
      }

      @Deprecated("Called below API 33")
      override fun onCharacteristicRead(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
        @Suppress("DEPRECATION")
        val value = characteristic.value
        handler.post { onTokenRead(gatt, if (status == BluetoothGatt.GATT_SUCCESS) value else null) }
      }

      private fun onTokenRead(gatt: BluetoothGatt, value: ByteArray?) {
        val token = RadioEngine.payload()?.decode(value)
        if (token != null) RadioEngine.addSighting(token, rssi)
        // Write our own payload only when we have a published play (SPEC §5).
        val mine = RadioEngine.currentPayload()
        val hello = gatt.getService(config.serviceUuid)?.getCharacteristic(config.helloCharUuid)
        if (mine == null || hello == null || !writeHello(gatt, hello, mine)) finish(gatt, token != null)
        else succeededRead = token != null
      }

      private var succeededRead = false

      override fun onCharacteristicWrite(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
        handler.post { finish(gatt, succeededRead) }
      }
    }

    timeout = Runnable { finish(activeGatt, false) }
    handler.postDelayed(timeout, config.connectTimeoutMs)
    activeGatt = device.connectGatt(context, false, callback, BluetoothDevice.TRANSPORT_LE)
  }

  private fun writeHello(gatt: BluetoothGatt, ch: BluetoothGattCharacteristic, value: ByteArray): Boolean =
    if (Build.VERSION.SDK_INT >= 33) {
      gatt.writeCharacteristic(ch, value, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothGatt.GATT_SUCCESS
    } else {
      @Suppress("DEPRECATION")
      ch.value = value
      ch.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
      @Suppress("DEPRECATION")
      gatt.writeCharacteristic(ch)
    }

  // ---------------------------------------------------------------- GATT server

  private val serverCallback = object : BluetoothGattServerCallback() {
    override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
      if (newState == BluetoothProfile.STATE_DISCONNECTED) handler.post { helloWritten.remove(device.address) }
    }

    override fun onCharacteristicReadRequest(
      device: BluetoothDevice,
      requestId: Int,
      offset: Int,
      characteristic: BluetoothGattCharacteristic,
    ) {
      // Answered from the stored token table at the current time; never cached (SPEC §5).
      val payload = if (characteristic.uuid == config.tokenCharUuid) RadioEngine.currentPayload() else null
      val server = gattServer ?: return
      if (payload == null || offset > payload.size) {
        RadioEngine.count("readsRefused")
        server.sendResponse(device, requestId, BluetoothGatt.GATT_READ_NOT_PERMITTED, offset, null)
      } else {
        RadioEngine.count("readsServed")
        server.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, payload.copyOfRange(offset, payload.size))
      }
    }

    override fun onCharacteristicWriteRequest(
      device: BluetoothDevice,
      requestId: Int,
      characteristic: BluetoothGattCharacteristic,
      preparedWrite: Boolean,
      responseNeeded: Boolean,
      offset: Int,
      value: ByteArray?,
    ) {
      val server = gattServer ?: return
      val token =
        if (characteristic.uuid == config.helloCharUuid && !preparedWrite && offset == 0 &&
          RadioEngine.session.isSharing(System.currentTimeMillis()) &&
          helloWritten.add(device.address)
        ) RadioEngine.payload()?.decode(value) else null
      if (token != null) {
        RadioEngine.count("hellosReceived")
        RadioEngine.addSighting(token, config.minRssi)
      }
      if (responseNeeded) {
        val status = if (token != null) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_WRITE_NOT_PERMITTED
        server.sendResponse(device, requestId, status, offset, null)
      }
    }
  }

  private fun openGattServer() {
    val server = manager?.openGattServer(context, serverCallback) ?: return
    val service = BluetoothGattService(config.serviceUuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)
    service.addCharacteristic(
      BluetoothGattCharacteristic(
        config.tokenCharUuid,
        BluetoothGattCharacteristic.PROPERTY_READ,
        BluetoothGattCharacteristic.PERMISSION_READ,
      ),
    )
    service.addCharacteristic(
      BluetoothGattCharacteristic(
        config.helloCharUuid,
        BluetoothGattCharacteristic.PROPERTY_WRITE,
        BluetoothGattCharacteristic.PERMISSION_WRITE,
      ),
    )
    server.addService(service)
    gattServer = server
  }
}
