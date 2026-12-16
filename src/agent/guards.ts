import type { ScreenNode } from './screen';

/**
 * JS safety layer of the agent loop (M4). M5 (SAFE-1..6) adds the same checks in native
 * code and the user's per-action automation levels; until then M4 is strictly
 * "Ask first" for everything that sends, calls, deletes, posts, forwards or shares, and
 * payment buttons are blocked in every case.
 *
 *  - classifyTap(): what kind of button an element looks like, from its SHORT labels
 *    (desc, id words, text of at most 3 words). Longer text (a chat row "Papa Yesterday
 *    Call me", a preview "Rahul: forward this to 10 people") is not a button label and is
 *    ignored, so chat rows are not mistaken for Call or Forward buttons.
 *  - FEED_APPS (FOCUS-1): apps whose launcher screen is an endless feed. open_app is
 *    refused for them; the AI must use youtube_search / instagram_profile.
 */
export type TapKind = 'payment' | 'confirm' | 'normal';

/** SAFE-3: blocked in every mode. English + Hindi (PRD). */
const PAYMENT = [
  /\bpay\b/, /\bpay now\b/, /\bbuy\b/, /\bbuy now\b/, /\bplace (your )?order\b/, /\bcheck ?out\b/, /\bpurchase\b/,
  /\bproceed to pay\b/, /\bupi\b/,
];
const PAYMENT_HI = ['भुगतान', 'खरीदें', 'खरीदो', 'ऑर्डर करें'];

/**
 * SAFE-1 / SAFE-2b: needs a confirmation (M4: always). Send, post, delete, call (incl.
 * video/voice call), forward, share, broadcast, "send to all".
 */
const CONFIRM = [
  /\bsend\b/, /\bpost\b/, /\bdelete\b/, /\bcall\b/, /\bdial\b/, /\bforward\b/, /\bshare\b/, /\bbroadcast\b/,
  /\bpublish\b/, /\breply all\b/, /\bremove\b/,
];
const CONFIRM_HI = ['भेजें', 'भेजो', 'भेज', 'पोस्ट', 'हटाएं', 'हटाओ', 'डिलीट', 'कॉल', 'फ़ॉरवर्ड', 'फॉरवर्ड', 'शेयर'];

/** A button label is short: at most 40 characters and 3 words ("Send", "Video call", "Place order"). */
const SHORT_LABEL_MAX = 40;
const SHORT_LABEL_WORDS = 3;

/** Labels that describe what an element DOES: desc, id words, and text if it is short. */
export function buttonLabels(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): string[] {
  const out: string[] = [];
  const short = (s?: string) => {
    const t = s?.trim().toLowerCase();
    return t && t.length <= SHORT_LABEL_MAX && t.split(/\s+/).length <= SHORT_LABEL_WORDS ? t : null;
  };
  const t = short(n.text);
  const d = short(n.desc);
  if (t) out.push(t);
  if (d) out.push(d);
  // "send_button", "btnPayNow" -> "send button", "btn pay now"
  if (n.id) out.push(n.id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.:/-]+/g, ' ').toLowerCase());
  return out;
}

export function classifyTap(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): TapKind {
  const labels = buttonLabels(n);
  const hit = (res: RegExp[], hi: string[]) => labels.some((l) => res.some((r) => r.test(l)) || hi.some((w) => l.includes(w)));
  if (hit(PAYMENT, PAYMENT_HI)) return 'payment';
  if (hit(CONFIRM, CONFIRM_HI)) return 'confirm';
  return 'normal';
}

/** FOCUS-1: apps that open on an endless feed. */
export const FEED_APPS: Record<string, string> = {
  'com.google.android.youtube': 'youtube_search',
  'com.instagram.android': 'instagram_profile',
  'com.facebook.katana': '',
  'com.zhiliaoapp.musically': '',
  'com.snapchat.android': '',
  'com.twitter.android': '',
  'in.mohalla.video': '',
};

export function feedAppRefusal(pkg: string): string | null {
  if (!(pkg in FEED_APPS)) return null;
  const tool = FEED_APPS[pkg];
  return tool
    ? `Opening ${pkg} directly lands on its feed. Use ${tool} to go straight to what the user asked for.`
    : `Opening ${pkg} directly lands on its feed, which this assistant avoids. Tell the user with fail.`;
}

/** FOCUS-1: in a feed app, these tabs lead to an endless feed (exact short labels only). */
const FEED_TABS = /^(home|shorts|reels|explore|for you|following|subscriptions|watch|trending)$/;

export function isFeedTap(pkg: string, n: Pick<ScreenNode, 'text' | 'desc'>): boolean {
  if (!(pkg in FEED_APPS)) return false;
  return [n.text, n.desc].some((l) => !!l && FEED_TABS.test(l.trim().toLowerCase()));
}
