import { classifyTapDetail, foldLabel, guardedWord, idWords, worstOf, type GuardCategory, type TapClass } from '../guards';
import { hasFlag, type ScreenNode, type ScreenSnapshot } from '../screen';
import { isPaymentCommand, screenShowsMoney } from './money';
import { BLANK_FILLERS } from './secrets';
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

/** QA3-03: chat and mail apps (same list in Kotlin, TapPolicy.CHAT_MAIL_APPS; a Jest test compares them). */
export const CHAT_MAIL_APPS: ReadonlySet<string> = new Set(['com.whatsapp', 'com.whatsapp.w4b', 'org.telegram.messenger', 'org.thoughtcrime.securesms', 'com.google.android.apps.messaging', 'com.samsung.android.messaging', 'com.facebook.orca', 'com.instagram.android', 'com.google.android.gm', 'com.microsoft.office.outlook', 'com.Slack', 'com.microsoft.teams', 'com.snapchat.android', 'com.discord', 'jp.naver.line.android', 'com.viber.voip', 'com.google.android.apps.dynamite', 'com.tencent.mm', 'com.skype.raider', 'com.imo.android.imoim', 'com.truecaller', 'com.jio.join', 'com.kakao.talk', 'org.telegram.messenger.web', 'org.thunderdog.challegram']);
/** The tap has nothing to read: the element and the clickable parent it falls into have no text, description or id. */
/**
 * QA4-01 (QA round 4): an id counts as a label only when the classifier can act on a word in it (send, call, delete,
 * share, post, pay …); `iv_right`, `imageButton2`, `btn1` say nothing, so such an element is unlabelled. Same rule in
 * Kotlin (TapClassifier.hasNoUsableLabel).
 */
