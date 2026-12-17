package dev.balraj.phoneagent.core.guard

/**
 * What the native guard enforces (SAFE-1..5). JS pushes it before every step
 * (`setSafetyPolicy`, see src/agent/task.ts nativeSafetyPolicy). Until then — and for every value
 * that is missing or malformed — the safe default applies: Ask first for everything, Undo on,
 * only the built-in app lists, nothing switched off. The lists here can only ADD to the built-in
 * ones in [SafetyLists]. Pure Kotlin, JVM-tested.
 */
data class SafetyPolicy(
  val levels: Map<TapClassifier.Category, Level> = emptyMap(),
  val undo: Boolean = true,
  val extraPaymentApps: Set<String> = emptySet(),
  val extraBlockedApps: Set<String> = emptySet(),
  val disabledApps: Set<String> = emptySet(),
  val agentDisabled: Boolean = false,
) {
  enum class Level { ASK, AUTO }

  /** SENSITIVE (SAFE-2b/c) is always ASK; others follow the user's setting (default ASK). */
  fun level(c: TapClassifier.Category): Level =
    if (c == TapClassifier.Category.SENSITIVE) Level.ASK else levels[c] ?: Level.ASK

  fun isPaymentApp(pkg: String) = pkg in SafetyLists.BUILTIN_PAYMENT_APPS || pkg in extraPaymentApps
  fun isBlockedApp(pkg: String) = pkg in SafetyLists.BUILTIN_BLOCKED_APPS || pkg in extraBlockedApps
  fun isDisabledApp(pkg: String) = pkg in disabledApps

  /** "payment" / "secret" / "disabled" when the app's screen must be withheld, else null (payment apps: never opened, QUESTIONS 16). */
  fun withheld(pkg: String): String? = when {
    isBlockedApp(pkg) -> "secret"
    isDisabledApp(pkg) -> "disabled"
    isPaymentApp(pkg) -> "payment"
    else -> null
  }

  companion object {
    val DEFAULT = SafetyPolicy()
    private val PACKAGE = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")

    private fun pkgs(v: Any?): Set<String> =
      (v as? List<*>)?.mapNotNull { (it as? String)?.takeIf { p -> PACKAGE.matches(p) } }?.toSet() ?: emptySet()

    /** From the JS NativeSafetyPolicy object as the Expo bridge delivers it. */
    fun fromMap(m: Map<String, Any?>?): SafetyPolicy {
      if (m == null) return DEFAULT
      val lv = m["levels"] as? Map<*, *>
      val levels = listOf(TapClassifier.Category.MESSAGE, TapClassifier.Category.CALL, TapClassifier.Category.DELETE)
        .associateWith { if (lv?.get(it.key) == "auto") Level.AUTO else Level.ASK }
      return SafetyPolicy(
        levels = levels,
        undo = m["undo"] != false,
        extraPaymentApps = pkgs(m["paymentApps"]),
        extraBlockedApps = pkgs(m["blockedApps"]),
        disabledApps = pkgs(m["disabledApps"]),
        agentDisabled = m["agentDisabled"] == true,
      )
    }
  }
}
