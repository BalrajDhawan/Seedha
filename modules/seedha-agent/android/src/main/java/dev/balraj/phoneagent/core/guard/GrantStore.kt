package dev.balraj.phoneagent.core.guard

/**
 * The user's confirmation, held natively (SAFE-1 second layer). askConfirmation records ONE
 * grant for the exact element the user saw (the clickable element and its labels); the next
 * guarded tap must hit that element, and using it ends it. It also ends on STOP, at the start
 * and end of a task, and after [ttlMs]. Pure Kotlin, JVM-tested.
 */
class GrantStore(private val clock: () -> Long = System::currentTimeMillis, private val ttlMs: Long = 120_000) {
  private data class Grant(val element: Any, val label: String, val expiresAt: Long)

  private var grant: Grant? = null

  @Synchronized
  fun give(element: Any, label: String) {
    grant = Grant(element, label, clock() + ttlMs)
  }

  @Synchronized
  fun matches(element: Any?, label: String): Boolean {
    val g = grant ?: return false
    if (clock() >= g.expiresAt) {
      grant = null
      return false
    }
    return element != null && g.element == element && g.label == label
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
