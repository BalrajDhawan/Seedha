package dev.balraj.phoneagent.core.guard

import java.text.Normalizer

/**
 * Native copy of the button rules in src/agent/guards.ts (SAFE-1, SAFE-2b/c, SAFE-3; the payment part
 * is [MoneyGuard], payments paused by the owner on 2026-12-17).
 *
 * The accessibility service runs this on the element it REALLY clicks (the clickable parent
 * that tap() climbs to, with its merged child labels), independently of what JavaScript
 * decided. Both versions are tested against the same table, tests/shared/tap-labels.tsv
 * (GuardCorpusTest here, tests/unit/guardCorpus.test.ts in JS), so they cannot drift apart.
 * Pure Kotlin, JVM-tested. Change a rule => change it in both files and add table rows.
 *
 * JavaScript regex semantics are kept on purpose: `\b` is the ASCII word boundary of JS (not
 * the Unicode-aware boundary of Android's ICU regex), and whitespace is JS's `\s` set.
 */
object TapClassifier {
  enum class Kind { PAYMENT, CONFIRM, NORMAL }

  /** Same names and priority as the JS GuardCategory: sensitive > delete > call > message. */
  enum class Category(val key: String) { SENSITIVE("sensitive"), DELETE("delete"), CALL("call"), MESSAGE("message") }

  data class TapClass(val kind: Kind, val category: Category? = null) {
    /** "payment", "normal" or the category key — the `expect` column of the shared table. */
    val label: String get() = if (kind == Kind.CONFIRM) category!!.key else kind.name.lowercase()

    /** Higher = more dangerous; used to combine several classifications (the worst wins). */
    val rank: Int get() = when (kind) {
      Kind.PAYMENT -> 10
      Kind.CONFIRM -> 5 - ORDER.indexOf(category)
      Kind.NORMAL -> 0
    }
  }

  val NORMAL = TapClass(Kind.NORMAL)
  val PAYMENT = TapClass(Kind.PAYMENT)

  private const val W = "A-Za-z0-9_"
  private const val JS_B = "(?:(?<=[$W])(?![$W])|(?<![$W])(?=[$W]))"

  /** Compiles a pattern written with JS semantics (`\b` = ASCII word boundary). */
  internal fun js(pattern: String): Regex = Regex(pattern.replace("\\b", JS_B))

  private val JS_SPACE = Regex("[\\t\\n\\u000B\\u000C\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]+")
  /**
   * Every invisible format character (Unicode category Cf): soft hyphen, zero-width space / joiners,
   * word joiner, BOM, LRM / RLM / ALM, embeddings, overrides and isolates (review M5-round7 MUST-1).
   */
  private val FORMAT = Regex("\\p{Cf}")

  /** Zeros of the decimal digit sets folded to 0-9 — same list as DIGIT_ZEROS in src/agent/guards.ts. */
  val DIGIT_ZEROS: List<Int> = listOf(
    0x0660, 0x06F0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0DE6, 0x0E50, 0x0ED0, 0xFF10,
  )

  private fun digit(c: Char): Char {
    val z = DIGIT_ZEROS.firstOrNull { c.code in it..it + 9 } ?: return c
    return '0' + (c.code - z)
  }

  /** Unicode-fold a label (NFC, nukta, chandrabindu, format characters, digits, case, spaces) — like JS foldLabel. */
  fun fold(s: String): String {
    val nfd = Normalizer.normalize(s, Normalizer.Form.NFD).replace("\u093C", "")
    return Normalizer.normalize(nfd, Normalizer.Form.NFC)
      .replace('\u0901', '\u0902')
      .replace(FORMAT, "")
      .let { t -> buildString(t.length) { for (c in t) append(digit(c)) } }
      .lowercase()
      .replace(JS_SPACE, " ")
      .trim(' ')
  }

  /** "send_button", "btnPayNow" -> "send button", "btn pay now". */
  fun idWords(id: String): String =
    fold(id.replace(Regex("([a-z])([A-Z])"), "$1 $2").replace(Regex("[_.:/-]+"), " "))

