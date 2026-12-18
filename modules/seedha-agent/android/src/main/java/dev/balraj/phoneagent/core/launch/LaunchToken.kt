package dev.balraj.phoneagent.core.launch

import android.content.Context
import java.security.SecureRandom

/**
 * CMD-4 (review M6-round1 MUST-1): a random per-install token that proves a launch came from the app's
 * OWN entry points (its shortcuts, its "Ask" notification, its assist activity). Kept in the app's
 * private storage, which other apps cannot read; it is put only into intents the app builds itself
 * (shortcuts and notification PendingIntents, which other apps cannot inspect). JS starts listening
 * only for a launch whose token matches (src/voice/entry.ts); any other `<scheme>://ask` link just opens
 * the chat. Wiped with the app's local data (a new token is made on next use).
 */
object LaunchToken {
  private const val PREFS = "phone_agent_launch"
  private const val KEY = "token"

  @Synchronized
  fun get(context: Context): String {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.getString(KEY, null)?.takeIf { LaunchLogic.isToken(it) }?.let { return it }
    val bytes = ByteArray(16).also { SecureRandom().nextBytes(it) }
    val token = bytes.joinToString("") { "%02x".format(it) }
    prefs.edit().putString(KEY, token).apply()
    return token
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
  }
}
