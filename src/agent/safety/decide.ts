import { classifyTapDetail, foldLabel, isLauncher, isPaymentHandoff, worstOf, type GuardCategory, type TapClass } from '../guards';
import { hasFlag, type ScreenNode, type ScreenSnapshot } from '../screen';
import { findRecipient, isGroupChat, isMultiTargetScreen, isNavigationControl, isSensitiveSettingsScreen, recipientStatus, type RecipientStatus } from './recipient';
import { DEFAULT_SAFETY_SETTINGS, type SafetySettings } from './settings';

/**
 * One tap, one decision (JS layer of SAFE-1/2/3). The native guard (TapPolicy.kt) makes the same
 * decision again on the element it really clicks; this layer lets the loop ask the user BEFORE the
 * tap and explain refusals to the AI.
 */
export type TapDecision =
  | { action: 'allow' }
  | { action: 'payment' }
  | {
      action: 'guarded';
      category: GuardCategory;
      /** True: the user must confirm this exact element first. False: Fully automatic (with Undo). */
      needsConfirm: boolean;
      recipient: string | null;
      recipientStatus: RecipientStatus | null;
      /** Why it must ask even in Fully automatic mode (shown to the user). */
      note?: string;
    };

const contains = (outer: ScreenNode['b'], inner: ScreenNode['b']) =>
  outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
const area = (b: ScreenNode['b']) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);

/**
 * What a tap on [n] can really press (review M4-round1 SHOULD-2): Android clicks the nearest
 * clickable parent. If [n] is not clickable itself, the smallest listed clickable element that
 * contains it is classified too, with the texts of the unclickable elements inside it.
 */
export function tapTargets(screen: ScreenSnapshot, n: ScreenNode): Pick<ScreenNode, 'text' | 'desc' | 'id'>[] {
  if (hasFlag(n, 'c')) return [n];
  const parent = screen.nodes
    .filter((p) => p.i !== n.i && hasFlag(p, 'c') && contains(p.b, n.b))
    .sort((a, b) => area(a.b) - area(b.b))[0];
  if (!parent) return [n];
  const inside = screen.nodes.filter((x) => x.i !== parent.i && !hasFlag(x, 'c') && contains(parent.b, x.b));
  const merged = [parent.text, ...inside.map((x) => x.text ?? x.desc)].filter(Boolean).join(' ');
  return [n, parent, { text: merged || undefined, desc: parent.desc, id: parent.id }];
}

export function classifyTarget(screen: ScreenSnapshot, n: ScreenNode): TapClass {
  return worstOf(tapTargets(screen, n).map((t) => classifyTapDetail(t, screen.pkg)));
}

export function decideTap(
  screen: ScreenSnapshot,
  n: ScreenNode,
  command: string,
  settings: SafetySettings = DEFAULT_SAFETY_SETTINGS,
): TapDecision {
  let cls = classifyTarget(screen, n);
  if (cls.kind === 'payment') return { action: 'payment' };
  // SAFE-2c: on an account / privacy / security screen every tap but navigation always asks.
  if (isSensitiveSettingsScreen(screen.pkg, screen.nodes, screen.h) && !isNavigationControl(n)) {
    cls = { kind: 'confirm', category: 'sensitive' };
  }
  if (cls.kind === 'normal') return { action: 'allow' };
  let category = cls.category;
  let note: string | undefined = category === 'sensitive' ? 'Settings, forwarding and similar changes always ask.' : undefined;
  // SAFE-2b: one send that reaches several chats always asks.
  if ((category === 'message' || category === 'call') && isMultiTargetScreen(screen.nodes)) {
    category = 'sensitive';
    note = 'This goes to more than one chat.';
  } else if ((category === 'message' || category === 'call') && isGroupChat(screen.nodes, screen.h)) {
    // Owner decision (provisional, QUESTIONS 13): a group chat is a group broadcast — always ask.
    category = 'sensitive';
    note = 'This is a group chat: everyone in it gets it.';
  }
  const personal = category === 'message' || category === 'call';
  const recipient = personal ? findRecipient(screen.nodes, screen.h) : null;
  const status = personal ? recipientStatus(command, recipient) : null;
  if (status === 'not_named') note = `${recipient} wasn't named in your command.`;
  if (status === 'unknown') note = 'I could not see who this goes to.';
  const needsConfirm = category === 'sensitive' || settings.levels[category] === 'ask' || (personal && status !== 'named');
  return { action: 'guarded', category, needsConfirm, recipient, recipientStatus: status, note };
}

