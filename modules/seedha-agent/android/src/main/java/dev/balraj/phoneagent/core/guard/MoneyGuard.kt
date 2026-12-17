package dev.balraj.phoneagent.core.guard

import dev.balraj.phoneagent.core.screen.RawNode

/**
 * Payments are paused (owner decision 2026-12-17, QUESTIONS 16). Native copy of
 * src/agent/safety/money.ts and the money / payment-word rules of src/agent/guards.ts:
 *
 *  - [isPaymentCommand]: a task about paying, sending money, UPI, banking, wallets, recharges,
 *    buying / ordering or investing is refused — every action fails while it is the task command.
 *  - [showsMoney] / [windowShowsMoney]: a money word or currency symbol next to an amount anywhere
 *    in the window stops the task (screen reads are withheld, taps and typing refused). No
 *    exceptions: chat messages about money stop it too; false stops are fine.
 *
 * Both layers read tests/shared/money-screen.tsv and tests/shared/payment-commands.tsv (GuardCorpusTest
 * here, tests/unit/guardCorpus.test.ts in JS), so they cannot drift apart. Pure Kotlin, JVM-tested.
 */
object MoneyGuard {
  /** Same texts as src/agent/safety/money.ts (a Jest test compares them). */
  const val PAYMENT_TASK_MESSAGE = "Payments aren't supported yet, so I can't help with paying, sending money, UPI, banking or wallets."
  const val PAYMENT_MESSAGE = "Payments aren't supported yet, so I stopped here. Please finish this yourself."
  const val MONEY_MESSAGE = "This screen shows money, and payments aren't supported yet, so I stopped here. Please carry on yourself."

  private fun js(p: String) = TapClassifier.js(p)
  private fun fold(s: String) = TapClassifier.fold(s)

  private const val MONEY_VERB = "(\\b(send|sent|pay|paid|request|requested|transfer|tip|gift|collect|donate|withdraw|receive|bhejo|bhej|bhejna|bhejdo|de do|dedo)\\b|भेज|दें|दो|दीजिए)"
  private const val BIG_AMOUNT = "\\d[\\d,.]*\\s?((k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r)\\b|लाख|करोड|हजार)|\\d{1,3}(,\\d{2,3})+\\b"

  /** Same as MONEY_PATTERN in src/agent/guards.ts. */
  private val MONEY = js(
    listOf(
      "(₹|\\brs\\.?|\\binr|\\busd|\\beur|\\bgbp|\\baed|[\$€£]|\\brupees?\\b|\\brupaye\\b|रुपये|रुपए|रुपया|रु\\.?)\\s?\\d",
      "\\d\\s?(rupees?|rupaye|rupaiye|rupaya|rupiya|rs\\.?|inr|usd|eur|gbp|aed|dollars?|euros?|pounds?|bucks|paise|paisa)\\b",
      "\\d\\s?(₹|[\$€£]|रुपये|रुपए|रुपया|रुपयों|रु|पैसे)",
      "\\d\\s?/-",
      "\\d[\\d,.]*\\s?(k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r|लाख|करोड|हजार)\\s?(rupees?|rupaye|rs\\b|inr|रुपये|रुपए|रु)",
      "\\b(amount|price|balance|payable)\\b\\s?:?\\s?\\d|(राशि|कीमत|मूल्य)\\s?:?\\s?\\d",
      "$MONEY_VERB.{0,40}?($BIG_AMOUNT)|($BIG_AMOUNT).{0,40}?$MONEY_VERB",
    ).joinToString("|"),
  )

  /** Same as PAYMENT_WORDS / PAYMENT_WORDS_HI in src/agent/guards.ts. */
  private val PAYMENT_WORDS = js(
    "\\b(pay|payment|payments|upi|buy|purchase|checkout|check out|recharge|donate)\\b|\\bplace (your )?order\\b|\\bconfirm (your )?order\\b|\\b(order|book) now\\b|\\b(send|add|transfer|request|withdraw|receive) (money|cash)\\b|\\bgift ?cards?\\b|\\bpaise (bhej|transfer|do)",
  )
  private val PAYMENT_WORDS_HI by lazy { listOf("भुगतान", "खरीद", "पेमेंट", "पे करें", "पैसे", "ऑर्डर करें", "ऑर्डर दें", "रिचार्ज", "यूपीआई").map(::fold) }

