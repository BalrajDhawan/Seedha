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
 * M6 (carried forward 40, review M6-round1 MUST-3): [renew] lets the AI repeat request_confirmation
 * for the SAME element without asking the user again — only for an existing, carried, unexpired
 * grant whose element and labels are identical on the snapshot just read; it allows exactly one more
 * read, never extends the time limit, and works at most [maxRenewals] times per grant.
 * Pure Kotlin, JVM-tested.
 */
class GrantStore(
  private val clock: () -> Long = System::currentTimeMillis,
  private val ttlMs: Long = 120_000,
  private val maxRenewals: Int = 3,
) {
  private data class Grant(val element: Any, val label: String, val sid: Long, val carried: Boolean, val expiresAt: Long, val renewals: Int = 0)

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

  /**
   * The AI asked again for the element the user just confirmed ([element] + [label] on snapshot [sid],
   * the one just read). True (and the grant may be carried over one more read) only if an unexpired grant
   * was carried onto exactly [sid] for exactly this element and labels. Never creates a grant.
   */
  @Synchronized
  fun renew(element: Any?, label: String, sid: Long): Boolean {
    val g = grant ?: return false
    if (clock() >= g.expiresAt) {
      grant = null
      return false
    }
    if (element == null || !g.carried || g.sid != sid || g.element != element || g.label != label || g.renewals >= maxRenewals) return false
    grant = g.copy(carried = false, renewals = g.renewals + 1)
    return true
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
