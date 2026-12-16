package dev.balraj.phoneagent.core.guard

/**
 * Native-layer checks that run before an action touches another app.
 * M0 holds only the password-field guard (SAFE-4 groundwork); M5 adds the
 * send/call/delete, payment, recipient and blocked-app guards here.
 */
object ActionGuard {
  sealed class Verdict {
    object Allow : Verdict()
    data class Block(val category: String, val reason: String) : Verdict()
  }

  /**
   * Typed text on one line: line breaks (and Unicode line/paragraph separators) become spaces
   * and trailing ones are dropped, so typing can never trigger an app's "Enter sends" (M4).
   */
  fun singleLine(text: String): String =
    text.replace(Regex("[\\r\\n\\u2028\\u2029]+"), " ").trimEnd()

  fun checkTypeText(isPasswordField: Boolean): Verdict =
    if (isPasswordField) {
      Verdict.Block("BLOCKED_ACTION", "Refusing to type into a password field.")
    } else {
      Verdict.Allow
    }
}
