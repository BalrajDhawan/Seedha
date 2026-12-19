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

  private val ALIAS_INDEX: Map<String, Int> = ALIASES.withIndex().flatMap { (i, g) -> g.map { it to i } }.toMap()
  private fun sameName(a: String, b: String) = a == b || (ALIAS_INDEX[a] != null && ALIAS_INDEX[a] == ALIAS_INDEX[b])

  private val TRIGGERS = setOf("to", "tell", "message", "msg", "text", "whatsapp", "call", "ring", "dial", "email", "mail", "ping", "sms", "phone", "remind", "inform", "ask", "contact", "wa")
  /** Same list as STOP_WORDS in src/agent/safety/recipient.ts. */
  private val STOP_WORDS: Set<String> = listOf(
    "i", "i'm", "im", "i'll", "ill", "i've", "me", "my", "we", "us", "our", "you", "u", "your", "he", "she", "it", "they", "them",
    "that", "this", "saying", "say", "says", "said", "to", "on", "at", "in", "about", "and", "or", "with", "from", "for", "of", "the",
    "a", "an", "is", "am", "are", "was", "be", "will", "please", "pls", "plz", "now", "today", "tonight", "tomorrow", "hi", "hello",
    "hey", "ok", "okay", "yes", "no", "running", "late", "coming", "reached", "back", "home", "office", "work", "soon", "here",
    "there", "chat", "group", "contact", "number", "whatsapp", "sms", "email", "mail", "call", "message", "text", "video", "voice",
    "also", "just", "quickly", "again", "ki", "ke", "ka", "se", "hai", "hoon", "hun", "main", "mai", "mein", "bolo", "bata", "batao",
    "karo", "kar", "do", "dena", "bhejo", "bhej", "karna", "lagao", "kaho",
    "कि", "के", "का", "से", "है", "हूं", "मैं", "में", "बोलो", "बताओ", "और", "करो", "करें", "करना", "भेजो", "भेजें", "दो", "कहो", "लगाओ",
  ).map(TapClassifier::fold).toSet()
  private val KO = setOf("ko", "को")
  private val SKIP_AT_START = listOf("the", "my", "a", "chat", "group", "contact", "video", "voice").map(TapClassifier::fold).toSet()
  private val AND = setOf("and", "aur", "और")
  private val LEAD = Regex("^[^\\p{L}\\p{M}\\p{N}+]+")
  private val TRAIL = Regex("[^\\p{L}\\p{M}\\p{N}]+$")
  private val SINGLE_QUOTED = Regex("(^|\\s)[\"“'‘][^\"”'’]*[\"”'’](?=\\s|$|[,.!?:])")
  private val DOUBLE_QUOTED = Regex("[\"“”][^\"“”]*[\"“”]")
  private val EMAIL_TOKEN = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
  private val PHONE = Regex("\\+?[0-9][0-9 -]{5,}[0-9]")
  private val LONG_NUMBER = Regex("^\\+?[0-9]{7,}$")
  private val EMAIL = Regex("[^\\s,;<>]+@[^\\s,;<>]+")
  private val PHONE_ONLY = Regex("^[+0-9 ()-]+$")

  private val HAS_LETTER_OR_DIGIT = Regex("[\\p{L}\\p{N}]")
  /** Same as EMOJI in recipient.ts: emoji, skin tones, flags, variation selectors, joiners, keycaps. */
  private val EMOJI = Regex("[\\p{So}\\p{Sk}\\p{Cs}\\x{1F3FB}-\\x{1F3FF}\\uFE0E\\uFE0F\\u200D\\u20E3]")
  private fun tokenize(s: String) = EMOJI.replace(s, " ").split(Regex("\\s+")).map { TRAIL.replace(LEAD.replace(it, ""), "") }.filter { HAS_LETTER_OR_DIGIT.containsMatchIn(it) }
  private fun digitsOf(s: String) = s.filter { it in '0'..'9' }

  data class Wanted(val names: List<List<String>>, val emails: List<String>, val phones: List<String>)

  /** SAFE-2a: the people the command names AS RECIPIENTS (same rules as commandRecipients in JS). */
  fun commandRecipients(command: String): Wanted {
    var c = DOUBLE_QUOTED.replace(SINGLE_QUOTED.replace(TapClassifier.fold(command), " "), " ")
    val colon = c.indexOf(':')
    if (colon >= 0) c = c.substring(0, colon)
    val tokens = tokenize(c)
    val emails = tokens.filter { EMAIL_TOKEN.matches(it) }
    val phones = PHONE.findAll(c).map { digitsOf(it.value) }.filter { it.length >= 7 }.toList()
    val groups = ArrayList<List<List<String>>>()
    fun take(from: Int) {
      val names = ArrayList<List<String>>()
      var cur = ArrayList<String>()
      var i = from
      while (i < tokens.size && tokens[i] in SKIP_AT_START && cur.isEmpty()) i += 1
      while (i < tokens.size && cur.size < 4) {
        val t = tokens[i]
        if (t in AND) {
          if (cur.isNotEmpty()) names += cur
          cur = ArrayList()
          i += 1
          continue
        }
        if (t in STOP_WORDS || t in TRIGGERS || t in KO || t.contains('@') || LONG_NUMBER.matches(t)) break
        cur += t
        i += 1
      }
      if (cur.isNotEmpty()) names += cur
      if (names.isNotEmpty()) groups += names
    }
    tokens.forEachIndexed { i, t ->
      if (t in TRIGGERS) take(i + 1)
      if (t in KO) {
        val before = ArrayList<String>()
        var j = i - 1
        while (j >= 0 && before.size < 3 && tokens[j] !in STOP_WORDS && tokens[j] !in TRIGGERS) {
          before.add(0, tokens[j])
          j -= 1
        }
        if (before.isNotEmpty()) groups += listOf(before)
      }
    }
    // M5 round 3 (review M5-round2 MUST-2): names from more than one place = ambiguous = nobody named.
    val names: List<List<String>> = if (groups.size == 1) groups[0] else emptyList()
    return Wanted(names, emails, phones)
  }

  /** SAFE-2a: is [recipient] (read from the screen) EXACTLY a person the command names as a recipient? */
  fun status(command: String, recipient: String?): Status {
    if (recipient.isNullOrBlank()) return Status.UNKNOWN
    val r = TapClassifier.fold(recipient)
    val want = commandRecipients(command)
    val rDigits = digitsOf(r)
    if (rDigits.length >= 7 && PHONE_ONLY.matches(r)) {
      return if (want.phones.any { it.takeLast(10) == rDigits.takeLast(10) }) Status.NAMED else Status.NOT_NAMED
    }
    val emails = EMAIL.findAll(r).map { it.value }.toList()
    if (emails.isNotEmpty()) return if (emails.all { it in want.emails }) Status.NAMED else Status.NOT_NAMED
    // Compared in full (only punctuation and emoji drop out): "Papa Office" is not "Papa".
    val rw = tokenize(r)
    if (rw.isEmpty()) return Status.UNKNOWN
    val match = want.names.any { name -> name.size == rw.size && rw.indices.all { sameName(rw[it], name[it]) } }
    return if (match) Status.NAMED else Status.NOT_NAMED
  }

  private val GROUP_HINT = TapClassifier.js("\\b(members|participants|group info|tap here for group info)\\b|सदस्य|(^|, )you(,|$)")

  /** SAFE-2b: a group chat (member list / count / "group info" in the header): sending into it always asks. */
  fun isGroupChat(nodes: List<CompactNode>, screenHeight: Int): Boolean =
    nodes.any { n ->
      if (n.b[1] >= screenHeight * 0.12 || 'e' in n.f) return@any false
      val t = TapClassifier.fold(n.text ?: n.desc ?: "")
      GROUP_HINT.containsMatchIn(t) || t.split(',').count { it.trim().isNotEmpty() } >= 3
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
  /** Same as SIGNIN_TITLE in src/agent/safety/recipient.ts (QA fix round 4, MUST-1). */
  private val SIGNIN_TITLE = TapClassifier.js(
    "\\b(trying to (sign|log) ?in|are you trying to (sign|log) ?in|was (this|it|that) you|is (this|it) you|did you just try to (sign|log) ?in|new (sign ?-?in|log ?-?in|login|device|session)|(sign ?-?in|login|log ?-?in) (request|attempt)|verify (it'?s|it’s) you|confirm (it'?s|it’s) you|approve (sign ?-?in|login|this (sign ?-?in|login|device))|someone (is trying|tried) to (sign|log) ?in)\\b|क्या यह आप|क्या ये आप|साइन इन करने की कोशिश|लॉगिन करने की कोशिश|नया लॉगिन|नया साइन इन|क्या आप साइन इन|साइन इन का प्रयास|साइन-इन का प्रयास|लॉगिन का प्रयास|लॉग इन का प्रयास|साइन इन की कोशिश|लॉगिन की कोशिश|क्या यह आप थे|क्या ये आप थे|\\b(confirm (it is|that it'?s|it'?s|that it is) you|authori[sz]e (this|new|the|a) (device|login|sign ?-?in|computer|browser)|someone wants to (sign|log) ?in|use this (phone|device) to (sign|log) ?in)\\b|(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन)[^.!]{0,40}\\?|\\b(confirm|allow|authori[sz]e|approve|unusual|suspicious|request(ed)?|wants to|did you|are you|another device|new device)\\b.{0,40}(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन)|(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन).{0,40}\\b(confirm|allow|authori[sz]e|approve|unusual|suspicious|request|activity|attempt|another device|new device)\\b|क्या आप लॉग इन कर रहे|क्या आपने लॉग इन|लॉग इन करने की कोशिश|साइन इन कर रहे|\\b(verify your identity|unrecogni[sz]ed (device|sign ?-?in|login)|approve the request on your (phone|device)|use (a |your )?passkey to verify)\\b",
  )
  private val PERMISSION_APPS = Regex("^com\\.(google\\.)?android\\.(permissioncontroller|packageinstaller)$")
  private val NAVIGATION = Regex("^(navigate up|back|up|search|search settings|more options|menu|close|cancel|open navigation drawer)$")

  /** SAFE-2c: an account / privacy / security settings screen, or a system permission dialog. */
  fun isSensitiveSettingsScreen(pkg: String, nodes: List<CompactNode>, screenHeight: Int): Boolean {
    if (PERMISSION_APPS.matches(pkg)) return true
    // Same as recipient.ts (fix round 4b): every non-editable text / description, any length, and all of them joined.
    val readable = nodes.filter { 'e' !in it.f }.flatMap { listOfNotNull(it.text, it.desc) }.filter { it.isNotEmpty() }
    if (readable.any { SIGNIN_TITLE.containsMatchIn(TapClassifier.fold(it)) } ||
      SIGNIN_TITLE.containsMatchIn(TapClassifier.fold(readable.joinToString(" ")))
    ) return true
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
