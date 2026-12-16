package dev.balraj.phoneagent.core.permissions

import android.Manifest
import android.annotation.SuppressLint
import android.app.AppOpsManager
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import dev.balraj.phoneagent.core.AgentAccessibilityService

/**
 * Reads the real permission state of this phone (ONB-2) and opens the right system
 * screens. Primitives only: what to show and in which order is decided in TypeScript
 * (src/permissions/).
 */
object PermissionProbe {
  /** Hidden-but-stable AppOps name for "Allow restricted settings" (Android 13+). */
  private const val OPSTR_ACCESS_RESTRICTED_SETTINGS = "android:access_restricted_settings"

  fun accessibilityEnabledInSettings(ctx: Context): Boolean =
    PermissionLogic.isServiceInEnabledList(
      Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES),
      ctx.packageName,
      AgentAccessibilityService::class.java.name,
    )

  fun states(ctx: Context): Map<String, Any?> {
    val sdk = Build.VERSION.SDK_INT
    val inSettings = accessibilityEnabledInSettings(ctx)
    val connected = AgentAccessibilityService.instance != null
    return mapOf(
      "sdkInt" to sdk,
      "manufacturer" to (Build.MANUFACTURER ?: ""),
      "brand" to (Build.BRAND ?: ""),
      "accessibilityInSettings" to inSettings,
      "accessibilityConnected" to connected,
      "restrictedSettings" to PermissionLogic.restrictedSettingsState(
        sdk,
        restrictedOpMode(ctx),
        inSettings,
        installedFromStore(ctx),
      ),
      "microphone" to granted(ctx, Manifest.permission.RECORD_AUDIO),
      "notifications" to notificationsOn(ctx, sdk),
      "batteryUnrestricted" to ignoringBatteryOptimizations(ctx),
    )
  }

  private fun granted(ctx: Context, permission: String): Boolean =
    ctx.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  private fun notificationsOn(ctx: Context, sdk: Int): Boolean {
    val nm = ctx.getSystemService(NotificationManager::class.java)
    val runtime = sdk < PermissionLogic.NOTIFICATION_PERMISSION_MIN_SDK ||
      granted(ctx, Manifest.permission.POST_NOTIFICATIONS)
    return PermissionLogic.notificationsOn(sdk, runtime, nm?.areNotificationsEnabled() ?: false)
  }

  private fun ignoringBatteryOptimizations(ctx: Context): Boolean {
    val pm = ctx.getSystemService(PowerManager::class.java) ?: return false
    return pm.isIgnoringBatteryOptimizations(ctx.packageName)
  }

  /** AppOps mode of the restricted-settings op, or null when this Android does not know the op. */
  private fun restrictedOpMode(ctx: Context): Int? {
    if (Build.VERSION.SDK_INT < PermissionLogic.RESTRICTED_SETTINGS_MIN_SDK) return null
    return try {
      val ops = ctx.getSystemService(AppOpsManager::class.java) ?: return null
      ops.unsafeCheckOpNoThrow(OPSTR_ACCESS_RESTRICTED_SETTINGS, Process.myUid(), ctx.packageName)
    } catch (_: IllegalArgumentException) {
      null
    } catch (_: SecurityException) {
      null
    }
  }

  /** Who installed this app (API 30+). Used only to read MODE_DEFAULT on Android 15+. */
  private fun installedFromStore(ctx: Context): Boolean? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    return try {
      val info = ctx.packageManager.getInstallSourceInfo(ctx.packageName)
      PermissionLogic.installedFromStore(info.installingPackageName, lookupFailed = false)
    } catch (_: PackageManager.NameNotFoundException) {
      PermissionLogic.installedFromStore(null, lookupFailed = true)
    } catch (_: SecurityException) {
      PermissionLogic.installedFromStore(null, lookupFailed = true)
    }
  }

  // ---- Opening system screens. Each returns false if the phone has no such screen. ----

  private fun start(ctx: Context, intent: Intent): Boolean = try {
    ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    true
  } catch (_: ActivityNotFoundException) {
    false
  } catch (_: SecurityException) {
    false
  }

  /** App info page: where "⋮ → Allow restricted settings" lives on Android 13+. */
  fun openAppDetails(ctx: Context): Boolean =
    start(ctx, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")))

  fun openNotificationSettings(ctx: Context): Boolean =
    start(
      ctx,
      Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName),
    ) || openAppDetails(ctx)

  /** System "Allow app to always run in background?" dialog, falling back to the full list. */
  @SuppressLint("BatteryLife")
  fun requestBatteryExemption(ctx: Context): Boolean =
    start(ctx, Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${ctx.packageName}"))) ||
      start(ctx, Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) ||
      openAppDetails(ctx)

  /** Opens a phone maker's own screen (e.g. Xiaomi Autostart). The list of candidates lives in TS. */
  fun openComponent(ctx: Context, pkg: String, cls: String): Boolean =
    start(ctx, Intent().setComponent(ComponentName(pkg, cls)))
}
