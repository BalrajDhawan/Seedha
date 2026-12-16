package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.loopback.LoopbackHttp
import dev.balraj.phoneagent.core.loopback.LoopbackHttp.Verdict
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LoopbackHttpTest {
  private val port = 1455
  private val path = "/auth/callback"
  private val state = "s3cr3t-state"

  private fun req(target: String, host: String = "127.0.0.1:1455", method: String = "GET") =
    LoopbackHttp.parseHead("$method $target HTTP/1.1\r\nHost: $host\r\nUser-Agent: test")

  @Test
  fun acceptsValidCallbackAndDecodesQuery() {
    val v = LoopbackHttp.evaluate(req("$path?code=abc%2F1&state=$state&client_id=app_123"), port, path, state)
    assertTrue(v is Verdict.Accept)
    val q = (v as Verdict.Accept).query
    assertEquals("abc/1", q["code"])
    assertEquals("app_123", q["client_id"])
  }

  @Test
  fun rejectsWrongState() {
    assertEquals(Verdict.Reject(400, "state"), LoopbackHttp.evaluate(req("$path?code=a&state=other"), port, path, state))
    assertEquals(Verdict.Reject(400, "state"), LoopbackHttp.evaluate(req("$path?code=a"), port, path, state))
    assertEquals(Verdict.Reject(400, "state"), LoopbackHttp.evaluate(req("$path?code=a&state="), port, path, ""))
  }

  @Test
  fun rejectsOtherHostsPathsAndMethods() {
    assertEquals(Verdict.Reject(400, "host"), LoopbackHttp.evaluate(req("$path?state=$state", host = "evil.example:1455"), port, path, state))
    assertEquals(Verdict.Reject(400, "host"), LoopbackHttp.evaluate(req("$path?state=$state", host = "localhost:1455"), port, path, state))
    assertEquals(Verdict.Reject(404, "path"), LoopbackHttp.evaluate(req("/other?state=$state"), port, path, state))
    assertEquals(Verdict.Reject(405, "method"), LoopbackHttp.evaluate(req("$path?state=$state", method = "POST"), port, path, state))
    assertEquals(Verdict.Reject(400, "bad_request"), LoopbackHttp.evaluate(null, port, path, state))
  }

  @Test
  fun firstValueWinsForRepeatedParameters() {
    val q = LoopbackHttp.parseQuery("/x?state=a&state=b&code=1")
    assertEquals("a", q["state"])
  }

  @Test
  fun malformedHeadsAreRejected() {
    assertNull(LoopbackHttp.parseHead("GARBAGE"))
    assertNull(LoopbackHttp.parseHead("GET / HTTP/1.1\r\nno-colon-header"))
    assertNull(LoopbackHttp.parseHead(""))
  }

  @Test
  fun pagesEscapeTextAndOnlyLinkToAppSchemes() {
    val page = LoopbackHttp.page("<b>", "a & b", "phoneagent://ai")
    assertTrue(page.contains("&lt;b&gt;"))
    assertTrue(page.contains("a &amp; b"))
    assertTrue(page.contains("href=\"phoneagent://ai\""))
    assertFalse(page.contains("<script"))
    assertNull(LoopbackHttp.safeReturnUrl("javascript://alert(1)"))
    assertNull(LoopbackHttp.safeReturnUrl("https://evil.example/"))
    assertNull(LoopbackHttp.safeReturnUrl("phoneagent://ai\"><script>"))
  }

  @Test
  fun responseHasSecurityHeaders() {
    val text = String(LoopbackHttp.response(200, "<p>x</p>"), Charsets.UTF_8)
    assertTrue(text.startsWith("HTTP/1.1 200 OK\r\n"))
    assertTrue(text.contains("Cache-Control: no-store"))
    assertTrue(text.contains("Referrer-Policy: no-referrer"))
    assertTrue(text.contains("Content-Security-Policy: default-src 'none'"))
  }

  @Test
  fun constantTimeEquals() {
    assertTrue(LoopbackHttp.constantTimeEquals("abc", "abc"))
    assertFalse(LoopbackHttp.constantTimeEquals("abc", "abd"))
    assertFalse(LoopbackHttp.constantTimeEquals("abc", "abcd"))
  }
}
