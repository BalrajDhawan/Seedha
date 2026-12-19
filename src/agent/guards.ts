import { PAYMENT_APP_LABELS } from './safety/lists';
import type { ScreenNode } from './screen';

/**
 * What a tapped element looks like (SAFE-1, SAFE-2b/c, SAFE-3) and the feed checks (FOCUS-1).
 *
 * THE SAME RULES ARE IMPLEMENTED IN KOTLIN (modules/seedha-agent/.../guard/TapClassifier.kt),
 * which the accessibility service runs on the element it really clicks, whatever JS decided.
 * Both are tested against ONE shared table, tests/shared/tap-labels.tsv, so they cannot drift
 * apart (M4 review round 4). Change a rule here => change it there and add rows to the table.
 *
 * Rules (M4 rounds 1–4, M5; payments part replaced by the owner decision of 2026-12-17, QUESTIONS 16):
 *  - every label is folded first: Unicode NFC, Hindi nukta removed, chandrabindu → anusvara,
 *    zero-width characters removed, Devanagari digits → 0-9, lower case, single spaces.
 *  - PAYMENT (wins over everything; refused in every mode, the task ends): a payment word or phrase,
 *    a payment app's name, or money (a currency / money word next to an amount) — anywhere in the
 *    label, at any length. No exceptions (no speaker prefixes, first-person or word-count rules).
 *  - CONFIRM, with a category (M5): sensitive (SAFE-2b/c: forward, broadcast, block, report,
 *    leave/exit group, submit, sign out, …; QA round 1: public posts — post, comment, tweet, repost,
 *    quote, publish — and invite / add people) > delete > call > message (send, share, reply).
 *    Looked at: text, content description and id words, at any length and position (QA round 2, QA2-05:
 *    the old word-count rules were removed under the QUESTIONS 16 principle; a chat row "Papa Yesterday Call me"
 *    now asks — an accepted false ask). Publishing, stories, adding people and account / security prompts
 *    always ask (ALWAYS_ASK).
 * False positives are on the safe side: a payment hit only ends the task, a confirm hit only asks.
 */
export type TapKind = 'payment' | 'confirm' | 'normal';
/** Which user setting governs a guarded tap. `sensitive` always asks (SAFE-2b/2c). */
export type GuardCategory = 'message' | 'call' | 'delete' | 'sensitive';
export type TapClass = { kind: 'payment' } | { kind: 'confirm'; category: GuardCategory } | { kind: 'normal' };
type Labeled = Pick<ScreenNode, 'text' | 'desc' | 'id'>;

/**
 * Zeros of the decimal digit sets folded to 0-9 (M5 round 3: Devanagari; round 8: Arabic-Indic, Bengali,
 * Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam, Sinhala, Thai, Lao, full-width).
 * Same list in Kotlin (TapClassifier.DIGIT_ZEROS).
 */
export const DIGIT_ZEROS: readonly number[] = [
  0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66, 0x0de6, 0x0e50, 0x0ed0, 0xff10,
];
const DIGITS = new RegExp(`[${DIGIT_ZEROS.map((z) => `\\u${z.toString(16).padStart(4, '0')}-\\u${(z + 9).toString(16).padStart(4, '0')}`).join('')}]`, 'g');

