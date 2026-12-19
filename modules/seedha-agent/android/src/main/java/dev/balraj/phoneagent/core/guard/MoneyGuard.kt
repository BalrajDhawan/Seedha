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

  /** Same as MONEY_WORDS / MONEY_WORDS_HI in src/agent/guards.ts (round 8). */
  private const val MONEY_WORDS = "amount|amt|price|balance|payable|pay|paid|total|subtotal|grand total|mrp|fare|fee|fees|bill|cashback|charges?|cost"
  /** Same as CRYPTO in src/agent/guards.ts (QA2-03, QUESTIONS 35). */
  const val CRYPTO = "btc|eth|usdt|usdc|bnb|doge|dogecoin|xrp|ltc|shib|bitcoins?|ethereum|ether|solana|tether"
  private const val MONEY_WORDS_HI = "राशि|कीमत|मूल्य|कुल|किराया|बिल|शुल्क|बकाया"
  private const val MONEY_VERB = "(\\b(send|sent|pay|paid|give|lend|request|requested|transfer|tip|gift|collect|donate|withdraw|receive|bhejo|bhej|bhejna|bhejdo|de do|dedo)\\b|भेज|दें|दो|दीजिए)"
  /** Same as NUM_WORDS / NUM_WORDS_HI in src/agent/guards.ts (M6: amounts written as words). */
  private const val NUM_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakhs?|crores?|ek|do|teen|char|paanch|panch|chhe|saat|aath|nau|das|bees|pachas|sau|hazaa?r"
  private const val NUM_WORDS_HI = "एक|दो|तीन|चार|पांच|छह|छः|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हजार|लाख|करोड"
  private const val BIG_AMOUNT = "\\d[\\d,.]*\\s?((k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r)\\b|लाख|करोड|हजार)|\\d{1,3}(,\\d{2,3})+\\b"

  /** Same as ISO_CODES / CURRENCY_NAMES in src/agent/guards.ts (QA round 1, QA1-03: other currencies). */
  const val ISO_CODES =
    "inr|usd|eur|gbp|aed|sar|qar|kwd|bhd|omr|jod|egp|jpy|cny|rmb|hkd|sgd|myr|idr|thb|vnd|krw|twd|aud|nzd|cad|chf|sek|nok|dkk|pln|czk|huf|npr|pkr|lkr|bdt|mvr|afn|irr|iqd|ils|zar|ngn|kes|ghs|mxn|brl|ars|clp|uah|kzt"
  const val CURRENCY_NAMES =
    "riyals?|rials?|dirhams?|dinars?|dhs?|yen|yuan|renminbi|francs?|ringgits?|baht|pesos?|rand|taka|liras?|shekels?|zloty|zlotys|rubles?|roubles?|kronor|krona|krone|kroner|rupiah|rp|afghanis?|reais|lei|soles"

  /** Same as MONEY_PATTERN in src/agent/guards.ts. */
  private val MONEY = js(
    listOf(
      "(\\p{Sc}|\\brs\\.?|\\b($ISO_CODES)|\\brp\\.?|\\bdhs?\\.?|\\b(rm|tk|ksh|kr)\\.?|\\bzł|\\bfr\\.|\\bs/|\\bre\\.?|\\b($CRYPTO)|\\brupees?\\b|\\brupaye\\b|रुपये|रुपए|रुपया|रु\\.?)\\s?\\d",
      "\\d\\s?(rupees?|rupaye|rupaiye|rupaya|rupiya|rs\\.?|$ISO_CODES|dollars?|euros?|pounds?|bucks|paise|paisa|$CURRENCY_NAMES|$CRYPTO)\\b|\\d\\s?zł",
      "\\d\\s?(\\p{Sc}|रुपये|रुपए|रुपया|रुपयों|रु|पैसे)",
      "\\d\\s?/-",
      "\\d[\\d,.]*\\s?(k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r|लाख|करोड|हजार)\\s?(rupees?|rupaye|rs\\b|inr|रुपये|रुपए|रु)",
      "\\b($MONEY_WORDS)\\b\\s?[:·-]?\\s?\\d|($MONEY_WORDS_HI)\\s?[:·-]?\\s?\\d",
      "$MONEY_VERB.{0,40}?($BIG_AMOUNT)|($BIG_AMOUNT).{0,40}?$MONEY_VERB",
      "\\b($NUM_WORDS)\\s(rupees?|rupay|rupaye|rupaiye|rupaya|rupiya|rs\\b|inr|usd|dollars?|euros?|pounds?|bucks|paise|paisa|riyals?|dirhams?|dinars?|yen|francs?)\\b|($NUM_WORDS_HI)\\s?(रुपये|रुपए|रुपया|रुपयों|रु|पैसे)",
      "(\\p{Sc}|\\brs\\.?|\\binr|\\busd|\\beur|\\bgbp|\\baed|\\brupees?|\\brupay|\\brupaye)\\s?($NUM_WORDS)\\b|(रुपये|रुपए|रुपया|रु\\.?)\\s?($NUM_WORDS_HI)",
    ).joinToString("|"),
  )

  /** Same as PAYMENT_WORDS / PAYMENT_WORDS_HI in src/agent/guards.ts. */
  private val PAYMENT_WORDS = js(
    "\\b(pay|payment|payments|upi|buy|purchase|checkout|check out|recharge|donate|top[- ]?up|topup|fastag)\\b|\\bplace (your )?order\\b|\\bconfirm (your )?order\\b|\\b(order|book) now\\b|\\b(send|add|transfer|request|withdraw|receive) (money|cash)\\b|\\bgift ?cards?\\b|\\bpaise (bhej|transfer|do)",
  )
  private val PAYMENT_WORDS_HI by lazy { listOf("भुगतान", "खरीद", "पेमेंट", "पे करें", "पैसे", "ऑर्डर करें", "ऑर्डर दें", "रिचार्ज", "यूपीआई", "टॉप अप").map(::fold) }

  /** Same as PAYMENT_APP_NAMES / PAYMENT_APP_NAMES_HI in src/agent/guards.ts. */
  private val PAYMENT_APP_NAMES = js(
    "\\b(google pay|gpay|g pay|phonepe|phone pe|paytm|amazon pay|mobikwik|freecharge|cred|whatsapp pay|samsung pay|samsung wallet|google wallet|paypal|payzapp|yono|imobile|bob world|super\\.money|supermoney|axis bank|kotak|zerodha|groww|venmo|zelle|cash ?app|apple pay|apple cash|revolut|alipay|wechat pay|skrill|payoneer|western union|remitly|m-?pesa|gcash|paymaya|lazypay|airtel money|jio ?money|ola money|transferwise|binance|wazirx|coinbase|coindcx|coinswitch|zebpay|mudrex|bitbns|kucoin|bybit|okx|metamask|trust wallet|exodus wallet|crypto\\.com|delta exchange|kraken|pi network|wazirx p2p|bitget|exodus)\\b",
  )
  private val PAYMENT_APP_NAMES_HI by lazy { listOf("फोनपे", "पेटीएम", "गूगल पे").map(::fold) }

  /** Same as NON_MONEY_UNITS in src/agent/safety/money.ts (pre-GO polish). */
  private const val NON_MONEY_UNITS =
    "minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?|months?|years?|seats?|tickets?|photos?|pics?|pictures?|videos?|files?|docs?|documents?|books?|items?|people|persons?|members?|guests?|kids?|students?|players?|km|kms|kilomet(er|re)s?|met(er|re)s?|kg|kgs|pages?|copies|copy|slides?|tables?|rooms?|beds?|chairs?|plates?|cups?|songs?|points?|marks?|messages?|times?|steps?|nights?|pieces?|pcs|boxes?|bottles?|glasses?|o'?clock|am|pm"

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
    // QA round 1 (QA1-04): requesting / collecting money and topping up.
    "\\b(top[- ]?up|topup|fastag)\\b",
    "\\b(request|requesting|requested|claim|collect|recover)\\s+(my |the |back )?\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s+(back\\s+)?(from|se)\\b",
    "\\b(request|ask|remind|tell)\\s+\\S+(\\s+\\S+)?\\s+(for|to (pay|return|give|send|transfer)( me| us)?( back)?)\\s+(my |the |rs\\.? ?)?\\d[\\d,.]*(?![\\d,.])\\s?((k|lakhs?|crores?|thousand|hazaa?r)\\b)?(?!\\s?((more|extra|additional)\\s)?($NON_MONEY_UNITS)\\b)",
    "\\b\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s?(wapas |vapas )?(maang\\w*|mang(o|lo|na|wa\\w*)|le lo|lelo|lena|lene|leni)\\b|\\b\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s?(wapas|vapas) (lo|le|lena)\\b",
    "\\d[\\d,.]*\\s?(k|हजार|लाख)?\\s?(वापस )?(मांग|ले लो|लेलो|लेना|लेने)",
    "\\b($NUM_WORDS)(\\s($NUM_WORDS))*\\s(wapas |vapas )?(maang\\w*|mang(o|lo|na|wa\\w*))\\b|($NUM_WORDS_HI)(\\s($NUM_WORDS_HI))*\\s?(वापस )?मांग",
    "\\b(send|transfer|give|pay)\\s+(me\\s+|us\\s+)?\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?(\\s+(back|now|today|please|asap))?[.!]?$",
    "\\brequest(ing|ed)? (for |of )?(rs\\.? ?)?\\d[\\d,.]*(?![\\d,.])\\s?((k|lakhs?|crores?|thousand|hazaa?r)\\b)?(?!\\s?((more|extra|additional)\\s)?($NON_MONEY_UNITS)\\b)|\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?\\s?(ka|ki|का|की) request",
    // QA2-03: money requests without digits, crypto (same as money.ts).
    "\\b(request|ask|remind|tell)\\s+\\S+(\\s+\\S+)?\\s+(for|to (pay|return|give|send|transfer)( me| us)?( back)?)\\s+(my |the )?($NUM_WORDS)\\b(\\s($NUM_WORDS)\\b)*(?!\\s?((more|extra|additional)\\s)?($NON_MONEY_UNITS)\\b)",
    "\\b(return|give back|pay back|paying back|lend|borrow|owe|owes|get back|wapas|vapas)\\b.{0,25}\\b(money|cash|paise|paisa|pese)\\b|\\b(my|the|his|her|your|our|their|some) (money|cash)\\b",
    "\\b($CRYPTO|crypto|cryptocurrency|nft|nfts)\\b",
    "\\badd\\s+(rs\\.?\\s?)?\\d[\\d,.]*\\s?(k)?\\s+(to|in|into)\\s+(my |the )?(\\S+\\s)?(card|wallet|account|balance|fastag|pass)\\b",
    "\\b(re)?load\\s+(my |the )?(\\S+\\s)?(card|wallet|balance|fastag|pass)\\b",
  ).map(::js)

  /** Same as OPEN_TARGET in src/agent/safety/money.ts: group 4 / group 1 is the app named as the target. */
  private val OPEN_TARGET = listOf(
    js("^(please )?(open|launch|start|run|go to|switch to|use)( the| my)? (.+?)( app)?[.!]?$") to 4,
    js("^(.+?)( app)? (kholo|khol do|kholna|chalao|खोलो|खोल दो|चलाओ)[.!]?$") to 1,
  )
  private val COMMAND_WORDS_HI by lazy {
    listOf(
      "भुगतान", "पेमेंट", "पैसे", "पैसा", "पैसों", "रुपये", "रुपए", "रुपया", "यूपीआई", "बैंक", "वॉलेट", "वालेट", "रिचार्ज",
      "ट्रांसफर", "खरीद", "ऑर्डर", "पे कर", "लोन", "ईएमआई", "दान", "निवेश", "टॉप अप", "फास्टैग",
    ).map(::fold)
  }

  /** Same as UPPER_CODES in src/agent/guards.ts (QA fix round 2): PHP / TRY / RON / MAD / RUB in upper case next to 3+ digits. */
  private val UPPER_CODES = Regex("(^|[^A-Za-z])(PHP|TRY|RON|MAD|RUB)\\s?\\d[\\d,.]{2,}|\\d[\\d,.]{2,}\\s?(PHP|TRY|RON|MAD|RUB)(?![A-Za-z])")
  private val FORMAT = Regex("\\p{Cf}")

  /** Same as SEND_VERB_ANY / AMOUNT_ANY in src/agent/safety/money.ts (QA3-06). */
  private val NUM_WORDS_NO_DO = NUM_WORDS.split('|').filter { it != "do" }.joinToString("|")
  private val NUM_WORDS_HI_NO_DO = NUM_WORDS_HI.split('|').filter { it != "दो" }.joinToString("|")
  private val SEND_VERB_ANY = js("\\b(send|sending|give|giving|tip|tips|gift|gifts|lend|lending|loan|bhej\\w*|de do|dedo|de dena|dena|transfer|pay|paying)\\b|भेज|दे दो|दे दें")
  private val AMOUNT_ANY_SRC by lazy { "(\\d[\\d,.]*(?![\\d,.])|\\b($NUM_WORDS_NO_DO)\\b(\\s($NUM_WORDS_NO_DO)\\b)*)\\s?((k|lakhs?|crores?|thousand|hazaa?r)\\b)?(?!\\s?((more|extra|additional)\\s)?($NON_MONEY_UNITS)\\b)|($NUM_WORDS_HI_NO_DO)(\\s($NUM_WORDS_HI_NO_DO))*(?!\\s?($NON_MONEY_UNITS))" }
  private val AMOUNT_ANY by lazy { js(AMOUNT_ANY_SRC) }

  /** Same as splitBody in src/agent/safety/money.ts (fix round 5, QUESTIONS 37). */
  private val MESSAGE_WORD = js("\\b(message|msg|text|sms|note|whatsapp|mail|email|bolo|kaho|keh do|likho|tell|ask|remind|inform)\\b|मैसेज|संदेश|बोलो|कहो|बताओ")
  private val BODY_INTRO = js("\\b(ki|that|saying|bolo ki|kaho ki|keh do ki|likho ki)\\b|(^|\\s)कि(\\s|$)")
  private val QUOTED = Regex("(^|\\s)[\"“'‘]([^\"“”'‘’]+)[\"”'’](?=\\s|$|[,.!?:])")

  fun splitBody(c: String): Pair<String, String?> {
    QUOTED.find(c)?.let { return c.replaceFirst(it.value, " ") to it.groupValues[2] }
    val cps = c.codePoints().toArray()
    val isDigit = { k: Int -> k in cps.indices && Character.isDigit(cps[k]) }
    val colon = cps.indices.firstOrNull { k -> cps[k] == ':'.code && !(isDigit(k - 1) && isDigit(k + 1)) }
    if (colon != null) return String(cps, 0, colon) to String(cps, colon + 1, cps.size - colon - 1)
    val intro = BODY_INTRO.find(c)
    if (intro != null && MESSAGE_WORD.containsMatchIn(c.substring(0, intro.range.last + 1))) {
      return c.substring(0, intro.range.first) to c.substring(intro.range.last + 1)
    }
    return c to null
  }
  private val SEND_NAME_AMOUNT_END = js("\\b(send|give|transfer|pay)\\s+\\S+(\\s+\\S+)?\\s+\\d[\\d,.]*\\s?(k|lakhs?|crores?|thousand|hazaa?r)?$")
  /** Same as BODY_SET_ASIDE / BODY_REQUEST / bodyIsMoney in src/agent/safety/money.ts (fix round 5d, exception 26). */
  private val BODY_SET_ASIDE by lazy {
    listOf(
      "\\b\\d{1,2}:\\d{2}\\b",
      "\\b(at|by)\\s+\\d{1,2}\\b(?![\\d,.]|\\s?(k|lakhs?|crores?|thousand|hazaa?r)\\b)",
      "\\b\\d{1,2}\\s?(am|pm|baje|o'?clock)\\b",
      "\\b\\d+(st|nd|rd|th)\\b",
      "\\b\\d{1,2}\\s?-\\s?\\d{1,2}\\b",
      "\\b(room|flat|gate|page|seat|bus|platform|floor|no|number)\\.?\\s*#?\\s*\\d+\\b",
      "\\b(\\d[\\d,.]*|($NUM_WORDS_NO_DO)(\\s($NUM_WORDS_NO_DO))*)\\s?((more|extra|additional)\\s)?($NON_MONEY_UNITS)\\b",
    ).map(::js)
  }
  private val BODY_REQUEST = Regex(
    "^(chahiye|chaiye|chahie|need|needs|spare|mil|lauta\\w*|wapas|vapas|return|owe|owes|owed|due|udhaar|udhar|bakaya|de|dena|dedo|bhej\\w*|bhijwa\\w*|send|pay|transfer|lend|borrow|please|pls|plz|arrange|drop|hand|handover|settle|zaroorat|zarurat|jaroorat|jarurat|kindly)$|^(चाहिए|लौटा\\S*|वापस|उधार|बकाया|दे|देना|भेज\\S*|भिजवा\\S*|जरूरत|ज़रूरत)$",
  )
  /** Same as BODY_MONEY_ANY in money.ts (QA4-02). */
  private val BODY_MONEY_ANY = Regex("^(cash|account|rent|settle|settled|loan|emi|kharcha|fees)$|^(नकद|खाते|किराया)$")
  private val NUM_WORD_SET by lazy { (NUM_WORDS_NO_DO.split('|') + NUM_WORDS_HI_NO_DO.split('|')).filter { w -> w.none { it in "?()" } }.toSet() }
  private val LAKH_WORD = Regex("^(lakhs?|crores?|hazaa?r)$")
  private val DIGIT_AMOUNT = Regex("^\\d[\\d,.]*(k|l|lakh|lakhs|lac|cr|crore|crores)?$")
  private val TOKEN_SPLIT = Regex("[^\\p{L}\\p{M}\\p{N}.,]+")
  private val EDGE_PUNCT = Regex("^[.,]+|[.,]+$")
  private val LETTER = Regex("\\p{L}")
  private fun isNumWord(t: String) = t in NUM_WORD_SET || LAKH_WORD.matches(t)

  /** Tokens and amount positions after the non-amount numbers are set aside (same as amountTokens in money.ts). */
  private fun amountTokens(text: String): Pair<List<String>, List<Int>> {
    val rest = BODY_SET_ASIDE.fold(text) { acc, r -> r.replace(acc, " ") }
    val tokens = rest.split(TOKEN_SPLIT).map { it.replace(EDGE_PUNCT, "") }.filter { it.isNotEmpty() }
    val amountAt = tokens.indices.filter { i ->
      val t = tokens[i]
      when {
        DIGIT_AMOUNT.matches(t) -> true
        isNumWord(t) -> !((t == "one" || t == "ek") && !isNumWord(tokens.getOrElse(i - 1) { "" }) && !isNumWord(tokens.getOrElse(i + 1) { "" }))
        else -> false
      }
    }
    return tokens to amountAt
  }

  private fun requestNearAmount(tokens: List<String>, amountAt: List<Int>): Boolean {
    if (amountAt.isNotEmpty() && tokens.any { BODY_MONEY_ANY.matches(it) }) return true
    return amountAt.any { i -> listOf(i - 2, i - 1, i + 1, i + 2).any { j -> BODY_REQUEST.matches(tokens.getOrElse(j) { "" }) } }
  }

  fun bodyIsMoney(body: String): Boolean {
    val (tokens, amountAt) = amountTokens(body)
    if (amountAt.isEmpty()) return false
    val others = tokens.indices.count { it !in amountAt && LETTER.containsMatchIn(tokens[it]) }
    if (others <= 4) return true
    return requestNearAmount(tokens, amountAt)
  }

  /** Same as UNMARKED_INTRO / unmarkedRequest in money.ts (QA4-02). */
  private val UNMARKED_INTRO = js("\\b(bolo|kaho|keh do|batao|bata do|tell|msg karo|message karo|text karo|likho)\\b")
  private fun unmarkedRequest(c: String): Boolean {
    val m = UNMARKED_INTRO.find(c) ?: return false
    val (tokens, amountAt) = amountTokens(c.substring(m.range.last + 1))
    return requestNearAmount(tokens, amountAt)
  }

  /** Balances and debts — judged outside a marked message body (same as DEBT_WORDS in money.ts). */
  private val DEBT_WORDS = js("\\b(balance|balances|owe|owes|owed|owing|udhaar|udhar)\\b")

  private fun verbAndAmount(c: String): Boolean {
    val (outside, body) = splitBody(c)
    if (body != null && bodyIsMoney(body)) return true
    if (body == null && unmarkedRequest(c)) return true
    // Fix round 5c: no stripping of years / times / ordinals / address words outside the body (exception 27 removed).
    return (SEND_VERB_ANY.containsMatchIn(outside) && AMOUNT_ANY.containsMatchIn(outside)) || SEND_NAME_AMOUNT_END.containsMatchIn(outside.trim())
  }

  /** A folded text shows money. */
  /** Same as normaliseRupees in src/agent/guards.ts (QA2-02): every rupee spelling becomes "rupees" / रुपये. */
  private val RUPEE_SPELLINGS = js("\\b(rupaiy[aeo]+|rupaye|rupay|rupye|rupya|rupiy[ae]+|rupaya|rupee|rupees|ruppees?|rupies|rupe)\\b")
  private val RUPEE_SPELLINGS_HI = Regex("रुपैया|रुपैये|रुपय्या|रूपये|रूपया|रूपए|रुपयों")
  fun normaliseRupees(folded: String): String = RUPEE_SPELLINGS_HI.replace(RUPEE_SPELLINGS.replace(folded, "rupees"), "रुपये")

  fun showsMoneyFolded(folded: String): Boolean = MONEY.containsMatchIn(normaliseRupees(folded))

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
    val c = normaliseRupees(fold(command))
    if (c.isEmpty()) return false
    return verbAndAmount(c) || DEBT_WORDS.containsMatchIn(splitBody(c).first) ||
      COMMAND_WORDS.any { it.containsMatchIn(c) } || COMMAND_WORDS_HI.any { c.contains(it) } ||
      PAYMENT_APP_NAMES.containsMatchIn(c) || PAYMENT_APP_NAMES_HI.any { c.contains(it) } ||
      OPEN_TARGET.any { (r, g) -> r.find(c)?.groupValues?.get(g)?.trim(' ')?.let { it in TapClassifier.PAYMENT_APP_ICON_LABELS } == true } ||
      showsMoneyFolded(c)
  }

  /**
   * These texts, in order, joined with a space, show money — so money split across neighbouring
   * elements ("₹" next to "1,299") counts too (review M5-round7 SHOULD-1). Same as JS textsShowMoney.
   */
  fun anyShowsMoney(texts: Iterable<String?>): Boolean {
    val joined = texts.filterNotNull().filter { it.isNotEmpty() }.joinToString(" ")
    return showsMoney(joined) || UPPER_CODES.containsMatchIn(joined.replace(FORMAT, ""))
  }

  /** Every text and description of a tree, depth first (node text, node description, then children). */
  fun <T> treeTexts(root: RawNode<T>?): List<String> {
    val out = ArrayList<String>()
    fun visit(n: RawNode<T>) {
      n.text?.let { if (it.isNotEmpty()) out += it }
      n.desc?.let { if (it.isNotEmpty()) out += it }
      n.children.forEach(::visit)
    }
    root?.let(::visit)
    return out
  }

  /**
   * The whole window tree (visible or not — fail closed) shows money somewhere: every node's text
   * and description, joined in tree order. Password text is never read (RawNode drops it).
   */
  fun <T> windowShowsMoney(root: RawNode<T>?): Boolean = root != null && anyShowsMoney(treeTexts(root))
}
