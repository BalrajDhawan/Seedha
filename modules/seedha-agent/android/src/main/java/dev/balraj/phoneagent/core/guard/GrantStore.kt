package dev.balraj.phoneagent.core.guard

/**
 * The user's confirmation, held natively (SAFE-1 second layer). askConfirmation records ONE
 * grant for the exact element the user saw (the clickable element and its labels) on the
 * snapshot it was shown on. M5 round 2 (review MUST-1) — it belongs to that step only:
 *  - the next screen read carries it on once (the agent reads the screen before tapping); a second
 *    read ends it, so it cannot survive into a later step;
 *  - only a tap on that carried-on snapshot can use it, and using it ends it;
 *  - any other action (typing, scrolling, back, home, opening an app or link, another tap) ends it;
 *  - STOP, a new question, the start and end of a task, and [ttlMs] end it.
 * Pure Kotlin, JVM-tested.
 */
class GrantStore(private val clock: () -> Long = System::currentTimeMillis, private val ttlMs: Long = 120_000) {
  private data class Grant(val element: Any, val label: String, val sid: Long, val carried: Boolean, val expiresAt: Long)

  private var grant: Grant? = null

  @Synchronized
  fun give(element: Any, label: String, sid: Long) {
    grant = Grant(element, label, sid, carried = false, expiresAt = clock() + ttlMs)
  }

  /** A new screen snapshot [sid] was read. */
  @Synchronized
  fun onRead(sid: Long) {
    val g = grant ?: return
    grant = if (!g.carried) g.copy(sid = sid, carried = true) else null
  }

  @Synchronized
  fun matches(element: Any?, label: String, tapSid: Long): Boolean {
    val g = grant ?: return false
    if (clock() >= g.expiresAt) {
      grant = null
      return false
    }
    return element != null && g.element == element && g.label == label && g.sid == tapSid
  }

  @Synchronized
  fun consume() {
    grant = null
  }

  @Synchronized
  fun clear() {
    grant = null
  }

  @Synchronized
  fun isEmpty(): Boolean = grant == null
}
