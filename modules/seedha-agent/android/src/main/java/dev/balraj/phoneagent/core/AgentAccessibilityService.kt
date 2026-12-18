package dev.balraj.phoneagent.core

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.os.Build
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.os.SystemClock
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.content.ActivityNotFoundException
import android.net.Uri
import dev.balraj.phoneagent.core.guard.ActionGuard
import dev.balraj.phoneagent.core.guard.IntentGuard
import dev.balraj.phoneagent.core.guard.MoneyGuard
import dev.balraj.phoneagent.core.guard.RecipientGuard
import dev.balraj.phoneagent.core.guard.TapClassifier
import dev.balraj.phoneagent.core.guard.TapInputs
import dev.balraj.phoneagent.core.guard.TapPolicy
import dev.balraj.phoneagent.core.screen.CompactScreen
import dev.balraj.phoneagent.core.screen.RawNode
import dev.balraj.phoneagent.core.screen.ScreenCompactor
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.atomic.AtomicLong

/**
 * The "eyes and hands" (AGT-1). Reads the active window as compact JSON and performs
 * generic primitives: tap, type, scroll, back, home, open app. It never decides what
 * to do; the agent loop (TypeScript) does.
 *
 * M5: it does enforce the safety rules a second time, on what it really touches (SAFE-1..5,
 * docs/architecture/safety.md): screens of payment / blocked / switched-off apps are withheld,
 * payments are paused (owner decision 2026-12-17): during a payment task nothing is done, payment apps
 * are never opened, and a window that shows money anywhere is withheld and never touched; payment
 * buttons are never clicked, send/call/delete/settings taps need the user's grant for
 * that element (or run after the Undo countdown in Fully automatic mode), secrets are never typed,
 * and the gesture fallback cannot press anything the click path would not.
 */
class AgentAccessibilityService : AccessibilityService() {

  /** Result of an action, mirrored by `ActionResult` in src/native/types.ts. */
  data class ActionResult(val ok: Boolean, val error: String? = null, val message: String? = null) {
    fun toMap(): Map<String, Any?> = mapOf("ok" to ok, "error" to error, "message" to message)
  }

  private val compactor = ScreenCompactor()
  private val sidCounter = AtomicLong(0)
  @Volatile private var lastSid: Long = -1
  @Volatile private var lastRefs: List<AccessibilityNodeInfo?> = emptyList()
  @Volatile private var lastEventAt: Long = 0
  @Volatile private var changeWaiter: CompletableDeferred<Unit>? = null

  val pill by lazy { StopPill(this) }

  override fun onServiceConnected() {
    super.onServiceConnected()
    instance = this
    AgentRuntime.onServiceStateChanged?.invoke(true)
  }

  override fun onUnbind(intent: Intent?): Boolean {
    pill.hide()
    instance = null
    AgentRuntime.onServiceStateChanged?.invoke(false)
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    pill.hide()
    if (instance === this) instance = null
    super.onDestroy()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    if (event.packageName == packageName) return // ignore our own overlay/app
    lastEventAt = SystemClock.uptimeMillis()
    changeWaiter?.complete(Unit)
  }

  override fun onInterrupt() = Unit

  /** Reads the active window. Returns compact JSON (format v1) and records it for debug reports. */
  fun readScreen(): CompactScreen {
    val root = rootInActiveWindow
    val metrics = screenSize()
    val pkg = ScreenCompactor.stripControl(root?.packageName?.toString() ?: "")
    val sid = sidCounter.incrementAndGet()
    // SAFE-3/4/5: an off-limits app's screen is never read (nothing reaches JS, the AI or the debug buffer).
    // Payments paused (QUESTIONS 16): nothing is read during a payment task, and a window that shows
    // money anywhere (also in elements not on screen — fail closed) is withheld as "money".
    var withheld = if (AgentRuntime.paymentTask) "payment" else AgentRuntime.policy.withheld(pkg)
    var raw = if (withheld == null) root?.let { toRaw(it, depth = 0) } else null
    if (withheld == null && pkg != packageName && MoneyGuard.windowShowsMoney(raw)) {
      withheld = "money"
      raw = null
    }
    val result = compactor.compact(
      raw,
      pkg = pkg,
      sid = sid,
      ts = System.currentTimeMillis(),
      screenWidth = metrics.widthPixels,
      screenHeight = metrics.heightPixels,
    )
    lastSid = sid
    lastRefs = result.refs
    AgentRuntime.grants.onRead(sid) // a confirmation survives one screen read only (MUST-1)
    return if (withheld == null) result.screen else result.screen.copy(blocked = withheld)
  }

