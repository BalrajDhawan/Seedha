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
  private val ZERO_WIDTH = Regex("[\\u00AD\\u200B-\\u200D\\u2060\\uFEFF]")

  /** Unicode-fold a label (NFC, nukta, chandrabindu, zero-width, case, spaces) — like JS foldLabel. */
  fun fold(s: String): String {
    val nfd = Normalizer.normalize(s, Normalizer.Form.NFD).replace("़", "")
    return Normalizer.normalize(nfd, Normalizer.Form.NFC)
      .replace('ँ', 'ं')
      .replace(ZERO_WIDTH, "")
      .let { t -> buildString(t.length) { for (c in t) append(if (c in '\u0966'..'\u096F') ('0' + (c - '\u0966')) else c) } }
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
    ).map(::js),
    Category.DELETE to listOf(
      "\\bdelete\\b", "\\bremove\\b", "\\bunsend\\b", "\\bclear\\b", "\\bbin\\b", "\\btrash\\b", "\\berase\\b", "\\bempty\\b", "\\bdiscard\\b", "\\barchive\\b",
    ).map(::js),
    Category.CALL to listOf("\\bcall\\b", "\\bdial\\b").map(::js),
    Category.MESSAGE to listOf("\\bsend\\b", "\\bpost\\b", "\\bshare\\b", "\\bpublish\\b", "\\breply all\\b", "\\bbhej(o|na|iye|do)?\\b").map(::js),
  )
  private val VERBS_HI: Map<Category, List<String>> = mapOf(
    Category.SENSITIVE to listOf("फॉरवर्ड", "ब्लॉक", "रिपोर्ट", "ग्रुप छोड़", "अनइंस्टॉल").map(::fold),
    Category.DELETE to listOf("हटा", "मिटा", "डिलीट").map(::fold),
    Category.CALL to listOf("कॉल").map(::fold),
    Category.MESSAGE to listOf("भेज", "पोस्ट", "शेयर").map(::fold),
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

  /** Full classification. [pkg] is kept for callers; payment buttons are payment in every app, launchers too. */
  @Suppress("UNUSED_PARAMETER")
  fun classify(l: Labels, pkg: String = ""): TapClass {
    if (isPayment(l)) return PAYMENT
    val c = confirmCategory(l) ?: return NORMAL
    return TapClass(Kind.CONFIRM, c)
  }

  fun classify(text: String?, desc: String?, id: String?, pkg: String = ""): TapClass = classify(Labels.of(text, desc, id), pkg)

  fun worstOf(list: List<TapClass>): TapClass = list.maxByOrNull { it.rank }?.takeIf { it.rank > 0 } ?: NORMAL
}
