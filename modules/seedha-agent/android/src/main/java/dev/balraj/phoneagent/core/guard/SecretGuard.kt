package dev.balraj.phoneagent.core.guard

/**
 * SAFE-4 text rules, native copy of src/agent/safety/secrets.ts (shared tables
 * tests/shared/otp-redaction.tsv and typing-cases.tsv). Pure Kotlin, JVM-tested.
 *  - [redactCodes]: one-time codes never leave the phone's screen reader (ScreenCompactor calls it).
 *  - [typingRefusal]: no codes, card numbers, UPI IDs or IFSC codes are typed, and nothing is typed
 *    into password / PIN / OTP / card / CVV / expiry / UPI / bank-account fields.
 */
object SecretGuard {
  const val CODE_HIDDEN = "[code hidden]"

  private val CODE_WORDS = TapClassifier.js(
    "\\b(otp|one[- ]time|verification|verify|passcode|security code|login code|auth(entication)? code|2fa|code)\\b|ओटीपी|कोड|सत्यापन",
  )
  private val CODE_GROUP = Regex("(^|[^0-9])([0-9]{3,4}[ -][0-9]{3,4}|[0-9]{4,8})(?![0-9])")
  private const val SP = "[\\t\\n\\u000B\\u000C\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
  private val ONLY_CODE = Regex("^$SP*([0-9]{6,8}|[0-9]{3,4}[ -][0-9]{3,4})$SP*$")

  fun redactCodes(text: String): String {
    if (ONLY_CODE.matches(text)) return CODE_HIDDEN
    if (!CODE_WORDS.containsMatchIn(TapClassifier.fold(text))) return text
    return CODE_GROUP.replace(text) { m -> m.groupValues[1] + CODE_HIDDEN }
  }

  private val SECRET_FIELD = TapClassifier.js(
    "\\b(password|passcode|passwd|pin|mpin|upi pin|otp|one[- ]time|verification code|security code|cvv|cvc|card number|card no|debit card|credit card|expiry|expiration|valid thru|mm ?/ ?yy|upi id|vpa|account number|account no|acc no|ifsc|routing number|iban|swift)\\b|पासवर्ड|पिन|ओटीपी|कार्ड",
  )
  private val POSTAL_PIN = TapClassifier.js("\\bpin ?code\\b|\\bpincode\\b")
  private val FOUR_FIVE = Regex("^[0-9]{4,5}$")
  private val DIGITS_ONLY = Regex("^[0-9 -]+$")
  private val CARD = Regex("^[0-9]{13,19}$")
  private val UPI_ID = Regex("^[a-z0-9._-]{2,}@[a-z]{2,}$", RegexOption.IGNORE_CASE)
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

  /** Why typing [text] into a field labelled [fieldLabel] is refused, or null when it is fine. */
  fun typingRefusal(fieldLabel: String, text: String): String? {
    val field = TapClassifier.fold(fieldLabel.replace(Regex("([a-z])([A-Z])"), "$1 $2").replace(Regex("[_.:/-]+"), " "))
    if (SECRET_FIELD.containsMatchIn(POSTAL_PIN.replace(field, " "))) {
      return "This field is for a password, code, card, UPI or bank detail. Those are never typed by the assistant."
    }
    val t = text.trim()
    if (ONLY_CODE.matches(t) || FOUR_FIVE.matches(t)) return "That looks like a one-time code. Codes are never typed by the assistant."
    val digits = t.replace(" ", "").replace("-", "")
    if (DIGITS_ONLY.matches(t) && CARD.matches(digits) && luhn(digits)) return "That looks like a card number. Card details are never typed."
    if (UPI_ID.matches(t)) return "That looks like a UPI ID. Payment details are never typed."
    if (IFSC.matches(t)) return "That looks like a bank IFSC code. Bank details are never typed."
    return null
  }
}