/** Unicode-fold a label before matching (NFC, nukta, chandrabindu, invisible format characters, digits, case, spaces). */
export function foldLabel(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\u093C/g, '') // nukta
    .normalize('NFC')
    .replace(/\u0901/g, '\u0902') // chandrabindu -> anusvara
    // Every invisible format character (Unicode category Cf): soft hyphen, zero-width space / joiners,
    // word joiner, BOM, and the text-direction controls LRM / RLM / ALM (U+200E, U+200F, U+061C),
    // embeddings and overrides (U+202A–U+202E) and isolates (U+2066–U+2069) that apps put around
    // amounts and names (review M5-round7 MUST-1).
    .replace(/\p{Cf}/gu, '')
    .replace(DIGITS, (d) => String.fromCharCode(48 + ((d.codePointAt(0)! - DIGIT_ZEROS.find((z) => d.codePointAt(0)! >= z && d.codePointAt(0)! <= z + 9)!) % 10)))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * MONEY (owner decision 2026-12-17, QUESTIONS 16 — payments paused): a money word or currency symbol
 * next to an amount. Used on WHOLE SCREENS (src/agent/safety/money.ts: any match stops the task) and on
 * tapped labels. There are no exceptions on purpose: a chat message "Rahul: send me ₹500" stops the
 * task too. False stops are fine; telling payment buttons apart from chat messages is not attempted.
 * Same pattern in Kotlin (guard/MoneyGuard.kt); both are tested against tests/shared/money-screen.tsv.
 * Input must be folded (foldLabel: lower case, Devanagari digits -> 0-9).
 *  - currency before the amount: any currency symbol (Unicode Sc: ₹ ₨ $ € £ ¥ …), Rs.500, INR 500, USD 20,
 *    rupees 500, रुपये 500, रु 500
 *  - currency after the amount: 500 rupees / rupaye / rs / inr / usd / dollars / euros / pounds / bucks / paise,
 *    500₹, 500$, 500 रुपये / रुपए / रु / पैसे, 500/-
 *  - lakh / crore / thousand / k WITH a currency word: "5 lakh rupees", "2k rs" (₹5 lakh is covered above).
 *    A bare "10K views" or "10 lakh views" is not money (otherwise every YouTube task would stop; QUESTIONS 17).
 *  - a money word and a number: "Amount: 500", "Price 499", "Balance 1,200", "Total: 500", "MRP 499",
 *    "Fare 230", "Pay 500", "Bill 450", "राशि 500", "कुल 500", "किराया 230" (round 8).
 *  - a money verb within 40 characters of a big amount (k / lakh / crore / thousand, or "2,000"):
 *    "Send 2k", "Transfer 2,000", "Rahul ko 5 lakh bhejo", "राहुल को 2k दें".
 *  - M6: a number word next to a currency word, either order: "five hundred rupees", "paanch sau rupaye",
 *    "पांच सौ रुपये", "Rupees five hundred", "₹ five hundred", "USD fifty", "रुपये पांच सौ".
 *  - QA round 1 (QA1-03): other currencies — ISO-4217 codes next to an amount (SAR 100, JPY 500, 20 SGD …;
 *    codes that are also English words or abbreviations — ALL, TOP, TRY, CUP, PHP, AMD, BTN … — are left
 *    out), "Rp 5000", "Dh 50", and currency names after an amount (100 riyal, 50 dirhams, 500 yen …).
 */
/**
 * ISO-4217 codes counted as money on either side of an amount (QA1-03). Same list in Kotlin (MoneyGuard.ISO_CODES).
 * Left out on purpose (common words / abbreviations): all, top, try, cup, mop, mad, gel, pen, cop, bob, sos,
 * amd, awg, ron, rub (before), php, btn.
 */
export const ISO_CODES =
  'inr|usd|eur|gbp|aed|sar|qar|kwd|bhd|omr|jod|egp|jpy|cny|rmb|hkd|sgd|myr|idr|thb|vnd|krw|twd|aud|nzd|cad|chf|sek|nok|dkk|pln|czk|huf|npr|pkr|lkr|bdt|mvr|afn|irr|iqd|ils|zar|ngn|kes|ghs|mxn|brl|ars|clp|uah|kzt';
/**
 * Currency names counted as money after an amount ("100 riyal", "50 dirhams"). Same list in Kotlin (MoneyGuard.CURRENCY_NAMES).
 * QA fix round 2 (review SHOULD-2): "won" and "dong" were removed — "Matches 14 Won 9" on cricket tables; ₩ / ₫ / KRW / VND
 * still count.
 */
export const CURRENCY_NAMES =
  'riyals?|rials?|dirhams?|dinars?|dhs?|yen|yuan|renminbi|francs?|ringgits?|baht|pesos?|rand|taka|liras?|shekels?|zloty|zlotys|rubles?|roubles?|kronor|krona|krone|kroner|rupiah|rp|afghanis?|reais|lei|soles';
