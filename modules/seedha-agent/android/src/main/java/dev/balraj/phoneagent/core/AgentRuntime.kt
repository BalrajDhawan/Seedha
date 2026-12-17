package dev.balraj.phoneagent.core

import dev.balraj.phoneagent.core.debug.ScreenRecorder
import dev.balraj.phoneagent.core.guard.GrantStore
import dev.balraj.phoneagent.core.guard.SafetyPolicy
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

  /** M5 safety policy pushed by JS before every step (SAFE-1..5). Safe default until then. */
  @Volatile var policy: SafetyPolicy = SafetyPolicy.DEFAULT

  /** M5 SAFE-2a: the command of the running task, for the native recipient check. Memory only. */
  @Volatile var taskCommand: String? = null

  /**
   * Payments paused: the running task's command is a payment task. Judged on the FULL command when it is
   * set (the stored [taskCommand] is capped at 2,000 characters), so both layers check the same text
   * (review M5-round7 SHOULD-6).
   */
  @Volatile var paymentTask: Boolean = false

  /** M5 SAFE-1: the user's confirmation for one element (second layer). */
  val grants = GrantStore()

  /** M5 SAFE-1: the Undo countdown on the pill; completes with true when Undo (or STOP) is pressed. */
  @Volatile var pendingUndo: CompletableDeferred<Boolean>? = null

  fun answerUndo(undo: Boolean) {
    pendingUndo?.complete(undo)
  }

  fun requestStop() {
    stop.request()
    grants.clear()
    answerUndo(true)
    answerConfirmation("cancel")
    AgentAccessibilityService.instance?.wakeWaiters()
    onStopPressed?.invoke()
  }

  fun record(json: String) {
    if (recordingEnabled) recorder.record(json)
  }
}
