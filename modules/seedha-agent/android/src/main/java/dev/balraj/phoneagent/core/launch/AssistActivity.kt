package dev.balraj.phoneagent.core.launch

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle

/**
 * CMD-4 "default assistant": Android starts this invisible activity on long-press home / the assist
 * gesture (intent action ASSIST) once the user picked the app as the digital assistant. It opens the
 * app on its voice deep link (meta-data written by the config plugin, checked by LaunchLogic) and
 * closes at once. No full VoiceInteractionService (no hotword, no overlay session): see DECISIONS.
 *
 * Review M6-round1 MUST-1: the activity must be exported for Android to start it, so another app
 * could start it too. It therefore hands over only for the ASSIST action while this app really is the
 * chosen digital assistant, and marks the link as "assist" (`a=`): the chat then listens, but what it
 * hears is never run without the user tapping Start (src/app/index.tsx "Heard: …").
 */
class AssistActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (intent?.action == Intent.ACTION_ASSIST && QuickLaunch.isDefaultAssistant(this)) {
      val base = try {
        packageManager.getActivityInfo(componentName, PackageManager.GET_META_DATA).metaData?.getString(META_URI)
      } catch (_: Exception) {
        null
      }
      LaunchLogic.assistUri(base, LaunchToken.get(this))?.let { QuickLaunch.open(this, it) }
    }
    finish()
  }

  companion object {
    const val META_URI = "dev.balraj.phoneagent.ASSIST_URI"
  }
}