  /** Same as PAYMENT_APP_NAMES / PAYMENT_APP_NAMES_HI in src/agent/guards.ts. */
  private val PAYMENT_APP_NAMES = js(
    "\\b(google pay|gpay|g pay|phonepe|phone pe|paytm|amazon pay|mobikwik|freecharge|cred|whatsapp pay|samsung pay|samsung wallet|google wallet|paypal|payzapp|yono|imobile|bob world|super\\.money|supermoney|axis bank|kotak|zerodha|groww)\\b",
  )
  private val PAYMENT_APP_NAMES_HI by lazy { listOf("फोनपे", "पेटीएम", "गूगल पे").map(::fold) }

  /** Same as COMMAND_WORDS / COMMAND_WORDS_HI in src/agent/safety/money.ts. */
  private val COMMAND_WORDS = listOf(
    "\\b(pay|pays|paying|paid|repay|payment|payments|prepaid|postpaid|upi|vpa|neft|imps|rtgs|ifsc)\\b",
    "\\b(bank|banks|banking|netbanking|net banking|wallet|wallets|recharge|recharges|refund|refunds)\\b",
    "\\b(transfer|transfers|transferring|transferred)\\b",
    "\\b(buy|buying|purchase|purchasing|checkout|order|orders|ordering|donate|donation|donations)\\b",
    "\\b(paise|paisa|pese|paisay|rupees?|rupaye|rupay|rupaiye|rupiya|rupaya|dollars?|euros?)\\b",
    "\\b(send|sending|transfer|request|give|lend|borrow|add|withdraw|collect|receive|bhejo|bhej|de do|dedo) (some |the |my )?(money|cash)\\b",
    "\\b(money|cash) (bhejo|bhej|de do|dedo|transfer|send|to)\\b",
    "\\b(loan|loans|emi|emis|credit card|debit card|card details|cvv|invest|investing|investment|mutual funds?|stock market|share market|crypto|bitcoin|trading)\\b",
    "\\b(sbi|hdfc|icici|pnb)\\b",
    "\\b(send|transfer|give)\\s\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s?(to|ko)\\b",
    "\\b\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s?(bhejo|bhej do|bhejna|bhejdo|de do|dedo)\\b",
  ).map(::js)
  private val COMMAND_WORDS_HI by lazy {
    listOf(
      "भुगतान", "पेमेंट", "पैसे", "पैसा", "पैसों", "रुपये", "रुपए", "रुपया", "यूपीआई", "बैंक", "वॉलेट", "वालेट", "रिचार्ज",
      "ट्रांसफर", "खरीद", "ऑर्डर", "पे कर", "लोन", "ईएमआई", "दान", "निवेश",
    ).map(::fold)
  }

  /** A folded text shows money. */
  fun showsMoneyFolded(folded: String): Boolean = MONEY.containsMatchIn(folded)

  /** A raw text shows money (it is folded first). */
  fun showsMoney(text: String?): Boolean = text != null && showsMoneyFolded(fold(text))

  /** A folded label is a payment button: a payment word, a payment app's name, or money. */
  fun isPaymentLabel(folded: String): Boolean =
    PAYMENT_WORDS.containsMatchIn(folded) || PAYMENT_WORDS_HI.any { folded.contains(it) } ||
      PAYMENT_APP_NAMES.containsMatchIn(folded) || PAYMENT_APP_NAMES_HI.any { folded.contains(it) } ||
      showsMoneyFolded(folded)

  /** The task command is about money (refused; when unsure, refuse). */
  fun isPaymentCommand(command: String?): Boolean {
    if (command == null) return false
    val c = fold(command)
    if (c.isEmpty()) return false
    return COMMAND_WORDS.any { it.containsMatchIn(c) } || COMMAND_WORDS_HI.any { c.contains(it) } ||
      PAYMENT_APP_NAMES.containsMatchIn(c) || PAYMENT_APP_NAMES_HI.any { c.contains(it) } || showsMoneyFolded(c)
  }

  /** Any of these texts shows money. */
  fun anyShowsMoney(texts: Iterable<String?>): Boolean = texts.any { showsMoney(it) }

  /**
   * The whole window tree (visible or not — fail closed) shows money somewhere: every node's text
   * and description. Password text is never read (RawNode drops it).
   */
  fun <T> windowShowsMoney(root: RawNode<T>?): Boolean {
    if (root == null) return false
    if (showsMoney(root.text) || showsMoney(root.desc)) return true
    return root.children.any { windowShowsMoney(it) }
  }
}
