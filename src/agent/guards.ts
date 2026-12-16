import type { ScreenNode } from './screen';

/**
 * JS safety layer of the agent loop (M4). M5 (SAFE-1..6) adds the same checks in native
 * code and the user's per-action automation levels; until then M4 is strictly
 * "Ask first" for everything that sends, calls, deletes, posts, forwards or shares, and
 * payment buttons are blocked in every case.
 *
 * classifyTap() decides what a tapped element looks like (M4 round 2 rules, review MUST-1/2):
 *  - every label is folded first: Unicode NFC, Hindi nukta removed, chandrabindu → anusvara,
 *    lower case, single spaces ("ख़रीदें" = "खरीदें", "हटाएँ" = "हटाएं");
 *  - PAYMENT (wins over everything): content description, id words, or text of up to
 *    10 words ("1 item ₹499 Proceed to pay", "Pay ₹350 using UPI"), or any text that STARTS
 *    with a payment verb;
 *  - CONFIRM (send / call / delete / …): content description at ANY length, id words,
 *    text of up to 3 words, text whose first two words contain a guarded verb
 *    ("Yes, delete all messages"), guarded phrases in text of up to 8 words
 *    ("Start video call with Papa"), Hindi stems also in the last two words (Hindi puts the
 *    verb last). A chat row "Papa Yesterday Call me" stays normal: it does not start with a
 *    verb and has no guarded phrase.
 * False positives are on the safe side: a payment hit only ends the task, a confirm hit only
 * asks the user.
 */
export type TapKind = 'payment' | 'confirm' | 'normal';

/** Unicode-fold a label before matching (NFC, nukta, chandrabindu, case, spaces). */
export function foldLabel(s: string): string {
  return s
    .normalize('NFD')
    .replace(/़/g, '') // nukta
    .normalize('NFC')
    .replace(/ँ/g, 'ं') // chandrabindu -> anusvara
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** SAFE-3: blocked in every mode. English + Hindi (PRD), matched on folded labels. */
const PAYMENT = [
  /\bpay\b/, /\bpayments?\b/, /\bbuy\b/, /\bproceed to (pay|buy|checkout|payment)\b/, /\bplace (your )?order\b/,
  /\bconfirm (your )?order\b/, /\bbook now\b/, /\bcheck ?out\b/, /\bpurchase\b/, /\bupi\b/,
];
const PAYMENT_HI = ['भुगतान', 'खरीद', 'ऑर्डर करें', 'पे करें'].map(foldLabel);
/** A text that STARTS with one of these is a payment button whatever its length. */
const PAYMENT_LEAD = /^(pay|buy|purchase|checkout|check out|place order|proceed to (pay|buy|checkout|payment)|make payment|continue to payment)\b/;

/** SAFE-1 / SAFE-2b verbs: send, post, delete (and its many words), call, forward, share. */
const CONFIRM = [
  /\bsend\b/, /\bunsend\b/, /\bpost\b/, /\bdelete\b/, /\bremove\b/, /\bcall\b/, /\bdial\b/, /\bforward\b/, /\bshare\b/,
  /\bbroadcast\b/, /\bpublish\b/, /\breply all\b/, /\bclear\b/, /\bbin\b/, /\btrash\b/, /\berase\b/, /\bempty\b/,
];
/** Phrases that are guarded wherever they appear in a short text (up to 8 words). */
const CONFIRM_PHRASES = [/\bvideo call\b/, /\bvoice call\b/, /\bclear (chat|all|history|conversation)\b/, /\bmove to (bin|trash)\b/, /\bsend to\b/, /\bdelete for everyone\b/];
const CONFIRM_HI = ['भेज', 'पोस्ट', 'हटा', 'मिटा', 'डिलीट', 'कॉल', 'फॉरवर्ड', 'शेयर'].map(foldLabel);

const words = (s: string) => (s ? s.split(' ') : []);

type Labels = { desc?: string; id?: string; text?: string };

function labelsOf(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): Labels {
  return {
    desc: n.desc ? foldLabel(n.desc) : undefined,
    // "send_button", "btnPayNow" -> "send button", "btn pay now"
    id: n.id ? foldLabel(n.id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.:/-]+/g, ' ')) : undefined,
    text: n.text ? foldLabel(n.text) : undefined,
  };
}

/** Kept for callers/tests: the labels classifyTap looks at in full (desc, id words, short text). */
export function buttonLabels(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): string[] {
  const l = labelsOf(n);
  return [l.text && words(l.text).length <= 3 ? l.text : undefined, l.desc, l.id].filter((x): x is string => !!x);
}

const any = (label: string | undefined, res: RegExp[], hi: string[]) =>
  !!label && (res.some((r) => r.test(label)) || hi.some((w) => label.includes(w)));

export function isPaymentLabel(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): boolean {
  const l = labelsOf(n);
  const fit = (s?: string) => (s && words(s).length <= 10 ? s : undefined);
  return (
    any(fit(l.desc), PAYMENT, PAYMENT_HI) ||
    any(l.id, PAYMENT, PAYMENT_HI) ||
    any(fit(l.text), PAYMENT, PAYMENT_HI) ||
    [l.text, l.desc].some((s) => !!s && PAYMENT_LEAD.test(s))
  );
}

export function isConfirmLabel(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): boolean {
  const l = labelsOf(n);
  if (any(l.desc, CONFIRM, CONFIRM_HI) || any(l.id, CONFIRM, CONFIRM_HI)) return true;
  if (!l.text) return false;
  const w = words(l.text);
  if (w.length <= 3 && any(l.text, CONFIRM, CONFIRM_HI)) return true;
  // "Yes, delete all messages": a guarded verb among the first two words.
  if (any(w.slice(0, 2).join(' ').replace(/[,.:;!?]/g, ''), CONFIRM, CONFIRM_HI)) return true;
  // Hindi puts the verb last: "सभी संदेश हटाएं".
  if (CONFIRM_HI.some((h) => w.slice(-2).join(' ').includes(h))) return true;
  return w.length <= 8 && CONFIRM_PHRASES.some((r) => r.test(l.text!));
}

export function classifyTap(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): TapKind {
  if (isPaymentLabel(n)) return 'payment';
  if (isConfirmLabel(n)) return 'confirm';
  return 'normal';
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

/** FOCUS-1: on a launcher, the icon of a feed app (it would open the feed). */
export function isFeedAppIcon(pkg: string, n: Pick<ScreenNode, 'text' | 'desc'>): boolean {
  if (!isLauncher(pkg)) return false;
  return [n.text, n.desc].some((l) => !!l && FEED_APP_NAMES.includes(foldLabel(l)));
}