const PRICE = /(₹|\brs\.?|\binr)\s?[0-9]/;
const PAYMENT_FIELD = /\b(upi id|vpa|card number|cvv|cvc|expiry)\b/;
/** Titles that say "this is a cart / checkout / payment step" (a product page is not). */
const CHECKOUT_CONTEXT = /\b(checkout|check out|payment|payments|pay with|cart|basket|order summary|review your order|place your order)\b|भुगतान|कार्ट/;
/** Amazon Pay lives inside the Amazon shopping app: its screens are payment screens (owner, QUESTIONS 12). */
const WALLET_IN_APP = /\bamazon pay\b/;

/**
 * SAFE-3 "on checkout screens the agent stops": a field for UPI / card details; an in-app wallet
 * screen (Amazon Pay); a price next to a payment-app hand-off; or a price next to a short Pay /
 * Place order button on a cart / checkout / payment screen. M5 round 2 (review SHOULD-5): a product
 * page with a price and "Buy now" is NOT a checkout screen — browsing goes on, and the Buy tap itself
 * is still refused.
 */
export function isCheckoutScreen(screen: ScreenSnapshot): boolean {
  if (isLauncher(screen.pkg)) return false;
  const label = (x: ScreenNode) => foldLabel(`${x.text ?? ''} ${x.desc ?? ''} ${x.id ?? ''}`);
  if (screen.nodes.some((x) => hasFlag(x, 'e') && PAYMENT_FIELD.test(label(x).replace(/_/g, ' ')))) return true;
  const titles = screen.nodes.filter((x) => !/[ce]/.test(x.f ?? '') && x.b[1] < screen.h * 0.25).map((x) => foldLabel(x.text ?? ''));
  if (titles.some((t) => WALLET_IN_APP.test(t))) return true;
  if (!screen.nodes.some((x) => PRICE.test(foldLabel(`${x.text ?? ''} ${x.desc ?? ''}`)))) return false;
  if (screen.nodes.some((x) => hasFlag(x, 'c') && isPaymentHandoff(x))) return true;
  if (!titles.some((t) => CHECKOUT_CONTEXT.test(t))) return false;
  return screen.nodes.some((x) => {
    if (!hasFlag(x, 'c')) return false;
    const short = foldLabel(x.text ?? x.desc ?? '').split(' ').length <= 6;
    return short && classifyTapDetail(x, screen.pkg).kind === 'payment';
  });
}

const APP_NAMES: Record<string, string> = {
  'com.whatsapp': 'WhatsApp',
  'com.whatsapp.w4b': 'WhatsApp Business',
  'com.google.android.gm': 'Gmail',
  'com.google.android.apps.messaging': 'Messages',
  'com.google.android.dialer': 'Phone',
  'com.samsung.android.dialer': 'Phone',
  'com.android.dialer': 'Phone',
  'com.instagram.android': 'Instagram',
  'com.google.android.youtube': 'YouTube',
  'org.telegram.messenger': 'Telegram',
  'com.android.settings': 'Settings',
};

/** Human name of an app for questions and the activity log. */
export function appName(pkg: string): string {
  if (APP_NAMES[pkg]) return APP_NAMES[pkg]!;
  const last = pkg.split('.').filter((p) => !['com', 'android', 'app', 'apps', 'google', 'org', 'in', 'net'].includes(p)).pop() ?? pkg;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

/**
 * The confirmation line from screen facts (SAFE-1: what / whom / where), e.g.
 * `send "I'll be late" to Mom on WhatsApp`. Falls back to the AI's own words when the screen
 * does not show enough.
 */
export function describeGuardedAction(
  screen: ScreenSnapshot,
  target: Pick<ScreenNode, 'text' | 'desc'>,
  category: GuardCategory,
  recipient: string | null,
  aiWords: string,
): string {
  const app = appName(screen.pkg);
  const typed = screen.nodes.find((x) => hasFlag(x, 'e') && !hasFlag(x, 'p') && (x.text ?? '').trim() && x.id !== 'to' && x.id !== 'subject')?.text?.trim();
  const short = (s: string) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);
  const who = recipient ? short(recipient) : 'someone (not shown)';
  const label = foldLabel(`${target.desc ?? ''} ${target.text ?? ''}`);
  if (category === 'message' && typed) return `send "${short(typed)}" to ${who} on ${app}`;
  if (category === 'call') return `${/video/.test(label) ? 'video call' : 'call'} ${who} on ${app}`;
  return `${short(aiWords || 'continue')} (in ${app})`;
}
