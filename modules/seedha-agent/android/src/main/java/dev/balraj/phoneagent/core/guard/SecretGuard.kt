package dev.balraj.phoneagent.core.guard

/**
 * SAFE-4 text rules, native copy of src/agent/safety/secrets.ts (shared tables
 * tests/shared/otp-redaction.tsv and typing-cases.tsv). Pure Kotlin, JVM-tested.
 *  - [redactCodes] / [redactBareCode]: one-time codes never leave the phone's screen reader.
 *  - [typingRefusal]: no codes or card numbers (also inside a sentence), UPI IDs or IFSC codes are
 *    typed, and nothing is typed into password / PIN / OTP / card / CVV / expiry / UPI / bank fields.
 * Devanagari digits are folded to ASCII first (M5 round 2, review MUST-4).
 */
object SecretGuard {
  const val CODE_HIDDEN = "[code hidden]"

  fun foldDigits(s: String): String =
    buildString(s.length) { for (c in s) append(if (c in '०'..'९') ('0' + (c - '०')) else c) }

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
  private val CARD_RUN = Regex("[0-9](?:[ -]?[0-9]){12,18}")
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

  /** True when the text contains a Luhn-valid run of 13–19 digits (spaces / hyphens allowed). */
  fun containsCardNumber(text: String): Boolean =
    CARD_RUN.findAll(foldDigits(text)).any { m ->
      val d = m.value.replace(" ", "").replace("-", "")
      d.length in 13..19 && luhn(d)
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
    return null
  }
}
