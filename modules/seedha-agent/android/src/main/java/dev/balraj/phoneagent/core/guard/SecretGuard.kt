package dev.balraj.phoneagent.core.guard

/**
 * SAFE-4 text rules, native copy of src/agent/safety/secrets.ts (shared tables
 * tests/shared/otp-redaction.tsv and typing-cases.tsv). Pure Kotlin, JVM-tested.
 *  - [redactCodes] / [redactBareCode]: one-time codes never leave the phone's screen reader.
 *  - [typingRefusal]: no codes or card numbers (also inside a sentence), UPI IDs, IFSC codes, CVVs,
 *    bank account numbers or passwords written out (QA1-02) are
 *    typed, and nothing is typed into password / PIN / OTP / card / CVV / expiry / UPI / bank fields.
 * Devanagari digits are folded to ASCII first (M5 round 2, review MUST-4).
 */
object SecretGuard {
  const val CODE_HIDDEN = "[code hidden]"

  /**
   * Same as foldDigits in secrets.ts (QA3-04): every Unicode decimal digit becomes 0–9 and every invisible format
   * character (Cf) is removed, before every secret check.
   */
  /** Same as BLANK_FILLERS in secrets.ts (fix round 5): blank-looking default-ignorable fillers. */
  private fun isBlankFiller(cp: Int) =
    cp == 0x034F || cp == 0x115F || cp == 0x1160 || cp == 0x17B4 || cp == 0x17B5 || cp in 0x180B..0x180F || cp == 0x2800 ||
      cp == 0x3164 || cp in 0xFE00..0xFE0F || cp == 0xFFA0

  fun foldDigits(s: String): String {
    // Fix round 5 (review MUST-1): NFKC first, then spaces / dashes / invisible characters / digits, code point by code
    // point with Unicode categories (Java's regex \s is ASCII-only, so no regex classes here).
    val n = java.text.Normalizer.normalize(s, java.text.Normalizer.Form.NFKC)
    return buildString(n.length) {
      var i = 0
      while (i < n.length) {
        val cp = n.codePointAt(i)
        val type = Character.getType(cp)
        when {
          type == Character.FORMAT.toInt() || isBlankFiller(cp) -> Unit
          type == Character.SPACE_SEPARATOR.toInt() || type == Character.LINE_SEPARATOR.toInt() || type == Character.PARAGRAPH_SEPARATOR.toInt() -> append(' ')
          type == Character.DASH_PUNCTUATION.toInt() || cp == 0x2212 -> append('-')
          type == Character.DECIMAL_DIGIT_NUMBER.toInt() -> append(('0' + Character.digit(cp, 10)))
          else -> appendCodePoint(cp)
        }
        i += Character.charCount(cp)
      }
    }
  }

  private val CODE_WORDS = TapClassifier.js(
    "\\b(otp|one[- ]time|verification|verify|passcode|pass code|security code|log ?in|sign ?in|auth(entication)? code|2fa|code|pin|password|key|do not share|don'?t share|not to be shared)\\b|ओटीपी|कोड|सत्यापन|लॉगिन|पिन|पासवर्ड",
  )
  private val CODE_GROUP = Regex("(^|[^0-9])([0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{4,8}|[0-9](?:[ -][0-9]){3,7})(?![0-9])")
  private const val SP = "[\\t\\n\\u000B\\u000C\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
  private val ONLY_CODE = Regex("^$SP*([0-9]{6,8}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9](?:[ -][0-9]){5,7})$SP*$")
  private val BARE_CODE = Regex("^$SP*([0-9]{4,8}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9](?:[ -][0-9]){3,7})$SP*$")

  fun redactCodes(text: String): String {
    val t = foldDigits(text)
    if (ONLY_CODE.matches(t)) return CODE_HIDDEN
    if (!CODE_WORDS.containsMatchIn(TapClassifier.fold(t))) return t
    return CODE_GROUP.replace(t) { m -> m.groupValues[1] + CODE_HIDDEN }
  }

  /** Does a screen (texts, descriptions, ids) talk about a code? */
  fun hasCodeContext(labels: List<String>): Boolean =
    labels.any { CODE_WORDS.containsMatchIn(TapClassifier.fold(it.replace(Regex("[_.:/-]+"), " "))) }