  /** What the native guard needs about the current window: its package, tree, compact elements. */
  private class Window(val pkg: String, val raw: RawNode<AccessibilityNodeInfo>?, val compact: CompactScreen)

  private fun currentWindow(): Window {
    val root = rootInActiveWindow
    val metrics = screenSize()
    val pkg = root?.packageName?.toString() ?: ""
    val raw = root?.let { toRaw(it, depth = 0) }
    val compact = compactor.compact(raw, pkg, sid = -1, ts = 0, screenWidth = metrics.widthPixels, screenHeight = metrics.heightPixels).screen
    return Window(pkg, raw, compact)
  }

  private fun nearestClickable(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
    var target: AccessibilityNodeInfo? = node
    while (target != null && !target.isClickable) target = target.parent
    return target
  }

  /** Labels of the element itself (no merging) — what JS classified. */
  private fun ownLabels(n: AccessibilityNodeInfo) = TapClassifier.Labels.of(
    if (n.isPassword) null else n.text?.toString(),
    n.contentDescription?.toString(),
    ScreenCompactor.shortId(n.viewIdResourceName),
  )

  /**
   * SAFE-1: records the user's Confirm for element [index] of snapshot [sid] — the clickable
   * element Android will really click, with its merged labels. Called by askConfirmation.
   */
  fun grantConfirmation(sid: Long, index: Int): Boolean {
    val node = resolve(sid, index) ?: return false
    val target = nearestClickable(node) ?: node
    val w = currentWindow()
    val raw = TapInputs.find(w.raw, target) ?: return false
    // Bound to this snapshot: only the very next screen read may carry it on (see GrantStore).
    AgentRuntime.grants.give(target, TapInputs.key(raw), sid)
    return true
  }

  /**
   * Carried forward 40 (review M6-round1 MUST-3): the AI repeated request_confirmation for element
   * [index] of snapshot [sid]. Renews the user's existing grant only if it is for this identical element
   * with identical labels (GrantStore.renew); never creates one.
   */
  fun renewConfirmation(sid: Long, index: Int): Boolean {
    val node = resolve(sid, index) ?: return false
    val target = nearestClickable(node) ?: node
    val raw = TapInputs.find(currentWindow().raw, target) ?: return false
    return AgentRuntime.grants.renew(target, TapInputs.key(raw), sid)
  }

  /** Everything the native decision for one tap needs, read fresh from the active window. */
  private class TapContext(val decision: TapPolicy.Decision, val window: Window, val classes: List<TapClassifier.TapClass>)

