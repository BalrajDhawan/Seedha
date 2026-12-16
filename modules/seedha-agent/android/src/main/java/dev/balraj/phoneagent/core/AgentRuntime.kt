package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.debug.ScreenRecorder
import kotlinx.coroutines.CompletableDeferred

/**
 * Process-wide state shared by the accessibility service, the foreground service and
 * the Expo module. Kept tiny on purpose: decisions live in TypeScript (see DECISIONS.md).
 */
object AgentRuntime {
  /** Set by the STOP pill, the notification Stop action or JS. Checked before every step. */
  val stop = StopSignal()

  val recorder = ScreenRecorder(capacity = 20)

  /**
   * Off by default (fail closed). JS turns it on only in development/preview builds,
   * so release builds never keep other apps' screen text in memory.
   */
  @Volatile var recordingEnabled: Boolean = false
    set(value) {
      field = value
      if (!value) recorder.clear()
    }

  /** Listeners the Expo module registers to forward native events to JS. */
  @Volatile var onStopPressed: (() -> Unit)? = null
  @Volatile var onNativeLoopFinished: ((String) -> Unit)? = null
  @Volatile var onServiceStateChanged: ((Boolean) -> Unit)? = null

  /**
   * The confirmation currently shown on the pill (SAFE-1 groundwork): "confirm" or "cancel".
   * STOP answers it with "cancel".
   */
  @Volatile var pendingConfirmation: CompletableDeferred<String>? = null

  fun answerConfirmation(answer: String) {
    pendingConfirmation?.complete(answer)
  }

  fun requestStop() {
    stop.request()
    answerConfirmation("cancel")
    AgentAccessibilityService.instance?.wakeWaiters()
    onStopPressed?.invoke()
  }

  fun record(json: String) {
    if (recordingEnabled) recorder.record(json)
  }
}
