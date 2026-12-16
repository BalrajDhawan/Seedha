package dev.balraj.phoneagent.core.loopback

import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.net.SocketTimeoutException
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

/**
 * One-shot HTTP listener on 127.0.0.1 for browser sign-in callbacks (AI-5). Generic:
 * it knows nothing about OpenAI; JS passes the port, path, expected state and the
 * "return to app" link, and receives the callback's query parameters.
 *
 * Binds only the loopback address (never reachable from the network), lives at most
 * [timeoutMs], handles each connection on its own thread with a 2 s read timeout (so idle
 * connections from other apps cannot block the real redirect), answers with a static page
 * (no scripts), and stops after the first valid request. [cancel] closes it at once.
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

  private val result = AtomicReference<Map<String, String>?>(null)
  private val active = AtomicInteger(0)

  /** Blocks until a valid callback, timeout ("TIMEOUT"), cancel ("CANCELLED") or bind failure ("PORT_BUSY"). */
  fun await(): Result {
    val server = try {
      // reuseAddress must be set BEFORE bind to have any effect (lets a retry bind while the
      // previous attempt's port is still in TIME_WAIT; it does not allow two listeners).
      ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), port), 16)
      }
    } catch (e: Exception) {
      return Result.Failed("PORT_BUSY")
    }
    socket = server
    val deadline = System.currentTimeMillis() + timeoutMs
    try {
      while (!cancelled) {
        result.get()?.let { return Result.Ok(it) }
        val left = deadline - System.currentTimeMillis()
        if (left <= 0) return Result.Failed("TIMEOUT")
        server.soTimeout = left.coerceAtMost(250L).toInt().coerceAtLeast(1)
        val client = try {
          server.accept()
        } catch (e: SocketTimeoutException) {
          continue
        } catch (e: SocketException) {
          // Closed by a handler after the valid callback, or by cancel().
          result.get()?.let { return Result.Ok(it) }
          return Result.Failed(if (cancelled) "CANCELLED" else "IO")
        }
        // Each connection gets its own short-lived thread, so an idle or slow connection
        // (any app on the phone can open one) cannot delay the real redirect.
        if (active.incrementAndGet() > MAX_CONNECTIONS) {
          active.decrementAndGet()
          closeQuietly(client)
          continue
        }
        Thread {
          try {
            handle(client)
          } finally {
            active.decrementAndGet()
          }
        }.apply { isDaemon = true }.start()
      }
      result.get()?.let { return Result.Ok(it) }
      return Result.Failed("CANCELLED")
    } finally {
      closeQuietly(server)
      socket = null
    }
  }

  private fun handle(client: Socket) {
    client.use { s ->
      s.soTimeout = READ_TIMEOUT_MS
      val head = try {
        readHead(s.getInputStream())
      } catch (e: Exception) {
        null
      } ?: return // idle, too slow or too big: just drop it
      val verdict = LoopbackHttp.evaluate(LoopbackHttp.parseHead(head), port, path, expectedState)
      val out = s.getOutputStream()
      when (verdict) {
        is LoopbackHttp.Verdict.Accept -> {
          if (!result.compareAndSet(null, verdict.query)) {
            out.write(LoopbackHttp.response(409, LoopbackHttp.page("Already done", "This sign-in was already used. Go back to the app.", returnUrl)))
            out.flush()
            return
          }
          val denied = verdict.query.containsKey("error")
          val html = if (denied) {
            LoopbackHttp.page("Sign-in cancelled", "You can close this page and go back to the app.", returnUrl)
          } else {
            LoopbackHttp.page("You're signed in", "Go back to the app to finish.", returnUrl)
          }
          out.write(LoopbackHttp.response(200, html))
          out.flush()
          // Wake the accept loop: we are done.
          socket?.let { closeQuietly(it) }
        }
        is LoopbackHttp.Verdict.Reject -> {
          out.write(LoopbackHttp.response(verdict.status, LoopbackHttp.page("Invalid sign-in link", "This page was not expected. Go back to the app and try again.", null)))
          out.flush()
        }
      }
    }
  }

  private fun closeQuietly(c: java.io.Closeable) {
    try {
      c.close()
    } catch (_: Exception) {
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
    socket?.let { closeQuietly(it) }
  }

  companion object {
    @Volatile var current: LoopbackServer? = null
    /** A real browser sends its request at once; anything slower is dropped. */
    const val READ_TIMEOUT_MS = 2_000
    const val MAX_CONNECTIONS = 16
  }
}
