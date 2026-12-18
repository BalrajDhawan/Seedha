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

  val ORDER = listOf(Category.SENSITIVE, Category.DELETE, Category.CALL, Category.MESSAGE)
  private val VERBS: Map<Category, List<Regex>> = mapOf(
    Category.SENSITIVE to listOf(
      "\\bforward\\b", "\\bbroadcast\\b", "\\bblock\\b", "\\bunblock\\b", "\\breport\\b", "\\bsubmit\\b",
      "\\bsign ?out\\b", "\\blog ?out\\b", "\\bleave\\b", "\\bexit group\\b", "\\bunfriend\\b", "\\bunfollow\\b",
      "\\buninstall\\b", "\\bresend\\b", "\\bwipe\\b", "\\bfactory reset\\b", "\\bdelete (my |your |this )?account\\b", "\\berase (all|everything)\\b",
      // QA round 1 (QA1-01): public posts always ask (no single named recipient); adding people always asks.
      "\\bpost\\b", "\\bpublish\\b", "\\bcomment\\b", "\\btweet\\b", "\\bretweet\\b", "\\brepost\\b", "\\bquote\\b",
      "\\binvite\\b", "\\badd (a )?(participants?|members?|people|person)\\b",
    ).map(::js),
    Category.DELETE to listOf(
      "\\bdelete\\b", "\\bremove\\b", "\\bunsend\\b", "\\bclear\\b", "\\bbin\\b", "\\btrash\\b", "\\berase\\b", "\\bempty\\b", "\\bdiscard\\b", "\\barchive\\b",
    ).map(::js),
    Category.CALL to listOf("\\bcall\\b", "\\bdial\\b").map(::js),
    Category.MESSAGE to listOf("\\bsend\\b", "\\bshare\\b", "\\breply\\b", "\\bbhej(o|na|iye|do)?\\b").map(::js),
  )
  private val VERBS_HI: Map<Category, List<String>> = mapOf(
    Category.SENSITIVE to listOf(
      "फॉरवर्ड", "ब्लॉक", "रिपोर्ट", "ग्रुप छोड़", "अनइंस्टॉल", "पोस्ट", "टिप्पणी कर", "ट्वीट", "रीपोस्ट", "प्रकाशित", "आमंत्रित", "आमंत्रण",
      "सदस्य जोड़", "प्रतिभागी जोड़",
    ).map(::fold),
    Category.DELETE to listOf("हटा", "मिटा", "डिलीट").map(::fold),
    Category.CALL to listOf("कॉल").map(::fold),
    Category.MESSAGE to listOf("भेज", "शेयर", "जवाब दे").map(::fold),
  )
  private val PHRASES: Map<Category, List<Regex>> = mapOf(
    Category.SENSITIVE to listOf(
      "\\b(leave|exit) (the )?group\\b", "\\bsend to (all|everyone|many)\\b", "\\bdelete (my |your |this )?account\\b", "\\berase all( data)?\\b",
    ).map(::js),
    Category.DELETE to listOf("\\bclear (chat|all|history|conversation)\\b", "\\bmove to (bin|trash)\\b", "\\bdelete for everyone\\b").map(::js),
    Category.CALL to listOf("\\bvideo call\\b", "\\bvoice call\\b").map(::js),
    Category.MESSAGE to listOf("\\bsend to\\b").map(::js),
  )
  private val NOT_CONFIRM = listOf(
    "\\bend (video |voice )?call\\b", "\\bcall (log|history)s?\\b", "\\bclear (search|query|text|input|filters?|selection)\\b(?! (history|data|cache))",
    // QA round 1 (QA1-01): reading or liking comments and replies, and the empty comment box, are not posting.
    "\\b(dis)?like this (comment|reply|post|tweet|video|reel)\\b",
    "\\b(view|show|hide|see|load|read|open) (\\d+ |all |more |the )?(repl(y|ies)|comments?|posts?)\\b",
    "\\b(add|write) a (public )?(comment|reply)\\b",
    "\\b(comments?|repl(y|ies)|posts?|tweets?|quotes?) (text|body|composer|input|field|box|edit ?text|edit|count|author|list|header|thread|container|section|content|title|caption|time|date|avatar|image|media|view|row|item|cell)\\b",
  ).map(::js)
  private val HINGLISH_SEND = js("\\bbhej(o|na|iye|do)?\\b")
  private val HINT_PREFIX = js("^(double[- ]tap|tap|click|press|hold|swipe|slide)( and hold)?( here)? to ")
  private val YES_PREFIX = js("^(yes|ok|okay|sure|confirm|haan|han|हां|जी हां)\\b")
  private val FIRST_TWO_PUNCT = Regex("[,.:;!?]")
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
    val label = NOT_CONFIRM.fold(raw) { acc, r -> r.replace(acc, " ") }.replace(JS_SPACE, " ").trim(' ')
    if (label.isEmpty()) return null
    if (field == Field.ID) return ORDER.firstOrNull { any(label, VERBS.getValue(it), VERBS_HI.getValue(it)) }
    var s = label
    if (field == Field.DESC) {
      if (words(s).size <= 8) {
        return ORDER.firstOrNull { c -> any(s, VERBS.getValue(c), VERBS_HI.getValue(c)) || PHRASES.getValue(c).any { it.containsMatchIn(s) } }
      }
    }
    s = HINT_PREFIX.replaceFirst(s, "")
    val w = words(s)
    val firstTwo = w.take(2).joinToString(" ").replace(FIRST_TWO_PUNCT, "")
    val lastTwo = w.takeLast(2).joinToString(" ")
    return ORDER.firstOrNull { c ->
      (w.size <= 3 && any(s, VERBS.getValue(c), VERBS_HI.getValue(c))) ||
        any(firstTwo, VERBS.getValue(c), VERBS_HI.getValue(c)) ||
        VERBS_HI.getValue(c).any { lastTwo.contains(it) } ||
        (c == Category.MESSAGE && HINGLISH_SEND.containsMatchIn(lastTwo)) ||
        (YES_PREFIX.containsMatchIn(s) && w.size <= 8 && any(s, VERBS.getValue(c), VERBS_HI.getValue(c))) ||
        (w.size <= 8 && PHRASES.getValue(c).any { it.containsMatchIn(s) })
    }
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
    return TapClass(Kind.CONFIRM, c)
  }

  fun classify(text: String?, desc: String?, id: String?, pkg: String = ""): TapClass = classify(Labels.of(text, desc, id), pkg)

  fun worstOf(list: List<TapClass>): TapClass = list.maxByOrNull { it.rank }?.takeIf { it.rank > 0 } ?: NORMAL
}