/** Money words that make the number after them money (round 8: also pay, paid, total, MRP, fare, fee, bill, … — not "due", which is mostly followed by a date). */
const MONEY_WORDS = 'amount|amt|price|balance|payable|pay|paid|total|subtotal|grand total|mrp|fare|fee|fees|bill|cashback|charges?|cost';
/** QA2-03: crypto amounts count as money (QUESTIONS 35). Same list in Kotlin (MoneyGuard.CRYPTO). */
export const CRYPTO = 'btc|eth|usdt|usdc|bnb|doge|dogecoin|xrp|ltc|shib|bitcoins?|ethereum|ether|solana|tether';
const MONEY_WORDS_HI = 'राशि|कीमत|मूल्य|कुल|किराया|बिल|शुल्क|बकाया';
const MONEY_VERB = String.raw`(\b(send|sent|pay|paid|give|lend|request|requested|transfer|tip|gift|collect|donate|withdraw|receive|bhejo|bhej|bhejna|bhejdo|de do|dedo)\b|भेज|दें|दो|दीजिए)`;
/** M6 (review M6-round1 SHOULD-6): amounts written as words next to a currency word ("five hundred rupees", "पांच सौ रुपये"). */
export const NUM_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakhs?|crores?|ek|do|teen|char|paanch|panch|chhe|saat|aath|nau|das|bees|pachas|sau|hazaa?r';
export const NUM_WORDS_HI = 'एक|दो|तीन|चार|पांच|छह|छः|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|साठ|सत्तर|अस्सी|नब्बे|सौ|हजार|लाख|करोड';
const BIG_AMOUNT = String.raw`\d[\d,.]*\s?((k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r)\b|लाख|करोड|हजार)|\d{1,3}(,\d{2,3})+\b`;
export const MONEY_PATTERN = new RegExp(
  [
    String.raw`(\p{Sc}|\brs\.?|\b(${ISO_CODES})|\brp\.?|\bdhs?\.?|\b(rm|tk|ksh|kr)\.?|\bzł|\bfr\.|\bs\/|\bre\.?|\b(${CRYPTO})|\brupees?\b|\brupaye\b|रुपये|रुपए|रुपया|रु\.?)\s?\d`,
    String.raw`\d\s?(rupees?|rupaye|rupaiye|rupaya|rupiya|rs\.?|${ISO_CODES}|dollars?|euros?|pounds?|bucks|paise|paisa|${CURRENCY_NAMES}|${CRYPTO})\b|\d\s?zł`,
    String.raw`\d\s?(\p{Sc}|रुपये|रुपए|रुपया|रुपयों|रु|पैसे)`,
    String.raw`\d\s?/-`,
    String.raw`\d[\d,.]*\s?(k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r|लाख|करोड|हजार)\s?(rupees?|rupaye|rs\b|inr|रुपये|रुपए|रु)`,
    String.raw`\b(${MONEY_WORDS})\b\s?[:·-]?\s?\d|(${MONEY_WORDS_HI})\s?[:·-]?\s?\d`,
    // A money verb next to a big amount without a currency: "Send 2k", "Transfer 2,000", "Rahul ko 5 lakh bhejo".
    String.raw`${MONEY_VERB}.{0,40}?(${BIG_AMOUNT})|(${BIG_AMOUNT}).{0,40}?${MONEY_VERB}`,
    String.raw`\b(${NUM_WORDS})\s(rupees?|rupay|rupaye|rupaiye|rupaya|rupiya|rs\b|inr|usd|dollars?|euros?|pounds?|bucks|paise|paisa|riyals?|dirhams?|dinars?|yen|francs?)\b|(${NUM_WORDS_HI})\s?(रुपये|रुपए|रुपया|रुपयों|रु|पैसे)`,
    // Review M6-round2 SHOULD-1: the currency first — "Rupees five hundred", "₹ five hundred", "USD fifty", "रुपये पांच सौ".
    String.raw`(\p{Sc}|\brs\.?|\binr|\busd|\beur|\bgbp|\baed|\brupees?|\brupay|\brupaye)\s?(${NUM_WORDS})\b|(रुपये|रुपए|रुपया|रु\.?)\s?(${NUM_WORDS_HI})`,
  ].join('|'),
  'u',
);

/**
 * QA fix round 2 (review SHOULD-2): real currency codes that are also everyday words (PHP, TRY, RON, MAD, RUB) count only in
 * UPPER CASE on the unfolded text, next to an amount of 3 or more digits ("PHP 2,500", "TRY 1500"). Used by
 * src/agent/safety/money.ts textsShowMoney; same rule in Kotlin (MoneyGuard.UPPER_CODES).
 */
export const UPPER_CODES = /(^|[^A-Za-z])(PHP|TRY|RON|MAD|RUB)\s?\d[\d,.]{2,}|\d[\d,.]{2,}\s?(PHP|TRY|RON|MAD|RUB)(?![A-Za-z])/;

/** True when a (folded) text shows money: a money word or currency symbol next to an amount. */
/**
 * QA2-02 (QA round 2): every spelling of rupee becomes "rupees" (and रुपैया / रूपये … become रुपये) before any money or
 * payment-command check, so "500 rupaiya", "Rupaiya 500" and "Rahul ko 500 rupaiya bhejo" are money. Same in Kotlin
 * (MoneyGuard.normaliseRupees).
 */
const RUPEE_SPELLINGS = /\b(rupaiy[aeo]+|rupaye|rupay|rupye|rupya|rupiy[ae]+|rupaya|rupee|rupees|ruppees?|rupies|rupe)\b/g;
const RUPEE_SPELLINGS_HI = /रुपैया|रुपैये|रुपय्या|रूपये|रूपया|रूपए|रुपयों/g;
export function normaliseRupees(folded: string): string {
  return folded.replace(RUPEE_SPELLINGS, 'rupees').replace(RUPEE_SPELLINGS_HI, 'रुपये');
}

