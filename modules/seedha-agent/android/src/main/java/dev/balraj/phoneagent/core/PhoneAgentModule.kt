package dev.balraj.phoneagent.core

import android.content.Context
import android.content.Intent
import android.provider.Settings
import dev.balraj.phoneagent.core.guard.MoneyGuard
import dev.balraj.phoneagent.core.guard.IntentGuard
import dev.balraj.phoneagent.core.guard.SafetyPolicy
import dev.balraj.phoneagent.core.loopback.LoopbackServer
import dev.balraj.phoneagent.core.permissions.PermissionProbe
import dev.balraj.phoneagent.core.screen.ScreenCompactor
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.withContext

/**
 * JS bridge. Exposes primitives only; every decision lives in TypeScript (src/agent).
 * JS wrapper with types: src/native/agent.ts.
 */
class PhoneAgentModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun service(): AgentAccessibilityService? = AgentAccessibilityService.instance

  private fun notConnected() = mapOf(
    "ok" to false,
    "error" to "PERMISSION_MISSING",
    "message" to "Accessibility service is not turned on",
  )

  private suspend fun askConfirmation(question: String, timeoutMs: Long, sid: Long?, index: Int?): String {
    val s = service() ?: return "unavailable"
    if (AgentRuntime.stop.isRequested) return "cancel"
    AgentRuntime.grants.clear() // a new question replaces any earlier, unused confirmation
    AgentRuntime.pendingConfirmation?.complete("cancel")
    val pending = CompletableDeferred<String>()
    AgentRuntime.pendingConfirmation = pending
    s.pill.showConfirmation(question.take(400))
    val answer = withTimeoutOrNull(timeoutMs.coerceIn(1_000L, 5 * 60_000L)) { pending.await() } ?: "timeout"
    if (AgentRuntime.pendingConfirmation === pending) AgentRuntime.pendingConfirmation = null
    s.pill.hideConfirmation()
    // SAFE-1 second layer: the Confirm is recorded natively for exactly that element.
    if (answer == "confirm" && sid != null && index != null && !AgentRuntime.stop.isRequested) {
      if (!s.grantConfirmation(sid, index)) return "cancel" // the element is gone: nothing to confirm
    }
    return answer
  }

  override fun definition() = ModuleDefinition {
    Name("PhoneAgentCore")

    Events("onStop", "onNativeLoopFinished", "onServiceStateChanged")

    OnCreate {
      AgentRuntime.onStopPressed = { sendEvent("onStop", mapOf("at" to System.currentTimeMillis())) }
      AgentRuntime.onNativeLoopFinished = { json -> sendEvent("onNativeLoopFinished", mapOf("result" to json)) }
      AgentRuntime.onServiceStateChanged = { on -> sendEvent("onServiceStateChanged", mapOf("enabled" to on)) }
    }

    OnDestroy {
      AgentRuntime.onStopPressed = null
      AgentRuntime.onNativeLoopFinished = null
      AgentRuntime.onServiceStateChanged = null
    }

    /** True when the system has our service enabled AND it is connected. */
    Function("isServiceEnabled") {
      PermissionProbe.accessibilityEnabledInSettings(context) && service() != null
    }

    Function("isServiceEnabledInSettings") {
      PermissionProbe.accessibilityEnabledInSettings(context)
    }

    /** ONB-2: real state of every permission the checklist shows. Re-read on every app resume. */
    Function("getPermissionStates") {
      PermissionProbe.states(context)
    }

    Function("openAppDetails") {
      PermissionProbe.openAppDetails(context)
    }

    Function("openNotificationSettings") {
      PermissionProbe.openNotificationSettings(context)
    }

    Function("requestBatteryExemption") {
      PermissionProbe.requestBatteryExemption(context)
    }

    /** Opens a phone maker's settings screen (OEM battery tips). False if this phone has no such screen. */
    Function("openComponent") { pkg: String, cls: String ->
      PermissionProbe.openComponent(context, pkg, cls)
    }

    Function("openAccessibilitySettings") {
      context.startActivity(
        Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }

    /** Compact screen JSON (format v1) as a string, plus a token estimate. */
    AsyncFunction("readScreen") {
      val s = service() ?: return@AsyncFunction mapOf("ok" to false, "error" to "PERMISSION_MISSING")
      val screen = s.readScreen()
      val json = screen.toJson()
      AgentRuntime.record(json)
      mapOf("ok" to true, "json" to json, "tokenEstimate" to ScreenCompactor.estimateTokens(json))
    }

    /** M5: the native guard decides on the element really clicked (TapPolicy); [note] is shown during Undo. */
    AsyncFunction("tap") Coroutine { sid: Double, index: Int, note: String? ->
      service()?.tap(sid.toLong(), index, note)?.toMap() ?: notConnected()
    }

    AsyncFunction("typeText") { sid: Double, index: Int, text: String ->
      service()?.typeText(sid.toLong(), index, text)?.toMap() ?: notConnected()
    }

    AsyncFunction("scroll") { sid: Double, index: Int, forward: Boolean ->
      service()?.scroll(sid.toLong(), index, forward)?.toMap() ?: notConnected()
    }

    AsyncFunction("back") {
      service()?.back()?.toMap() ?: notConnected()
    }

    AsyncFunction("home") {
      service()?.home()?.toMap() ?: notConnected()
    }

    AsyncFunction("openApp") { pkg: String ->
      service()?.openApp(pkg)?.toMap() ?: notConnected()
    }

    /**
     * Quick-action link / intent (AGT-6). [spec] is the JS IntentSpec; IntentGuard allows only
     * VIEW / DIAL / SENDTO / SET_ALARM / SET_TIMER with fixed schemes and extras. Never CALL or SEND.
     */
    AsyncFunction("openIntent") { spec: Map<String, Any?> ->
      val s = service() ?: return@AsyncFunction notConnected()
      when (val r = IntentGuard.check(spec)) {
        is IntentGuard.Result.Rejected -> mapOf("ok" to false, "error" to "BLOCKED_ACTION", "message" to r.reason)
        is IntentGuard.Result.Ok -> s.openIntent(r.plan).toMap()
      }
    }

    /**
     * Shows [question] with Confirm / Cancel on the floating pill and waits (SAFE-1 groundwork).
     * Returns "confirm", "cancel" (also on STOP), "timeout", or "unavailable" (no accessibility service).
     */
    AsyncFunction("askConfirmation") Coroutine { question: String, timeoutMs: Double, sid: Double?, index: Int? ->
      askConfirmation(question, timeoutMs.toLong(), sid?.toLong(), index)
    }

    /** M5: the user's levels and app lists for the native guard (SAFE-1..5). Missing values = safe defaults. */
    Function("setSafetyPolicy") { policy: Map<String, Any?> ->
      AgentRuntime.policy = SafetyPolicy.fromMap(policy)
    }

    /** M5 SAFE-2a: the running task's command, memory only; null at the end of a task (also drops any grant). */
    Function("setTaskCommand") { command: String? ->
      AgentRuntime.paymentTask = MoneyGuard.isPaymentCommand(command) // the full command, like JS
      AgentRuntime.taskCommand = command?.take(2000)
      AgentRuntime.grants.clear()
    }

    /** AGT-7: posts the task result as a dismissable notification. */
    Function("notifyResult") { title: String, text: String ->
      AgentForegroundService.notifyResult(context, title, text)
    }

    AsyncFunction("waitForChange") Coroutine { timeoutMs: Double ->
      service()?.waitForChange(timeoutMs.toLong()) ?: false
    }

    /**
     * Native-timed sleep, woken early by STOP. JS timers (setTimeout) can pause while the app is in the
     * background on Android; awaiting this keeps the JS loop moving (AGT-9 option B).
     */
    AsyncFunction("sleep") Coroutine { ms: Double ->
      // Returns false when STOP cut the sleep short.
      AgentRuntime.stop.sleep(ms.toLong())
    }

    Function("startForeground") { text: String ->
      AgentRuntime.stop.clear()
      AgentRuntime.grants.clear()
      AgentForegroundService.start(context, text)
    }

    Function("updateForeground") { text: String ->
      AgentForegroundService.update(context, text)
    }

    Function("stopForeground") {
      AgentForegroundService.stop(context)
    }

    Function("showPill") { text: String ->
      service()?.pill?.show(text) != null
    }

    Function("updatePill") { text: String ->
      service()?.pill?.update(text)
    }

    Function("hidePill") {
      service()?.pill?.hide()
    }

    Function("isStopRequested") {
      AgentRuntime.stop.isRequested
    }

    Function("requestStop") {
      AgentRuntime.requestStop()
    }

    Function("clearStop") {
      AgentRuntime.stop.clear()
      AgentRuntime.grants.clear()
    }

    /** Last 20 screens read (compact JSON strings), oldest first. For debug reports. */
    Function("getRecordedScreens") {
      AgentRuntime.recorder.snapshot()
    }

    /** JS enables this only in development/preview builds. Disabling also clears the buffer. */
    Function("setRecordingEnabled") { enabled: Boolean ->
      AgentRuntime.recordingEnabled = enabled
    }

    /** PRIV-1 device wipe: everything the native part keeps (screen buffer, saved test results). */
    Function("clearLocalData") {
      AgentRuntime.recorder.clear()
      NativeLoopTest.clear(context)
    }

    Function("startNativeLoopTest") { durationMs: Double, intervalMs: Double ->
      NativeLoopTest.start(context, durationMs.toLong(), intervalMs.toLong())
    }

    Function("getNativeLoopResult") {
      NativeLoopTest.lastResult(context)
    }

    /**
     * AI-5 browser sign-in: listens once on 127.0.0.1:[port] for the redirect and returns
     * its query parameters ({ok:true, query}) or {ok:false, error: TIMEOUT|CANCELLED|PORT_BUSY|IO}.
     * Generic primitive; the OAuth logic is in src/ai/siwc/.
     */
    AsyncFunction("awaitLoopbackCallback") Coroutine { port: Int, path: String, state: String, timeoutMs: Double, returnUrl: String ->
      LoopbackServer.current?.cancel()
      val server = LoopbackServer(port, path, state, timeoutMs.toLong().coerceIn(1_000L, 15 * 60_000L), returnUrl)
      LoopbackServer.current = server
      val result = withContext(Dispatchers.IO) { server.await() }
      if (LoopbackServer.current === server) LoopbackServer.current = null
      when (result) {
        is LoopbackServer.Result.Ok -> mapOf("ok" to true, "query" to result.query)
        is LoopbackServer.Result.Failed -> mapOf("ok" to false, "error" to result.error)
      }
    }

    Function("cancelLoopbackCallback") {
      LoopbackServer.current?.cancel()
      LoopbackServer.current = null
    }
  }
}
