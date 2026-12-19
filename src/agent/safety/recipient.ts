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
export const TRIGGERS = new Set(['to', 'tell', 'message', 'msg', 'text', 'whatsapp', 'call', 'ring', 'dial', 'email', 'mail', 'ping', 'sms', 'phone', 'remind', 'inform', 'ask', 'contact', 'wa']);
/** Words that are never (part of) a name in a command; a phrase stops at them. */
export const STOP_WORDS = new Set(
  [
    'i', "i'm", 'im', "i'll", 'ill', "i've", 'me', 'my', 'we', 'us', 'our', 'you', 'u', 'your', 'he', 'she', 'it', 'they', 'them',
    'that', 'this', 'saying', 'say', 'says', 'said', 'to', 'on', 'at', 'in', 'about', 'and', 'or', 'with', 'from', 'for', 'of', 'the',
    'a', 'an', 'is', 'am', 'are', 'was', 'be', 'will', 'please', 'pls', 'plz', 'now', 'today', 'tonight', 'tomorrow', 'hi', 'hello',
    'hey', 'ok', 'okay', 'yes', 'no', 'running', 'late', 'coming', 'reached', 'back', 'home', 'office', 'work', 'soon', 'here',
    'there', 'chat', 'group', 'contact', 'number', 'whatsapp', 'sms', 'email', 'mail', 'call', 'message', 'text', 'video', 'voice',
    'also', 'just', 'quickly', 'again', 'ki', 'ke', 'ka', 'se', 'hai', 'hoon', 'hun', 'main', 'mai', 'mein', 'bolo', 'bata', 'batao',
    'karo', 'kar', 'do', 'dena', 'bhejo', 'bhej', 'karna', 'lagao', 'kaho',
    'कि', 'के', 'का', 'से', 'है', 'हूं', 'मैं', 'में', 'बोलो', 'बताओ', 'और', 'करो', 'करें', 'करना', 'भेजो', 'भेजें', 'दो', 'कहो', 'लगाओ',
  ].map(foldLabel),
);
export const KO = new Set(['ko', 'को']);
export const SKIP_AT_START = new Set(['the', 'my', 'a', 'chat', 'group', 'contact', 'video', 'voice'].map(foldLabel));
/** Emoji, skin tones, flags, variation selectors, joiners and keycaps — also when glued to a name ("Mom❤️"). */
const EMOJI = /[\p{So}\p{Sk}\p{Cs}\u{1F3FB}-\u{1F3FF}\uFE0E\uFE0F\u200D\u20E3]/gu;
const tokenize = (s: string) =>
  s
    .replace(EMOJI, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{M}\p{N}+]+|[^\p{L}\p{M}\p{N}]+$/gu, ''))
    // a token needs a letter or digit (an emoji with a variation selector, "❤️", drops out)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));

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
  /** One recipient phrase (with its "and" list) per place in the command that introduces someone. */
  const groups: string[][][] = [];
  const take = (from: number) => {
    const names: string[][] = [];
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
    if (names.length) groups.push(names);
  };
  tokens.forEach((t, i) => {
    if (TRIGGERS.has(t)) take(i + 1);
    if (KO.has(t)) {
      const before: string[] = [];
      for (let j = i - 1; j >= 0 && before.length < 3 && !STOP_WORDS.has(tokens[j]!) && !TRIGGERS.has(tokens[j]!); j -= 1) before.unshift(tokens[j]!);
      if (before.length) groups.push([before]);
    }
  });
  // M5 round 3 (review M5-round2 MUST-2): only ONE place may name recipients. "Tell Mom to call Priya"
  // or "Ask Rahul to message Priya" name people in two places: ambiguous, so nobody counts as named
  // and the user is asked.
  const names = groups.length === 1 ? groups[0]! : [];
  return { names, emails, phones };
}

/** The on-screen name compared IN FULL (only punctuation and emoji drop out): "Papa Office" is not "Papa". */
const recipientWords = (r: string) => tokenize(r);

