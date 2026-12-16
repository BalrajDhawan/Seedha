package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.loopback.LoopbackServer
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Real sockets on 127.0.0.1 (plain JVM, no Android needed). */
class LoopbackServerTest {
  private fun freePort(): Int = ServerSocket(0).use { it.localPort }

  private fun send(port: Int, request: String): String {
    repeat(50) {
      try {
        Socket("127.0.0.1", port).use { s ->
          s.getOutputStream().write(request.toByteArray())
          s.getOutputStream().flush()
          return s.getInputStream().readBytes().toString(Charsets.UTF_8)
        }
      } catch (e: java.net.ConnectException) {
        Thread.sleep(50)
      }
    }
    error("server never started")
  }

  @Test
  fun ignoresBadRequestsThenReturnsTheValidCallback() {
    val port = freePort()
    val server = LoopbackServer(port, "/auth/callback", "st", 10_000, "phoneagent://ai")
    val pool = Executors.newSingleThreadExecutor()
    val future = pool.submit<LoopbackServer.Result> { server.await() }
    val bad = send(port, "GET /auth/callback?code=x&state=wrong HTTP/1.1\r\nHost: 127.0.0.1:$port\r\n\r\n")
    assertTrue(bad.startsWith("HTTP/1.1 400"))
    val ok = send(port, "GET /auth/callback?code=c1&state=st&client_id=app_1 HTTP/1.1\r\nHost: 127.0.0.1:$port\r\n\r\n")
    assertTrue(ok.startsWith("HTTP/1.1 200"))
    assertTrue(ok.contains("phoneagent://ai"))
    val r = future.get(5, TimeUnit.SECONDS)
    assertEquals(LoopbackServer.Result.Ok(mapOf("code" to "c1", "state" to "st", "client_id" to "app_1")), r)
    pool.shutdownNow()
  }

  @Test
  fun timesOutAndCancels() {
    assertEquals(LoopbackServer.Result.Failed("TIMEOUT"), LoopbackServer(freePort(), "/cb", "s", 300, null).await())
    val server = LoopbackServer(freePort(), "/cb", "s", 10_000, null)
    val pool = Executors.newSingleThreadExecutor()
    val future = pool.submit<LoopbackServer.Result> { server.await() }
    Thread.sleep(200)
    server.cancel()
    assertEquals(LoopbackServer.Result.Failed("CANCELLED"), future.get(5, TimeUnit.SECONDS))
    pool.shutdownNow()
  }

  @Test
  fun reportsBusyPort() {
    ServerSocket(0, 1, java.net.InetAddress.getByName("127.0.0.1")).use { taken ->
      taken.reuseAddress = false
      assertEquals(LoopbackServer.Result.Failed("PORT_BUSY"), LoopbackServer(taken.localPort, "/cb", "s", 1000, null).await())
    }
  }
}
