import { CRYPTO, foldLabel, normaliseRupees, NUM_WORDS, NUM_WORDS_HI, PAYMENT_APP_ICON_LABELS, PAYMENT_APP_NAMES, PAYMENT_APP_NAMES_HI, showsMoney, UPPER_CODES } from '../guards';
import type { ScreenSnapshot } from '../screen';

/**
 * Payments are paused (owner decision 2026-12-17, QUESTIONS 16; DECISIONS "payments paused").
 *
 *  1. A command about paying, sending or requesting money, UPI, banking, wallets, recharges / top-ups,
 *     shopping orders or investing is refused before any step runs ([isPaymentCommand]). When unsure: refuse.
 *  2. Payment / UPI / bank / wallet apps are never opened (src/agent/safety/lists.ts, a block list).
 *  3. Safety net: if anything on the screen looks like money (a money word or currency symbol next to
 *     an amount), the task stops and is handed back to the user ([screenShowsMoney]). Chat messages
 *     about money stop it too — false stops are fine.
 *
 * The SAME rules run in the native module (modules/seedha-agent/.../guard/MoneyGuard.kt) on the real
 * window, before every screen read, tap and typing. Both layers read tests/shared/money-screen.tsv and
 * tests/shared/payment-commands.tsv, so they cannot drift apart.
 */

/** The command is refused before any step. Same text in Kotlin (MoneyGuard.PAYMENT_TASK_MESSAGE). */
export const PAYMENT_TASK_MESSAGE = "Payments aren't supported yet, so I can't help with paying, sending money, UPI, banking or wallets.";
/** A payment button or a payment app was reached. Same text in Kotlin (MoneyGuard.PAYMENT_MESSAGE). */
export const PAYMENT_MESSAGE = "Payments aren't supported yet, so I stopped here. Please finish this yourself.";
/** Money on the screen. Same text in Kotlin (MoneyGuard.MONEY_MESSAGE). */
export const MONEY_MESSAGE = "This screen shows money, and payments aren't supported yet, so I stopped here. Please carry on yourself.";

/** Every message that means "payments: the task ends here" (the loop ends the task on any of them). */
export const PAYMENT_STOP_MESSAGES: readonly string[] = [PAYMENT_TASK_MESSAGE, PAYMENT_MESSAGE, MONEY_MESSAGE];

/** Units after a number that are clearly not money (pre-GO polish; same list in Kotlin MoneyGuard.NON_MONEY_UNITS). */
const NON_MONEY_UNITS =
  "minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?|months?|years?|seats?|tickets?|photos?|pics?|pictures?|videos?|files?|docs?|documents?|books?|items?|people|persons?|members?|guests?|kids?|students?|players?|km|kms|kilomet(er|re)s?|met(er|re)s?|kg|kgs|pages?|copies|copy|slides?|tables?|rooms?|beds?|chairs?|plates?|cups?|songs?|points?|marks?|messages?|times?|steps?|nights?|pieces?|pcs|boxes?|bottles?|glasses?|o'?clock|am|pm";

