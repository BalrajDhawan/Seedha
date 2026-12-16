package dev.balraj.phoneagent.core.loopback

import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.net.SocketTimeoutException

/**
 * One-shot HTTP listener on 127.0.0.1 for browser sign-in callbacks (AI-5). Generic:
 * it knows nothing about OpenAI; JS passes the port, path, expected state and the
 * "return to app" link, and receives the callback's query parameters.
 *
 * Binds only the loopback address (never reachable from the network), lives at most
 * [timeoutMs], answers each connection with a static page (no scripts), and stops after
 * the first valid request. [cancel] closes it at once.
 */
class LoopbackServer(
  private val port: Int,
  private val path: String,
  private val expectedState: String,
  private val timeoutMs: Long,
  private val returnUrl: String?,
) {
  @Volatile private var socket: ServerSocket? = null
  @Volatile private var cancelled = false

  sealed class Result {
    data class Ok(val query: Map<String, String>) : Result()
    data class Failed(val error: String) : Result()
  }

  /** Blocks until a valid callback, timeout ("TIMEOUT"), cancel ("CANCELLED") or bind failure ("PORT_BUSY"). */
  fun await(): Result {
    val server = try {
      ServerSocket(port, 8, InetAddress.getByName("127.0.0.1")).also { it.reuseAddress = true }
    } catch (e: Exception) {
      return Result.Failed("PORT_BUSY")
    }
    socket = server
    val deadline = System.currentTimeMillis() + timeoutMs
    try {
      while (!cancelled) {
        val left = deadline - System.currentTimeMillis()
        if (left <= 0) return Result.Failed("TIMEOUT")
        server.soTimeout = left.coerceAtMost(1000L).toInt().coerceAtLeast(1)
        val client = try {
          server.accept()
        } catch (e: SocketTimeoutException) {
          continue
        } catch (e: SocketException) {
          return Result.Failed(if (cancelled) "CANCELLED" else "IO")
        }
        val accepted = handle(client)
        if (accepted != null) return Result.Ok(accepted)
      }
      return Result.Failed("CANCELLED")
    } finally {
      try {
        server.close()
      } catch (_: Exception) {
      }
      socket = null
    }
  }

  private fun handle(client: Socket): Map<String, String>? {
    client.use { s ->
      s.soTimeout = 10_000
      val head = try {
        readHead(s.getInputStream())
      } catch (e: Exception) {
        null
      }
      val verdict = LoopbackHttp.evaluate(head?.let { LoopbackHttp.parseHead(it) }, port, path, expectedState)
      val out = s.getOutputStream()
      return when (verdict) {
        is LoopbackHttp.Verdict.Accept -> {
          val denied = verdict.query.containsKey("error")
          val html = if (denied) {
            LoopbackHttp.page("Sign-in cancelled", "You can close this page and go back to the app.", returnUrl)
          } else {
            LoopbackHttp.page("You're signed in", "Go back to the app to finish.", returnUrl)
          }
          out.write(LoopbackHttp.response(200, html))
          out.flush()
          verdict.query
        }
        is LoopbackHttp.Verdict.Reject -> {
          out.write(LoopbackHttp.response(verdict.status, LoopbackHttp.page("Invalid sign-in link", "This page was not expected. Go back to the app and try again.", null)))
          out.flush()
          null
        }
      }
    }
  }

  private fun readHead(input: InputStream): String? {
    val buf = ByteArray(LoopbackHttp.MAX_HEAD_BYTES)
    var n = 0
    while (n < buf.size) {
      val r = input.read(buf, n, buf.size - n)
      if (r <= 0) break
      n += r
      val text = String(buf, 0, n, Charsets.ISO_8859_1)
      val end = text.indexOf("\r\n\r\n")
      if (end >= 0) return text.substring(0, end)
    }
    return null
  }

  fun cancel() {
    cancelled = true
    try {
      socket?.close()
    } catch (_: Exception) {
    }
  }

  companion object {
    @Volatile var current: LoopbackServer? = null
  }
}
