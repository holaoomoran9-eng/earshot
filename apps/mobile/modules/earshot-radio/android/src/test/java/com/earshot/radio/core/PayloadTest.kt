package com.earshot.radio.core

import java.io.File
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Checks the Kotlin payload bytes against packages/protocol/test-vectors.json (SPEC §5). */
class PayloadTest {
  private val vectors: String =
    File(System.getProperty("earshot.vectors") ?: error("earshot.vectors not set")).readText()

  // Version and length as TypeScript passes them (PROTOCOL_VERSION, PAYLOAD_BYTES).
  private val payload = Payload(version = 0x01, length = 11)

  private fun field(block: String, name: String): String? =
    Regex("\"$name\"\\s*:\\s*\"([^\"]*)\"").find(block)?.groupValues?.get(1)

  private fun blocks(array: String): List<String> {
    val body = Regex("\"$array\"\\s*:\\s*\\[(.*?)]", RegexOption.DOT_MATCHES_ALL).find(vectors)!!.groupValues[1]
    return Regex("\\{[^}]*}").findAll(body).map { it.value }.toList()
  }

  @Test
  fun encodesEveryVector() {
    val valid = blocks("payloads")
    assertTrue("at least three vectors", valid.size >= 3)
    for (b in valid) {
      val token = field(b, "token")!!
      assertArrayEquals(Hex.decode(field(b, "payload")!!), payload.encode(token))
    }
  }

  @Test
  fun decodesEveryVector() {
    for (b in blocks("payloads")) {
      assertEquals(field(b, "token"), payload.decode(Hex.decode(field(b, "payload")!!)))
    }
  }

  @Test
  fun rejectsEveryInvalidVector() {
    val invalid = blocks("invalid")
    assertEquals(3, invalid.size)
    for (b in invalid) assertNull(field(b, "reason"), payload.decode(Hex.decode(field(b, "bytes")!!)))
  }

  @Test
  fun refusesMalformedTokens() {
    assertNull(payload.encode("ABCDEF0123456789ABCD"))
    assertNull(payload.encode("0123"))
    assertNull(payload.decode(null))
  }
}