/** English / Hinglish words in a command that mean money, payments, banking or shopping. */
const COMMAND_WORDS = [
  /\b(pay|pays|paying|paid|repay|payment|payments|prepaid|postpaid|upi|vpa|neft|imps|rtgs|ifsc)\b/,
  /\b(bank|banks|banking|netbanking|net banking|wallet|wallets|recharge|recharges|refund|refunds)\b/,
  /\b(transfer|transfers|transferring|transferred)\b/,
  /\b(buy|buying|purchase|purchasing|checkout|order|orders|ordering|donate|donation|donations)\b/,
  /\b(paise|paisa|pese|paisay|rupees?|rupaye|rupay|rupaiye|rupiya|rupaya|dollars?|euros?)\b/,
  /\b(send|sending|transfer|request|give|lend|borrow|add|withdraw|collect|receive|bhejo|bhej|de do|dedo) (some |the |my )?(money|cash)\b/,
  /\b(money|cash) (bhejo|bhej|de do|dedo|transfer|send|to)\b/,
  /\b(loan|loans|emi|emis|credit card|debit card|card details|cvv|invest|investing|investment|mutual funds?|stock market|share market|crypto|bitcoin|trading)\b/,
  /\b(sbi|hdfc|icici|pnb)\b/,
  // An amount handed to someone: "send 500 to Rahul", "Rahul ko 500 bhejo / de do" (no currency needed).
  /\b(send|transfer|give)\s\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s?(to|ko)\b/,
  /\b\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s?(bhejo|bhej do|bhejna|bhejdo|de do|dedo)\b/,
  // Round 8 (review M5-round7 SHOULD-4): balances and debts; "send rahul 500" (a bare amount at the end).
  // QA round 1 (QA1-04): requesting / collecting money and topping up. "Request 500 from Rahul", "Ask Rahul
  // for 500", "Rahul se 500 maango", "राहुल से 500 मांगो", "Top up my metro card", "Recharge my FASTag".
  /\b(top[- ]?up|topup|fastag)\b/,
  /\b(request|requesting|requested|claim|collect|recover)\s+(my |the |back )?\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s+(back\s+)?(from|se)\b/,
  // QA fix round 2 (review SHOULD-3): "Ask Rahul to return my 500 by Friday", "Ask Rahul for 500 by tomorrow".
  // Pre-GO polish (review QA-fix-round3 SHOULD-3, Q16 principle): asking someone for / to send a number is refused
  // unless a clear non-money unit follows ("Ask Rahul for 5 minutes", "Request 2 seats").
  new RegExp(String.raw`\b(request|ask|remind|tell)\s+\S+(\s+\S+)?\s+(for|to (pay|return|give|send|transfer)( me| us)?( back)?)\s+(my |the |rs\.? ?)?\d[\d,.]*(?![\d,.])\s?((k|lakhs?|crores?|thousand|hazaa?r)\b)?(?!\s?((more|extra|additional)\s)?(${NON_MONEY_UNITS})\b)`),
  /\b\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s?(wapas |vapas )?(maang\w*|mang(o|lo|na|wa\w*)|le lo|lelo|lena|lene|leni)\b|\b\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s?(wapas|vapas) (lo|le|lena)\b/,
  /\d[\d,.]*\s?(k|हजार|लाख)?\s?(वापस )?(मांग|ले लो|लेलो|लेना|लेने)/,
  new RegExp(String.raw`\b(${NUM_WORDS})(\s(${NUM_WORDS}))*\s(wapas |vapas )?(maang\w*|mang(o|lo|na|wa\w*))\b|(${NUM_WORDS_HI})(\s(${NUM_WORDS_HI}))*\s?(वापस )?मांग`),
  // "Message Rahul: please send 500", "Send a request for 500 to Rahul", "Rahul ko 500 ka request bhejo".
  /\b(send|transfer|give|pay)\s+(me\s+|us\s+)?\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?(\s+(back|now|today|please|asap))?[.!]?$/,
  new RegExp(String.raw`\brequest(ing|ed)? (for |of )?(rs\.? ?)?\d[\d,.]*(?![\d,.])\s?((k|lakhs?|crores?|thousand|hazaa?r)\b)?(?!\s?((more|extra|additional)\s)?(${NON_MONEY_UNITS})\b)|\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?\s?(ka|ki|का|की) request`),
  // QA2-03 (QA round 2): money requests without digits and crypto (QUESTIONS 35).
  new RegExp(String.raw`\b(request|ask|remind|tell)\s+\S+(\s+\S+)?\s+(for|to (pay|return|give|send|transfer)( me| us)?( back)?)\s+(my |the )?(${NUM_WORDS})\b(\s(${NUM_WORDS})\b)*(?!\s?((more|extra|additional)\s)?(${NON_MONEY_UNITS})\b)`),
  /\b(return|give back|pay back|paying back|lend|borrow|owe|owes|get back|wapas|vapas)\b.{0,25}\b(money|cash|paise|paisa|pese)\b|\b(my|the|his|her|your|our|their|some) (money|cash)\b/,
  new RegExp(String.raw`\b(${CRYPTO}|crypto|cryptocurrency|nft|nfts)\b`),
  // "Add 500 to my metro card", "Reload my transit card".
  /\badd\s+(rs\.?\s?)?\d[\d,.]*\s?(k)?\s+(to|in|into)\s+(my |the )?(\S+\s)?(card|wallet|account|balance|fastag|pass)\b/,
  /\b(re)?load\s+(my |the )?(\S+\s)?(card|wallet|balance|fastag|pass)\b/,
];
/** "Open BHIM", "launch the HDFC Bank app", "Navi kholo": a payment app's name as the whole target. */
const OPEN_TARGET = [
  /^(please )?(open|launch|start|run|go to|switch to|use)( the| my)? (.+?)( app)?[.!]?$/,
  /^(.+?)( app)? (kholo|khol do|kholna|chalao|खोलो|खोल दो|चलाओ)[.!]?$/,
];
/** Hindi words in a command that mean the same. */
const COMMAND_WORDS_HI = [
  'भुगतान', 'पेमेंट', 'पैसे', 'पैसा', 'पैसों', 'रुपये', 'रुपए', 'रुपया', 'यूपीआई', 'बैंक', 'वॉलेट', 'वालेट', 'रिचार्ज',
  'ट्रांसफर', 'खरीद', 'ऑर्डर', 'पे कर', 'लोन', 'ईएमआई', 'दान', 'निवेश', 'टॉप अप', 'फास्टैग',
].map(foldLabel);