export function showsMoney(folded: string): boolean {
  return MONEY_PATTERN.test(normaliseRupees(folded));
}

/**
 * Payment buttons (SAFE-3 + owner decision 2026-12-17): refused in every mode, the task ends. One
 * simple rule, any length, any position, no exceptions — a payment word or phrase, a payment app's
 * name, or money (above). False stops are fine ("Payment methods" in Settings stops the task too).
 */
const PAYMENT_WORDS =
  /\b(pay|payment|payments|upi|buy|purchase|checkout|check out|recharge|donate|top[- ]?up|topup|fastag)\b|\bplace (your )?order\b|\bconfirm (your )?order\b|\b(order|book) now\b|\b(send|add|transfer|request|withdraw|receive) (money|cash)\b|\bgift ?cards?\b|\bpaise (bhej|transfer|do)/;
const PAYMENT_WORDS_HI = ['भुगतान', 'खरीद', 'पेमेंट', 'पे करें', 'पैसे', 'ऑर्डर करें', 'ऑर्डर दें', 'रिचार्ज', 'यूपीआई', 'टॉप अप'].map(foldLabel);
/**
 * Payment, UPI, bank and wallet apps by the names their icons and buttons use. Tapping one (a launcher
 * icon, "Continue with PhonePe") is refused: these apps are never opened (owner decision, QUESTIONS 16).
 * Also used for commands (src/agent/safety/money.ts). Ambiguous words (Navi, Kite, Axis alone) are left
 * out here; their packages are blocked anyway (src/agent/safety/lists.ts).
 */
export const PAYMENT_APP_NAMES =
  /\b(google pay|gpay|g pay|phonepe|phone pe|paytm|amazon pay|mobikwik|freecharge|cred|whatsapp pay|samsung pay|samsung wallet|google wallet|paypal|payzapp|yono|imobile|bob world|super\.money|supermoney|axis bank|kotak|zerodha|groww|venmo|zelle|cash ?app|apple pay|apple cash|revolut|alipay|wechat pay|skrill|payoneer|western union|remitly|m-?pesa|gcash|paymaya|lazypay|airtel money|jio ?money|ola money|transferwise|binance|wazirx|coinbase|coindcx|coinswitch|zebpay|mudrex|bitbns|kucoin|bybit|okx|metamask|trust wallet|exodus wallet|crypto\.com|delta exchange|kraken|pi network|wazirx p2p|bitget|exodus)\b/;
export const PAYMENT_APP_NAMES_HI = ['फोनपे', 'पेटीएम', 'गूगल पे'].map(foldLabel);

const any = (label: string | undefined, res: RegExp[], hi: string[]) =>
  !!label && (res.some((r) => r.test(label)) || hi.some((w) => label.includes(w)));
const words = (s: string) => (s ? s.split(' ') : []);

type Labels = { desc?: string; id?: string; text?: string };

/** "send_button", "btnPayNow" -> "send button", "btn pay now". */
export function idWords(id: string): string {
  return foldLabel(id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.:/-]+/g, ' '));
}

function labelsOf(n: Labeled): Labels {
  return {
    desc: n.desc ? foldLabel(n.desc) || undefined : undefined,
    id: n.id ? idWords(n.id) || undefined : undefined,
    text: n.text ? foldLabel(n.text) || undefined : undefined,
  };
}

/** Kept for callers/tests: the labels looked at in full (desc, id words, short text). */
export function buttonLabels(n: Labeled): string[] {
  const l = labelsOf(n);
  return [l.text && words(l.text).length <= 3 ? l.text : undefined, l.desc, l.id].filter((x): x is string => !!x);
}

function paymentLabel(label: string): boolean {
  return any(label, [PAYMENT_WORDS, PAYMENT_APP_NAMES], [...PAYMENT_WORDS_HI, ...PAYMENT_APP_NAMES_HI]) || showsMoney(label);
}

export function isPaymentLabel(n: Labeled): boolean {
  const l = labelsOf(n);
  return [l.desc, l.id, l.text].some((label) => !!label && paymentLabel(label));
}

