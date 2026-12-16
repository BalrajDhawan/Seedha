package dev.balraj.phoneagent.core

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/**
 * Keeps the app process alive while a task runs (AGT-3): a foreground service with a
 * visible notification. The agent loop itself runs elsewhere (JS, or the native
 * dummy loop for the AGT-9 test); this service only holds the process up.
 */
class AgentForegroundService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  /** True once this instance called startForeground. */
  private var inForeground = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_UPDATE -> {
        // A late update after stop must not leave an orphan ongoing notification.
        if (!running || !inForeground) {
          stopSelf()
          return START_NOT_STICKY
        }
        notificationManager().notify(NOTIFICATION_ID, build(intent.getStringExtra(EXTRA_TEXT) ?: ""))
        return START_NOT_STICKY
      }
    }
    val notification = build(intent?.getStringExtra(EXTRA_TEXT) ?: "Working on your task…")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    inForeground = true
    acquireWakeLock()
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    inForeground = false
    releaseWakeLock()
    super.onDestroy()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    // Partial wake lock with a hard cap so a stuck task can never drain the battery.
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "phoneagent:task").apply {
      setReferenceCounted(false)
      acquire(MAX_TASK_MS)
    }
  }

  private fun releaseWakeLock() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  private fun notificationManager() = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun build(text: String): Notification {
    val nm = notificationManager()
    if (nm.getNotificationChannel(CHANNEL_ID) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Running task", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Shown while the assistant is working in other apps"
        },
      )
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val stopIntent = PendingIntent.getBroadcast(
      this, 1, Intent(this, StopReceiver::class.java), PendingIntent.FLAG_IMMUTABLE,
    )
    return Notification.Builder(this, CHANNEL_ID)
      .setContentTitle(applicationInfo.loadLabel(packageManager))
      .setContentText(text)
      .setSmallIcon(R.drawable.phone_agent_notification)
      .setOngoing(true)
      .setContentIntent(contentIntent)
      .addAction(Notification.Action.Builder(null, "Stop", stopIntent).build())
      .build()
  }

  companion object {
    const val CHANNEL_ID = "agent_task"
    const val NOTIFICATION_ID = 4711
    const val ACTION_UPDATE = "dev.balraj.phoneagent.core.UPDATE_FOREGROUND"
    const val EXTRA_TEXT = "text"
    const val MAX_TASK_MS = 10 * 60 * 1000L

    /**
     * True between start() and stop(). Only stop() resets it (not onDestroy); a service
     * the system recreated is caught by the per-instance inForeground check instead.
     * Updates are ignored when false.
     */
    @Volatile var running = false
      private set

    fun start(context: Context, text: String) {
      running = true
      val intent = Intent(context, AgentForegroundService::class.java).putExtra(EXTRA_TEXT, text)
      context.startForegroundService(intent)
    }

    /** Best effort: a failed notification update must never break the running task. */
    fun update(context: Context, text: String) {
      if (!running) return
      try {
        context.startService(
          Intent(context, AgentForegroundService::class.java).setAction(ACTION_UPDATE).putExtra(EXTRA_TEXT, text),
        )
      } catch (_: Exception) {
        // e.g. background start restrictions if the service already stopped
      }
    }

    const val RESULT_CHANNEL_ID = "agent_result"
    const val RESULT_NOTIFICATION_ID = 4712

    /**
     * AGT-7: the task's result as a normal notification the user can dismiss; tapping it
     * opens the app (chat). Best effort: no notification permission = no notification.
     */
    fun notifyResult(context: Context, title: String, text: String) {
      try {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(RESULT_CHANNEL_ID) == null) {
          nm.createNotificationChannel(
            NotificationChannel(RESULT_CHANNEL_ID, "Task results", NotificationManager.IMPORTANCE_DEFAULT).apply {
              description = "What the assistant did, when a task ends"
            },
          )
        }
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val contentIntent = launch?.let {
          PendingIntent.getActivity(context, 2, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        // The summary can contain private things (an email summary, U4): on the lock screen
        // only the public version "Task finished" is shown (review SHOULD-8).
        val public = Notification.Builder(context, RESULT_CHANNEL_ID)
          .setContentTitle("Task finished")
          .setSmallIcon(R.drawable.phone_agent_notification)
          .build()
        val n = Notification.Builder(context, RESULT_CHANNEL_ID)
          .setContentTitle(title.take(80))
          .setContentText(text.take(300))
          .setStyle(Notification.BigTextStyle().bigText(text.take(1000)))
          .setSmallIcon(R.drawable.phone_agent_notification)
          .setVisibility(Notification.VISIBILITY_PRIVATE)
          .setPublicVersion(public)
          .setAutoCancel(true)
          .setContentIntent(contentIntent)
          .build()
        nm.notify(RESULT_NOTIFICATION_ID, n)
      } catch (_: Exception) {
        // e.g. POST_NOTIFICATIONS not granted
      }
    }

    /** stopService is allowed from the background, unlike startService. */
    fun stop(context: Context) {
      running = false
      context.stopService(Intent(context, AgentForegroundService::class.java))
    }
  }
}
