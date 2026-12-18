package dev.balraj.phoneagent.core.launch

/**
 * Pure rules for quick launch (CMD-4), JVM-tested. Every launcher entry (home-screen shortcut,
 * "Ask" notification, long-press-home assistant) opens the app itself through one deep link:
 * `<scheme>://ask` (keyboard) or `<scheme>://ask?voice=1&t=<token>` / `&a=<token>` (listen; `t` = the
 * app's shortcut / notification, `a` = long-press home). The token is LaunchToken's per-install secret.
 * Nothing else is accepted, so these entry points can never be pointed at another screen or app.
 * NOTE: this only checks links the app BUILDS. Links that arrive from outside are checked in JS
 * (src/voice/entry.ts): without the right token they never start listening.
 */
object LaunchLogic {
  private val ASK = Regex("^[a-z][a-z0-9+.-]{1,30}://ask(\\?voice=1&[ta]=[0-9a-f]{32})?$")
  private val TOKEN = Regex("^[0-9a-f]{32}$")

  fun isToken(t: String?): Boolean = t != null && TOKEN.matches(t)

  /** The assist hand-off link: the plugin's `<scheme>://ask?voice=1` base plus the long-press-home token. */
  fun assistUri(base: String?, token: String): String? {
    if (base == null || !Regex("^[a-z][a-z0-9+.-]{1,30}://ask\\?voice=1$").matches(base) || !isToken(token)) return null
    return "$base&a=$token"
  }

  fun isAskUri(uri: String?): Boolean = uri != null && ASK.matches(uri)

  private val ID = Regex("^[a-z][a-z0-9_]{0,30}$")

  /** Shortcut ids are short lowercase names ("ask_voice"). */
  fun isShortcutId(id: String?): Boolean = id != null && ID.matches(id)

  /** Labels are trimmed and capped: Android shows about 10 characters (short) / 25 (long). */
  fun label(raw: String, max: Int = 40): String = raw.replace(Regex("\\s+"), " ").trim().take(max)
}
