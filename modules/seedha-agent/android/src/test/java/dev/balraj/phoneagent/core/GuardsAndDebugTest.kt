package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.debug.LoopSurvivalTracker
import dev.balraj.phoneagent.core.debug.ScreenRecorder
import dev.balraj.phoneagent.core.guard.ActionGuard
import dev.balraj.phoneagent.core.screen.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GuardsAndDebugTest {
  @Test
  fun passwordFieldsAreNeverTypedInto() {
    val v = ActionGuard.checkTypeText(isPasswordField = true)
    assertTrue(v is ActionGuard.Verdict.Block)
    assertEquals("BLOCKED_ACTION", (v as ActionGuard.Verdict.Block).category)
    assertEquals(ActionGuard.Verdict.Allow, ActionGuard.checkTypeText(isPasswordField = false))
  }

  @Test
  fun recorderKeepsOnlyLastTwenty() {
    val r = ScreenRecorder(capacity = 20)
    repeat(25) { r.record("s$it") }
    val snap = r.snapshot()
    assertEquals(20, snap.size)
    assertEquals("s5", snap.first())
    assertEquals("s24", snap.last())
  }

  @Test
  fun survivalTrackerReportsSurvivedRun() {
    val t = LoopSurvivalTracker(startedAtMs = 0, durationMs = 10_000, intervalMs = 2_000)
    for (i in 1..5) t.tick(i * 2_000L, if (i % 2 == 0) "com.a" else null)
    val json = t.toJson(finishedAtMs = 10_000, completed = true)
    assertTrue(json, json.contains("\"ticks\":5"))
    assertTrue(json, json.contains("\"expectedTicks\":5"))
    assertTrue(json, json.contains("\"screenReads\":2"))
    assertTrue(json, json.contains("\"packagesSeen\":[\"com.a\"]"))
    assertTrue(json, json.contains("\"survived\":true"))
  }

  @Test
  fun survivalTrackerFlagsLongStall() {
    val t = LoopSurvivalTracker(startedAtMs = 0, durationMs = 60_000, intervalMs = 2_000)
    t.tick(2_000, null)
    t.tick(40_000, null) // 38 s gap: the process was frozen
    val json = t.toJson(finishedAtMs = 60_000, completed = true)
    assertTrue(json, json.contains("\"maxGapMs\":38000"))
    assertTrue(json, json.contains("\"survived\":false"))
  }

  @Test
  fun jsonQuoteEscapesControlCharacters() {
    assertEquals("\"a\\\"b\\\\c\\nd\\u0001\"", Json.quote("a\"b\\c\nd\u0001"))
  }

  @org.junit.Test
  fun typedTextIsOneLine() {
    org.junit.Assert.assertEquals("I'll be late see you", dev.balraj.phoneagent.core.guard.ActionGuard.singleLine("I'll be late\nsee you\r\n"))
    org.junit.Assert.assertEquals("a b", dev.balraj.phoneagent.core.guard.ActionGuard.singleLine("a\u2028b\u2029"))
  }
}
