package dev.balraj.phoneagent.core.launch

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.provider.Settings
import dev.balraj.phoneagent.core.R

/**
 * CMD-4 quick launch: home-screen shortcuts (long-press the app icon, or pinned to the home screen),
 * an optional "Ask <app>" notification, and the "digital assistant app" setting (long-press home →
 * AssistActivity). Every entry only opens THIS app on its own `<scheme>://ask` deep link
 * (LaunchLogic.isAskUri); labels come from JS (src/brand.ts), never hard-coded here.
 */
object QuickLaunch {
  const val CHANNEL_ID = "quick_launch"
  const val NOTIFICATION_ID = 4713

  /** An intent that opens this app on [uri] (must be an ask link), or null. */
  fun viewIntent(context: Context, uri: String): Intent? {
    if (!LaunchLogic.isAskUri(uri)) return null
    return Intent(Intent.ACTION_VIEW, Uri.parse(uri))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
  }

  /** Brings the app to the front on [uri] (CMD-5: a question waits in the chat). */
  fun open(context: Context, uri: String): Boolean {
    val intent = viewIntent(context, uri) ?: return false
    return try {
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }

  private fun pending(context: Context, requestCode: Int, uri: String): PendingIntent? =
    viewIntent(context, uri)?.let {
      PendingIntent.getActivity(context, requestCode, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

  /**
   * The "Ask <app>" notification: silent, ongoing, no personal content. Tapping it or its first action
   * opens the app listening; the second action opens it with the keyboard. False when notifications
   * are off or the links are invalid.
   */
  fun showAskNotification(context: Context, title: String, voiceLabel: String, typeLabel: String, voiceUri: String, typeUri: String): Boolean {
    return try {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (!nm.areNotificationsEnabled()) return false
      val voice = pending(context, 10, voiceUri) ?: return false
      val type = pending(context, 11, typeUri) ?: return false
      if (nm.getNotificationChannel(CHANNEL_ID) == null) {
        nm.createNotificationChannel(
          NotificationChannel(CHANNEL_ID, "Quick launch", NotificationManager.IMPORTANCE_LOW).apply {
            description = "A shortcut in your notifications to give a command"
            setShowBadge(false)
          },
        )
      }
      val n = Notification.Builder(context, CHANNEL_ID)
        .setContentTitle(LaunchLogic.label(title, 60))
        .setSmallIcon(R.drawable.phone_agent_notification)
        .setOngoing(true)
        .setShowWhen(false)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setContentIntent(voice)
        .addAction(Notification.Action.Builder(null, LaunchLogic.label(voiceLabel, 30), voice).build())
        .addAction(Notification.Action.Builder(null, LaunchLogic.label(typeLabel, 30), type).build())
        .build()
      nm.notify(NOTIFICATION_ID, n)
      true
    } catch (_: Exception) {
      false
    }
  }

  fun hideAskNotification(context: Context) {
    try {
      (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
    } catch (_: Exception) {
    }
  }

  private fun shortcut(context: Context, id: String, label: String, uri: String): ShortcutInfo? {
    if (!LaunchLogic.isShortcutId(id)) return null
    val intent = viewIntent(context, uri) ?: return null
    val l = LaunchLogic.label(label)
    if (l.isEmpty()) return null
    return ShortcutInfo.Builder(context, id)
      .setShortLabel(l.take(25))
      .setLongLabel(l)
      .setIcon(Icon.createWithResource(context, context.applicationInfo.icon))
      .setIntent(intent)
      .build()
  }

  /** Long-press the app icon: these entries ([items] = id, label, uri). False if any entry is invalid. */
  fun setShortcuts(context: Context, items: List<Map<String, Any?>>): Boolean {
    return try {
      val infos = items.map { shortcut(context, it["id"] as? String ?: "", it["label"] as? String ?: "", it["uri"] as? String ?: "") ?: return false }
      context.getSystemService(ShortcutManager::class.java)?.setDynamicShortcuts(infos) ?: false
    } catch (_: Exception) {
      false
    }
  }

  /** Asks the launcher to add a shortcut to the home screen (the launcher shows its own dialog). */
  fun requestPin(context: Context, id: String, label: String, uri: String): Boolean {
    return try {
      val sm = context.getSystemService(ShortcutManager::class.java) ?: return false
      if (!sm.isRequestPinShortcutSupported) return false
      val info = shortcut(context, id, label, uri) ?: return false
      sm.requestPinShortcut(info, null)
    } catch (_: Exception) {
      false
    }
  }

  /** True when the user chose this app as the digital assistant (long-press home). */
  fun isDefaultAssistant(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true
      } else {
        // Android 9: the chosen assistant component is stored in secure settings ("pkg/cls").
        Settings.Secure.getString(context.contentResolver, "assistant")?.startsWith("${context.packageName}/") == true
      }
    } catch (_: Exception) {
      false
    }
  }

  /**
   * Opens the page where the user picks the digital assistant app. Android does not let an app
   * request the assistant role with a dialog, so the user chooses it there. Tries the "assist &
   * voice input" page, then "default apps". False if neither exists.
   */
  fun openAssistantSettings(context: Context): Boolean {
    for (action in listOf(Settings.ACTION_VOICE_INPUT_SETTINGS, Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)) {
      try {
        context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
      } catch (_: Exception) {
      }
    }
    return false
  }
}