  /** A bare 4–8 digit text on a screen that talks about codes is a code too. */
  fun redactBareCode(text: String, codeContext: Boolean): String =
    if (codeContext && BARE_CODE.matches(foldDigits(text))) CODE_HIDDEN else redactCodes(text)

  private val SECRET_FIELD = TapClassifier.js(
    "\\b(password|passcode|passwd|pin|mpin|upi pin|otp|one[- ]time|verification code|security code|cvv|cvc|card number|card no|debit card|credit card|expiry|expiration|valid thru|mm ?/ ?yy|upi id|vpa|account number|account no|acc no|ifsc|routing number|iban|swift)\\b|पासवर्ड|पिन|ओटीपी|कार्ड",
  )
  private val STRICT_PIN = TapClassifier.js("\\b(upi|atm|card|debit|credit|secret|security|login|app|transaction|txn) pin\\b|\\bm-?pin\\b|\\bt-?pin\\b")
  private val POSTAL_PIN = TapClassifier.js("\\bpin ?code\\b|\\bpincode\\b")
  private val SEARCH_FIELD = TapClassifier.js("\\b(search|query)\\b|खोज")
  private val POSTAL_FIELD = TapClassifier.js("\\b(pin ?code|pincode|postal|zip)\\b")
  private val PHONE_FIELD = TapClassifier.js("\\b(phone|mobile)\\b")
  private val AMOUNT_FIELD = TapClassifier.js("\\b(amount|price|qty|quantity)\\b")
  private val YEAR = Regex("^(19|20)[0-9]{2}$")
  private val POSTAL = Regex("^[0-9]{5,6}$")
  private val PHONE_VALUE = Regex("^\\+?[0-9 -]+$")
  private val AMOUNT = Regex("^[0-9]{1,7}$")

  /** Where a plain number is ordinary (same rule as plainNumberIsFine in secrets.ts). */
  private fun plainNumberIsFine(field: String, t: String): Boolean = when {
    SEARCH_FIELD.containsMatchIn(field) -> YEAR.matches(t)
    POSTAL_FIELD.containsMatchIn(field) -> POSTAL.matches(t)
    PHONE_FIELD.containsMatchIn(field) -> PHONE_VALUE.matches(t) && t.count { it in '0'..'9' } >= 10
    AMOUNT_FIELD.containsMatchIn(field) -> AMOUNT.matches(t)
    else -> false
  }
  /** Same as DIGIT_GROUPS in secrets.ts (fix round 5): groups joined by 1–3 characters that are not letters or digits. */
  private val DIGIT_GROUPS = Regex("[0-9]+(?:[^\\p{L}\\p{N}]{1,3}[0-9]+)*")
  private val GROUP_SEP = Regex("[^\\p{L}\\p{N}]+")
  private val DIGIT_RUN = Regex("[0-9]+")
  /** Same as CARD_WORD in secrets.ts (QA fix round 4). */
  private val CARD_WORD = TapClassifier.js("\\b(card|cards|cc|credit|debit|visa|master ?card|rupay|amex|maestro)\\b|कार्ड")
  private val FOUR_FIVE = Regex("^[0-9]{4,5}$")
  private val SPACED_SHORT = Regex("^[0-9](?:[ -][0-9]){3,4}$")
  private val UPI_ID = Regex("^[a-z0-9._-]{2,}@[a-z]{2,}$", RegexOption.IGNORE_CASE)
  private val UPI_IN_TEXT = Regex("(^|\\s)[a-z0-9._-]{2,}@[a-z]{2,}(?=\\s|$|[,!?])", RegexOption.IGNORE_CASE)
  private val IFSC = Regex("^[a-z]{4}0[a-z0-9]{6}$", RegexOption.IGNORE_CASE)

  private fun luhn(digits: String): Boolean {
    var sum = 0
    for (i in digits.indices) {
      var d = digits[digits.length - 1 - i] - '0'
      if (i % 2 == 1) {
        d *= 2
        if (d > 9) d -= 9
      }
      sum += d
    }
    return sum % 10 == 0
  }

