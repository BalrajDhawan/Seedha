package dev.balraj.phoneagent.core.guard

import dev.balraj.phoneagent.core.screen.CompactNode

/**
 * The native decision for one tap (SAFE-1, SAFE-2, SAFE-3, SAFE-5), made independently of
 * JavaScript on what the accessibility service is really about to press. Same rules as
 * src/agent/safety/decide.ts; pure Kotlin, JVM-tested (TapPolicyTest).
 *
 *  - Kill switch / blocked / switched-off / payment app on screen: refused.
 *  - Payments paused (owner decision 2026-12-17, QUESTIONS 16): a payment task command, or money
 *    anywhere in the window ([Input.moneyOnScreen]) → refused, the task ends.
 *  - Payment button (any of the classified labels — the tapped element, the clickable parent
 *    that really gets the click with its merged labels, and for a gesture every clickable under
 *    the point): refused in every mode.
 *  - Send / call / delete / settings change: allowed only with the user's confirmation for this
 *    exact element ([Input.grantMatches]), unless the user chose Fully automatic for that category
 *    AND no SAFE-2 limit applies (person named in the command, one chat, not a settings change);
 *    then it runs after the Undo countdown if Undo is on.
 */
object TapPolicy {
  const val PAYMENT_MESSAGE = MoneyGuard.PAYMENT_MESSAGE
  const val CONFIRM_MARKER = "[confirm]"

  sealed class Decision {
    /** Ordinary tap. */
    object Allow : Decision()
    /** Guarded tap the user confirmed for this element: consume the grant, then tap. */
    object AllowWithGrant : Decision()
    /** Fully automatic guarded tap: tap after the Undo countdown when [undo], else at once. */
    data class Automatic(val category: TapClassifier.Category, val undo: Boolean) : Decision()
    data class Block(val error: String, val message: String) : Decision()
  }

  data class Input(
    val pkg: String,
    /** Classifications of everything this tap can press; the worst one counts. */
    val classes: List<TapClassifier.TapClass>,
    /** The current window as compact elements (for the recipient, picker and settings checks). */
    val screen: List<CompactNode>,
    val screenHeight: Int,
    /** The tapped element is back / up / search / menu. */
    val isNavigation: Boolean,
    /** The user's command for this task (SAFE-2a); null = unknown, so nothing is "named". */
    val command: String?,
    val policy: SafetyPolicy,
    /** A confirmation from the user exists for exactly this element (and is not used up). */
    val grantMatches: Boolean,
    /** Something in the window shows money ([MoneyGuard.windowShowsMoney]). */
    val moneyOnScreen: Boolean = false,
    /** The task is a payment task, judged on the full command (the service passes AgentRuntime.paymentTask). */
    val paymentTask: Boolean = MoneyGuard.isPaymentCommand(command),
    /** QA3-03: what is clicked (the element and its clickable parent, merged) has no text, description or id. */
    val unlabelledTarget: Boolean = false,
  )

  /** QA3-03: chat and mail apps — same list as CHAT_MAIL_APPS in src/agent/safety/decide.ts. */
  val CHAT_MAIL_APPS: Set<String> = setOf(
    "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thoughtcrime.securesms", "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.facebook.orca", "com.instagram.android", "com.google.android.gm", "com.microsoft.office.outlook", "com.Slack", "com.microsoft.teams", "com.snapchat.android", "com.discord", "jp.naver.line.android", "com.viber.voip", "com.google.android.apps.dynamite", "com.tencent.mm", "com.skype.raider", "com.imo.android.imoim", "com.truecaller", "com.jio.join", "com.kakao.talk", "org.telegram.messenger.web", "org.thunderdog.challegram",
  )

  private val ADDRESS_FIELD = Regex("^(to|cc|bcc|subject|recipients?)$")

  /** Same as filledMessageBoxes in src/agent/safety/decide.ts. */
  fun filledMessageBoxes(screen: List<CompactNode>): Int = screen.count { x ->
    'e' in x.f && 'p' !in x.f && !x.text.isNullOrBlank() &&
      !ADDRESS_FIELD.matches(TapClassifier.fold(x.id?.let(TapClassifier::idWords) ?: x.desc ?: ""))
  }

