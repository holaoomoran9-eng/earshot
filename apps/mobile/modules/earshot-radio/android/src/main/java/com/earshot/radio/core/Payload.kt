package com.earshot.radio.core

/**
 * The Bluetooth payload: one version byte, then the token. Version and length come from
 * TypeScript (packages/protocol); nothing here is a protocol constant.
 */
class Payload(private val version: Int, private val length: Int) {
  fun encode(tokenHex: String): ByteArray? {
    val token = Hex.decode(tokenHex) ?: return null
    if (token.size != length - 1) return null
    return byteArrayOf(version.toByte()) + token
  }

  /** Token hex for a valid payload; null for a wrong length or an unknown version. */
  fun decode(bytes: ByteArray?): String? {
    if (bytes == null || bytes.size != length) return null
    if ((bytes[0].toInt() and 0xff) != version) return null
    return Hex.encode(bytes.copyOfRange(1, bytes.size))
  }
}

object Hex {
  fun encode(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }

  fun decode(hex: String): ByteArray? {
    if (hex.length % 2 != 0 || !hex.all { it in '0'..'9' || it in 'a'..'f' }) return null
    return ByteArray(hex.length / 2) { i -> hex.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
  }
}