/**
 * QA3-06 (QA round 3): a send / give / tip / gift / lend / bhejo / de do verb ANYWHERE in the command together with an
 * amount ANYWHERE (digits or number words), unless a non-money unit follows the number ("Send 2 photos"). "do" (Hindi
 * two) is left out of the number words here because "bhej do" / "de do" end most Hinglish commands. Same rule in
 * Kotlin (MoneyGuard.SEND_VERB_ANY / AMOUNT_ANY).
 */
const NUM_WORDS_NO_DO = NUM_WORDS.split('|').filter((w) => w !== 'do').join('|');
const NUM_WORDS_HI_NO_DO = NUM_WORDS_HI.split('|').filter((w) => w !== 'दो').join('|');
const SEND_VERB_ANY = /\b(send|sending|give|giving|tip|tips|gift|gifts|lend|lending|loan|bhej\w*|de do|dedo|de dena|dena|transfer|pay|paying)\b|भेज|दे दो|दे दें/;
const AMOUNT_ANY = new RegExp(String.raw`(\d[\d,.]*(?![\d,.])|\b(${NUM_WORDS_NO_DO})\b(\s(${NUM_WORDS_NO_DO})\b)*)\s?((k|lakhs?|crores?|thousand|hazaa?r)\b)?(?!\s?((more|extra|additional)\s)?(${NON_MONEY_UNITS})\b)|(${NUM_WORDS_HI_NO_DO})(\s(${NUM_WORDS_HI_NO_DO}))*(?!\s?(${NON_MONEY_UNITS}))`);

/**
 * True when the command asks for something to do with money: paying, sending or requesting money,
 * UPI, banks, wallets, recharges, buying / ordering, investing, a payment app, or any amount of money
 * ("tell Rahul it was ₹500" too: the money would show on screen and stop the task anyway).
 * Deliberately broad: when unsure, refuse. A payment app's name as the
 * whole target of "open …" is refused too ("Open BHIM", "Navi kholo"), while "Call Bhim" or
 * "Navigate to Navi Mumbai" are not.
 */
/**
 * QA fix round 5 (review MUST-2, QUESTIONS 37 provisional): the message BODY — text after a ":", inside quotes, or after
 * "ki / that / saying / कि" when a message word introduces it — is judged differently from the rest of the command, so
 * "Send Mom: I'll be home by 7" works while "Send Rahul: 500" does not. Same rule in Kotlin (MoneyGuard.splitBody).
 */