  fun decide(i: Input): Decision {
    val p = i.policy
    if (p.agentDisabled) return Decision.Block("BLOCKED_ACTION", "The assistant is switched off for now.")
    if (p.isBlockedApp(i.pkg)) return Decision.Block("BLOCKED_APP", "This app holds passwords or security codes; the assistant never touches it.")
    if (p.isDisabledApp(i.pkg)) return Decision.Block("BLOCKED_APP", "The assistant is switched off for this app for now.")
    if (i.paymentTask) return Decision.Block("BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE)
    if (p.isPaymentApp(i.pkg)) return Decision.Block("BLOCKED_APP", PAYMENT_MESSAGE)
    if (i.moneyOnScreen) return Decision.Block("BLOCKED_ACTION", MoneyGuard.MONEY_MESSAGE)

    val cls = TapClassifier.worstOf(i.classes)
    if (cls.kind == TapClassifier.Kind.PAYMENT) return Decision.Block("BLOCKED_ACTION", PAYMENT_MESSAGE)
    var category: TapClassifier.Category? = cls.category
    // QA3-03: an unlabelled tap in a chat / mail app or next to a non-empty text box could be an unlabelled Send.
    if (category == null && i.unlabelledTarget &&
      (i.pkg in CHAT_MAIL_APPS || i.screen.any { 'e' in it.f && 'p' !in it.f && !it.text.isNullOrBlank() })
    ) {
      category = TapClassifier.Category.SENSITIVE
    }
    if (RecipientGuard.isSensitiveSettingsScreen(i.pkg, i.screen, i.screenHeight) && !i.isNavigation) {
      category = TapClassifier.Category.SENSITIVE
    }
    if (category == null) return Decision.Allow
    val personal = category == TapClassifier.Category.MESSAGE || category == TapClassifier.Category.CALL
    if (personal && (RecipientGuard.isMultiTargetScreen(i.screen) || RecipientGuard.isGroupChat(i.screen, i.screenHeight))) {
      category = TapClassifier.Category.SENSITIVE
    }
    val named = if (category == TapClassifier.Category.MESSAGE || category == TapClassifier.Category.CALL) {
      RecipientGuard.status(i.command ?: "", RecipientGuard.findRecipient(i.screen, i.screenHeight)) == RecipientGuard.Status.NAMED
    } else {
      true
    }
    // Same as decide.ts: a send with several filled message boxes always asks.
    val unclearSend = category == TapClassifier.Category.MESSAGE && filledMessageBoxes(i.screen) > 1
    val needsConfirm = p.level(category) == SafetyPolicy.Level.ASK || !named || unclearSend
    return when {
      i.grantMatches -> Decision.AllowWithGrant
      needsConfirm -> Decision.Block("BLOCKED_ACTION", "$CONFIRM_MARKER This needs the user's confirmation first.")
      else -> Decision.Automatic(category, p.undo)
    }
  }

  /**
   * Fail closed (review M5-round1 MUST-2): decide only when the active window was read, the tapped
   * element belongs to it, and the clickable parent Android will click was found in that fresh tree.
   */
  fun preflight(rootPresent: Boolean, nodeInActiveWindow: Boolean, targetFound: Boolean): Boolean =
    rootPresent && nodeInActiveWindow && targetFound

  /** A window drawn over the app (keyboard, system UI, an overlay) — for the gesture fallback. */
  data class Window(val type: Int, val layer: Int, val left: Int, val top: Int, val right: Int, val bottom: Int) {
    fun contains(x: Float, y: Float) = x >= left && x < right && y >= top && y < bottom
  }

  /**
   * Gesture fallback (review M4-round1 SHOULD-3): a tap gesture lands on whatever is on top at
   * that point. Only allowed when no other window above the app's window covers the point
   * (keyboard "Send"/Enter key, system bars, overlays — including our own pill).
   */
  fun gestureAllowed(x: Float, y: Float, appLayer: Int, windows: List<Window>): Boolean =
    windows.none { it.layer > appLayer && it.contains(x, y) }
}