  /**
   * Same as ALWAYS_ASK / ALWAYS_ASK_HI in src/agent/guards.ts (QA fix round 3, QUESTIONS 16 principle): publishing,
   * stories / status and adding people always ask, at any length and in any field. No exceptions.
   */
  private const val PEOPLE_TARGETS = "groups?|community|communities|channels?|calls?|chats?|conversations?|members?|participants?"
  private const val PEOPLE_TARGETS_HI = "ग्रुप|समूह|कम्युनिटी|चैनल|कॉल|चैट|सदस्य|मेंबर|प्रतिभागी"
  private val ALWAYS_ASK = listOf(
    "\\b(post|publish|comment|tweet|retweet|repost|quote|invite|upload|go live)\\b",
    "\\b(your|my) (story|status)\\b",
    "\\b(add|share|post|send|upload|put)\\b(\\s\\S+){0,3}\\s(to|as|on|in|into)\\s(\\S+\\s){0,2}(story|stories|status|highlights?)\\b",
    "\\b(story|status)\\s(pe |par |mein |me |par bhi )?(daal\\w*|dal(o|do|na)\\b|laga\\w*|post kar\\w*|upload kar\\w*)",
    "\\bclose friends\\b",
    // QA2-06 (SAFE-2c): account / security prompts.
    "\\b(yes,? )?(it was|that was|this was) me\\b|\\byes,? sign ?-?in\\b|\\bapprove\\b",
    "\\b(yes,? (it'?s|its|it’s|this is|that'?s|that’s) me|it'?s me|it’s me|trying to sign ?in|approve (the |this |new )?(sign ?-?in|log ?-?in|login|device|request)|link (a |this |new |another )?(device|phone|computer)s?|linked devices?|change (phone |mobile )?number|transfer (chats?|account|whatsapp|data)|verify (it'?s you|it’s you|this device|your identity)|allow (sign ?-?in|log ?-?in|login|access)|use this (device|phone) (to sign ?in|for)|trust this (device|computer|browser)|(two|2)-? ?step verification|turn off (two|2)-? ?step|recovery (email|phone|number)|security key|passkeys?|sign ?in on (another|other|new) device|log ?in on (another|other|new) device|scan qr code)\\b",
    "\\badd\\b(\\s\\S+){0,6}\\s($PEOPLE_TARGETS)\\b|\\b($PEOPLE_TARGETS)\\b(\\s\\S+){0,6}\\s(add)\\b",
    "\\badd (\\S+ ){0,2}(people|person|persons|friends?|others)\\b",
    "^add [^?]{1,40} to [^?]{1,40}\\?$",
    "(^|\\s)($PEOPLE_TARGETS_HI)\\S*(\\s\\S+){0,4}\\s(ऐड|जोड|शामिल|डाल)|(^|\\s)(ऐड|जोड|शामिल|डाल)\\S*(\\s\\S+){0,4}\\s($PEOPLE_TARGETS_HI)",
  ).map(::js)
  private val ALWAYS_ASK_HI: List<String> by lazy {
    listOf("पोस्ट", "कमेंट", "कॉमेंट", "टिप्पणी कर", "ट्वीट", "रीपोस्ट", "प्रकाशित", "आमंत्रित", "आमंत्रण", "इनवाइट", "स्टोरी", "स्टेटस", "अपलोड").map(::fold)
  }

  /** Apps where a reply is public (QUESTIONS 31). Same set as PUBLIC_POST_APPS in src/agent/guards.ts. */
  val PUBLIC_POST_APPS: Set<String> = setOf(
    "com.google.android.youtube", "com.twitter.android", "com.instagram.android", "com.instagram.barcelona", "com.facebook.katana",
    "com.facebook.lite", "com.reddit.frontpage", "com.linkedin.android", "com.zhiliaoapp.musically", "in.mohalla.video", "in.mohalla.sharechat",
    "com.instagram.lite", "com.ss.android.ugc.trill", "com.eterno.shortvideos", "com.pinterest", "com.quora.android", "xyz.blueskyweb.app",
    "com.tumblr", "org.joinmastodon.android",
  )
  /** Pre-GO polish: Share is the final publish button in these apps (same as REPLY in guards.ts). */
  private val REPLY = js("\\breply\\b|\\bshare\\b|रिप्लाई|जवाब दे|शेयर")

