package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.guard.RecipientGuard
import dev.balraj.phoneagent.core.guard.SafetyPolicy
import dev.balraj.phoneagent.core.guard.SecretGuard
import dev.balraj.phoneagent.core.guard.TapClassifier
import dev.balraj.phoneagent.core.guard.TapInputs
import dev.balraj.phoneagent.core.guard.TapPolicy
import dev.balraj.phoneagent.core.screen.CompactNode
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

  /** Minimal JSON reader for the harness fixtures (org.json is a stub in plain JVM tests). */
  private class MiniJson(private val s: String) {
    private var i = 0
    private fun ws() { while (i < s.length && s[i].isWhitespace()) i++ }
    fun value(): Any? {
      ws()
      return when (s[i]) {
        '{' -> { i++; val m = LinkedHashMap<String, Any?>(); ws(); if (s[i] == '}') { i++; return m }
          while (true) { ws(); val k = str(); ws(); i++; m[k] = value(); ws(); if (s[i++] == '}') return m } }
        '[' -> { i++; val l = ArrayList<Any?>(); ws(); if (s[i] == ']') { i++; return l }
          while (true) { l += value(); ws(); if (s[i++] == ']') return l } }
        '"' -> str()
        't' -> { i += 4; true }
        'f' -> { i += 5; false }
        'n' -> { i += 4; null }
        else -> { val st = i; while (i < s.length && (s[i].isDigit() || s[i] in "-+.eE")) i++; s.substring(st, i).toDouble() }
      }
    }
    private fun str(): String {
      i++
      val sb = StringBuilder()
      while (s[i] != '"') {
        if (s[i] == '\\') { i++; when (s[i]) { 'n' -> sb.append('\n'); 't' -> sb.append('\t'); 'u' -> { sb.append(s.substring(i + 1, i + 5).toInt(16).toChar()); i += 4 }; else -> sb.append(s[i]) } } else sb.append(s[i])
        i++
      }
      i++
      return sb.toString()
    }
  }

  @Suppress("UNCHECKED_CAST")
  private fun fixture(name: String): Triple<String, Int, List<CompactNode>> {
    val m = MiniJson(javaClass.classLoader!!.getResource("$name.json")!!.readText(Charsets.UTF_8)).value() as Map<String, Any?>
    val nodes = (m["nodes"] as List<Map<String, Any?>>).map { n ->
      CompactNode(
        (n["i"] as Double).toInt(), n["id"] as String?, n["text"] as String?, n["desc"] as String?, n["cls"] as String?,
        (n["b"] as List<Double>).map { it.toInt() }.toIntArray(), (n["f"] as String?) ?: "",
      )
    }
    return Triple(m["pkg"] as String, (m["h"] as Double).toInt(), nodes)
  }

  @Test fun screenDecisionsMatchTheSharedTable() {
    val rows = table("tap-decisions.tsv")
    assertTrue(rows.size >= 25)
    checkAll("tap-decisions.tsv", rows, { r ->
      val (pkg, h, nodes) = fixture(r[0])
      val n = nodes[r[3].toInt()]
      val level = if (r[2] == "auto") "auto" else "ask"
      val policy = SafetyPolicy.fromMap(mapOf("levels" to mapOf("message" to level, "call" to level, "delete" to level)))
      val d = TapPolicy.decide(
        TapPolicy.Input(pkg, TapInputs.compactTargets(nodes, n).map { TapClassifier.classify(it, pkg) }, nodes, h, RecipientGuard.isNavigationControl(n.text, n.desc, n.id), r[1], policy, grantMatches = false),
      )
      when (d) {
        is TapPolicy.Decision.Block -> when {
          d.message == TapPolicy.PAYMENT_MESSAGE -> "payment"
          d.message.startsWith(TapPolicy.CONFIRM_MARKER) -> "ask"
          else -> "block"
        }
        is TapPolicy.Decision.Automatic -> "auto"
        else -> "allow"
      }
    }, { it[4] })
  }

  /** Same grid as the money-label sweep in tests/unit/guardCorpus.test.ts (review M5-round3). */
  @Test fun moneySweep() {
    val verbs = listOf("Send", "Pay", "Request", "Transfer", "Tip", "Gift", "Collect", "Donate", "bhejo", "bhej do", "भेजें", "भेजो", "दें")
    val amounts = listOf(
      "₹500", "₹ 500", "Rs 500", "Rs. 500", "INR 500", "500 rupees", "500 rs", "500/-", "500 /-", "₹५००", "५०० रुपये", "500 रुपये",
      "\$20", "USD 20", "20 USD", "€20", "£20", "2,000", "₹2,000", "5 lakh", "2k", "1.5k", "10 thousand", "2 crore", "5 लाख",
    )
    val templates = listOf(
      "{v} {a}", "{v} {a} to Mom", "{v} {a} to Rahul Sharma", "{v} {a} to Rahul Sharma now", "{v} {a} to Rahul Kumar Sharma right now",
      "Rahul ko {a} {v}", "Mom ko {a} {v} please", "राहुल को {a} {v}",
    )
    val missed = ArrayList<String>()
    for (v in verbs) for (a in amounts) for (t in templates) {
      val l = t.replace("{v}", v).replace("{a}", a)
      if (TapClassifier.classify(l, null, null).kind != TapClassifier.Kind.PAYMENT) missed += l
    }
    assertTrue("missed: $missed", missed.isEmpty())
  }
}
