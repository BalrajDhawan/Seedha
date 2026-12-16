package dev.balraj.phoneagent.core.permissions

/**
 * Pure rules behind the permission checklist (ONB-2). No Android classes here, so they
 * run as plain JVM tests. [PermissionProbe] reads the real phone state and feeds these.
 */
object PermissionLogic {
  /** Android 13 (API 33) added "restricted settings" for apps installed outside an app store. */
  const val RESTRICTED_SETTINGS_MIN_SDK = 33

  /** Android 13 (API 33) made notifications a runtime permission. */
  const val NOTIFICATION_PERMISSION_MIN_SDK = 33

  // AppOpsManager modes (stable public constants, repeated so tests need no Android stubs).
  const val MODE_ALLOWED = 0
  const val MODE_IGNORED = 1
  const val MODE_ERRORED = 2
  const val MODE_DEFAULT = 3

  /**
   * State of the "Allow restricted settings" step.
   *  - "not_needed": Android 12 or older, or nothing to do.
   *  - "allowed": the user allowed it, or Accessibility is already on (so it no longer matters).
   *  - "restricted": Android blocks turning on Accessibility until the user allows it in App info.
   *  - "unknown": the phone did not tell us (op missing); the UI shows the instructions anyway.
   */
  fun restrictedSettingsState(sdkInt: Int, opMode: Int?, accessibilityEnabled: Boolean): String = when {
    sdkInt < RESTRICTED_SETTINGS_MIN_SDK -> "not_needed"
    accessibilityEnabled -> "allowed"
    opMode == null -> "unknown"
    opMode == MODE_ALLOWED || opMode == MODE_DEFAULT -> "allowed"
    else -> "restricted"
  }

  /**
   * Is our accessibility service listed in Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES?
   * Entries look like "pkg/full.Class" or "pkg/.RelativeClass", separated by ':'.
   */
  fun isServiceInEnabledList(enabledServices: String?, packageName: String, className: String): Boolean {
    if (enabledServices.isNullOrBlank()) return false
    return enabledServices.split(':').any { entry ->
      val slash = entry.indexOf('/')
      if (slash <= 0) return@any false
      val pkg = entry.substring(0, slash).trim()
      var cls = entry.substring(slash + 1).trim()
      if (cls.startsWith('.')) cls = pkg + cls
      pkg == packageName && cls == className
    }
  }

  /** Notifications count as on only if the app may post them (covers the Android 13+ permission and the user's switch). */
  fun notificationsOn(sdkInt: Int, runtimePermissionGranted: Boolean, notificationsEnabled: Boolean): Boolean =
    notificationsEnabled && (sdkInt < NOTIFICATION_PERMISSION_MIN_SDK || runtimePermissionGranted)
}