  val ORDER = listOf(Category.SENSITIVE, Category.DELETE, Category.CALL, Category.MESSAGE)
  private val VERBS: Map<Category, List<Regex>> = mapOf(
    Category.SENSITIVE to listOf(
      "\\bforward\\b", "\\bbroadcast\\b", "\\bblock\\b", "\\bunblock\\b", "\\breport\\b", "\\bsubmit\\b",
      "\\bsign ?out\\b", "\\blog ?out\\b", "\\bleave\\b", "\\bexit group\\b", "\\bunfriend\\b", "\\bunfollow\\b",
      "\\buninstall\\b", "\\bresend\\b", "\\bwipe\\b", "\\bfactory reset\\b", "\\bdelete (my |your |this )?account\\b", "\\berase (all|everything)\\b",
      // Publishing, stories and adding people: ALWAYS_ASK (any length). Reply all, Follow / Connect / Subscribe / Join.
      "\\breply (to )?all\\b", "\\bfollow\\b", "\\bconnect\\b", "\\bsubscribe\\b", "\\bjoin\\b",
    ).map(::js),
    Category.DELETE to listOf(
      "\\bdelete\\b", "\\bremove\\b", "\\bunsend\\b", "\\bclear\\b", "\\bbin\\b", "\\btrash\\b", "\\berase\\b", "\\bempty\\b", "\\bdiscard\\b", "\\barchive\\b",
    ).map(::js),
    Category.CALL to listOf("\\bcall\\b", "\\bdial\\b").map(::js),
    Category.MESSAGE to listOf("\\bsend\\b", "\\bshare\\b", "\\breply\\b", "\\bbhej(o|na|iye|do)?\\b", "(^|\\s)रिप्लाई($|\\s)", "(^|\\s)उत्तर दे").map(::js),
  )
  private val VERBS_HI: Map<Category, List<String>> = mapOf(
    Category.SENSITIVE to listOf(
      "फॉरवर्ड", "ब्लॉक", "रिपोर्ट", "ग्रुप छोड़", "अनइंस्टॉल", "फॉलो कर", "सब्सक्राइब", "जॉइन कर", "ज्वाइन कर",
    ).map(::fold),
    Category.DELETE to listOf("हटा", "मिटा", "डिलीट").map(::fold),
    Category.CALL to listOf("कॉल").map(::fold),
    Category.MESSAGE to listOf("भेज", "शेयर", "जवाब दे", "रिप्लाई कर", "उत्तर दे").map(::fold),
  )
  private val PHRASES: Map<Category, List<Regex>> = mapOf(
    Category.SENSITIVE to listOf(
      "\\b(leave|exit) (\\S+ ){0,3}group\\b", "\\bsend to (all|everyone|many)\\b", "\\bdelete (my |your |this )?account\\b", "\\berase all( data)?\\b",
    ).map(::js),
    Category.DELETE to listOf("\\bclear (chat|all|history|conversation)\\b", "\\bmove to (bin|trash)\\b", "\\bdelete for everyone\\b").map(::js),
    Category.CALL to listOf("\\bvideo call\\b", "\\bvoice call\\b").map(::js),
    Category.MESSAGE to listOf("\\bsend to\\b").map(::js),
  )
  private val NOT_CONFIRM = listOf(
    "\\bend (video |voice )?call\\b", "\\bcall (log|history)s?\\b", "\\bclear (search|query|text|input|filters?|selection)\\b(?! (history|data|cache))",
    // QA round 1 (QA1-01): liking, opening replies / comments, the empty comment box (placeholder ends with "…").
    "\\b(dis)?like this (comment|reply|post|tweet|video|reel)\\b",
    "\\b(view|show|hide|see|load|read|open) (\\d+ |all |more |the )?(repl(y|ies)|comments?|posts?)\\b",
    "\\b(add|write) a (public )?(comment|reply)(…|\\.\\.\\.)",
  ).map(::js)
  /** Ids only (QA fix round 3): same as NOT_CONFIRM_ID in src/agent/guards.ts. */
  private val NOT_CONFIRM_ID = listOf(
    "\\b(comments?|repl(y|ies)|posts?|tweets?|quotes?) (text|body|composer|input|field|box|edit ?text|edit|count|author|list|header|thread|container|section|content|title|caption|time|date|avatar|image|media|view|row|item|cell)\\b",
  ).map(::js)
  private val LAUNCHER = Regex("launcher|\\.home$|^com\\.miui\\.home$|trebuchet|lawnchair", RegexOption.IGNORE_CASE)

  private fun words(s: String) = if (s.isEmpty()) emptyList() else s.split(' ')
  private fun any(label: String?, res: List<Regex>, hi: List<String>) =
    label != null && (res.any { it.containsMatchIn(label) } || hi.any { label.contains(it) })