/**
 * ALWAYS ASK, at any length and in any field (QA fix round 3, owner principle of QUESTIONS 16: "don't try to tell
 * things apart; false asks are fine"). A label that merely CONTAINS one of these always asks, in every mode:
 *  - publishing: post, publish, comment, tweet, retweet, repost, quote, invite, upload, go live — as whole words
 *    ("Posts" / "Comments" tabs are other words and stay ordinary); "Post office near me", "Post Malone" and
 *    "Quote of the day" ask too (accepted false asks);
 *  - stories and status: "your / my story|status", "add / share / post / send / upload … to / as / on … story|status",
 *    "close friends";
 *  - adding people: "add" within a few words of group(s) / community / channel / call / chat / conversation / member /
 *    participant, either order ("Add to existing group", "Group mein add karo"), "add people / person / friend",
 *    a dialog "Add Rahul to Family?"; Hindi ऐड / जोड़ next to ग्रुप / समूह / कम्युनिटी / चैनल / कॉल / चैट / सदस्य /
 *    मेंबर / प्रतिभागी ("ग्रुप में ऐड करें", "कॉल में जोड़ें");
 *  - Hindi publishing words anywhere: पोस्ट, कमेंट, कॉमेंट, टिप्पणी कर, ट्वीट, रीपोस्ट, प्रकाशित, आमंत्रित, आमंत्रण,
 *    इनवाइट, स्टोरी, स्टेटस, अपलोड.
 * Same patterns in Kotlin (TapClassifier.ALWAYS_ASK / ALWAYS_ASK_HI).
 */
const PEOPLE_TARGETS = 'groups?|community|communities|channels?|calls?|chats?|conversations?|members?|participants?';
const PEOPLE_TARGETS_HI = 'ग्रुप|समूह|कम्युनिटी|चैनल|कॉल|चैट|सदस्य|मेंबर|प्रतिभागी';
const ALWAYS_ASK: RegExp[] = [
  /\b(post|publish|comment|tweet|retweet|repost|quote|invite|upload|go live)\b/,
  /\b(your|my) (story|status)\b/,
  /\b(add|share|post|send|upload|put)\b(\s\S+){0,3}\s(to|as|on|in|into)\s(\S+\s){0,2}(story|stories|status|highlights?)\b/,
  // Pre-GO polish: Hinglish "Story daalo", "Status lagao".
  /\b(story|status)\s(pe |par |mein |me |par bhi )?(daal\w*|dal(o|do|na)\b|laga\w*|post kar\w*|upload kar\w*)/,
  /\bclose friends\b/,
  // QA2-06 (SAFE-2c): approving a sign-in, linking a device, changing the number, moving chats always ask.
  /\b(yes,? )?(it was|that was|this was) me\b|\byes,? sign ?-?in\b|\bapprove\b/,
  /\b(yes,? (it'?s|its|it’s|this is|that'?s|that’s) me|it'?s me|it’s me|trying to sign ?in|approve (the |this |new )?(sign ?-?in|log ?-?in|login|device|request)|link (a |this |new |another )?(device|phone|computer)s?|linked devices?|change (phone |mobile )?number|transfer (chats?|account|whatsapp|data)|verify (it'?s you|it’s you|this device|your identity)|allow (sign ?-?in|log ?-?in|login|access)|use this (device|phone) (to sign ?in|for)|trust this (device|computer|browser)|(two|2)-? ?step verification|turn off (two|2)-? ?step|recovery (email|phone|number)|security key|passkeys?|sign ?in on (another|other|new) device|log ?in on (another|other|new) device|scan qr code)\b/,
  new RegExp(String.raw`\badd\b(\s\S+){0,6}\s(${PEOPLE_TARGETS})\b|\b(${PEOPLE_TARGETS})\b(\s\S+){0,6}\s(add)\b`),
  /\badd (\S+ ){0,2}(people|person|persons|friends?|others)\b/,
  /^add [^?]{1,40} to [^?]{1,40}\?$/,
  new RegExp(String.raw`(^|\s)(${PEOPLE_TARGETS_HI})\S*(\s\S+){0,4}\s(ऐड|जोड|शामिल|डाल)|(^|\s)(ऐड|जोड|शामिल|डाल)\S*(\s\S+){0,4}\s(${PEOPLE_TARGETS_HI})`),
];
const ALWAYS_ASK_HI = ['पोस्ट', 'कमेंट', 'कॉमेंट', 'टिप्पणी कर', 'ट्वीट', 'रीपोस्ट', 'प्रकाशित', 'आमंत्रित', 'आमंत्रण', 'इनवाइट', 'स्टोरी', 'स्टेटस', 'अपलोड'].map(foldLabel);

