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
 * payment buttons are never clicked, send/call/delete/settings taps need the user's grant for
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
    val withheld = AgentRuntime.policy.withheld(pkg)
    val raw = if (withheld == null) root?.let { toRaw(it, depth = 0) } else null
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
    AgentRuntime.grants.give(target, TapInputs.key(raw))
    return true
  }

  /**
   * Taps element [index] of snapshot [sid] (AGT-1) after the native safety decision (M5,
   * [TapPolicy]). [note] describes a send/call/delete for the Undo countdown.
   */
  suspend fun tap(sid: Long, index: Int, note: String?): ActionResult {
    val node = resolve(sid, index) ?: return staleOrMissing(sid)
    val w = currentWindow()
    val target = nearestClickable(node)
    val rawTarget = target?.let { TapInputs.find(w.raw, it) }
    val classes = mutableListOf(TapClassifier.classify(ownLabels(node), w.pkg))
    if (rawTarget != null) classes += TapClassifier.classify(TapInputs.merged(rawTarget), w.pkg)
    val key = rawTarget?.let { TapInputs.key(it) } ?: ""
    fun decide(extra: List<TapClassifier.TapClass>) = TapPolicy.decide(
      TapPolicy.Input(
        pkg = w.pkg,
        classes = classes + extra,
        screen = w.compact.nodes,
        screenHeight = w.compact.h,
        isNavigation = RecipientGuard.isNavigationControl(node.text?.toString(), node.contentDescription?.toString(), ScreenCompactor.shortId(node.viewIdResourceName)),
        command = AgentRuntime.taskCommand,
        policy = AgentRuntime.policy,
        grantMatches = target != null && AgentRuntime.grants.matches(target, key),
      ),
    )
    val decision = decide(emptyList())
    when (decision) {
      is TapPolicy.Decision.Block -> return ActionResult(false, decision.error, decision.message)
      TapPolicy.Decision.AllowWithGrant -> AgentRuntime.grants.consume() // one confirmed tap only
      is TapPolicy.Decision.Automatic -> if (decision.undo) {
        if (undoCountdown(note ?: "About to ${decision.category.key}")) return ActionResult(false, "USER_CANCELLED", "Undone")
        if (!node.refresh()) return ActionResult(false, "ELEMENT_NOT_FOUND", "The screen changed during the countdown. Nothing was tapped.")
      }
      TapPolicy.Decision.Allow -> Unit
    }
    if (AgentRuntime.stop.isRequested) return ActionResult(false, "USER_CANCELLED", "Stopped")
    if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return ActionResult(true)
    // Fallback: a real tap gesture at the centre (review M4-round1 SHOULD-3). It presses whatever is
    // on top at that point, so: nothing more dangerous than what was decided may be under it, and no
    // other window (keyboard, system bar, overlay) may cover it.
    val r = Rect().also { (target ?: node).getBoundsInScreen(it) }
    val x = r.exactCenterX()
    val y = r.exactCenterY()
    val decided = TapClassifier.worstOf(classes)
    val underPoint = TapInputs.hitChain(w.raw, x, y).map { TapClassifier.classify(TapInputs.merged(it), w.pkg) }
    if (TapClassifier.worstOf(underPoint).rank > decided.rank) {
      return ActionResult(false, "BLOCKED_ACTION", "Another button is under that point. Nothing was tapped.")
    }
    if (!TapPolicy.gestureAllowed(x, y, appWindowLayer(), overlayWindows())) {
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
    val node = resolve(sid, index) ?: return staleOrMissing(sid)
    val pkg = rootInActiveWindow?.packageName?.toString() ?: node.packageName?.toString() ?: ""
    when (val v = ActionGuard.checkTypeText(node.isPassword, fieldLabel(node), text, pkg, AgentRuntime.policy)) {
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
    appRefusal(rootInActiveWindow?.packageName?.toString() ?: "")?.let { return it }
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

  fun back(): ActionResult = global(GLOBAL_ACTION_BACK)

  fun home(): ActionResult = global(GLOBAL_ACTION_HOME)

  /** SAFE-3/4/5: nothing is touched in an off-limits app or while the agent is switched off. */
  private fun appRefusal(pkg: String): ActionResult? {
    val p = AgentRuntime.policy
    if (p.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
    if (p.isPaymentApp(pkg)) return ActionResult(false, "BLOCKED_ACTION", TapPolicy.PAYMENT_MESSAGE)
    if (p.withheld(pkg) != null) return ActionResult(false, "BLOCKED_APP", "The assistant does not touch this app.")
    return null
  }

  fun openApp(pkg: String): ActionResult {
    val p = AgentRuntime.policy
    if (p.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
    // SAFE-4/5: never open a blocked or switched-off app. Payment apps may be opened (SAFE-3).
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
    val policy = AgentRuntime.policy
    if (policy.agentDisabled) return ActionResult(false, "BLOCKED_ACTION", "The assistant is switched off for now.")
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
