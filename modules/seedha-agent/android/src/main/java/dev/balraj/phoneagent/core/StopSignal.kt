package dev.balraj.phoneagent.core

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The STOP flag plus a way to wake anything that is waiting, so STOP halts a task
 * within a second even in the middle of a sleep (AGT-4). Pure Kotlin, JVM-tested.
 */
class StopSignal {
  private val flag = AtomicBoolean(false)
  @Volatile private var signal = CompletableDeferred<Unit>()

  val isRequested: Boolean get() = flag.get()

  // Synchronized with clear() so a STOP racing a task start can never leave the
  // flag false while the signal is already completed (which made sleep() return at once).
  @Synchronized
  fun request() {
    flag.set(true)
    signal.complete(Unit)
  }

  @Synchronized
  fun clear() {
    flag.set(false)
    if (signal.isCompleted) signal = CompletableDeferred()
  }

  /** Sleeps up to [ms]. Returns true if the full time passed, false if STOP woke it. */
  suspend fun sleep(ms: Long): Boolean {
    if (flag.get()) return false
    return withTimeoutOrNull(ms) { signal.await() } == null
  }
}
