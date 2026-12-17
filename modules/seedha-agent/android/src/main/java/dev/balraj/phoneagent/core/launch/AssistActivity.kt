package dev.balraj.phoneagent.core.launch

import android.app.Activity
import android.content.pm.PackageManager
import android.os.Bundle

/**
 * CMD-4 "default assistant": Android starts this invisible activity on long-press home / the assist
 * gesture (intent action ASSIST) once the user picked the app as the digital assistant. It opens the
 * app on its voice deep link (meta-data written by the config plugin, checked by LaunchLogic) and
 * closes at once. No full VoiceInteractionService (no hotword, no overlay session): see DECISIONS.
 */
class AssistActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val uri = try {
      packageManager.getActivityInfo(componentName, PackageManager.GET_META_DATA).metaData?.getString(META_URI)
    } catch (_: Exception) {
      null
    }
    if (uri != null) QuickLaunch.open(this, uri)
    finish()
  }

  companion object {
    const val META_URI = "dev.balraj.phoneagent.ASSIST_URI"
  }
}