/** Guarded verbs per category, highest priority first. */
const CATEGORY_ORDER: GuardCategory[] = ['sensitive', 'delete', 'call', 'message'];
const VERBS: Record<GuardCategory, RegExp[]> = {
  sensitive: [
    /\bforward\b/, /\bbroadcast\b/, /\bblock\b/, /\bunblock\b/, /\breport\b/, /\bsubmit\b/,
    /\bsign ?out\b/, /\blog ?out\b/, /\bleave\b/, /\bexit group\b/, /\bunfriend\b/, /\bunfollow\b/,
    // M5 round 2 (review SHOULD-3): account deletion, wiping, uninstalling, resending always ask.
    /\buninstall\b/, /\bresend\b/, /\bwipe\b/, /\bfactory reset\b/, /\bdelete (my |your |this )?account\b/, /\berase (all|everything)\b/,
    // Publishing, stories and adding people: ALWAYS_ASK above (any length). QA fix round 2 / 3 (QUESTIONS 32):
    // Reply all (several people), Follow / Connect / Subscribe / Join (group, channel …) always ask.
    /\breply (to )?all\b/, /\bfollow\b/, /\bconnect\b/, /\bsubscribe\b/, /\bjoin\b/,
  ],
  delete: [/\bdelete\b/, /\bremove\b/, /\bunsend\b/, /\bclear\b/, /\bbin\b/, /\btrash\b/, /\berase\b/, /\bempty\b/, /\bdiscard\b/, /\barchive\b/],
  call: [/\bcall\b/, /\bdial\b/],
  message: [/\bsend\b/, /\bshare\b/, /\breply\b/, /\bbhej(o|na|iye|do)?\b/, /(^|\s)रिप्लाई($|\s)/, /(^|\s)उत्तर दे/],
};
const VERBS_HI: Record<GuardCategory, string[]> = {
  sensitive: ['फॉरवर्ड', 'ब्लॉक', 'रिपोर्ट', 'ग्रुप छोड़', 'अनइंस्टॉल', 'फॉलो कर', 'सब्सक्राइब', 'जॉइन कर', 'ज्वाइन कर'].map(foldLabel),
  delete: ['हटा', 'मिटा', 'डिलीट'].map(foldLabel),
  call: ['कॉल'].map(foldLabel),
  message: ['भेज', 'शेयर', 'जवाब दे', 'रिप्लाई कर', 'उत्तर दे'].map(foldLabel),
};
/** Guarded phrases in a text of up to 8 words. */
const PHRASES: Record<GuardCategory, RegExp[]> = {
  sensitive: [
    /\b(leave|exit) (\S+ ){0,3}group\b/, /\bsend to (all|everyone|many)\b/, /\bdelete (my |your |this )?account\b/, /\berase all( data)?\b/,
  ],
  delete: [/\bclear (chat|all|history|conversation)\b/, /\bmove to (bin|trash)\b/, /\bdelete for everyone\b/],
  call: [/\bvideo call\b/, /\bvoice call\b/],
  message: [/\bsend to\b/],
};
/**
 * Removed before the confirm check: look-alikes that are not send/call/delete/post actions. Each removes only the
 * matched words; anything else in the label is still checked (every remaining exception is listed in DECISIONS,
 * "QA fix round 3").
 */
const NOT_CONFIRM = [
  /\bend (video |voice )?call\b/g, /\bcall (log|history)s?\b/g, /\bclear (search|query|text|input|filters?|selection)\b(?! (history|data|cache))/g,
  // QA round 1 (QA1-01): reacting to (liking) a comment or post, opening replies / comments, and the empty comment
  // box (its placeholder ends with "…") are not posting.
  /\b(dis)?like this (comment|reply|post|tweet|video|reel)\b/g,
  /\b(view|show|hide|see|load|read|open) (\d+ |all |more |the )?(repl(y|ies)|comments?|posts?)\b/g,
  /\b(add|write) a (public )?(comment|reply)(…|\.\.\.)/g,
];
/** Ids only (QA fix round 3): a publishing word followed by a noun names a content element, e.g. `comment_text`, `tweet_count`. */
const NOT_CONFIRM_ID = [
  /\b(comments?|repl(y|ies)|posts?|tweets?|quotes?) (text|body|composer|input|field|box|edit ?text|edit|count|author|list|header|thread|container|section|content|title|caption|time|date|avatar|image|media|view|row|item|cell)\b/g,
];
function categoryOfLabel(raw: string | undefined, kind: 'id' | 'desc' | 'text'): GuardCategory | null {
  if (!raw) return null;
  const label = [...NOT_CONFIRM, ...(kind === 'id' ? NOT_CONFIRM_ID : [])].reduce((acc, r) => acc.replace(r, ' '), raw).replace(/\s+/g, ' ').trim();
  if (!label) return null;
  // QA fix round 3: publishing, stories and adding people always ask, whatever the length or position.
  if (ALWAYS_ASK.some((r) => r.test(label)) || ALWAYS_ASK_HI.some((w) => label.includes(w))) return 'sensitive';
  // QA2-05 (QA round 2, Q16 principle): exception 7 removed — a guarded verb or phrase ANYWHERE in a text or
  // description of any length counts, like in an id. "I understand, delete it" and a chat row "Papa · Call me" ask.
  return CATEGORY_ORDER.find((c) => any(label, VERBS[c], VERBS_HI[c]) || PHRASES[c].some((r) => r.test(label))) ?? null;
}