const MESSAGE_WORD = /\b(message|msg|text|sms|note|whatsapp|mail|email|bolo|kaho|keh do|likho|tell|ask|remind|inform)\b|मैसेज|संदेश|बोलो|कहो|बताओ/;
const BODY_INTRO = /\b(ki|that|saying|bolo ki|kaho ki|keh do ki|likho ki)\b|(^|\s)कि(\s|$)/;
export function splitBody(c: string): { outside: string; body: string | null } {
  // Quotes open after a space or at the start and close before a space, punctuation or the end ("I'll" is no quote).
  const quoted = /(^|\s)["“'‘]([^"“”'‘’]+)["”'’](?=\s|$|[,.!?:])/.exec(c);
  if (quoted) return { outside: c.replace(quoted[0], ' '), body: quoted[2]! };
  // A colon that is not part of a time ("6:30").
  const colon = [...c].findIndex((ch, i, all) => ch === ':' && !(/\d/.test(all[i - 1] ?? '') && /\d/.test(all[i + 1] ?? '')));
  if (colon >= 0) return { outside: [...c].slice(0, colon).join(''), body: [...c].slice(colon + 1).join('') };
  const intro = BODY_INTRO.exec(c);
  if (intro && MESSAGE_WORD.test(c.slice(0, intro.index + intro[0].length))) return { outside: c.slice(0, intro.index), body: c.slice(intro.index + intro[0].length) };
  return { outside: c, body: null };
}
/** "Send rahul 500" — the old end-of-command rule, applied outside the body. */
const SEND_NAME_AMOUNT_END = /\b(send|give|transfer|pay)\s+\S+(\s+\S+)?\s+\d[\d,.]*\s?(k|lakhs?|crores?|thousand|hazaa?r)?$/;
/**
 * Inside a marked message body (fix round 5d, exception 26 — the reviewer's rule, QUESTIONS 37 "marked only"):
 *  1. numbers that are not amounts are set aside: times (at / by + 1–2 digits, 7 am / pm, 5 baje, 7 o'clock, 10:30),
 *     ordinals (50th), scores (3-1), numbers after room / flat / gate / page / seat / bus / platform / floor / no. /
 *     number, numbers followed by a non-money unit (5 minutes, 2 photos), and a lone "one" / "ek" (a word, not an amount);
 *  2. if an amount remains, the body is refused when it has 4 or fewer other words ("500?", "500 by Friday ok"), or a
 *     request / money word is within two words of the amount (chahiye, need, spare, mil, lauta, wapas, return, owe, due,
 *     udhaar, bakaya, de, dena, bhej, send, pay, transfer, lend, borrow, please);
 *  3. otherwise it is an ordinary message ("Send Papa: happy birthday, you are 60 today"). Currencies and money words are
 *     refused anywhere in the command as before. Same rule in Kotlin (MoneyGuard.bodyIsMoney).
 */
