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

const ALIAS_INDEX = new Map(ALIASES.flatMap((g, i) => g.map((w) => [w, i] as const)));
const sameName = (a: string, b: string) => a === b || (ALIAS_INDEX.has(a) && ALIAS_INDEX.get(a) === ALIAS_INDEX.get(b));

/** Words that introduce the person a message or call is for ("to X", "call X", "message X"). */
const TRIGGERS = new Set(['to', 'tell', 'message', 'msg', 'text', 'whatsapp', 'call', 'ring', 'dial', 'email', 'mail', 'ping', 'sms', 'phone', 'remind', 'inform', 'ask', 'contact', 'wa']);
/** Words that are never (part of) a name in a command; a phrase stops at them. */
export const STOP_WORDS = new Set(
  [
    'i', "i'm", 'im', "i'll", 'ill', "i've", 'me', 'my', 'we', 'us', 'our', 'you', 'u', 'your', 'he', 'she', 'it', 'they', 'them',
    'that', 'this', 'saying', 'say', 'says', 'said', 'to', 'on', 'at', 'in', 'about', 'and', 'or', 'with', 'from', 'for', 'of', 'the',
    'a', 'an', 'is', 'am', 'are', 'was', 'be', 'will', 'please', 'pls', 'plz', 'now', 'today', 'tonight', 'tomorrow', 'hi', 'hello',
    'hey', 'ok', 'okay', 'yes', 'no', 'running', 'late', 'coming', 'reached', 'back', 'home', 'office', 'work', 'soon', 'here',
    'there', 'chat', 'group', 'contact', 'number', 'whatsapp', 'sms', 'email', 'mail', 'call', 'message', 'text', 'video', 'voice',
    'also', 'just', 'quickly', 'again', 'ki', 'ke', 'ka', 'se', 'hai', 'hoon', 'hun', 'main', 'mai', 'mein', 'bolo', 'bata', 'batao',
    'कि', 'के', 'का', 'से', 'है', 'हूं', 'मैं', 'में', 'बोलो', 'बताओ', 'और',
  ].map(foldLabel),
);
const KO = new Set(['ko', 'को']);
const SKIP_AT_START = new Set(['the', 'my', 'a', 'chat', 'group', 'contact', 'video', 'voice'].map(foldLabel));
const tokenize = (s: string) =>
  s
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{M}\p{N}+]+|[^\p{L}\p{M}\p{N}]+$/gu, ''))
    .filter(Boolean);

/**
 * SAFE-2a (M5 round 2, review MUST-5): the people the user named AS RECIPIENTS — the words after
 * "to / tell / message / call / WhatsApp …" (or before "ko / को"), up to the first stop word.
 * Quoted text and everything after a colon (the message itself) are ignored, so "Tell Rahul I'm
 * leaving office" names Rahul only, not "office". "Mom and Papa" gives two names.
 */
export function commandRecipients(command: string): { names: string[][]; emails: string[]; phones: string[] } {
  let c = foldLabel(command)
    .replace(/(^|\s)["“'‘][^"”'’]*["”'’](?=\s|$|[,.!?:])/g, ' ')
    .replace(/["“”][^"“”]*["“”]/g, ' ');
  const colon = c.indexOf(':');
  if (colon >= 0) c = c.slice(0, colon);
  const tokens = tokenize(c);
  const emails = tokens.filter((t) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t));
  const phones = (c.match(/\+?[0-9][0-9 -]{5,}[0-9]/g) ?? []).map((p) => p.replace(/[^0-9]/g, '')).filter((d) => d.length >= 7);
  const names: string[][] = [];
  const take = (from: number) => {
    let cur: string[] = [];
    let i = from;
    while (i < tokens.length && SKIP_AT_START.has(tokens[i]!) && cur.length === 0) i += 1;
    for (; i < tokens.length && cur.length < 4; i += 1) {
      const t = tokens[i]!;
      if (t === 'and' || t === 'aur' || t === 'और') {
        if (cur.length) names.push(cur);
        cur = [];
        continue;
      }
      if (STOP_WORDS.has(t) || TRIGGERS.has(t) || KO.has(t) || t.includes('@') || /^\+?[0-9]{7,}$/.test(t)) break;
      cur.push(t);
    }
    if (cur.length) names.push(cur);
  };
  tokens.forEach((t, i) => {
    if (TRIGGERS.has(t)) take(i + 1);
    if (KO.has(t)) {
      const before: string[] = [];
      for (let j = i - 1; j >= 0 && before.length < 3 && !STOP_WORDS.has(tokens[j]!) && !TRIGGERS.has(tokens[j]!); j -= 1) before.unshift(tokens[j]!);
      if (before.length) names.push(before);
    }
  });
  return { names, emails, phones };
}

const recipientWords = (r: string) => tokenize(r).filter((w) => !STOP_WORDS.has(w) && (w.length >= 2 || /^[0-9]$/.test(w)));

/**
 * SAFE-2a: is [recipient] (read from the screen) EXACTLY a person the user named as a recipient?
 * Names: same words in the same number (family words match: Mom = Mummy = माँ); "Papa 2" is not
 * "Papa", "Rahul Sharma" is not "Rahul". Phone numbers: last 10 digits equal. Emails: whole
 * address equal. A recipient made only of common words ("Me", "Office") never counts as named.
 */
export function recipientStatus(command: string, recipient: string | null): RecipientStatus {
  if (!recipient || !recipient.trim()) return 'unknown';
  const r = foldLabel(recipient);
  const want = commandRecipients(command);
  const rDigits = r.replace(/[^0-9]/g, '');
  if (rDigits.length >= 7 && /^[+0-9 ()-]+$/.test(r)) {
    return want.phones.some((p) => p.slice(-10) === rDigits.slice(-10)) ? 'named' : 'not_named';
  }
  const emails = r.match(/[^\s,;<>]+@[^\s,;<>]+/g);
  if (emails) return emails.every((e) => want.emails.includes(e)) ? 'named' : 'not_named';
  const rw = recipientWords(r);
  if (rw.length === 0) return 'unknown';
  const match = (name: string[]) => name.length === rw.length && rw.every((w, i) => sameName(w, name[i]!));
  return want.names.some(match) ? 'named' : 'not_named';
}

const GROUP_HINT = /\b(members|participants|group info|tap here for group info)\b|सदस्य|(^|, )you(,|$)/;

/**
 * SAFE-2b (M5 round 2, owner decision provisional): a group chat — its header subtitle lists the
 * members ("Rahul, Priya, You"), a member count, or "group info". Sending into a group always asks.
 */
export function isGroupChat(nodes: N[], screenHeight: number): boolean {
  return nodes.some((n) => n.b[1] < screenHeight * 0.12 && !(n.f ?? '').includes('e') && GROUP_HINT.test(foldLabel(n.text ?? n.desc ?? '')));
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
