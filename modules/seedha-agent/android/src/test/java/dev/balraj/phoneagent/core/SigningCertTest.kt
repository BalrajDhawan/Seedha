package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.about.SigningCert
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SigningCertTest {
  @Test
  fun formatsLikeApksigner() {
    // SHA-256("abc") is a published test vector.
    assertEquals(
      "BA:78:16:BF:8F:01:CF:EA:41:41:40:DE:5D:AE:22:23:B0:03:61:A3:96:17:7A:9C:B4:10:FF:61:F2:00:15:AD",
      SigningCert.sha256Fingerprint("abc".toByteArray()),
    )
  }

  @Test
  fun alwaysThirtyTwoPairs() {
    val fp = SigningCert.sha256Fingerprint(ByteArray(0))
    assertTrue(Regex("^([0-9A-F]{2}:){31}[0-9A-F]{2}$").matches(fp))
  }
}