  /**
   * Fail closed (review M5-round1 MUST-2): without the active window, with the tapped node in
   * another window, or with the clickable parent missing from the fresh tree, nothing is decided
   * on partial labels — the tap is refused ("screen changed, read again").
   */
  private fun evaluate(node: AccessibilityNodeInfo, tapSid: Long): TapContext? {
    val root = rootInActiveWindow
    val w = currentWindow()
    val target = nearestClickable(node)
    val rawTarget = target?.let { TapInputs.find(w.raw, it) }
    val ok = TapPolicy.preflight(
      rootPresent = root != null && w.raw != null,
      nodeInActiveWindow = root != null && node.windowId == root.windowId,
      targetFound = target == null || rawTarget != null,
    )
    if (!ok) return null
    val classes = mutableListOf(TapClassifier.classify(ownLabels(node), w.pkg))
    if (rawTarget != null) classes += TapClassifier.classify(TapInputs.merged(rawTarget), w.pkg)
    val key = rawTarget?.let { TapInputs.key(it) } ?: ""
    val nav = target ?: node
    val decision = TapPolicy.decide(
      TapPolicy.Input(
        pkg = w.pkg,
        classes = classes,
        screen = w.compact.nodes,
        screenHeight = w.compact.h,
        // SHOULD-11: navigation is judged on what is really clicked.
        isNavigation = RecipientGuard.isNavigationControl(nav.text?.toString(), nav.contentDescription?.toString(), ScreenCompactor.shortId(nav.viewIdResourceName)),
        command = AgentRuntime.taskCommand,
        paymentTask = AgentRuntime.paymentTask,
        policy = AgentRuntime.policy,
        grantMatches = target != null && AgentRuntime.grants.matches(target, key, tapSid),
        moneyOnScreen = w.pkg != packageName && MoneyGuard.windowShowsMoney(w.raw),
        unlabelledTarget = (rawTarget?.let { TapInputs.merged(it) } ?: ownLabels(node)).let { it.text == null && it.desc == null && it.id == null } &&
          ownLabels(node).let { it.text == null && it.desc == null && it.id == null },
      ),
    )
    return TapContext(decision, w, classes)
  }

  private val screenChanged = ActionResult(false, "ELEMENT_NOT_FOUND", "The screen changed since it was read. Read the screen again. Nothing was tapped.")

  /**
   * Taps element [index] of snapshot [sid] (AGT-1) after the native safety decision (M5,
   * [TapPolicy]). [note] describes a send/call/delete for the Undo countdown.
   */
  suspend fun tap(sid: Long, index: Int, note: String?): ActionResult {
    val node = resolve(sid, index) ?: return staleOrMissing(sid).also { AgentRuntime.grants.clear() }
    var ctx = evaluate(node, sid) ?: return screenChanged.also { AgentRuntime.grants.clear() }
    when (val d = ctx.decision) {
      is TapPolicy.Decision.Block -> {
        AgentRuntime.grants.clear() // a different tap ends any confirmation (MUST-1)
        return ActionResult(false, d.error, d.message)
      }
      TapPolicy.Decision.AllowWithGrant -> AgentRuntime.grants.consume() // one confirmed tap only
      is TapPolicy.Decision.Automatic -> {
        AgentRuntime.grants.clear()
        if (d.undo) {
          if (undoCountdown(note ?: "About to ${d.category.key}")) return ActionResult(false, "USER_CANCELLED", "Undone")
          if (!node.refresh()) return ActionResult(false, "ELEMENT_NOT_FOUND", "The screen changed during the countdown. Nothing was tapped.")
          // SHOULD-1: decide again on the screen as it is now (a header or recipient may have changed).
          val again = evaluate(node, sid) ?: return screenChanged
          if (again.decision !is TapPolicy.Decision.Automatic) {
            return (again.decision as? TapPolicy.Decision.Block)?.let { ActionResult(false, it.error, it.message) }
              ?: ActionResult(false, "BLOCKED_ACTION", "${TapPolicy.CONFIRM_MARKER} The screen changed during the countdown.")
          }
          ctx = again // the gesture fallback below uses the screen as it is now (review M5-round2 SHOULD-6)
        }
      }
      TapPolicy.Decision.Allow -> AgentRuntime.grants.clear()
    }
    if (AgentRuntime.stop.isRequested) return ActionResult(false, "USER_CANCELLED", "Stopped")
    val target = nearestClickable(node)
    if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return ActionResult(true)
    // Fallback: a real tap gesture at the centre (review M4-round1 SHOULD-3). It presses whatever is
    // on top at that point, so: nothing more dangerous than what was decided may be under it, no
    // other window (keyboard, system bar, overlay) may cover it, and the app's window must be known.
    val r = Rect().also { (target ?: node).getBoundsInScreen(it) }
    val x = r.exactCenterX()
    val y = r.exactCenterY()
    val decided = TapClassifier.worstOf(ctx.classes)
    val underPoint = TapInputs.hitChain(ctx.window.raw, x, y).map { TapClassifier.classify(TapInputs.merged(it), ctx.window.pkg) }
    if (TapClassifier.worstOf(underPoint).rank > decided.rank) {
      return ActionResult(false, "BLOCKED_ACTION", "Another button is under that point. Nothing was tapped.")
    }
    val layer = appWindowLayer()
    if (layer == Int.MAX_VALUE || !TapPolicy.gestureAllowed(x, y, layer, overlayWindows())) {
      return ActionResult(false, "BLOCKED_ACTION", "Something covers that point (keyboard or another window). Nothing was tapped.")
    }
    return if (gestureTap(x, y)) ActionResult(true) else ActionResult(false, "UNKNOWN", "Tap was not delivered")
  }

