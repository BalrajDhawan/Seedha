package dev.balraj.phoneagent.core.guard

/**
 * Native-layer checks that run before typing touches another app (SAFE-1, SAFE-4).
 * Taps are decided by [TapPolicy]; screens of off-limits apps are withheld via [SafetyPolicy].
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

  /**
   * M5: the full typing check — never into a password field, never into a field for codes, PINs,
   * card / UPI / bank details, and never a value that looks like one ([SecretGuard]); never in an
   * off-limits app or while the agent is switched off ([policy]); never during a payment task or
   * with money on the screen (payments paused).
   */
  fun checkTypeText(
    isPasswordField: Boolean,
    fieldLabel: String,
    text: String,
    pkg: String,
    policy: SafetyPolicy,
    command: String? = null,
    moneyOnScreen: Boolean = false,
    paymentTask: Boolean = MoneyGuard.isPaymentCommand(command),
  ): Verdict {
    if (policy.agentDisabled) return Verdict.Block("BLOCKED_ACTION", "The assistant is switched off for now.")
    // Payments paused (owner decision, QUESTIONS 16): a payment task, a payment app, money on screen.
    if (paymentTask) return Verdict.Block("BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE)
    if (policy.isPaymentApp(pkg)) return Verdict.Block("BLOCKED_APP", MoneyGuard.PAYMENT_MESSAGE)
    if (policy.withheld(pkg) != null) return Verdict.Block("BLOCKED_APP", "The assistant does not type in this app.")
    if (moneyOnScreen) return Verdict.Block("BLOCKED_ACTION", MoneyGuard.MONEY_MESSAGE)
    checkTypeText(isPasswordField).let { if (it is Verdict.Block) return it }
    SecretGuard.typingRefusal(fieldLabel, text)?.let { return Verdict.Block("BLOCKED_ACTION", it) }
    return Verdict.Allow
  }
}