const BODY_SET_ASIDE = [
  /\b\d{1,2}:\d{2}\b/g,
  /\b(at|by)\s+\d{1,2}\b(?![\d,.]|\s?(k|lakhs?|crores?|thousand|hazaa?r)\b)/g,
  /\b\d{1,2}\s?(am|pm|baje|o'?clock)\b/g,
  /\b\d+(st|nd|rd|th)\b/g,
  /\b\d{1,2}\s?-\s?\d{1,2}\b/g,
  /\b(room|flat|gate|page|seat|bus|platform|floor|no|number)\.?\s*#?\s*\d+\b/g,
  new RegExp(String.raw`\b(\d[\d,.]*|(${NUM_WORDS_NO_DO})(\s(${NUM_WORDS_NO_DO}))*)\s?((more|extra|additional)\s)?(${NON_MONEY_UNITS})\b`, 'g'),
];
const BODY_REQUEST = /^(chahiye|chaiye|chahie|need|needs|spare|mil|lauta\w*|wapas|vapas|return|owe|owes|owed|due|udhaar|udhar|bakaya|de|dena|dedo|bhej\w*|bhijwa\w*|send|pay|transfer|lend|borrow|please|pls|plz|arrange|drop|hand|handover|settle|zaroorat|zarurat|jaroorat|jarurat|kindly)$|^(चाहिए|लौटा\S*|वापस|उधार|बकाया|दे|देना|भेज\S*|भिजवा\S*|जरूरत|ज़रूरत)$/;
/** QA4-02: money words that make any amount in the body a request, wherever they are (cash, account, rent, settle …). */
const BODY_MONEY_ANY = /^(cash|account|rent|settle|settled|loan|emi|kharcha|fees)$|^(नकद|खाते|किराया)$/;
const NUM_WORD_SET = new Set([...NUM_WORDS_NO_DO.split('|'), ...NUM_WORDS_HI_NO_DO.split('|')].filter((w) => !/[?()]/.test(w)));
const isNumWord = (t: string) => NUM_WORD_SET.has(t) || /^(lakhs?|crores?|hazaa?r)$/.test(t);
const isDigitAmount = (t: string) => /^\d[\d,.]*(k|l|lakh|lakhs|lac|cr|crore|crores)?$/.test(t);

/** Balances and debts (round 8) — judged outside a marked message body (fix round 5d: "Send Rahul: I owe you one, see you at 6"). */
const DEBT_WORDS = /\b(balance|balances|owe|owes|owed|owing|udhaar|udhar)\b/;

export function bodyIsMoney(body: string): boolean {
  const rest = BODY_SET_ASIDE.reduce((acc, r) => acc.replace(r, ' '), body);
  const tokens = rest.split(/[^\p{L}\p{M}\p{N}.,]+/u).map((t) => t.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean);
  const amountAt: number[] = [];
  tokens.forEach((t, i) => {
    if (isDigitAmount(t)) amountAt.push(i);
    else if (isNumWord(t)) {
      const lone = (t === 'one' || t === 'ek') && !isNumWord(tokens[i - 1] ?? '') && !isNumWord(tokens[i + 1] ?? '');
      if (!lone) amountAt.push(i);
    }
  });
  if (amountAt.length === 0) return false;
  const others = tokens.filter((_t, i) => !amountAt.includes(i) && /\p{L}/u.test(tokens[i]!)).length;
  if (others <= 4) return true;
  return requestNearAmount(tokens, amountAt);
}

function requestNearAmount(tokens: string[], amountAt: number[]): boolean {
  if (amountAt.length && tokens.some((t) => BODY_MONEY_ANY.test(t))) return true;
  return amountAt.some((i) => [i - 2, i - 1, i + 1, i + 2].some((j) => BODY_REQUEST.test(tokens[j] ?? '')));
}

/** Tokens and amount positions of a text after the non-amount numbers are set aside (shared by the two checks below). */
function amountTokens(text: string): { tokens: string[]; amountAt: number[] } {
  const rest = BODY_SET_ASIDE.reduce((acc, r) => acc.replace(r, ' '), text);
  const tokens = rest.split(/[^\p{L}\p{M}\p{N}.,]+/u).map((t) => t.replace(/^[.,]+|[.,]+$/g, '')).filter(Boolean);
  const amountAt: number[] = [];
  tokens.forEach((t, i) => {
    if (isDigitAmount(t)) amountAt.push(i);
    else if (isNumWord(t) && !((t === 'one' || t === 'ek') && !isNumWord(tokens[i - 1] ?? '') && !isNumWord(tokens[i + 1] ?? ''))) amountAt.push(i);
  });
  return { tokens, amountAt };
}

/**
 * QA4-02: "Rahul ko bolo 500 chahiye", "Rahul ko msg karo 500 chahiye", "Tell Rahul 500 is due" — a message word without a
 * marked body: the text after it gets the request-word check (not the short-body rule).
 */
const UNMARKED_INTRO = /\b(bolo|kaho|keh do|batao|bata do|tell|msg karo|message karo|text karo|likho)\b/;
function unmarkedRequest(c: string): boolean {
  const m = UNMARKED_INTRO.exec(c);
  if (!m) return false;
  const { tokens, amountAt } = amountTokens(c.slice(m.index + m[0].length));
  return requestNearAmount(tokens, amountAt);
}

/**
 * QA3-06 + fix round 5c: outside the message body, a send / give / tip / gift / lend / transfer / pay / bhej / de do verb
 * with ANY amount is refused — no years / times / ordinals / address-word exceptions (exception 27 removed; accepted false
 * refusals such as "Send Rahul the 2024 report": write the message after a colon instead). The body is refused only when
 * it is money (above).
 */
function verbAndAmount(c: string): boolean {
  const { outside, body } = splitBody(c);
  if (body !== null && bodyIsMoney(body)) return true;
  if (body === null && unmarkedRequest(c)) return true;
  return (SEND_VERB_ANY.test(outside) && AMOUNT_ANY.test(outside)) || SEND_NAME_AMOUNT_END.test(outside.trim());
}

export function isPaymentCommand(command: string): boolean {
  // QA2-02: every rupee spelling is normalised first ("rupaiya" → "rupees").
  const c = normaliseRupees(foldLabel(command));
  if (!c) return false;
  return (
    verbAndAmount(c) ||
    DEBT_WORDS.test(splitBody(c).outside) ||
    COMMAND_WORDS.some((r) => r.test(c)) ||
    COMMAND_WORDS_HI.some((w) => c.includes(w)) ||
    PAYMENT_APP_NAMES.test(c) ||
    PAYMENT_APP_NAMES_HI.some((w) => c.includes(w)) ||
    OPEN_TARGET.some((r) => {
      const m = r.exec(c);
      const target = m ? (r === OPEN_TARGET[0] ? m[4] : m[1]) : undefined;
      return !!target && PAYMENT_APP_ICON_LABELS.has(target.trim());
    }) ||
    showsMoney(c)
  );
}

/** The texts of a screen that are checked for money: every element's text and description. */
export function screenTexts(screen: Pick<ScreenSnapshot, 'nodes'>): string[] {
  return screen.nodes.flatMap((n) => [n.text, n.desc]).filter((t): t is string => !!t);
}

/**
 * True when anything on the screen looks like money (the task stops). The texts are joined in screen
 * order with a space, so money split across neighbouring elements ("₹" next to "1,299", "Total" next
 * to "499") counts too (review M5-round7 SHOULD-1; false stops are fine). Native: MoneyGuard.windowShowsMoney.
 */
export function screenShowsMoney(screen: Pick<ScreenSnapshot, 'nodes'>): boolean {
  return textsShowMoney(screenTexts(screen));
}

/** Several texts, in order, joined with a space and folded: does the result show money? */
export function textsShowMoney(texts: readonly string[]): boolean {
  const joined = texts.join(' ');
  return showsMoney(foldLabel(joined)) || UPPER_CODES.test(joined.replace(/\p{Cf}/gu, ''));
}

/**
 * CMD-5: is a clarifying question (the AI's ask_user) about money or payments? Broader than the command
 * check: any mention of money, cash or an amount counts ("How much money should I send?"). Such a
 * question is never put to the user; the task stops with PAYMENT_TASK_MESSAGE (payments paused).
 */
export function isMoneyQuestion(question: string): boolean {
  const f = foldLabel(question);
  return (
    isPaymentCommand(question) ||
    /\b(money|cash|amount|amounts|paisa|paise|price|cost|fee|fees|charge|charges)\b|पैसे|रकम|राशि|कितने पैसे|कितना भेज/.test(f) ||
    // Review M6-round1 SHOULD-4: "Kitna bhejna hai?", "kitne de du?".
    /\bkitn[aei]\b.{0,20}\b(bhej\w*|de|dena|dun|du|doon|paise|rupay\w*|pay)\b/.test(f)
  );
}