  /** SAFE-1 Undo countdown on the pill. True when the user pressed Undo (or STOP). */
  private suspend fun undoCountdown(text: String): Boolean {
    val pending = CompletableDeferred<Boolean>()
    AgentRuntime.pendingUndo = pending
    pill.showUndo(text.take(200), UNDO_SECONDS)
    val undone = withTimeoutOrNull(UNDO_SECONDS * 1000L) { pending.await() } ?: false
    if (AgentRuntime.pendingUndo === pending) AgentRuntime.pendingUndo = null
    pill.hideUndo()
    return undone || AgentRuntime.stop.isRequested
  }

  private fun appWindowLayer(): Int {
    val active = rootInActiveWindow?.windowId ?: return Int.MAX_VALUE
    return windows.firstOrNull { it.id == active }?.layer ?: Int.MAX_VALUE
  }

  /** Every window except the app's own (keyboard, system bars, overlays incl. our pill). */
  private fun overlayWindows(): List<TapPolicy.Window> {
    val active = rootInActiveWindow?.windowId
    return windows.filter { it.id != active }.map { win ->
      val b = Rect().also { win.getBoundsInScreen(it) }
      TapPolicy.Window(win.type, win.layer, b.left, b.top, b.right, b.bottom)
    }
  }

  private fun fieldLabel(n: AccessibilityNodeInfo): String {
    val hint = if (Build.VERSION.SDK_INT >= 26) n.hintText?.toString() else null
    val shownHint = if (Build.VERSION.SDK_INT >= 26 && n.isShowingHintText) n.text?.toString() else null
    return listOfNotNull(ScreenCompactor.shortId(n.viewIdResourceName), n.contentDescription?.toString(), hint, shownHint).joinToString(" ")
  }