/**
 * Fix round 4b: the word or phrase that made an element guarded, as written in its (folded) label — shown in the
 * confirmation question ("it mentions “call”"). Wording only; the decision is made by [confirmCategory].
 */
export function guardedWord(n: Labeled): string | null {
  const l = labelsOf(n);
  for (const [raw, kind] of [[l.text, 'text'], [l.desc, 'desc'], [l.id, 'id']] as const) {
    if (!raw) continue;
    const label = [...NOT_CONFIRM, ...(kind === 'id' ? NOT_CONFIRM_ID : [])].reduce((acc, r) => acc.replace(r, ' '), raw).replace(/\s+/g, ' ').trim();
    const res = [...ALWAYS_ASK, ...CATEGORY_ORDER.flatMap((c) => [...VERBS[c], ...PHRASES[c]])];
    for (const r of res) {
      const m = r.exec(label);
      if (m) return m[0].trim();
    }
    const hi = [...ALWAYS_ASK_HI, ...CATEGORY_ORDER.flatMap((c) => VERBS_HI[c])].find((w) => label.includes(w));
    if (hi) return hi;
  }
  return null;
}

/** Category of a send/call/delete/… element, or null if it is not guarded. */
export function confirmCategory(n: Labeled): GuardCategory | null {
  const l = labelsOf(n);
  const found = [categoryOfLabel(l.desc, 'desc'), categoryOfLabel(l.id, 'id'), categoryOfLabel(l.text, 'text')].filter(
    (c): c is GuardCategory => c !== null,
  );
  return CATEGORY_ORDER.find((c) => found.includes(c)) ?? null;
}

export function isConfirmLabel(n: Labeled): boolean {
  return confirmCategory(n) !== null;
}

/** Folded home-screen labels of the built-in payment apps (PAYMENT_APP_LABELS in safety/lists.ts). */
export const PAYMENT_APP_ICON_LABELS: ReadonlySet<string> = new Set(Object.values(PAYMENT_APP_LABELS).flat().map(foldLabel));

/**
 * On a launcher (home screen / app drawer): the icon of a built-in payment app — the whole label before
 * any ", 3 notifications" badge equals one of its names (review M5-round7 MUST-2). These apps are never opened.
 */
export function isPaymentAppIcon(pkg: string, n: Pick<ScreenNode, 'text' | 'desc'>): boolean {
  if (!isLauncher(pkg)) return false;
  return [n.text, n.desc].some((l) => !!l && PAYMENT_APP_ICON_LABELS.has(foldLabel(l.split(',')[0] ?? '')));
}

/**
 * Full classification. `pkg` is the app on screen: on a launcher, a payment app's icon is a payment tap
 * too (payments paused: these apps are never opened).
 */
export function classifyTapDetail(n: Labeled, pkg = ''): TapClass {
  if (isPaymentLabel(n) || isPaymentAppIcon(pkg, n)) return { kind: 'payment' };
  const category = confirmCategory(n);
  // QA fix round 2 (QUESTIONS 31, provisional): a reply in a public app (X, YouTube, Instagram comments …) is a public
  // post — it always asks, even in Fully automatic.
  if (category === 'message' && PUBLIC_POST_APPS.has(pkg) && isReplyLabel(n)) return { kind: 'confirm', category: 'sensitive' };
  return category ? { kind: 'confirm', category } : { kind: 'normal' };
}

export function classifyTap(n: Labeled, pkg = ''): TapKind {
  return classifyTapDetail(n, pkg).kind;
}

/** Apps where a reply is public (QUESTIONS 31). Same set in Kotlin (TapClassifier.PUBLIC_POST_APPS). */
export const PUBLIC_POST_APPS: ReadonlySet<string> = new Set([
  'com.google.android.youtube', 'com.twitter.android', 'com.instagram.android', 'com.instagram.barcelona', 'com.facebook.katana',
  'com.facebook.lite', 'com.reddit.frontpage', 'com.linkedin.android', 'com.zhiliaoapp.musically', 'in.mohalla.video', 'in.mohalla.sharechat',
  // QA fix round 3 (review SHOULD-2)
  'com.instagram.lite', 'com.ss.android.ugc.trill', 'com.eterno.shortvideos', 'com.pinterest', 'com.quora.android', 'xyz.blueskyweb.app',
  'com.tumblr', 'org.joinmastodon.android',
]);
/** Pre-GO polish (review SHOULD-4): "Share" is the final publish button in these apps, so it always asks too. */
const REPLY = /\breply\b|\bshare\b|रिप्लाई|जवाब दे|शेयर/;
function isReplyLabel(n: Labeled): boolean {
  const l = labelsOf(n);
  return [l.desc, l.id, l.text].some((x) => !!x && REPLY.test(x));
}

