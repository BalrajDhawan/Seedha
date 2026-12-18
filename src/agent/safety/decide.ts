import { classifyTapDetail, foldLabel, worstOf, type GuardCategory, type TapClass } from '../guards';
import { hasFlag, type ScreenNode, type ScreenSnapshot } from '../screen';
import { isPaymentCommand, screenShowsMoney } from './money';
import { findRecipient, isGroupChat, isMultiTargetScreen, isNavigationControl, isSensitiveSettingsScreen, recipientStatus, type RecipientStatus } from './recipient';
import { DEFAULT_SAFETY_SETTINGS, type SafetySettings } from './settings';

/**
 * One tap, one decision (JS layer of SAFE-1/2/3; payments paused, QUESTIONS 16). The native guard (TapPolicy.kt) makes the same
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
  // Payments are paused (owner decision, QUESTIONS 16): a payment command, money anywhere on the
  // screen, or a payment button / payment app name on what is tapped → refused, the task ends.
  if (isPaymentCommand(command) || screenShowsMoney(screen)) return { action: 'payment' };
  let cls = classifyTarget(screen, n);
  if (cls.kind === 'payment') return { action: 'payment' };
  // SAFE-2c: on an account / privacy / security screen every tap but navigation always asks.
  if (isSensitiveSettingsScreen(screen.pkg, screen.nodes, screen.h) && !isNavigationControl(n)) {
    cls = { kind: 'confirm', category: 'sensitive' };
  }
  if (cls.kind === 'normal') return { action: 'allow' };
  let category = cls.category;
  let note: string | undefined = category === 'sensitive' ? 'Posting publicly, inviting people, forwarding, settings and similar changes always ask.' : undefined;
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
  // QA fix round 4 (MUST-2): on a chat / list row the recipient notes would mislead — the tap only opens the row.
  if (isListRow(n) && cls.kind === 'confirm' && !isSensitiveSettingsScreen(screen.pkg, screen.nodes, screen.h)) note = 'This only opens it.';
  const needsConfirm = category === 'sensitive' || settings.levels[category] === 'ask' || (personal && status !== 'named');
  return { action: 'guarded', category, needsConfirm, recipient, recipientStatus: status, note };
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
/**
 * QA fix round 4 (review MUST-2, option b): a chat / list row — its id names a row / conversation / contact / item, or
 * its text holds a time or day ("Papa Yesterday Call me") or a "Name: message" preview. Used ONLY for the wording of the
 * question (the tap still asks; no safety rule depends on it).
 */
const ROW_ID = /row|conversation|contact|item|cell|list|thread/i;
const ROW_TIME = /\b(\d{1,2}:\d{2}( ?[ap]m)?|yesterday|today|mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\/\d{1,2}(\/\d{2,4})?)\b/i;
export function isListRow(n: Pick<ScreenNode, 'text' | 'desc' | 'id'>): boolean {
  const label = (n.text ?? n.desc ?? '').trim();
  if (!label || label.split(/\s+/).length < 3) return false;
  return ROW_ID.test(n.id ?? '') || ROW_TIME.test(label) || /^[^:]{1,40}: \S/.test(label);
}
const PREVIEW_MENTIONS: Record<GuardCategory, string> = {
  call: 'a call',
  message: 'sending or sharing',
  delete: 'deleting',
  sensitive: 'forwarding, posting or a group change',
};
/** "Open the chat “Papa” in WhatsApp (its last message mentions a call)". */
function describeRowOpen(app: string, label: string, category: GuardCategory): string {
  const name = (label.split(ROW_TIME)[0] ?? label).split(':')[0]!.trim().split(/\s+/).slice(0, 4).join(' ');
  return `open the chat “${name}” in ${app} (its last message mentions ${PREVIEW_MENTIONS[category]})`;
}

export function describeGuardedAction(
  screen: ScreenSnapshot,
  target: Pick<ScreenNode, 'text' | 'desc'> & { id?: string },
  category: GuardCategory,
  recipient: string | null,
  aiWords: string,
): string {
  const app = appName(screen.pkg);
  // QA fix round 4: a tap on a chat / list row only opens it — say so, never "call someone" or "send …".
  if (isListRow(target)) return describeRowOpen(app, (target.text ?? target.desc ?? '').trim(), category);
  const typed = screen.nodes.find((x) => hasFlag(x, 'e') && !hasFlag(x, 'p') && (x.text ?? '').trim() && x.id !== 'to' && x.id !== 'subject')?.text?.trim();
  const short = (s: string) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);
  const who = recipient ? short(recipient) : 'someone (not shown)';
  const label = foldLabel(`${target.desc ?? ''} ${target.text ?? ''}`);
  if (category === 'message' && typed) return `send "${short(typed)}" to ${who} on ${app}`;
  if (category === 'call') return `${/video/.test(label) ? 'video call' : 'call'} ${who} on ${app}`;
  return `${short(aiWords || 'continue')} (in ${app})`;
}