  /** Same as containsCardNumber in secrets.ts (QA2-01): every run of consecutive digit groups with 13–19 digits. */
  fun containsCardNumber(text: String): Boolean {
    val folded = foldDigits(text)
    val cardWord = CARD_WORD.containsMatchIn(TapClassifier.fold(folded))
    // QA4-03: card word, or 3+ groups of exactly 4 digits → all digit groups joined, whatever separates them.
    val runs = DIGIT_RUN.findAll(folded).map { it.value }.toList()
    if (cardWord || runs.count { it.length == 4 } >= 3) {
      val all = runs.joinToString("")
      for (a in 0..all.length - 13) for (len in 13..19) if (a + len <= all.length && luhn(all.substring(a, a + len))) return true
    }
    for (m in DIGIT_GROUPS.findAll(folded)) {
      val groups = m.value.split(GROUP_SEP)
      if (cardWord) {
        val all = groups.joinToString("")
        for (a in 0..all.length - 13) for (len in 13..19) if (a + len <= all.length && luhn(all.substring(a, a + len))) return true
      }
      for (a in groups.indices) {
        val d = StringBuilder()
        var b = a
        while (b < groups.size && d.length < 19) {
          d.append(groups[b])
          if (d.length in 13..19 && luhn(d.toString())) return true
          b += 1
        }
      }
    }
    return false
  }

  /** QA round 1 (QA1-02): same patterns as CVV_TEXT / ACCOUNT_* / PASSWORD_TEXT in src/agent/safety/secrets.ts (input folded). */
  private val CVV_TEXT = TapClassifier.js(
    "(^|[^a-z])(cvv2?|cvc2?|cvn|csc|c\\.? ?v\\.? ?v\\.?|c\\.? ?v\\.? ?c\\.?|card verification( value| code)?|security code|sec code)[^0-9]{0,15}[0-9]([ -]?[0-9]){2,3}(?![0-9])|(^|[^0-9])[0-9]([ -]?[0-9]){2,3}[^0-9]{0,12}\\b(cvv2?|cvc2?|cvn|csc)\\b",
  )
  /** Same as PIN_TEXT in secrets.ts (QA2-04). */
  private val PIN_TEXT = TapClassifier.js("\\b(m-?pin|t-?pin|upi pin|atm pin|login pin|app pin|transaction pin|txn pin)\\b[^0-9]{0,12}[0-9]([ -]?[0-9]){3,5}(?![0-9])")
  private val ACCOUNT_BEFORE = TapClassifier.js("(\\b(account|acct|acc|a ?/ ?c|ac (no|num|number)|khata|ifsc|bank( (no|num|number|account|a ?/ ?c))?|sbi|hdfc|icici|axis|kotak|pnb|bob|canara|union bank|idfc|yes bank|indusind|federal|boi|iob|uco|bank of baroda|bank of india|central bank)\\b|खाता)(?<gap>[^0-9]{0,25})(?<run>[0-9][0-9 -]{7,24}[0-9])")
  private val ACCOUNT_AFTER = TapClassifier.js("(?<run>[0-9][0-9 -]{7,24}[0-9])(?<gap>[^0-9]{0,12})(\\b(account (number|no)|acct|a ?/ ?c|ac no|ifsc)\\b|खाता)")
  private val IFSC_IN_TEXT = Regex("(^|[^a-z0-9])[a-z]{4}0[a-z0-9]{6}(?![a-z0-9])")
  private val IFSC_ANY = TapClassifier.js("\\b[a-z]{4}0[a-z0-9]{6}\\b")
  private val ACCOUNT_SKIP = TapClassifier.js("\\b(phone|mobile|call|whatsapp)( (no|number|num))?\\.?[\\s:#+-]*$")
  private const val PW_EXCL =
    "wrong|incorrect|weak|strong|expired|changed|reset|same|correct|required|not|too|invalid|case|stolen|leaked|hacked|compromised|forgotten|lost|saved|set|updated|shown|hidden|empty|blank|secure|safe|long|short|easy|hard|yaad|nahi|galat|sahi|badal|the|a|an|my|your|kya|na|pata|toh|to|bhi|kaun|kahan|change|manager|protected|policy|field|box"
  private val PASSWORD_TEXT = TapClassifier.js(
    listOf(
      "\\b(password|passphrase|passcode|passwd|pwd|pass word|pw)\\s?(is\\b|=|:|hai\\b)\\s?(?!($PW_EXCL)\\b)[^\\s.,!?]",
      "\\bpass\\s?(=|:)\\s?(?!($PW_EXCL)\\b)[^\\s.,!?]",
      "\\b(wifi|wi-fi|wlan|router) pass\\s(is\\b|hai\\b)\\s?(?!($PW_EXCL)\\b)[^\\s.,!?]",
      "\\b(password|passphrase|passcode|passwd|pwd|pw)\\s[-–]\\s(?!($PW_EXCL)\\b)[^\\s.,!?]",
      "\\b(password|passphrase|passcode|passwd|pwd)\\s(?!($PW_EXCL)\\b)\\S+\\s(hai\\b|है)",
      "\\b(password|passphrase|passwd|pwd|pw)\\s(?!($PW_EXCL)\\b)(?=\\S*[0-9])(?=\\S*[a-z])[^\\s.,!?]+",
      "\\b(password|passphrase|passcode|passwd|pwd|pw)\\b(\\s\\S+){1,3}\\s(is\\b|hai\\b|=|:)\\s?(?!($PW_EXCL)\\b)[^\\s.,!?]",
      "\\bpass\\s(is\\s|=\\s?|:\\s?)?(?!($PW_EXCL)\\b)(?=\\S*[0-9])(?=\\S*[a-z])[^\\s.,!?]+",
      "पासवर्ड\\s?(है|:|=)\\s?(?!क्या|नहीं|पता)\\S",
      "पासवर्ड\\s(?!क्या|नहीं|पता)\\S+\\s(है)",
    ).joinToString("|"),
  )
  /** Same as looksLikeAccount in secrets.ts: 9–18 digits, unless a phone word sits directly before the number (QA fix round 3). */
  private fun looksLikeAccount(m: MatchResult): Boolean {
    val d = m.groups["run"]!!.value.filter { it in '0'..'9' }
    val phoneShaped = d.length == 10 || (d.length == 12 && d.startsWith("91"))
    return d.length in 9..18 && !(phoneShaped && ACCOUNT_SKIP.containsMatchIn(m.groups["gap"]!!.value))
  }

