package dev.balraj.phoneagent.core.guard

/**
 * CMD-5 / SAFE-2 (review M6-round2 MUST-1): which of the user's words each native check reads.
 *  - The named-recipient check reads ONLY the original command: a person named only in an answer to a
 *    clarifying question is not "named", so a send to them needs the user's Confirm even in Fully
 *    automatic (owner decision, QUESTIONS 20) — the same rule as the JS loop.
 *  - The payment refusal reads the command AND the answers (an answer about money refuses the task).
 * Pure, JVM-tested.
 */
object TaskWords {
  fun forRecipient(command: String?): String? = command?.take(2000)

  fun paymentTask(command: String?, answers: String?): Boolean {
    val all = listOfNotNull(command, answers?.takeIf { it.isNotBlank() }).joinToString("\n")
    return all.isNotEmpty() && MoneyGuard.isPaymentCommand(all)
  }
}
