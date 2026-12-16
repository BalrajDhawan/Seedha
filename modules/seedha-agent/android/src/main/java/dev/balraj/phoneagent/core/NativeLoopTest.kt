package dev.balraj.phoneagent.core

import android.content.Context
import dev.balraj.phoneagent.core.debug.LoopSurvivalTracker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * AGT-9 option A: a dummy agent loop that lives entirely in native code.
 * Every [intervalMs] it reads the screen (if the accessibility service is on) and
 * records a tick. The result is saved to SharedPreferences so it survives even if
 * the JS side was paused, and is emitted to JS when done.
 */
object NativeLoopTest {
  private const val PREFS = "agent_debug"
  private const val KEY_STARTED = "native_loop_started_at"
  private const val KEY_RESULT = "native_loop_result"

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private var job: Job? = null

  fun start(context: Context, durationMs: Long, intervalMs: Long) {
    job?.cancel()
    val app = context.applicationContext
    val started = System.currentTimeMillis()
    prefs(app).edit().putLong(KEY_STARTED, started).remove(KEY_RESULT).apply()
    AgentRuntime.stop.clear()
    AgentForegroundService.start(app, "Background test (native loop) running…")
    job = scope.launch {
      val tracker = LoopSurvivalTracker(started, durationMs, intervalMs)
      var completed = true
      while (isActive && !tracker.isFinished(System.currentTimeMillis())) {
        if (AgentRuntime.stop.isRequested || !AgentRuntime.stop.sleep(intervalMs)) {
          completed = false
          break
        }
        val pkg = try {
          AgentAccessibilityService.instance?.readScreen()?.pkg
        } catch (_: Exception) {
          null
        }
        val now = System.currentTimeMillis()
        tracker.tick(now, pkg)
        val secs = (now - started) / 1000
        AgentAccessibilityService.instance?.pill?.update("Native loop test · ${secs}s / ${durationMs / 1000}s")
        if (tracker.ticks % 5 == 0) AgentForegroundService.update(app, "Native loop test · ${secs}s")
      }
      val json = tracker.toJson(System.currentTimeMillis(), completed)
      prefs(app).edit().putString(KEY_RESULT, json).apply()
      AgentForegroundService.stop(app)
      AgentRuntime.onNativeLoopFinished?.invoke(json)
    }
  }

  /** Last result JSON, or a "never finished" marker if a run started but no result was saved. */
  fun lastResult(context: Context): String? {
    val p = prefs(context.applicationContext)
    p.getString(KEY_RESULT, null)?.let { return it }
    val started = p.getLong(KEY_STARTED, 0L)
    if (started == 0L) return null
    val running = job?.isActive == true
    return "{\"mode\":\"native\",\"startedAt\":$started,\"completed\":false,\"survived\":false,\"running\":$running}"
  }

  /** Deletes the saved AGT-9 result (it lists package names of apps the user opened). PRIV-1. */
  fun clear(context: Context) {
    job?.cancel()
    prefs(context.applicationContext).edit().clear().apply()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
