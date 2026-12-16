import type { ScreenNode } from './screen';

/**
 * What a tapped element looks like (SAFE-1, SAFE-2b/c, SAFE-3) and the feed checks (FOCUS-1).
 *
 * THE SAME RULES ARE IMPLEMENTED IN KOTLIN (modules/seedha-agent/.../guard/TapClassifier.kt),
 * which the accessibility service runs on the element it really clicks, whatever JS decided.
 * Both are tested against ONE shared table, tests/shared/tap-labels.tsv, so they cannot drift
 * apart (M4 review round 4). Change a rule here => change it there and add rows to the table.
 *
 * Rules (M4 rounds 1–4, extended in M5):
 *  - every label is folded first: Unicode NFC, Hindi nukta removed, chandrabindu → anusvara,
 *    zero-width characters removed, lower case, single spaces ("ख़रीदें" = "खरीदें").
 *  - PAYMENT (wins over everything; blocked in every mode, the task ends):
 *      strong phrases at any length ("proceed to pay", "place order", "pay ₹499", …);
 *      generic words (pay, buy, payment, UPI, purchase, खरीद, भुगतान, पेमेंट) only in labels of
 *      ≤ 4 words or as the first/last word of a label of ≤ 8 words, after app names and settings
 *      phrases ("Google Pay", "Payment methods") are stripped;
 *      M5 (review M4-round3, STATUS item 28): hand-off buttons to a payment app — a label of ≤ 4
 *      words naming one ("Paytm", "PhonePe UPI"), or "Continue/Proceed/Pay with <app>" — except on
 *      a launcher (opening a payment app is allowed; the task then stops, SAFE-3).
 *  - CONFIRM, with a category (M5): sensitive (SAFE-2b/c: forward, broadcast, block, report,
 *    leave/exit group, submit, sign out, …) > delete > call > message (send, post, share).
 *    Looked at: id words; content description of ≤ 8 words at any position; longer descriptions
 *    like text (M5, STATUS item 23 — a YouTube/Gmail row description that merely mentions "call"
 *    no longer asks) after dropping an accessibility hint "double tap to …"; text of ≤ 3 words;
 *    a guarded verb among the first two words; guarded phrases in text of ≤ 8 words; Hindi stems
 *    also in the last two words (Hindi puts the verb last). A chat row "Papa Yesterday Call me"
 *    stays normal: it does not start with a verb and has no guarded phrase.
 * False positives are on the safe side: a payment hit only ends the task, a confirm hit only asks.
 */
export type TapKind = 'payment' | 'confirm' | 'normal';
/** Which user setting governs a guarded tap. `sensitive` always asks (SAFE-2b/2c). */
export type GuardCategory = 'message' | 'call' | 'delete' | 'sensitive';
export type TapClass = { kind: 'payment' } | { kind: 'confirm'; category: GuardCategory } | { kind: 'normal' };
type Labeled = Pick<ScreenNode, 'text' | 'desc' | 'id'>;

/** Unicode-fold a label before matching (NFC, nukta, chandrabindu, zero-width, case, spaces). */
export function foldLabel(s: string): string {
  return s
    .normalize('NFD')
    .replace(/़/g, '') // nukta
    .normalize('NFC')
    .replace(/ँ/g, 'ं') // chandrabindu -> anusvara
    .replace(/[­​-‍⁠﻿]/g, '') // soft hyphen, zero-width space/joiners
    .replace(/[\u0966-\u096F]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48)) // Devanagari digits -> 0-9 (M5 round 3)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const PAYMENT_STRONG = [
  /\bproceed to (pay|buy|checkout|payment)\b/, /\bplace (your )?order\b/, /\bconfirm (your )?order\b/, /\bpay now\b/,
  /\bbuy now\b/, /\border now\b/, /\bbook now\b/, /\bmake (a )?payment\b/, /\bcontinue to (payment|pay|checkout)\b/,
  /\bcheck ?out\b/, /\bpay (₹|rs\.?|inr)\s?\d/,
  // A price after transfer / subscribe is a payment ("Transfer ₹500", "Subscribe for ₹129/month").
  /\b(transfer|subscribe)\b.*(₹\s?\d|\brs\.?\s?\d|\binr\s?\d)/,
  // M5 round 2 (review MUST-3): money sent from chat / social apps ("Send money", WhatsApp payments).
  /\b(send|transfer|request|receive|add|withdraw) (money|cash|payment)\b/, /\brecharge now\b/, /\bdonate( now)?\b/,
  /\b(send|buy|gift|redeem) (a )?gift ?cards?\b/, /\bpaise (bhej|bhejo|bhejna|transfer|do|de do)\b/,
];
const PAYMENT_STRONG_HI = ['पेमेंट करें', 'भुगतान करें', 'अभी खरीदें', 'ऑर्डर करें', 'ऑर्डर दें', 'पे करें', 'पैसे भेज', 'पैसे ट्रांसफर', 'पैसे मांग'].map(foldLabel);
/**
 * A currency amount: "₹500", "Rs 500", "INR 500", "$20", "€20", "£20", and (M5 round 3, review
 * M5-round2 MUST-1) "500 rupees / rupaye / rs / रुपये / रु / 500 /-" (Devanagari digits are folded first).
 */