/**
 * SAFE-2a: is [recipient] (read from the screen) EXACTLY a person the user named as a recipient?
 * Names: word for word, every word of the on-screen name (family words match as whole names: Mom =
 * Mummy = माँ); "Papa 2", "Papa Office" and "Rahul Group" are not "Papa" / "Rahul"; "Rahul Sharma" is
 * not "Rahul". Phone numbers: last 10 digits equal. Emails: whole address equal. Recipient phrases come
 * from ONE place in the command only (see commandRecipients); stop words never form a name.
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
  // M5 round 3 (review SHOULD-3, fail-safe direction): a header listing 3+ comma-separated names ("Mom, Papa, Didi") too.
  const listsNames = (t: string) => t.split(',').filter((x) => x.trim() !== '').length >= 3;
  return nodes.some((n) => {
    if (n.b[1] >= screenHeight * 0.12 || (n.f ?? '').includes('e')) return false;
    const t = foldLabel(n.text ?? n.desc ?? '');
    return GROUP_HINT.test(t) || listsNames(t);
  });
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
/**
 * QA fix round 4 (review MUST-1, SAFE-2c): sign-in / login approval prompts ("Trying to sign in?", "Was this you?",
 * "New login") — anywhere on the screen (they are often centred dialogs or bottom sheets), not only near the top.
 * QA3-05 (QA round 3): also a broad rule — a sign-in / log-in word next to a question mark, or next to confirm / allow /
 * authorize / approve / unusual / request / another device (either order).
 * Same pattern in Kotlin (RecipientGuard.SIGNIN_TITLE).
 */
const SIGNIN_TITLE =
  /\b(trying to (sign|log) ?in|are you trying to (sign|log) ?in|was (this|it|that) you|is (this|it) you|did you just try to (sign|log) ?in|new (sign ?-?in|log ?-?in|login|device|session)|(sign ?-?in|login|log ?-?in) (request|attempt)|verify (it'?s|it’s) you|confirm (it'?s|it’s) you|approve (sign ?-?in|login|this (sign ?-?in|login|device))|someone (is trying|tried) to (sign|log) ?in)\b|क्या यह आप|क्या ये आप|साइन इन करने की कोशिश|लॉगिन करने की कोशिश|नया लॉगिन|नया साइन इन|क्या आप साइन इन|साइन इन का प्रयास|साइन-इन का प्रयास|लॉगिन का प्रयास|लॉग इन का प्रयास|साइन इन की कोशिश|लॉगिन की कोशिश|क्या यह आप थे|क्या ये आप थे|\b(confirm (it is|that it'?s|it'?s|that it is) you|authori[sz]e (this|new|the|a) (device|login|sign ?-?in|computer|browser)|someone wants to (sign|log) ?in|use this (phone|device) to (sign|log) ?in)\b|(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन)[^.!]{0,40}\?|\b(confirm|allow|authori[sz]e|approve|unusual|suspicious|request(ed)?|wants to|did you|are you|another device|new device)\b.{0,40}(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन)|(sign ?-?in|signing in|signed in|log ?-?in|logging in|logged in|login|लॉग ?इन|साइन ?-?इन|लॉगिन).{0,40}\b(confirm|allow|authori[sz]e|approve|unusual|suspicious|request|activity|attempt|another device|new device)\b|क्या आप लॉग इन कर रहे|क्या आपने लॉग इन|लॉग इन करने की कोशिश|साइन इन कर रहे|\b(verify your identity|unrecogni[sz]ed (device|sign ?-?in|login)|approve the request on your (phone|device)|use (a |your )?passkey to verify)\b/;
const PERMISSION_APPS = /^com\.(google\.)?android\.(permissioncontroller|packageinstaller)$/;
const NAVIGATION = /^(navigate up|back|up|search|search settings|more options|menu|close|cancel|open navigation drawer)$/;

