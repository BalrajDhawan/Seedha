package dev.balraj.phoneagent.core.guard

import dev.balraj.phoneagent.core.screen.CompactNode

/**
 * SAFE-2 screen facts, native copy of src/agent/safety/recipient.ts (shared table
 * tests/shared/recipient-cases.tsv). Works on the same compact element list the AI sees.
 *  - [findRecipient] / [status]: who a message or call goes to, and whether the user named them.
 *  - [isMultiTargetScreen]: forward / share pickers and multi-select (SAFE-2b).
 *  - [isSensitiveSettingsScreen]: account / privacy / security settings and permission dialogs (SAFE-2c).
 * Pure Kotlin, JVM-tested.
 */
object RecipientGuard {
  enum class Status(val key: String) { NAMED("named"), NOT_NAMED("not_named"), UNKNOWN("unknown") }

  private val RECIPIENT_IDS = setOf(
    "conversation_contact_name", "contact_name", "chat_title", "conversation_title", "recipient", "recipients", "recipient_text",
    "to", "digits", "contactgrid_contact_name", "caller_name", "peer_name", "profile_name",
  )
  private val HEADER_IDS = setOf("name", "title", "toolbar_title", "action_bar_title", "header_title")

  private fun label(n: CompactNode): String = n.text?.trim()?.ifEmpty { null } ?: n.desc?.trim() ?: ""

  fun findRecipient(nodes: List<CompactNode>, screenHeight: Int): String? {
    for (ids in listOf(RECIPIENT_IDS, HEADER_IDS)) {
      val n = nodes.firstOrNull { x ->
        val id = x.id?.lowercase() ?: ""
        id in ids && label(x).isNotEmpty() && (ids === RECIPIENT_IDS || x.b[1] < screenHeight / 3.0)
      }
      if (n != null) return label(n)
    }
    return null
  }

  private val ALIASES: List<List<String>> = listOf(
    listOf("mom", "mum", "mummy", "mumma", "mommy", "mother", "maa", "ma", "amma", "ammi", "mamma", "mammi", "मां", "मम्मी", "माता", "अम्मी"),
    listOf("dad", "daddy", "papa", "pappa", "father", "pitaji", "abbu", "baba", "पापा", "पिताजी", "पिता", "अब्बू", "बाबा"),
    listOf("bhai", "bhaiya", "brother", "bro", "भाई", "भैया"),
    listOf("didi", "sister", "sis", "दीदी", "बहन"),
  ).map { g -> g.map(TapClassifier::fold) }

  private val NAME_SPLIT = Regex("[^\\p{L}\\p{M}\\p{N}@.+_-]+")
  private val EMAIL = Regex("[^\\s,;<>]+@[^\\s,;<>]+")
  private val ALL_DIGITS = Regex("^[0-9]+$")

  private fun nameWords(s: String) = TapClassifier.fold(s).split(NAME_SPLIT).filter { it.length >= 2 }
  private fun aliasesOf(w: String) = ALIASES.firstOrNull { w in it } ?: listOf(w)
  private fun digitsOf(s: String) = s.filter { it in '0'..'9' }

  /** SAFE-2a: is [recipient] (read from the screen) someone the user named in [command]? */
  fun status(command: String, recipient: String?): Status {
    if (recipient.isNullOrBlank()) return Status.UNKNOWN
    val c = TapClassifier.fold(command)
    val r = TapClassifier.fold(recipient)
    val rDigits = digitsOf(r)
    if (rDigits.length >= 7) return if (digitsOf(c).contains(rDigits.takeLast(10))) Status.NAMED else Status.NOT_NAMED
    val emails = EMAIL.findAll(r).map { it.value }.toList()
    if (emails.isNotEmpty()) return if (emails.all { c.contains(it) }) Status.NAMED else Status.NOT_NAMED
    val cWords = nameWords(c).toSet()
    val rWords = nameWords(r).filterNot { ALL_DIGITS.matches(it) }
    if (rWords.isEmpty()) return Status.UNKNOWN
    return if (rWords.all { w -> aliasesOf(w).any { it in cWords } }) Status.NAMED else Status.NOT_NAMED
  }

  private val MULTI = TapClassifier.js(
    "^(forward to|send to|share (with|to))\\b|\\bbroadcast\\b|^([2-9]|[1-9][0-9]+) (selected|chats|contacts)\\b|फॉरवर्ड करें",
  )

  /** SAFE-2b: a screen where one tap reaches several chats. */
  fun isMultiTargetScreen(nodes: List<CompactNode>): Boolean {
    if (nodes.count { 'k' in it.f && 'c' in it.f } >= 2) return true
    return nodes.any { MULTI.containsMatchIn(TapClassifier.fold(it.text ?: it.desc ?: "")) }
  }

  private val SENSITIVE_TITLE = TapClassifier.js(
    "\\b(privacy|security|accounts?|passwords?|passkeys?|permissions?|two[- ]step|2[- ]step|screen lock|biometrics?|fingerprint|face unlock|find my device|device admin|encryption|last seen|read receipts|profile photo|blocked|google account)\\b|गोपनीयता|सुरक्षा|खाता|पासवर्ड|अनुमति",
  )
  private val PERMISSION_APPS = Regex("^com\\.(google\\.)?android\\.(permissioncontroller|packageinstaller)$")
  private val NAVIGATION = Regex("^(navigate up|back|up|search|search settings|more options|menu|close|cancel|open navigation drawer)$")

  /** SAFE-2c: an account / privacy / security settings screen, or a system permission dialog. */
  fun isSensitiveSettingsScreen(pkg: String, nodes: List<CompactNode>, screenHeight: Int): Boolean {
    if (PERMISSION_APPS.matches(pkg)) return true
    return nodes.any { n ->
      val t = TapClassifier.fold(n.text ?: "")
      n.b[1] < screenHeight * 0.15 &&
        'c' !in n.f && 'e' !in n.f &&
        !(n.id ?: "").lowercase().contains("search") &&
        t.split(' ').size <= 6 &&
        SENSITIVE_TITLE.containsMatchIn(t)
    }
  }

  /** Back / up / search / menu buttons stay ordinary taps on a sensitive screen. */
  fun isNavigationControl(text: String?, desc: String?, id: String?): Boolean =
    listOfNotNull(desc, text, id?.let(TapClassifier::idWords)).any { NAVIGATION.matches(TapClassifier.fold(it)) }
}