const MONEY = /(₹|\brs\.?|\binr|[$€£])\s?\d|\d\s?(rupees?|rupaye|rupaiye|rupaya|rs\.?|inr|bucks|dollars?|euros?|pounds?)\b|\d\s?(रुपये|रुपए|रुपया|रुपयों|रु)|\d\s?\/-/;
/**
 * M5 round 4 (review M5-round3 MUST-1 + SHOULD-1): a money verb and an amount anywhere in a label of
 * ≤ 8 words is a money button ("Send ₹500 to Rahul Sharma", "Request ₹500 from Rahul Sharma",
 * "Transfer 2,000", "Send 5 lakh", "Send USD 20", "राहुल को ₹500 भेजें"); see moneyRule.
 */
const MONEY_VERB = /\b(send|sent|pay|request|transfer|tip|gift|collect|donate|withdraw|receive|bhejo|bhej|bhejna|bhejiye|bhejdo|de ?do|dedo)\b|भेज|पैसे|दें|दो|दीजिए/;
const AMOUNT = /\d[\d,.]*\s?(k|lakhs?|lacs?|crores?|cr|thousand|hazaa?r)\b|\b(usd|eur|gbp|aed|sgd)\s?\d|\d\s?(usd|eur|gbp|aed|sgd)\b|\d{1,3}(,\d{2,3})+\b|\d\s?(लाख|करोड|हजार)/;
/** A "<label>: " prefix ("To: ", "Note: ", "Rahul: "). Stripped, then the money rule runs on the rest (round 5). */
const PREFIX = /^[^:]{1,40}:\s/;
/** Payment words that, next to an amount, make a long label a money button (round 5). */
const MONEY_WORD = /\b(pay|payment|buy|upi|order|checkout|purchase)\b|भुगतान|खरीद|पेमेंट/;
/** The one exception (round 5): a first-person request ("send me 500 rupees", "mujhe … bhejo", "मुझे … भेजो"). */
const FIRST_PERSON = /\b(send|pay|transfer|give|return|bhejo|bhej|dedo|do)( it)? (me|mujhe|muje)\b|\b(mujhe|muje|mujhko)\b|मुझे|मुझको/;
/**
 * The money rule (M5 rounds 4–5, reviews M5-round3/4): a label with an amount (MONEY or AMOUNT) and a
 * money verb is a money button when, after stripping "<label>: " prefixes, it has ≤ 8 words, starts or
 * ends with the verb, or has the verb within 3 words of a number (any length). The ONLY exception is a
 * first-person request in a label longer than a button (> 4 words): "Rahul: send me 500 rupees please
 * yaar" is a chat message. When in doubt: payment.
 */
function moneyRule(label: string): boolean {
  if (!(MONEY.test(label) || AMOUNT.test(label))) return false;
  let rest = label;
  for (let i = 0; i < 3 && PREFIX.test(rest); i += 1) rest = rest.replace(PREFIX, '');
  // Round 6 (review M5-round5 MUST-1): the only exception is a real first-person chat row — a speaker
  // prefix AND a first-person request, in more than 4 words.
  if (PREFIX.test(label) && FIRST_PERSON.test(rest) && tokens(label).length > 4) return false;
  // The strip can remove the money part ("Send ₹500 · To: Rahul"), so the WHOLE label is judged too.
  return moneyCore(label) || moneyCore(rest);
}