  fun isLauncher(pkg: String): Boolean = LAUNCHER.containsMatchIn(pkg)

  /** Folded labels of an element: content description, id words, text. Empty values are dropped. */
  data class Labels(val text: String?, val desc: String?, val id: String?) {
    companion object {
      fun of(text: String?, desc: String?, id: String?) = Labels(
        text = text?.let(::fold)?.ifEmpty { null },
        desc = desc?.let(::fold)?.ifEmpty { null },
        id = id?.let(::idWords)?.ifEmpty { null },
      )
    }
  }

  /**
   * Payment button (owner decision 2026-12-17, QUESTIONS 16): a payment word, a payment app's name or
   * money anywhere in a label, at any length — no exceptions ([MoneyGuard.isPaymentLabel]).
   */
  fun isPayment(l: Labels): Boolean = listOfNotNull(l.desc, l.id, l.text).any(MoneyGuard::isPaymentLabel)

  private enum class Field { ID, DESC, TEXT }

  private fun categoryOf(raw: String?, field: Field): Category? {
    if (raw == null) return null
    val removals = if (field == Field.ID) NOT_CONFIRM + NOT_CONFIRM_ID else NOT_CONFIRM
    val label = removals.fold(raw) { acc, r -> r.replace(acc, " ") }.replace(JS_SPACE, " ").trim(' ')
    if (label.isEmpty()) return null
    // QA fix round 3: publishing, stories and adding people always ask, whatever the length or position.
    if (ALWAYS_ASK.any { it.containsMatchIn(label) } || ALWAYS_ASK_HI.any { label.contains(it) }) return Category.SENSITIVE
    // QA2-05 (Q16 principle): exception 7 removed — a guarded verb or phrase anywhere, at any length, in any field.
    return ORDER.firstOrNull { c -> any(label, VERBS.getValue(c), VERBS_HI.getValue(c)) || PHRASES.getValue(c).any { it.containsMatchIn(label) } }
  }

  fun confirmCategory(l: Labels): Category? {
    val found = listOfNotNull(categoryOf(l.desc, Field.DESC), categoryOf(l.id, Field.ID), categoryOf(l.text, Field.TEXT))
    return ORDER.firstOrNull { it in found }
  }

  /** Folded home-screen labels of the built-in payment apps ([SafetyLists.PAYMENT_APP_LABELS]). */
  val PAYMENT_APP_ICON_LABELS: Set<String> by lazy { SafetyLists.PAYMENT_APP_LABELS.values.flatten().map(::fold).toSet() }

  /** On a launcher, the icon of a built-in payment app: the whole label before a ", 3 notifications" badge (MUST-2). */
  fun isPaymentAppIcon(l: Labels, pkg: String): Boolean =
    isLauncher(pkg) && listOfNotNull(l.text, l.desc).any { it.split(',')[0].trim(' ') in PAYMENT_APP_ICON_LABELS }

  /** Full classification. [pkg] is the app on screen: on a launcher a payment app's icon is a payment tap too. */
  fun classify(l: Labels, pkg: String = ""): TapClass {
    if (isPayment(l) || isPaymentAppIcon(l, pkg)) return PAYMENT
    val c = confirmCategory(l) ?: return NORMAL
    // QA fix round 2 (QUESTIONS 31, provisional): a reply in a public app always asks.
    if (c == Category.MESSAGE && pkg in PUBLIC_POST_APPS && listOfNotNull(l.desc, l.id, l.text).any { REPLY.containsMatchIn(it) }) {
      return TapClass(Kind.CONFIRM, Category.SENSITIVE)
    }
    return TapClass(Kind.CONFIRM, c)
  }

  fun classify(text: String?, desc: String?, id: String?, pkg: String = ""): TapClass = classify(Labels.of(text, desc, id), pkg)

  /**
   * QA4-01: no text, no description, and no id the classifier can act on (`iv_right`, `imageButton2` say nothing).
   * Same rule as idActs / isUnlabelledTap in src/agent/safety/decide.ts.
   */
  fun hasNoUsableLabel(l: Labels): Boolean =
    l.text == null && l.desc == null && (l.id == null || classify(Labels(null, null, l.id)).kind == Kind.NORMAL)

  fun worstOf(list: List<TapClass>): TapClass = list.maxByOrNull { it.rank }?.takeIf { it.rank > 0 } ?: NORMAL
}