export function idActs(id: string | undefined): boolean {
  return !!id && !!id.trim() && classifyTapDetail({ id }).kind !== 'normal';
}
export function isUnlabelledTap(screen: ScreenSnapshot, n: ScreenNode): boolean {
  return tapTargets(screen, n).every((t) => !(t.text ?? '').trim() && !(t.desc ?? '').trim() && !idActs(t.id));
}
/** Filled text boxes that are not address / subject fields (same rule in Kotlin, TapPolicy.filledMessageBoxes). */
export function filledMessageBoxes(screen: Pick<ScreenSnapshot, 'nodes'>): number {
  return screen.nodes.filter(
    (x) => hasFlag(x, 'e') && !hasFlag(x, 'p') && !!(x.text ?? '').trim() && !/^(to|cc|bcc|subject|recipients?)$/.test(foldLabel(x.id ? idWords(x.id) : x.desc ?? '')),
  ).length;
}
/** A text box (not a password box) on the screen holds text. */
export function hasTypedText(screen: Pick<ScreenSnapshot, 'nodes'>): boolean {
  return screen.nodes.some((x) => hasFlag(x, 'e') && !hasFlag(x, 'p') && !!(x.text ?? '').trim());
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
  let unlabelled = false;
  if (cls.kind === 'payment') return { action: 'payment' };
  // SAFE-2c: on an account / privacy / security screen every tap but navigation always asks.
  if (isSensitiveSettingsScreen(screen.pkg, screen.nodes, screen.h) && !isNavigationControl(n)) {
    cls = { kind: 'confirm', category: 'sensitive' };
  }
  // QA3-03 (QA round 3): in a chat / mail app, or on any screen with a non-empty text box, a tap on something with no
  // text, description or id (also after merging its clickable parent) could be an unlabelled Send — it always asks.
  if (cls.kind === 'normal' && isUnlabelledTap(screen, n) && (CHAT_MAIL_APPS.has(screen.pkg) || hasTypedText(screen))) {
    cls = { kind: 'confirm', category: 'sensitive' };
    unlabelled = true;
  }
  if (cls.kind === 'normal') return { action: 'allow' };
  let category = cls.category;
  let note: string | undefined = category === 'sensitive' ? 'Posting publicly, inviting people, forwarding, settings and similar changes always ask.' : undefined;
  if (unlabelled) note = 'This button has no label, so I cannot tell what it does.';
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
  // QA round 4 (observation): a send with several filled text boxes (not counting To / Cc / Bcc / Subject) always asks —
  // the question lists them, because it can't tell which one the button sends.
  const unclearSend = category === 'message' && filledMessageBoxes(screen) > 1;
  if (unclearSend) note = "I can't tell which text box this button sends.";
  const needsConfirm = category === 'sensitive' || settings.levels[category] === 'ask' || (personal && status !== 'named') || unclearSend;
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

/** Fix round 4c (review SHOULD-2/3): the element's OWN label is a send / call button ("Send", "Video call", id `send_button`). */
const SEND_LABEL = /^(send|send message|send now|send button|send btn|btn send|bhejo|bhejein|भेजें|भेजो|भेज)$/;
const CALL_LABEL = /^(call|call now|dial|voice call|video call|audio call|call button|video call button|कॉल|कॉल करें|वीडियो कॉल|वॉइस कॉल)$/;
const ownLabels = (t: { text?: string; desc?: string; id?: string }) =>
  [t.text, t.desc, t.id ? idWords(t.id) : undefined].filter((x): x is string => !!x && !!x.trim()).map((x) => foldLabel(x).replace(/[.!…]+$/, ''));

/** "switch", "icon", "button" … from the element's class, for unlabelled elements. */
function kindOf(cls: string | undefined): string {
  const c = (cls ?? '').toLowerCase();
  if (/switch|toggle/.test(c)) return 'switch';
  if (/checkbox/.test(c)) return 'checkbox';
  if (/radio/.test(c)) return 'option';
  if (/image/.test(c)) return 'icon';
  if (/button/.test(c)) return 'button';
  return 'element';
}

/**
 * Fix round 4c (review MUST-1): an element with no text, description or id is described from screen facts only —
 * the text of its clickable parent (merged, as `tapTargets` computes) or the nearest text in the same row; else
 * "an unlabelled ‹kind›". Never the AI's words in place of a label.
 */
function unlabelledContext(screen: ScreenSnapshot, target: Partial<ScreenNode>): string | null {
  if (target.i === undefined || !target.b) return null;
  const n = screen.nodes.find((x) => x.i === target.i);
  if (!n) return null;
  const parent = tapTargets(screen, n).find((t) => t !== n && (t.text || t.desc));
  if (parent) return (parent.text || parent.desc)!.trim();
  const [, top, , bottom] = n.b;
  const mid = (n.b[0] + n.b[2]) / 2;
  const sameRow = screen.nodes
    .filter((x) => x.i !== n.i && (x.text || x.desc) && !hasFlag(x, 'e') && x.b[1] < bottom && x.b[3] > top)
    .sort((x, y) => Math.abs((x.b[0] + x.b[2]) / 2 - mid) - Math.abs((y.b[0] + y.b[2]) / 2 - mid));
  return sameRow[0] ? (sameRow[0].text || sameRow[0].desc)!.trim() : null;
}

/**
 * The confirmation line from screen facts (SAFE-1: what / whom / where). No guessing of what an element is (fix
 * round 4b). The send / call wording is used only when the recipient logic read a person from the screen AND the
 * tapped element's own label is a send / call button (fix round 4c): `send "I'll be late" to Mom on WhatsApp`,
 * `video call Papa on WhatsApp`. Otherwise the question quotes the element and the word that made it ask:
 * `tap “Papa Yesterday Call me” in WhatsApp (it mentions “call”)`. An unlabelled element is described by what is next
 * to it (`tap the switch next to “Two-step verification” in WhatsApp`) or as `an unlabelled switch on this screen`;
 * the AI's own words, if shown, are marked as the assistant's and kept outside the quotes.
 */
/**
 * QA3-02 (QA round 3): text quoted in a question — invisible format characters removed, all whitespace collapsed, and if
 * it is long, its START and its END with the number of characters left out, so a hidden tail is visible.
 */
export function quoteText(s: string, max = 80): string {
  // Fix round 5 (SHOULD-1): blank-looking fillers (braille blank, Hangul fillers …) count as spaces too.
  const t = s.replace(/\p{Cf}/gu, '').replace(BLANK_FILLERS, ' ').replace(/[\s\p{Z}]+/gu, ' ').trim();
  if (t.length <= max) return t;
  const head = t.slice(0, 50);
  const tail = t.slice(-25);
  return `${head}…(+${t.length - head.length - tail.length} more characters)…${tail}`;
}

/** A text box's name for the question: its id words or description, else "text box". */
function fieldName(x: ScreenNode): string {
  return (x.id ? idWords(x.id) : '') || foldLabel(x.desc ?? '') || 'text box';
}

/**
 * QA3-01 (QA round 3): what a Send would send. Never "the first non-empty text box": with exactly one non-empty text box
 * its text is quoted; with several, every non-empty box is listed with its name (and whether the assistant typed it),
 * and the question says it cannot tell which one the button sends.
 */
function describeSend(screen: ScreenSnapshot, recipient: string, app: string, typedTexts: readonly string[]): string | null {
  const boxes = screen.nodes.filter((x) => hasFlag(x, 'e') && !hasFlag(x, 'p') && (x.text ?? '').trim());
  if (boxes.length === 0) return null;
  const who = quoteText(recipient, 60);
  // Fix round 5 (SHOULD-3): a mail compose screen names its fields — To, Subject, Body.
  const named = (re: RegExp) => boxes.find((x) => re.test(fieldName(x)));
  const to = named(/^to\b|\brecipients?\b/);
  const subject = named(/\bsubject\b/);
  const body = named(/\b(body|compose|message)\b/);
  if (to && (subject || body)) {
    const parts = [subject && `Subject: "${quoteText(subject.text!)}"`, body && `Body: "${quoteText(body.text!)}"`].filter(Boolean).join(', ');
    const others = boxes.filter((x) => x !== to && x !== subject && x !== body);
    const extra = others.length ? `; other text boxes: ${others.map((x) => `${fieldName(x)}: "${quoteText(x.text!)}"`).join('; ')}` : '';
    return `send email to ${quoteText(to.text!, 60)} on ${app} — ${parts}${extra}`;
  }
  if (boxes.length === 1) return `send "${quoteText(boxes[0]!.text!)}" to ${who} on ${app}`;
  const byAssistant = (x: ScreenNode) => (typedTexts.some((t) => quoteText(t) === quoteText(x.text!)) ? ' (typed by the assistant)' : '');
  const list = boxes.map((x) => `${fieldName(x)}: "${quoteText(x.text!)}"${byAssistant(x)}`).join('; ');
  return `send to ${who} on ${app} — I can't tell which text box this button sends. Text boxes on screen: ${list}`;
}

export function describeGuardedAction(
  screen: ScreenSnapshot,
  target: Pick<ScreenNode, 'text' | 'desc'> & Partial<ScreenNode>,
  category: GuardCategory,
  recipient: string | null,
  aiWords: string,
  typedTexts: readonly string[] = [],
): string {
  const app = appName(screen.pkg);
  const short = (s: string) => quoteText(s, 60);
  const own = ownLabels(target);
  if (recipient && category === 'message' && own.some((l) => SEND_LABEL.test(l))) {
    const send = describeSend(screen, recipient, app, typedTexts);
    if (send) return send;
  }
  if (recipient && category === 'call' && own.some((l) => CALL_LABEL.test(l))) {
    return `${own.some((l) => /video|वीडियो/.test(l)) ? 'video call' : 'call'} ${short(recipient)} on ${app}`;
  }
  const said = aiWords.trim() ? ` (the assistant says: ${short(aiWords.trim())})` : '';
  const ownText = (target.text || target.desc || target.id || '').trim();
  if (!ownText) {
    const next = unlabelledContext(screen, target);
    return next ? `tap the ${kindOf(target.cls)} next to “${short(next)}” in ${app}${said}` : `tap an unlabelled ${kindOf(target.cls)} on this screen in ${app}${said}`;
  }
  const word = guardedWord(target);
  return `tap “${short(ownText)}” in ${app}${word ? ` (it mentions “${word}”)` : ''}`;
}