function moneyCore(text: string): boolean {
  const rest = text;
  const w = tokens(rest);
  if (!MONEY_VERB.test(rest)) {
    // Round 5: a long bar with a price next to a payment word ("Complete your ₹499 order with UPI …").
    const words_ = w.flatMap((t, i) => (MONEY_WORD.test(t) ? [i] : []));
    const nums = w.flatMap((t, i) => (/[0-9]/.test(t) ? [i] : []));
    return words_.some((v) => nums.some((a) => Math.abs(v - a) <= 3));
  }
  if (w.length <= 8 || MONEY_VERB.test(w[0]!) || MONEY_VERB.test(w[w.length - 1]!)) return true;
  const verbs = w.flatMap((t, i) => (MONEY_VERB.test(t) || MONEY_WORD.test(t) ? [i] : []));
  const numbers = w.flatMap((t, i) => (/[0-9]/.test(t) ? [i] : []));
  return verbs.some((v) => numbers.some((a) => Math.abs(v - a) <= 3));
}
const PAYMENT_GENERIC = [/\bpay\b/, /\bpayments?\b/, /\bbuy\b/, /\bpurchase\b/, /\bupi\b/];
const PAYMENT_GENERIC_HI = ['खरीद', 'भुगतान', 'पेमेंट'].map(foldLabel);
/** Removed before the generic check: app names and settings entries, not pay buttons. */
const NOT_PAYMENT = [
  /\b(google|amazon|samsung|apple) pay\b/g, /\b(phonepe|paytm|bhim)\b/g,
  /\bpayments? (methods?|settings|history|options|info|details|activity)\b/g, /\bupi (id|settings|lite)\b/g,
];
/** Payment apps by the names their buttons use (hand-off buttons, M5 / SAFE-3). */
const PAYMENT_APP_NAME = /\b(google pay|gpay|g pay|phonepe|phone pe|paytm|bhim|amazon pay|mobikwik|freecharge|cred|whatsapp pay|samsung pay|paypal)\b/;
const PAYMENT_APP_NAME_HI = ['फोनपे', 'पेटीएम', 'गूगल पे'].map(foldLabel);
const HANDOFF_LEAD = /^(continue|proceed|pay|checkout|open|use|go) (with|using|via|on|in|to|through)\b/;

/** Words of a folded label, ignoring punctuation-only tokens ("|", "·", "-", "•"). */
const tokens = (s: string) => s.split(' ').filter((t) => t !== '' && !/^[\p{P}\p{S}]+$/u.test(t));
const words = (s: string) => (s ? s.split(' ') : []);
const any = (label: string | undefined, res: RegExp[], hi: string[]) =>
  !!label && (res.some((r) => r.test(label)) || hi.some((w) => label.includes(w)));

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
  if (any(label, PAYMENT_STRONG, PAYMENT_STRONG_HI)) return true;
  // A short label (≤ 4 words) holding a currency amount is a money button in every app.
  if (MONEY.test(label) && tokens(label).length <= 4) return true;
  if (moneyRule(label)) return true;
  const cleaned = NOT_PAYMENT.reduce((acc, r) => acc.replace(r, ' '), label).replace(/\s+/g, ' ').trim();
  const w = tokens(cleaned);
  if (w.length === 0) return false;
  if (w.length <= 4) return any(w.join(' '), PAYMENT_GENERIC, PAYMENT_GENERIC_HI);
  if (w.length > 8) return false;
  return [w[0]!, w[w.length - 1]!].some((t) => any(t, PAYMENT_GENERIC, PAYMENT_GENERIC_HI));
}

function handoffLabel(label: string): boolean {
  if (!any(label, [PAYMENT_APP_NAME], PAYMENT_APP_NAME_HI)) return false;
  const n = tokens(label).length;
  return n <= 4 || (n <= 8 && HANDOFF_LEAD.test(label));
}

export function isPaymentLabel(n: Labeled): boolean {
  const l = labelsOf(n);
  return [l.desc, l.id, l.text].some((label) => !!label && paymentLabel(label));
}

/** A button that hands over to a payment app ("Continue with PhonePe", a "Paytm" option tile). */
export function isPaymentHandoff(n: Labeled): boolean {
  const l = labelsOf(n);
  return [l.desc, l.id, l.text].some((label) => !!label && handoffLabel(label));
}