  fun typeText(sid: Long, index: Int, text: String): ActionResult {
    AgentRuntime.grants.clear() // any other action ends a confirmation (MUST-1)
    val node = resolve(sid, index) ?: return staleOrMissing(sid)
    // Fail closed: the whole active window is read for money; without it nothing is typed.
    val w = currentWindow()
    if (w.raw == null) return screenChanged
    val pkg = w.pkg
    val money = pkg != packageName && MoneyGuard.windowShowsMoney(w.raw)
    when (val v = ActionGuard.checkTypeText(node.isPassword, fieldLabel(node), text, pkg, AgentRuntime.policy, AgentRuntime.taskCommand, money, AgentRuntime.paymentTask)) {
      is ActionGuard.Verdict.Block -> return ActionResult(false, v.category, v.reason)
      ActionGuard.Verdict.Allow -> Unit
    }
    if (!node.isEditable) return ActionResult(false, "ELEMENT_NOT_FOUND", "Element $index is not a text field")
    node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
    val args = Bundle().apply {
      putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, ActionGuard.singleLine(text))
    }
    return if (node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) {
      ActionResult(true)
    } else {
      ActionResult(false, "UNKNOWN", "Could not set text")
    }
  }

  /** index < 0 scrolls the first scrollable element on screen. */
  fun scroll(sid: Long, index: Int, forward: Boolean): ActionResult {
    AgentRuntime.grants.clear()
    appRefusal(rootInActiveWindow?.packageName?.toString() ?: "")?.let { return it }
    // Payments paused (review M5-round7 SHOULD-3): no scrolling on a window that shows money; fail closed.
    val w = currentWindow()
    if (w.raw == null) return screenChanged
    if (w.pkg != packageName && MoneyGuard.windowShowsMoney(w.raw)) return ActionResult(false, "BLOCKED_ACTION", MoneyGuard.MONEY_MESSAGE)
    val node: AccessibilityNodeInfo = if (index >= 0) {
      resolve(sid, index) ?: return staleOrMissing(sid)
    } else {
      findFirstScrollable(rootInActiveWindow) ?: return ActionResult(false, "ELEMENT_NOT_FOUND", "Nothing scrollable on screen")
    }
    var target: AccessibilityNodeInfo? = node
    while (target != null && !target.isScrollable) target = target.parent
    val action = if (forward) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
    return if (target?.performAction(action) == true) {
      ActionResult(true)
    } else {
      ActionResult(false, "ELEMENT_NOT_FOUND", "Element cannot scroll")
    }
  }

  fun back(): ActionResult = global(GLOBAL_ACTION_BACK).also { AgentRuntime.grants.clear() }

  fun home(): ActionResult = global(GLOBAL_ACTION_HOME).also { AgentRuntime.grants.clear() }

  /** SAFE-3/4/5: nothing is touched in an off-limits app or while the agent is switched off. */
  private fun appRefusal(pkg: String): ActionResult? {
    val p = AgentRuntime.policy
    if (p.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
    if (AgentRuntime.paymentTask) return ActionResult(false, "BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE)
    if (p.isPaymentApp(pkg)) return ActionResult(false, "BLOCKED_APP", MoneyGuard.PAYMENT_MESSAGE)
    if (p.withheld(pkg) != null) return ActionResult(false, "BLOCKED_APP", "The assistant does not touch this app.")
    return null
  }

  fun openApp(pkg: String): ActionResult {
    AgentRuntime.grants.clear()
    val p = AgentRuntime.policy
    if (p.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
    // Payments paused (owner decision, QUESTIONS 16): no payment task, never a payment / UPI / bank / wallet app.
    if (AgentRuntime.paymentTask) return ActionResult(false, "BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE)
    if (p.isPaymentApp(pkg)) return ActionResult(false, "BLOCKED_APP", MoneyGuard.PAYMENT_MESSAGE)
    // SAFE-4/5: never open a blocked or switched-off app.
    if (p.isBlockedApp(pkg) || p.isDisabledApp(pkg)) return ActionResult(false, "BLOCKED_APP", "The assistant does not open this app.")
    val intent = packageManager.getLaunchIntentForPackage(pkg)
      ?: return ActionResult(false, "ELEMENT_NOT_FOUND", "App $pkg is not installed or has no launcher screen")
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    return try {
      startActivity(intent)
      ActionResult(true)
    } catch (e: Exception) {
      ActionResult(false, "UNKNOWN", e.message)
    }
  }

  /**
   * Opens a quick-action link / intent (AGT-6). The spec was checked by IntentGuard; if no app
   * can open it, the fallback (e.g. the browser instead of the YouTube app) is tried.
   */
  fun openIntent(plan: IntentGuard.Plan): ActionResult {
    AgentRuntime.grants.clear()
    val policy = AgentRuntime.policy
    if (policy.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
    if (AgentRuntime.paymentTask) return ActionResult(false, "BLOCKED_ACTION", MoneyGuard.PAYMENT_TASK_MESSAGE)
    if (IntentGuard.targetPackages(plan).any { policy.isPaymentApp(it) }) return ActionResult(false, "BLOCKED_APP", MoneyGuard.PAYMENT_MESSAGE)
    if (IntentGuard.targetPackages(plan).any { policy.isBlockedApp(it) || policy.isDisabledApp(it) }) {
      return ActionResult(false, "BLOCKED_APP", "The assistant is switched off for this app for now.")
    }
    var p: IntentGuard.Plan? = plan
    while (p != null) {
      val intent = Intent(p.action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      p.data?.let { intent.data = Uri.parse(it) }
      p.pkg?.let { intent.setPackage(it) }
      for ((k, v) in p.extras) {
        when (v) {
          is String -> intent.putExtra(k, v)
          is Int -> intent.putExtra(k, v)
          is Boolean -> intent.putExtra(k, v)
        }
      }
      try {
        startActivity(intent)
        return ActionResult(true)
      } catch (_: ActivityNotFoundException) {
        p = p.fallback
      } catch (e: SecurityException) {
        return ActionResult(false, "BLOCKED_ACTION", e.message)
      }
    }
    return ActionResult(false, "ELEMENT_NOT_FOUND", "No app on this phone can open that.")
  }

  /** Called on STOP so a pending waitForChange returns at once. */
  fun wakeWaiters() {
    changeWaiter?.complete(Unit)
  }

  /** Suspends until another app's window changes, STOP is pressed, or [timeoutMs] passes. True if it changed. */
  suspend fun waitForChange(timeoutMs: Long): Boolean {
    if (AgentRuntime.stop.isRequested) return false
    val waiter = CompletableDeferred<Unit>()
    changeWaiter = waiter
    val changed = withTimeoutOrNull(timeoutMs) { waiter.await() } != null
    if (changeWaiter === waiter) changeWaiter = null
    return changed && !AgentRuntime.stop.isRequested
  }

  private fun global(action: Int): ActionResult =
    if (performGlobalAction(action)) ActionResult(true) else ActionResult(false, "UNKNOWN", "Global action failed")

  private fun resolve(sid: Long, index: Int): AccessibilityNodeInfo? {
    if (sid != lastSid) return null
    val refs = lastRefs
    if (index !in refs.indices) return null
    val node = refs[index] ?: return null
    return if (node.refresh()) node else null
  }

  private fun staleOrMissing(sid: Long): ActionResult =
    if (sid != lastSid) {
      ActionResult(false, "ELEMENT_NOT_FOUND", "Screen changed since it was read (stale snapshot $sid, latest $lastSid). Read the screen again.")
    } else {
      ActionResult(false, "ELEMENT_NOT_FOUND", "No element with that index on the current screen")
    }

  private fun findFirstScrollable(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
    if (node == null) return null
    if (node.isScrollable && node.isVisibleToUser) return node
    for (i in 0 until node.childCount) {
      findFirstScrollable(node.getChild(i))?.let { return it }
    }
    return null
  }

  private fun gestureTap(x: Float, y: Float): Boolean {
    val path = Path().apply { moveTo(x, y) }
    val gesture = GestureDescription.Builder()
      .addStroke(GestureDescription.StrokeDescription(path, 0, 60))
      .build()
    return dispatchGesture(gesture, null, null)
  }

  private fun toRaw(node: AccessibilityNodeInfo, depth: Int): RawNode<AccessibilityNodeInfo> {
    val r = Rect()
    node.getBoundsInScreen(r)
    val children = if (depth > 60) {
      emptyList()
    } else {
      (0 until node.childCount).mapNotNull { node.getChild(it) }.map { toRaw(it, depth + 1) }
    }
    return RawNode(
      ref = node,
      viewId = node.viewIdResourceName,
      // Password text is dropped here too; the compactor drops it again.
      text = if (node.isPassword) null else node.text?.toString(),
      desc = node.contentDescription?.toString(),
      className = node.className?.toString(),
      left = r.left, top = r.top, right = r.right, bottom = r.bottom,
      visible = node.isVisibleToUser,
      clickable = node.isClickable,
      editable = node.isEditable,
      scrollable = node.isScrollable,
      password = node.isPassword,
      checked = node.isCheckable && node.isChecked,
      children = children,
    )
  }

  @Suppress("DEPRECATION")
  private fun screenSize(): DisplayMetrics {
    val wm = getSystemService(WINDOW_SERVICE) as WindowManager
    val metrics = DisplayMetrics()
    wm.defaultDisplay.getRealMetrics(metrics)
    return metrics
  }

  companion object {
    @Volatile var instance: AgentAccessibilityService? = null
      private set

    /** SAFE-1: length of the Undo countdown before a Fully automatic send / call / delete. */
    const val UNDO_SECONDS = 3
  }
}
