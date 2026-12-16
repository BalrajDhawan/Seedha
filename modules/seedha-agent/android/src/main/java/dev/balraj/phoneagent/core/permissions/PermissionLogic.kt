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

  /** Android 15 (API 35) moved restricted settings into "enhanced confirmation", where MODE_DEFAULT means "decide by install source". */
  const val ENHANCED_CONFIRMATION_MIN_SDK = 35

  /** App stores whose installs Android does not restrict. Anything else (browser download, file manager) counts as sideloaded. */
  val STORE_INSTALLERS = setOf(
    "com.android.vending", // Google Play
    "com.sec.android.app.samsungapps", // Galaxy Store
    "com.xiaomi.market", "com.xiaomi.mipicks", // Xiaomi GetApps
    "com.heytap.market", "com.oppo.market", // Oppo / Realme
    "com.bbk.appstore", // Vivo
    "com.huawei.appmarket",
    "com.amazon.venezia",
  )

  /** True = installed by a known store, false = sideloaded, null = Android did not say. */
  fun installedFromStore(installerPackage: String?, lookupFailed: Boolean): Boolean? = when {
    lookupFailed -> null
    installerPackage.isNullOrBlank() -> false
    else -> installerPackage in STORE_INSTALLERS
  }

  /**
   * State of the "Allow restricted settings" step.
   *  - "not_needed": Android 12 or older, or nothing to do.
   *  - "allowed": the user allowed it (MODE_ALLOWED), or Accessibility is already on (so it no longer matters).
   *  - "restricted": Android blocks turning on Accessibility until the user allows it in App info.
   *  - "unknown": the phone did not tell us; the UI shows "?" and the instructions anyway.
   * A false "allowed" is the worst outcome (it sends the user to a switch Android refuses), so
   * anything uncertain maps to "unknown" or "restricted", never "allowed".
   *
   * MODE_DEFAULT: on Android 13–14 the op is set explicitly at install, and DEFAULT behaves as
   * allowed. On Android 15+ DEFAULT means "decide from the install source": sideloaded → restricted,
   * store or unknown installer → unknown.
   */
  fun restrictedSettingsState(
    sdkInt: Int,
    opMode: Int?,
    accessibilityEnabled: Boolean,
    installedFromStore: Boolean? = null,
  ): String = when {
    sdkInt < RESTRICTED_SETTINGS_MIN_SDK -> "not_needed"
    accessibilityEnabled -> "allowed"
    opMode == null -> "unknown"
    opMode == MODE_ALLOWED -> "allowed"
    opMode == MODE_DEFAULT && sdkInt < ENHANCED_CONFIRMATION_MIN_SDK -> "allowed"
    opMode == MODE_DEFAULT -> if (installedFromStore == false) "restricted" else "unknown"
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