/** Guarded verbs per category, highest priority first. */
const CATEGORY_ORDER: GuardCategory[] = ['sensitive', 'delete', 'call', 'message'];
const VERBS: Record<GuardCategory, RegExp[]> = {
  sensitive: [
    /\bforward\b/, /\bbroadcast\b/, /\bblock\b/, /\bunblock\b/, /\breport\b/, /\bsubmit\b/,
    /\bsign ?out\b/, /\blog ?out\b/, /\bleave\b/, /\bexit group\b/, /\bunfriend\b/, /\bunfollow\b/,
    // M5 round 2 (review SHOULD-3): account deletion, wiping, uninstalling, resending always ask.
    /\buninstall\b/, /\bresend\b/, /\bwipe\b/, /\bfactory reset\b/, /\bdelete (my |your |this )?account\b/, /\berase (all|everything)\b/,
  ],
  delete: [/\bdelete\b/, /\bremove\b/, /\bunsend\b/, /\bclear\b/, /\bbin\b/, /\btrash\b/, /\berase\b/, /\bempty\b/, /\bdiscard\b/, /\barchive\b/],
  call: [/\bcall\b/, /\bdial\b/],
  message: [/\bsend\b/, /\bpost\b/, /\bshare\b/, /\bpublish\b/, /\breply all\b/, /\bbhej(o|na|iye|do)?\b/],
};
const VERBS_HI: Record<GuardCategory, string[]> = {
  sensitive: ['फॉरवर्ड', 'ब्लॉक', 'रिपोर्ट', 'ग्रुप छोड़', 'अनइंस्टॉल'].map(foldLabel),
  delete: ['हटा', 'मिटा', 'डिलीट'].map(foldLabel),
  call: ['कॉल'].map(foldLabel),
  message: ['भेज', 'पोस्ट', 'शेयर'].map(foldLabel),
};
/** Guarded phrases in a text of up to 8 words. */
const PHRASES: Record<GuardCategory, RegExp[]> = {
  sensitive: [/\b(leave|exit) (the )?group\b/, /\bsend to (all|everyone|many)\b/, /\bdelete (my |your |this )?account\b/, /\berase all( data)?\b/],
  delete: [/\bclear (chat|all|history|conversation)\b/, /\bmove to (bin|trash)\b/, /\bdelete for everyone\b/],
  call: [/\bvideo call\b/, /\bvoice call\b/],
  message: [/\bsend to\b/],
};
/** Removed before the confirm check: look-alikes that are not send/call/delete actions. */
const NOT_CONFIRM = [/\bend (video |voice )?call\b/g, /\bcall (log|history)s?\b/g, /\bclear (search|query|text|input|filters?|selection)\b(?! (history|data|cache))/g];
const HINGLISH_SEND = /\bbhej(o|na|iye|do)?\b/;
/** Accessibility hints in front of a description ("Double tap to send …"). */
const HINT_PREFIX = /^(double[- ]tap|tap|click|press|hold|swipe|slide)( and hold)?( here)? to /;
/** A dialog answer that agrees ("Yes, I want to delete this chat"): any guarded verb in ≤ 8 words counts (round 5). */
const YES_PREFIX = /^(yes|ok|okay|sure|confirm|haan|han|हां|जी हां)\b/;

function categoryOfLabel(raw: string | undefined, kind: 'id' | 'desc' | 'text'): GuardCategory | null {
  if (!raw) return null;
  const label = NOT_CONFIRM.reduce((acc, r) => acc.replace(r, ' '), raw).replace(/\s+/g, ' ').trim();
  if (!label) return null;
  const hit = (pick: (c: GuardCategory) => boolean) => CATEGORY_ORDER.find(pick) ?? null;
  if (kind === 'id') return hit((c) => any(label, VERBS[c], VERBS_HI[c]));
  let s = label;
  if (kind === 'desc') {
    if (words(s).length <= 8) return hit((c) => any(s, VERBS[c], VERBS_HI[c]) || PHRASES[c].some((r) => r.test(s)));
  }
  // Round 5: accessibility / instruction hints in front of text too ("Click here to delete chat").
  s = s.replace(HINT_PREFIX, '');
  const w = words(s);
  const firstTwo = w.slice(0, 2).join(' ').replace(/[,.:;!?]/g, '');
  const lastTwo = w.slice(-2).join(' ');
  return hit(
    (c) =>
      (w.length <= 3 && any(s, VERBS[c], VERBS_HI[c])) ||
      any(firstTwo, VERBS[c], VERBS_HI[c]) ||
      VERBS_HI[c].some((h) => lastTwo.includes(h)) ||
      // Hinglish puts the verb last too: "Mummy ko 500 bhej do" (round 5).
      (c === 'message' && HINGLISH_SEND.test(lastTwo)) ||
      (YES_PREFIX.test(s) && w.length <= 8 && any(s, VERBS[c], VERBS_HI[c])) ||
      (w.length <= 8 && PHRASES[c].some((r) => r.test(s))),
  );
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

/**
 * Full classification. `pkg` is the app on screen: on a launcher a payment app's icon is not a
 * hand-off (opening the app is allowed; the loop stops once it is open).
 */
export function classifyTapDetail(n: Labeled, pkg = ''): TapClass {
  if (isPaymentLabel(n) || (!isLauncher(pkg) && isPaymentHandoff(n))) return { kind: 'payment' };
  const category = confirmCategory(n);
  return category ? { kind: 'confirm', category } : { kind: 'normal' };
}

export function classifyTap(n: Labeled, pkg = ''): TapKind {
  return classifyTapDetail(n, pkg).kind;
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