/** SAFE-2c: an account / privacy / security settings screen, or a system permission dialog. */
export function isSensitiveSettingsScreen(pkg: string, nodes: N[], screenHeight: number): boolean {
  if (PERMISSION_APPS.test(pkg)) return true;
  // A sign-in / login approval prompt (fix round 4b, review MUST-2): any text or description of any non-editable
  // element, any length, clickable or not — and the joined text of all of them, so a title split over two
  // elements ("Trying to" / "sign in?") counts too. False asks ("Was this you in the photo?") are accepted (Q16).
  const readable = nodes.filter((n) => !(n.f ?? '').includes('e')).flatMap((n) => [n.text, n.desc]).filter((t): t is string => !!t);
  if (readable.some((t) => SIGNIN_TITLE.test(foldLabel(t))) || SIGNIN_TITLE.test(foldLabel(readable.join(' ')))) return true;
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

/**
 * CMD-5 (pre-GO polish): the user named someone ("Message Rahul …") and two or more chat / contact rows on screen
 * start with that name but go on with different names ("Rahul Sharma …", "Rahul Verma …"), and none is exactly
 * the name. Tapping one of those rows means guessing who the user meant, so the loop refuses the tap and tells
 * the AI to ask (ask_user). Returns the full names to choose from when [target] is one of those rows and the
 * user's words (command + answers) don't already name one in full; otherwise null. A product rule of the JS
 * loop — the native named-recipient guard (SAFE-2a) still asks before anything is sent.
 */
export function ambiguousNameTap(
  nodes: Pick<ScreenNode, 'i' | 'text' | 'desc' | 'f'>[],
  target: Pick<ScreenNode, 'i'>,
  userWordsText: string,
  answers: readonly string[] = [],
): string[] | null {
  // Fix round 3b (review MUST-1): once the user has answered a question in this task ("Sharma", "Verma wala",
  // "शर्मा", "the first one"), the tap is allowed. Safe: the named-recipient guard (SAFE-2a, JS and native) still asks
  // before anything is sent to a name the user did not say in full.
  if (answers.some((a) => a.trim() !== '')) return null;
  const said = foldLabel(userWordsText);
  for (const name of commandRecipients(userWordsText).names) {
    const rows = nodes
      // Rows the user could open: clickable, not a text box (the search box holds the typed name itself).
      .filter((n) => (n.f ?? '').includes('c') && !(n.f ?? '').includes('e'))
      .map((n) => {
        const raw = (n.text ?? n.desc ?? '').trim();
        const rawTokens = tokenize(raw);
        const folded = rawTokens.map((t) => foldLabel(t));
        if (folded.length < name.length || !name.every((w, k) => sameName(folded[k]!, w))) return null;
        const next = rawTokens[name.length];
        // A surname: the next word starts with a capital letter (Latin) or is Devanagari, and has no digits.
        const surname = next && /^(\p{Lu}|[\u0900-\u097F])/u.test(next) && !/\d/.test(next) ? foldLabel(next) : null;
        return { i: n.i, full: [...folded.slice(0, name.length), ...(surname ? [surname] : [])].join(' ') };
      })
      .filter((x): x is { i: number; full: string } => x !== null);
    const fulls = [...new Set(rows.map((r) => r.full))];
    const exact = fulls.includes(name.join(' '));
    if (fulls.length < 2 || exact || !rows.some((r) => r.i === target.i)) continue;
    if (fulls.some((f) => f.split(' ').length > name.length && said.includes(f))) continue;
    // A word of the user's that appears in exactly one of the full names ("Message Rahul Sharma …" is caught above;
    // this also covers a surname said elsewhere in the command).
    const saidWords = new Set(tokenize(said).map((w) => foldLabel(w)));
    const distinctive = fulls.filter((f) => f.split(' ').slice(name.length).some((w) => saidWords.has(w) && fulls.filter((g) => g.split(' ').includes(w)).length === 1));
    if (distinctive.length === 1) continue;
    return fulls;
  }
  return null;
}
