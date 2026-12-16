package dev.balraj.phoneagent.core.guard

/**
 * Native check for quick-action intents (AGT-6), independent of the TypeScript checks in
 * src/agent/quickActions.ts. Pure Kotlin (JVM-tested). Only these are ever started:
 *
 *   VIEW      https:, geo:, google.navigation:   (YouTube search, Instagram profile, wa.me, Maps)
 *   DIAL      tel:                                (shows the number; the user presses Call)
 *   SENDTO    smsto:, sms:, mailto:               (opens a draft; nothing is sent)
 *   SET_ALARM / SET_TIMER                         (no URI)
 *
 * Never ACTION_CALL, ACTION_SEND / share, intent: URIs, upi:, file: or content: URIs, and
 * only a fixed list of extras with checked types. Anything else is refused.
 */
object IntentGuard {
  data class Plan(
    val action: String,
    val data: String?,
    val pkg: String?,
    val extras: Map<String, Any>,
    val fallback: Plan?,
  )

  sealed class Result {
    data class Ok(val plan: Plan) : Result()
    data class Rejected(val reason: String) : Result()
  }

  const val ACTION_VIEW = "android.intent.action.VIEW"
  const val ACTION_DIAL = "android.intent.action.DIAL"
  const val ACTION_SENDTO = "android.intent.action.SENDTO"
  const val ACTION_SET_ALARM = "android.intent.action.SET_ALARM"
  const val ACTION_SET_TIMER = "android.intent.action.SET_TIMER"

  private val ACTIONS = mapOf(
    "VIEW" to (ACTION_VIEW to setOf("https", "geo", "google.navigation")),
    "DIAL" to (ACTION_DIAL to setOf("tel")),
    "SENDTO" to (ACTION_SENDTO to setOf("smsto", "sms", "mailto")),
    "SET_ALARM" to (ACTION_SET_ALARM to emptySet()),
    "SET_TIMER" to (ACTION_SET_TIMER to emptySet()),
  )

  private sealed class ExtraType {
    data class Text(val max: Int) : ExtraType()
    data class IntRange(val min: Int, val max: Int) : ExtraType()
    object Bool : ExtraType()
  }

  private val EXTRAS: Map<String, ExtraType> = mapOf(
    "android.intent.extra.TEXT" to ExtraType.Text(4000),
    "android.intent.extra.SUBJECT" to ExtraType.Text(300),
    "sms_body" to ExtraType.Text(1000),
    "android.intent.extra.alarm.MESSAGE" to ExtraType.Text(100),
    "android.intent.extra.alarm.HOUR" to ExtraType.IntRange(0, 23),
    "android.intent.extra.alarm.MINUTES" to ExtraType.IntRange(0, 59),
    "android.intent.extra.alarm.LENGTH" to ExtraType.IntRange(1, 86_400),
    "android.intent.extra.alarm.SKIP_UI" to ExtraType.Bool,
  )

  private val PACKAGE = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")

  /**
   * https hosts quick actions may open (value = required path prefix, or null for any path),
   * and the only apps a quick action may target. Mirrors src/agent/quickActions.ts; refusing
   * everything else means an update bug cannot open, say, a payment link (M4 review SHOULD-4).
   */
  private val HTTPS_HOSTS: Map<String, String?> = mapOf(
    "www.youtube.com" to null, "m.youtube.com" to null, "youtube.com" to null,
    "www.instagram.com" to null, "instagram.com" to null,
    "wa.me" to null,
    "www.google.com" to "/maps", "maps.google.com" to null,
  )
  private val PACKAGES = setOf("com.google.android.youtube", "com.instagram.android", "com.whatsapp", "com.google.android.apps.maps")
  private val HTTPS = Regex("^https://([^/?#:@]+)(?=[/?#]|$)(/[^?#]*)?", RegexOption.IGNORE_CASE)
  /** tel:/sms:/smsto: carry only a plain number (no * or #: no USSD codes, review SHOULD-5). */
  private val PHONE_URI = Regex("^(tel|smsto|sms):(\\+|%2B)?[0-9]{3,20}$", RegexOption.IGNORE_CASE)
  private val SCHEME = Regex("^([A-Za-z][A-Za-z0-9.+-]*):")
  private const val MAX_URI = 4000

  /** [spec] is the JS IntentSpec as the Expo bridge delivers it (numbers arrive as Double). */
  fun check(spec: Map<String, Any?>?, depth: Int = 0): Result {
    if (spec == null) return Result.Rejected("No intent")
    if (depth > 2) return Result.Rejected("Too many fallbacks")
    val name = spec["action"] as? String ?: return Result.Rejected("Missing action")
    val (action, schemes) = ACTIONS[name] ?: return Result.Rejected("Action $name is not allowed")

    val data = spec["data"] as? String
    if (schemes.isEmpty()) {
      if (!data.isNullOrEmpty()) return Result.Rejected("$name takes no URI")
    } else {
      if (data == null || data.length > MAX_URI) return Result.Rejected("Missing or too long URI")
      if (data.any { it.isISOControl() }) return Result.Rejected("Control characters in URI")
      val scheme = SCHEME.find(data)?.groupValues?.get(1)?.lowercase()
      if (scheme == null || scheme !in schemes) return Result.Rejected("URI scheme not allowed for $name")
      if (scheme == "https") {
        val m = HTTPS.find(data) ?: return Result.Rejected("Bad https URI")
        val host = m.groupValues[1].lowercase()
        if (!HTTPS_HOSTS.containsKey(host)) return Result.Rejected("Host $host is not allowed")
        val path = HTTPS_HOSTS[host]
        if (path != null && !m.groupValues[2].startsWith(path)) return Result.Rejected("Host $host is only allowed for $path")
      }
      if (scheme in setOf("tel", "smsto", "sms") && !PHONE_URI.matches(data)) return Result.Rejected("Only a plain phone number is allowed")
    }

    val pkg = spec["package"] as? String
    if (pkg != null && (!PACKAGE.matches(pkg) || pkg !in PACKAGES)) return Result.Rejected("Package not allowed")

    val extras = LinkedHashMap<String, Any>()
    @Suppress("UNCHECKED_CAST")
    val rawExtras = spec["extras"] as? Map<String, Any?>
    rawExtras?.forEach { (key, value) ->
      val type = EXTRAS[key] ?: return Result.Rejected("Extra $key is not allowed")
      when (type) {
        is ExtraType.Text -> {
          val s = value as? String ?: return Result.Rejected("Extra $key must be text")
          if (s.length > type.max) return Result.Rejected("Extra $key is too long")
          extras[key] = s
        }
        is ExtraType.IntRange -> {
          val d = (value as? Number)?.toDouble() ?: return Result.Rejected("Extra $key must be a number")
          if (d % 1.0 != 0.0 || d < type.min || d > type.max) return Result.Rejected("Extra $key out of range")
          extras[key] = d.toInt()
        }
        ExtraType.Bool -> extras[key] = value as? Boolean ?: return Result.Rejected("Extra $key must be true/false")
      }
    }

    @Suppress("UNCHECKED_CAST")
    val fallback = (spec["fallback"] as? Map<String, Any?>)?.let {
      when (val r = check(it, depth + 1)) {
        is Result.Ok -> r.plan
        is Result.Rejected -> return r
      }
    }
    return Result.Ok(Plan(action, data, pkg, extras, fallback))
  }
}
