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

  fun checkTypeText(isPasswordField: Boolean): Verdict =
    if (isPasswordField) {
      Verdict.Block("BLOCKED_ACTION", "Refusing to type into a password field.")
    } else {
      Verdict.Allow
    }
}
