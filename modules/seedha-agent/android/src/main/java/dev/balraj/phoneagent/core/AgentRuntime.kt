package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.debug.ScreenRecorder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Process-wide state shared by the accessibility service, the foreground service and
 * the Expo module. Kept tiny on purpose: decisions live in TypeScript (see DECISIONS.md).
 */
object AgentRuntime {
  /** Set by the STOP pill (or JS). The JS loop and the native loop check it before every step. */
  val stopRequested = AtomicBoolean(false)

  val recorder = ScreenRecorder(capacity = 20)

  /** Listeners the Expo module registers to forward native events to JS. */
  @Volatile var onStopPressed: (() -> Unit)? = null
  @Volatile var onNativeLoopFinished: ((String) -> Unit)? = null
  @Volatile var onServiceStateChanged: ((Boolean) -> Unit)? = null

  fun requestStop() {
    stopRequested.set(true)
    onStopPressed?.invoke()
  }
}
