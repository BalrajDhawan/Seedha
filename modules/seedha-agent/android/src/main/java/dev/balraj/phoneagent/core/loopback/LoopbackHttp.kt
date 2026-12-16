package dev.balraj.phoneagent.core.loopback

import java.net.URLDecoder
import java.security.MessageDigest

/**
 * Pure rules for the one-shot loopback callback used by browser sign-ins (AI-5).
 * No Android types, so it is unit-tested on the JVM (LoopbackHttpTest).
 *
 * A request is accepted only if ALL of these hold:
 *  - method GET, request target is the expected path (query allowed),
 *  - Host header is exactly 127.0.0.1:<port> (blocks DNS-rebinding pages),
 *  - the `state` query value equals the expected state (constant-time compare).
 * Everything else gets an error page and the listener keeps waiting.
 */
object LoopbackHttp {
  const val MAX_HEAD_BYTES = 8 * 1024

  data class Request(val method: String, val target: String, val headers: Map<String, String>)

  sealed class Verdict {
    data class Accept(val query: Map<String, String>) : Verdict()
    data class Reject(val status: Int, val reason: String) : Verdict()
  }

  /** Parses the request line + headers (text before the blank line). Null when malformed. */
  fun parseHead(head: String): Request? {
    val lines = head.split("\r\n", "\n").filter { it.isNotEmpty() }
    val first = lines.firstOrNull() ?: return null
    val parts = first.split(" ")
    if (parts.size != 3 || !parts[2].startsWith("HTTP/1.")) return null
    val headers = HashMap<String, String>()
    for (line in lines.drop(1)) {
      val i = line.indexOf(':')
      if (i <= 0) return null
      headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
    }
    return Request(parts[0], parts[1], headers)
  }

  fun parseQuery(target: String): Map<String, String> {
    val q = target.substringAfter('?', "")
    if (q.isEmpty()) return emptyMap()
    val out = LinkedHashMap<String, String>()
    for (pair in q.split('&')) {
      if (pair.isEmpty()) continue
      val k = decode(pair.substringBefore('='))
      val v = decode(pair.substringAfter('=', ""))
      // First value wins; a repeated parameter cannot override an earlier one.
      if (k != null && v != null && !out.containsKey(k)) out[k] = v
    }
    return out
  }

  private fun decode(s: String): String? = try {
    URLDecoder.decode(s, "UTF-8")
  } catch (e: IllegalArgumentException) {
    null
  }

  fun constantTimeEquals(a: String, b: String): Boolean =
    MessageDigest.isEqual(a.toByteArray(Charsets.UTF_8), b.toByteArray(Charsets.UTF_8))

  fun evaluate(req: Request?, port: Int, path: String, expectedState: String): Verdict {
    if (req == null) return Verdict.Reject(400, "bad_request")
    if (req.method != "GET") return Verdict.Reject(405, "method")
    if (req.headers["host"] != "127.0.0.1:$port") return Verdict.Reject(400, "host")
    if (req.target.substringBefore('?') != path) return Verdict.Reject(404, "path")
    val query = parseQuery(req.target)
    val state = query["state"] ?: return Verdict.Reject(400, "state")
    if (expectedState.isEmpty() || !constantTimeEquals(state, expectedState)) return Verdict.Reject(400, "state")
    return Verdict.Accept(query)
  }

  fun escapeHtml(s: String): String = buildString {
    for (c in s) {
      when (c) {
        '&' -> append("&amp;")
        '<' -> append("&lt;")
        '>' -> append("&gt;")
        '"' -> append("&quot;")
        '\'' -> append("&#39;")
        else -> append(c)
      }
    }
  }

  /** Only app deep links like "phoneagent://ai" may be offered as the "go back" link. */
  fun safeReturnUrl(url: String): String? =
    if (Regex("^[a-z][a-z0-9+.-]{1,30}://[A-Za-z0-9/_-]{0,60}$").matches(url) && !url.startsWith("http") && !url.startsWith("javascript")) url else null

  fun page(title: String, body: String, returnUrl: String?): String {
    val link = safeReturnUrl(returnUrl ?: "")?.let { "<p><a href=\"${escapeHtml(it)}\">Return to the app</a></p>" } ?: ""
    return "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
      "<title>${escapeHtml(title)}</title></head><body style=\"font-family:sans-serif;font-size:20px;padding:24px\">" +
      "<h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p>$link</body></html>"
  }

  fun response(status: Int, html: String): ByteArray {
    val reason = when (status) {
      200 -> "OK"
      404 -> "Not Found"
      405 -> "Method Not Allowed"
      409 -> "Conflict"
      else -> "Bad Request"
    }
    val body = html.toByteArray(Charsets.UTF_8)
    val head = "HTTP/1.1 $status $reason\r\n" +
      "Content-Type: text/html; charset=utf-8\r\n" +
      "Content-Length: ${body.size}\r\n" +
      "Cache-Control: no-store\r\n" +
      "Referrer-Policy: no-referrer\r\n" +
      "X-Content-Type-Options: nosniff\r\n" +
      "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\n" +
      "Connection: close\r\n\r\n"
    return head.toByteArray(Charsets.US_ASCII) + body
  }
}