  /** QA1-02: "cvv", "account" or "password" when [text] writes one out, else null. Same as containsBankOrPassword in secrets.ts. */
  fun containsBankOrPassword(text: String): String? {
    val f0 = TapClassifier.fold(foldDigits(text))
    if (CVV_TEXT.containsMatchIn(f0)) return "cvv"
    if (PIN_TEXT.containsMatchIn(f0)) return "pin"
    if (IFSC_IN_TEXT.containsMatchIn(f0)) return "account"
    val f = IFSC_ANY.replace(f0, " ifsc ")
    if (ACCOUNT_BEFORE.findAll(f).any(::looksLikeAccount) || ACCOUNT_AFTER.findAll(f).any(::looksLikeAccount)) return "account"
    if (PASSWORD_TEXT.containsMatchIn(f)) return "password"
    return null
  }

  /** Why typing [text] into a field labelled [fieldLabel] is refused, or null when it is fine. */
  fun typingRefusal(fieldLabel: String, text: String): String? {
    val field = TapClassifier.fold(fieldLabel.replace(Regex("([a-z])([A-Z])"), "$1 $2").replace(Regex("[_.:/-]+"), " "))
    if (STRICT_PIN.containsMatchIn(field) || SECRET_FIELD.containsMatchIn(POSTAL_PIN.replace(field, " "))) {
      return "This field is for a password, code, card, UPI or bank detail. Those are never typed by the assistant."
    }
    val t = foldDigits(text.trim())
    if (SPACED_SHORT.matches(t)) return "That looks like a one-time code. Codes are never typed by the assistant."
    if (containsCardNumber(t)) return "That contains a card number. Card details are never typed."
    if (!plainNumberIsFine(field, t) && (ONLY_CODE.matches(t) || FOUR_FIVE.matches(t) || redactCodes(t) != t)) {
      return "That looks like (or contains) a one-time code. Codes are never typed by the assistant."
    }
    if (UPI_ID.matches(t) || UPI_IN_TEXT.containsMatchIn(t)) return "That looks like a UPI ID. Payment details are never typed."
    if (IFSC.matches(t)) return "That looks like a bank IFSC code. Bank details are never typed."
    return when (containsBankOrPassword(t)) {
      "cvv" -> "That contains a card security code (CVV). Card details are never typed."
      "account" -> "That contains a bank account number. Bank details are never typed."
      "password" -> "That contains a password. Passwords are never typed by the assistant."
      "pin" -> "That contains a PIN. PINs are never typed by the assistant."
      else -> null
    }
  }
}
