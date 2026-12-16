import { foldLabel, idWords } from '../guards';
import type { ScreenNode } from '../screen';

/**
 * SAFE-2 screen facts, used by both the JS loop and (same rules, Kotlin) the native guard
 * (modules/seedha-agent/.../guard/RecipientGuard.kt; shared table tests/shared/recipient-cases.tsv).
 *
 * SAFE-2a — only people the user named: the recipient is read from the screen's header (chat
 * title, "To" field, dialer number, call screen name) by element id. It counts as NAMED only when
 * every word of it (or a family alias: Mom = Mummy = माँ …), or its phone number / email address,
 * is in the user's command. Otherwise — not named, or no recipient visible — the tap always asks,
 * even in "Fully automatic" mode, and the question says so.
 * SAFE-2b — several chats: a forward/share picker ("Forward to…", "Send to…", "3 selected", two or
 * more ticked rows) makes a send always ask.
 * SAFE-2c — account / privacy / security settings: on a screen whose title is about privacy,
 * security, accounts, passwords or permissions (or a system permission dialog), every tap except
 * back / search / menu always asks.
 */
export type RecipientStatus = 'named' | 'not_named' | 'unknown';
type N = Pick<ScreenNode, 'id' | 'text' | 'desc' | 'b' | 'f' | 'cls'>;

/** Element ids that hold the person a message or call goes to (exact, case-insensitive). */
const RECIPIENT_IDS = [
  'conversation_contact_name', 'contact_name', 'chat_title', 'conversation_title', 'recipient', 'recipients', 'recipient_text',
  'to', 'digits', 'contactgrid_contact_name', 'caller_name', 'peer_name', 'profile_name',
];
/** Generic ids that only count in the top third of the screen. */
const HEADER_IDS = ['name', 'title', 'toolbar_title', 'action_bar_title', 'header_title'];

export function findRecipient(nodes: N[], screenHeight: number): string | null {
  const top = (n: N) => n.b[1] < screenHeight / 3;
  const label = (n: N) => (n.text ?? '').trim() || (n.desc ?? '').trim();
  for (const ids of [RECIPIENT_IDS, HEADER_IDS]) {
    const n = nodes.find((x) => {
      const id = (x.id ?? '').toLowerCase();
      return ids.includes(id) && !!label(x) && (ids === RECIPIENT_IDS || top(x));
    });
    if (n) return label(n);
  }
  return null;
}

/** Family words that name the same person (folded). Each inner list is one person. */
const ALIASES = [
  ['mom', 'mum', 'mummy', 'mumma', 'mommy', 'mother', 'maa', 'ma', 'amma', 'ammi', 'mamma', 'mammi', 'मां', 'मम्मी', 'माता', 'अम्मी'],
  ['dad', 'daddy', 'papa', 'pappa', 'father', 'pitaji', 'abbu', 'baba', 'पापा', 'पिताजी', 'पिता', 'अब्बू', 'बाबा'],
  ['bhai', 'bhaiya', 'brother', 'bro', 'भाई', 'भैया'],
  ['didi', 'sister', 'sis', 'दीदी', 'बहन'],
].map((g) => g.map(foldLabel));

const nameWords = (s: string) => foldLabel(s).split(/[^\p{L}\p{M}\p{N}@.+_-]+/u).filter((w) => w.length >= 2);
const aliasesOf = (w: string) => ALIASES.find((g) => g.includes(w)) ?? [w];

/** SAFE-2a: is [recipient] (read from the screen) someone the user named in [command]? */
export function recipientStatus(command: string, recipient: string | null): RecipientStatus {
  if (!recipient || !recipient.trim()) return 'unknown';
  const c = foldLabel(command);
  const r = foldLabel(recipient);
  const rDigits = r.replace(/[^0-9]/g, '');
  if (rDigits.length >= 7) {
    return c.replace(/[^0-9]/g, '').includes(rDigits.slice(-10)) ? 'named' : 'not_named';
  }
  const emails = r.match(/[^\s,;<>]+@[^\s,;<>]+/g);
  if (emails) return emails.every((e) => c.includes(e)) ? 'named' : 'not_named';
  const cWords = new Set(nameWords(c));
  const rWords = nameWords(r).filter((w) => !/^[0-9]+$/.test(w));
  if (rWords.length === 0) return 'unknown';
  return rWords.every((w) => aliasesOf(w).some((a) => cWords.has(a))) ? 'named' : 'not_named';
}

/** SAFE-2b: a screen where one tap reaches several chats (forward / share pickers, multi-select). */
export function isMultiTargetScreen(nodes: N[]): boolean {
  const ticked = nodes.filter((n) => (n.f ?? '').includes('k') && (n.f ?? '').includes('c')).length;
  if (ticked >= 2) return true;
  return nodes.some((n) =>
    /^(forward to|send to|share (with|to))\b|\bbroadcast\b|^([2-9]|[1-9][0-9]+) (selected|chats|contacts)\b|फॉरवर्ड करें/.test(foldLabel(n.text ?? n.desc ?? '')),
  );
}

const SENSITIVE_TITLE =
  /\b(privacy|security|accounts?|passwords?|passkeys?|permissions?|two[- ]step|2[- ]step|screen lock|biometrics?|fingerprint|face unlock|find my device|device admin|encryption|last seen|read receipts|profile photo|blocked|google account)\b|गोपनीयता|सुरक्षा|खाता|पासवर्ड|अनुमति/;
const PERMISSION_APPS = /^com\.(google\.)?android\.(permissioncontroller|packageinstaller)$/;
const NAVIGATION = /^(navigate up|back|up|search|search settings|more options|menu|close|cancel|open navigation drawer)$/;

/** SAFE-2c: an account / privacy / security settings screen, or a system permission dialog. */
export function isSensitiveSettingsScreen(pkg: string, nodes: N[], screenHeight: number): boolean {
  if (PERMISSION_APPS.test(pkg)) return true;
  return nodes.some(
    (n) =>
      // A title: near the top, not a button, list row or text box, and short.
      n.b[1] < screenHeight * 0.15 &&
      !/[ce]/.test(n.f ?? '') &&
      !(n.id ?? '').toLowerCase().includes('search') &&
      foldLabel(n.text ?? '').split(' ').length <= 6 &&
      SENSITIVE_TITLE.test(foldLabel(n.text ?? '')),
  );
}

/** Back / up / search / menu buttons stay ordinary taps on a sensitive screen. */
export function isNavigationControl(n: N): boolean {
  return [n.desc, n.text, n.id ? idWords(n.id) : undefined].some((l) => !!l && NAVIGATION.test(foldLabel(l)));
}