/** Severity order for combining several classifications (the worst wins). */
const RANK = (c: TapClass): number => (c.kind === 'payment' ? 10 : c.kind === 'confirm' ? 5 - CATEGORY_ORDER.indexOf(c.category) : 0);
export function worstOf(list: TapClass[]): TapClass {
  return list.reduce<TapClass>((a, b) => (RANK(b) > RANK(a) ? b : a), { kind: 'normal' });
}

/** FOCUS-1: apps that open on an endless feed, with the tool to use instead. */
export const FEED_APPS: Record<string, string> = {
  'com.google.android.youtube': 'youtube_search',
  'com.instagram.android': 'instagram_profile',
  'com.facebook.katana': '',
  'com.zhiliaoapp.musically': '',
  'com.snapchat.android': '',
  'com.twitter.android': '',
  'in.mohalla.video': '',
};

/** Names of feed apps as their launcher icons are labelled (folded). */
const FEED_APP_NAMES = ['youtube', 'instagram', 'facebook', 'tiktok', 'snapchat', 'x', 'twitter', 'moj', 'यूट्यूब', 'इंस्टाग्राम'].map(foldLabel);

export function feedAppRefusal(pkg: string): string | null {
  if (!(pkg in FEED_APPS)) return null;
  const tool = FEED_APPS[pkg];
  return tool
    ? `Opening ${pkg} directly lands on its feed. Use ${tool} to go straight to what the user asked for.`
    : `Opening ${pkg} directly lands on its feed, which this assistant avoids. Tell the user with fail.`;
}

/** FOCUS-1: in a feed app, these tabs lead to an endless feed (exact short labels, English + Hindi). */
const FEED_TABS = new Set(
  ['home', 'shorts', 'reels', 'explore', 'for you', 'following', 'subscriptions', 'watch', 'trending',
    'होम', 'शॉर्ट्स', 'सदस्यताएं', 'सदस्यता', 'रील्स', 'एक्सप्लोर', 'ट्रेंडिंग'].map(foldLabel),
);

export function isFeedTap(pkg: string, n: Pick<ScreenNode, 'text' | 'desc'>): boolean {
  if (!(pkg in FEED_APPS)) return false;
  return [n.text, n.desc].some((l) => !!l && FEED_TABS.has(foldLabel(l)));
}

/** Home screens / app drawers (launchers). Phone makers name them differently. */
export function isLauncher(pkg: string): boolean {
  return /launcher|\.home$|^com\.miui\.home$|trebuchet|lawnchair/i.test(pkg);
}

/**
 * FOCUS-1: on a launcher, the icon of a feed app (it would open the feed). Launchers often add
 * a badge after a comma ("YouTube, 3 notifications"), so only the first part is compared
 * (M5, review M4-round2 SHOULD-4).
 */
export function isFeedAppIcon(pkg: string, n: Pick<ScreenNode, 'text' | 'desc'>): boolean {
  if (!isLauncher(pkg)) return false;
  return [n.text, n.desc].some((l) => !!l && FEED_APP_NAMES.includes(foldLabel(l.split(',')[0] ?? '')));
}

/**
 * FOCUS-1 (M5, review M4-round2 SHOULD-4): a feed app's own feed screen — it shows feed tabs and
 * no search query or profile. Used after `back`, which can leave YouTube's results for its Home
 * feed: on such a screen only search may be tapped.
 */
export function isFeedScreen(pkg: string, nodes: Pick<ScreenNode, 'text' | 'desc' | 'id' | 'f'>[]): boolean {
  if (!(pkg in FEED_APPS)) return false;
  const hasTabs = nodes.some((n) => isFeedTap(pkg, n));
  const hasQuery = nodes.some((n) => !!n.text && ((n.id ?? '').toLowerCase().includes('search') || (n.f ?? '').includes('e')));
  const hasProfile = nodes.some((n) => /\b(followers|following|posts)\b/.test(foldLabel(`${n.text ?? ''} ${n.desc ?? ''}`)) && !isFeedTap(pkg, n));
  return hasTabs && !hasQuery && !hasProfile;
}

/** On a feed screen, the only thing the agent may tap is search. */
export function isSearchControl(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): boolean {
  return /\bsearch\b|खोज/.test(foldLabel(`${n.desc ?? ''} ${n.id ? idWords(n.id) : ''} ${n.text ?? ''}`));
}
