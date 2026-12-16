package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.guard.RecipientGuard
import dev.balraj.phoneagent.core.guard.SecretGuard
import dev.balraj.phoneagent.core.guard.TapClassifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The SAME tables as tests/unit/guardCorpus.test.ts (the TSV files in tests/shared, added as test resources
 * in build.gradle), so the native and JS guards cannot drift apart (review M4-round4 SHOULD-2).
 * Every row is checked; all mismatches are reported together.
 */
class GuardCorpusTest {
  private fun table(name: String): List<List<String>> {
    val text = javaClass.classLoader!!.getResource(name)!!.readText(Charsets.UTF_8)
    val rows = text.split('\n').filter { it.isNotEmpty() && !it.startsWith("#") }.map { line ->
      line.split('\t').map { cell -> Regex("\\\\u([0-9A-Fa-f]{4})").replace(cell) { it.groupValues[1].toInt(16).toChar().toString() } }
    }
    return rows.drop(1) // header
  }

  private fun checkAll(name: String, rows: List<List<String>>, actual: (List<String>) -> String, expected: (List<String>) -> String) {
    val bad = rows.mapNotNull { r -> actual(r).let { a -> if (a != expected(r)) "$r -> $a" else null } }
    assertTrue("$name: ${bad.size} of ${rows.size} rows differ:\n" + bad.joinToString("\n"), bad.isEmpty())
  }

  private fun col(r: List<String>, i: Int): String? = r.getOrNull(i)?.ifEmpty { null }

  @Test fun tapLabelsMatchTheSharedTable() {
    val rows = table("tap-labels.tsv")
    assertTrue("corpus too small: ${rows.size}", rows.size >= 200)
    checkAll("tap-labels.tsv", rows, { r -> TapClassifier.classify(col(r, 2), col(r, 3), col(r, 4), r.getOrNull(1) ?: "").label }, { it[0] })
  }

  @Test fun otpRedactionMatchesTheSharedTable() {
    checkAll("otp-redaction.tsv", table("otp-redaction.tsv"), { SecretGuard.redactCodes(it[0]) }, { it[1] })
  }

  @Test fun typingRulesMatchTheSharedTable() {
    checkAll("typing-cases.tsv", table("typing-cases.tsv"), { if (SecretGuard.typingRefusal(it[0], it[1]) != null) "block" else "allow" }, { it[2] })
  }

  @Test fun recipientRulesMatchTheSharedTable() {
    checkAll("recipient-cases.tsv", table("recipient-cases.tsv"), { RecipientGuard.status(it[0], col(it, 1)).key }, { it[2] })
  }

  @Test fun foldMatchesJs() {
    assertEquals(TapClassifier.fold("खरीदें"), TapClassifier.fold("ख़रीदें"))
    assertEquals(TapClassifier.fold("हटाएं"), TapClassifier.fold("हटाएँ"))
    assertEquals("send now", TapClassifier.fold("  Send ​NOW "))
    assertEquals("btn pay now", TapClassifier.idWords("btnPayNow"))
  }
}
