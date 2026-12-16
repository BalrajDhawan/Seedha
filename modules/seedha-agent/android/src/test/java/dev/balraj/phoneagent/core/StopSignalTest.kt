package dev.balraj.phoneagent.core

import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StopSignalTest {
  @Test
  fun sleepRunsFullTimeWithoutStop() = runBlocking {
    val s = StopSignal()
    assertTrue(s.sleep(20))
    assertFalse(s.isRequested)
  }

  @Test
  fun stopWakesALongSleepQuickly() = runBlocking {
    val s = StopSignal()
    val started = System.currentTimeMillis()
    val sleeping = async { s.sleep(10_000) }
    delay(50)
    s.request()
    assertFalse(sleeping.await())
    assertTrue("woke too late", System.currentTimeMillis() - started < 1_000)
  }

  @Test
  fun sleepReturnsAtOnceWhileStopIsSet_andClearResets() = runBlocking {
    val s = StopSignal()
    s.request()
    assertFalse(s.sleep(10_000))
    s.clear()
    assertFalse(s.isRequested)
    assertTrue(s.sleep(10))
  }
}
