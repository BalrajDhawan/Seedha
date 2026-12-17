package dev.balraj.phoneagent.core.launch

/**
 * Pure rules for quick launch (CMD-4), JVM-tested. Every launcher entry (home-screen shortcut,
 * "Ask" notification, long-press-home assistant) opens the app itself through one deep link of
 * the form `<scheme>://ask` (optionally `?voice=1`). Nothing else is accepted, so these entry
 * points can never be pointed at another screen or app.
 */
object LaunchLogic {
  private val ASK = Regex("^[a-z][a-z0-9+.-]{1,30}://ask(\\?voice=1)?$")

  fun isAskUri(uri: String?): Boolean = uri != null && ASK.matches(uri)

  private val ID = Regex("^[a-z][a-z0-9_]{0,30}$")

  /** Shortcut ids are short lowercase names ("ask_voice"). */
  fun isShortcutId(id: String?): Boolean = id != null && ID.matches(id)

  /** Labels are trimmed and capped: Android shows about 10 characters (short) / 25 (long). */
  fun label(raw: String, max: Int = 40): String = raw.replace(Regex("\\s+"), " ").trim().take(max)
}
