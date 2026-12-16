package dev.balraj.phoneagent.core

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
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
    val raw = root?.let { toRaw(it, depth = 0) }
    val sid = sidCounter.incrementAndGet()
    val result = compactor.compact(
      raw,
      pkg = ScreenCompactor.stripControl(root?.packageName?.toString() ?: ""),
      sid = sid,
      ts = System.currentTimeMillis(),
      screenWidth = metrics.widthPixels,
      screenHeight = metrics.heightPixels,
    )
    lastSid = sid
    lastRefs = result.refs
    return result.screen
  }

  fun tap(sid: Long, index: Int): ActionResult {
    val node = resolve(sid, index) ?: return staleOrMissing(sid)
    var target: AccessibilityNodeInfo? = node
    while (target != null && !target.isClickable) target = target.parent
    if (target != null && target.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
      return ActionResult(true)
    }
    // Fallback: a real tap gesture at the element's centre.
    val r = Rect().also { node.getBoundsInScreen(it) }
    return if (gestureTap(r.exactCenterX(), r.exactCenterY())) {
      ActionResult(true)
    } else {
      ActionResult(false, "UNKNOWN", "Tap was not delivered")
    }
  }

  fun typeText(sid: Long, index: Int, text: String): ActionResult {
    val node = resolve(sid, index) ?: return staleOrMissing(sid)
    when (val v = ActionGuard.checkTypeText(node.isPassword)) {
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

  fun openApp(pkg: String): ActionResult {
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
  }
}
