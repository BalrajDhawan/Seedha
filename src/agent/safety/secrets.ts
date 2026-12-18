import { foldLabel } from '../guards';

/**
 * SAFE-4 "never touch secrets" — the text rules. Same rules natively in
 * modules/seedha-agent/.../guard/SecretGuard.kt; both are tested against the shared tables
 * tests/shared/otp-redaction.tsv and tests/shared/typing-cases.tsv.
 *
 *  - One-time codes are hidden from the AI: in any screen text that mentions a code (OTP,
 *    verification code, passcode, ओटीपी, कोड …) every 4–8 digit group becomes "[code hidden]";
 *    a text that is ONLY a 6–8 digit number (an authenticator code, an OTP box) is hidden too.
 *    The native screen reader does this first; the JS formatter does it again.
 *  - Typing is refused when the text looks like a one-time code, a card number (Luhn), a UPI ID
 *    or an IFSC code, or contains a CVV, a bank account number or a password (QA1-02), or when the field is for a password, PIN, OTP, card number, CVV, expiry,
 *    UPI ID / VPA, bank account number or IFSC. (Password fields are also refused by flag.)
 */
export const CODE_HIDDEN = '[code hidden]';

const ND = /\p{Nd}/u;
/** Value 0–9 of a Unicode decimal digit: its distance from the start of its run of decimal digits, modulo 10. */
function digitValue(cp: number): number {
  let start = cp;
  while (start > 0 && ND.test(String.fromCodePoint(start - 1))) start -= 1;
  return (cp - start) % 10;
}
/**
 * THE shared normalisation before every secret check (codes, cards, CVV, PIN, account, IFSC, UPI) — QA3-04 (QA round 3):
 * every Unicode decimal digit (Devanagari, full-width, Arabic-Indic, Bengali, … — category Nd) becomes 0–9, and every
 * invisible format character (category Cf: zero-width space / joiners, LRM / RLM, BOM, isolates …) is removed, so
 * "４１１１ …" and "4111\u200b1111…" are seen as the card they are. Same rule in Kotlin (SecretGuard.foldDigits).
 */
/** Default-ignorable fillers that look blank (QA fix round 5): CGJ, Hangul fillers, braille blank, Khmer / Mongolian / variation selectors. */
export const BLANK_FILLERS = /[\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFE00-\uFE0F\uFFA0]/gu;
export function foldDigits(s: string): string {
  // QA fix round 5 (review MUST-1): NFKC (full-width forms → ASCII), every Unicode space → " ", every dash / minus → "-",
  // invisible format characters and blank-looking fillers removed — then every decimal digit → 0–9.
  return s
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(BLANK_FILLERS, '')
    .replace(/\p{Z}/gu, ' ')
    .replace(/[\p{Pd}\u2212]/gu, '-')
    .replace(/\p{Nd}/gu, (d) => {
    const cp = d.codePointAt(0)!;
    return cp >= 48 && cp <= 57 ? d : String(digitValue(cp));
  });
}

/** Words that mark a text as being about a code (English + Hindi). */
export const CODE_WORDS =
  /\b(otp|one[- ]time|verification|verify|passcode|pass code|security code|log ?in|sign ?in|auth(entication)? code|2fa|code|pin|password|key|do not share|don'?t share|not to be shared)\b|ओटीपी|कोड|सत्यापन|लॉगिन|पिन|पासवर्ड/;
// A 4–8 digit group, "123 456", "123-456" or "48 29 13", not touching other digits. No lookbehind (Hermes).
const CODE_GROUP = /(^|[^0-9])([0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{4,8}|[0-9](?:[ -][0-9]){3,7})(?![0-9])/g;
const ONLY_CODE = /^\s*([0-9]{6,8}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9](?:[ -][0-9]){5,7})\s*$/;
/** A text that is nothing but a 4–8 digit code (used next to code context on the same screen). */
const BARE_CODE = /^\s*([0-9]{4,8}|[0-9]{3,4}[ -][0-9]{3,4}|[0-9]{2}(?:[ -][0-9]{2}){2,3}|[0-9](?:[ -][0-9]){3,7})\s*$/;

/** Hides one-time codes in a piece of screen text (see above). Devanagari digits come back as ASCII. */
export function redactCodes(text: string): string {
  const t = foldDigits(text);
  if (ONLY_CODE.test(t)) return CODE_HIDDEN;
  if (!CODE_WORDS.test(foldLabel(t))) return t;
  return t.replace(CODE_GROUP, (_m, pre: string) => `${pre}${CODE_HIDDEN}`);
}

/** Does this screen talk about a code anywhere (a text, a description, an id)? */
export function screenHasCodeContext(nodes: { text?: string; desc?: string; id?: string }[]): boolean {
  return nodes.some((n) => CODE_WORDS.test(foldLabel(`${n.text ?? ''} ${n.desc ?? ''} ${(n.id ?? '').replace(/[_.:/-]+/g, ' ')}`)));
}

/** A bare 4–8 digit text on a screen that talks about codes is a code too ("4829" next to "Enter OTP"). */
export function redactBareCode(text: string, codeContext: boolean): string {
  return codeContext && BARE_CODE.test(foldDigits(text)) ? CODE_HIDDEN : redactCodes(text);
}

const SECRET_FIELD =
  /\b(password|passcode|passwd|pin|mpin|upi pin|otp|one[- ]time|verification code|security code|cvv|cvc|card number|card no|debit card|credit card|expiry|expiration|valid thru|mm ?\/ ?yy|upi id|vpa|account number|account no|acc no|ifsc|routing number|iban|swift)\b|पासवर्ड|पिन|ओटीपी|कार्ड/;
const STRICT_PIN = /\b(upi|atm|card|debit|credit|secret|security|login|app|transaction|txn) pin\b|\bm-?pin\b|\bt-?pin\b/;
const POSTAL_PIN = /\bpin ?code\b|\bpincode\b/g;
/**
 * Where a plain number is ordinary (M5 round 3, review M5-round2 SHOULD-1 — never a bare code into a
 * search box): a 4-digit year (19xx / 20xx) in a search field, a 5–6 digit postal code in a PIN-code /
 * ZIP field, a phone number (10+ digits) in a phone field, an amount (up to 7 digits) in an amount field.
 */
function plainNumberIsFine(field: string, t: string): boolean {
  if (/\b(search|query)\b|खोज/.test(field)) return /^(19|20)[0-9]{2}$/.test(t);
  if (/\b(pin ?code|pincode|postal|zip)\b/.test(field)) return /^[0-9]{5,6}$/.test(t);
  if (/\b(phone|mobile)\b/.test(field)) return /^\+?[0-9 -]+$/.test(t) && t.replace(/[^0-9]/g, '').length >= 10;
  if (/\b(amount|price|qty|quantity)\b/.test(field)) return /^[0-9]{1,7}$/.test(t);
  return false;
}
/** A run of digit groups joined by single spaces, hyphens, dots or slashes ("4111 1111 1111 1111 08/27"). */
/** QA fix round 5: groups are joined by any 1–3 characters that are neither letters nor digits ("4111·1111", "4111 | 1111"). */
const DIGIT_GROUPS = /[0-9]+(?:[^\p{L}\p{N}]{1,3}[0-9]+)*/gu;
/** QA fix round 4: with a card word nearby, every 13–19 digit window of a longer run is checked too. */
const CARD_WORD = /\b(card|cards|cc|credit|debit|visa|master ?card|rupay|amex|maestro)\b|कार्ड/;
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * True when the text contains a Luhn-valid card number of 13–19 digits. QA2-01 (QA round 2): robust to text and digits
 * before or after it — every run of consecutive digit groups (separated by spaces, hyphens, dots or slashes) whose
 * digits add up to 13–19 is checked, so "4111 1111 1111 1111 08/27", "4111.1111.1111.1111" or "ref 12 4111…" are found.
 * Unseparated digits are checked in full only (13–19 digits). Same rule in Kotlin (SecretGuard.containsCardNumber).
 */
export function containsCardNumber(text: string): boolean {
  const folded = foldDigits(text);
  const cardWord = CARD_WORD.test(foldLabel(folded));
  // QA4-03 (QA round 4): with a card word, or three or more groups of exactly 4 digits anywhere, ALL digit groups are joined
  // whatever separates them ("4111 and 1111 and …", "4111.....1111") and every 13–19 digit window is checked.
  const runs = folded.match(/[0-9]+/g) ?? [];
  if (cardWord || runs.filter((r) => r.length === 4).length >= 3) {
    const all = runs.join('');
    for (let a = 0; a + 13 <= all.length; a += 1) for (let len = 13; len <= 19 && a + len <= all.length; len += 1) if (luhn(all.slice(a, a + len))) return true;
  }
  for (const m of folded.matchAll(DIGIT_GROUPS)) {
    const groups = m[0].split(/[^\p{L}\p{N}]+/u);
    if (cardWord) {
      const all = groups.join('');
      for (let a = 0; a + 13 <= all.length; a += 1) for (let len = 13; len <= 19 && a + len <= all.length; len += 1) if (luhn(all.slice(a, a + len))) return true;
    }
    for (let a = 0; a < groups.length; a += 1) {
      let d = '';
      for (let b = a; b < groups.length && d.length < 19; b += 1) {
        d += groups[b];
        if (d.length >= 13 && d.length <= 19 && luhn(d)) return true;
      }
    }
  }
  return false;
}

/**
 * CMD-5: does a question (the AI's ask_user) ask the user for a password, PIN, code, card, UPI or
 * bank detail? Such a question is never shown; the task stops instead (SAFE-4). Postal "PIN code" is fine.
 */
export function asksForSecret(text: string): boolean {
  const f = foldLabel(text);
  return (
    STRICT_PIN.test(f) ||
    SECRET_FIELD.test(f.replace(POSTAL_PIN, ' ')) ||
    // Review M6-round1 SHOULD-4: "the code", "the 6 digit number from the SMS", "the verification number".
    /\b(code|codes|secret|passphrase)\b|\b\d+[ -]?digits?\b|\b(number|digits)\b.{0,30}\b(sms|text message|message|sent to you|received|you got)\b|\bverification number\b|कोड/.test(f.replace(POSTAL_PIN, ' '))
  );
}

/**
 * QA round 1 (QA1-02): bank / card details and passwords written out in a sentence. Same patterns in Kotlin
 * (SecretGuard.kt); input is folded (lower case, digits 0-9). Ordinary numbers in ordinary messages are fine:
 * each rule needs its context word (cvv / account / a/c / खाता / password …) right next to the value.
 */
/** "CVV 123", "cvv123" (glued), "CVV: 1 2 3" (spaced digits), "cvc-123", "sec code 123", "123 is my CVV" (QA fix round 2, MUST-4). */
const CVV_TEXT =
  /(^|[^a-z])(cvv2?|cvc2?|cvn|csc|c\.? ?v\.? ?v\.?|c\.? ?v\.? ?c\.?|card verification( value| code)?|security code|sec code)[^0-9]{0,15}[0-9]([ -]?[0-9]){2,3}(?![0-9])|(^|[^0-9])[0-9]([ -]?[0-9]){2,3}[^0-9]{0,12}\b(cvv2?|cvc2?|cvn|csc)\b/;
/**
 * "account number 123456789012", "A/c no. 1234 5678 9012", "ac no …", "खाता संख्या 123456789"; the run must have 9–18
 * digits, also next to "IFSC". QA fix round 3 (review MUST-3): any such run is refused unless a phone word sits
 * directly before it; references and 10-digit numbers starting 6–9 are refused too (false refusals are fine).
 */
const ACCOUNT_BEFORE = /(\b(account|acct|acc|a ?\/ ?c|ac (no|num|number)|khata|ifsc|bank( (no|num|number|account|a ?\/ ?c))?|sbi|hdfc|icici|axis|kotak|pnb|bob|canara|union bank|idfc|yes bank|indusind|federal|boi|iob|uco|bank of baroda|bank of india|central bank)\b|खाता)(?<gap>[^0-9]{0,25})(?<run>[0-9][0-9 -]{7,24}[0-9])/g;
const ACCOUNT_AFTER = /(?<run>[0-9][0-9 -]{7,24}[0-9])(?<gap>[^0-9]{0,12})(\b(account (number|no)|acct|a ?\/ ?c|ac no|ifsc)\b|खाता)/g;
/** QA fix round 3 (review MUST-3): the only exception — a phone word directly before the number ("Account manager phone 9876543210"). */
const IFSC_IN_TEXT = /(^|[^a-z0-9])[a-z]{4}0[a-z0-9]{6}(?![a-z0-9])/;
const IFSC_ANY = /\b[a-z]{4}0[a-z0-9]{6}\b/g;
const ACCOUNT_SKIP = /\b(phone|mobile|call|whatsapp)( (no|number|num))?\.?[\s:#+-]*$/;
/**
 * "my password is hunter2", "pwd: x", "pw: x", "pass: x", "wifi password sunshine99", "password hunter2",
 * "Password - x", "mera password hunter2 hai", "पासवर्ड है abc", "पासवर्ड hunter2 है" — not "password is wrong",
 * "password hai kya?" (QA fix round 2, SHOULD-1).
 */
const PW_EXCL =
  'wrong|incorrect|weak|strong|expired|changed|reset|same|correct|required|not|too|invalid|case|stolen|leaked|hacked|compromised|forgotten|lost|saved|set|updated|shown|hidden|empty|blank|secure|safe|long|short|easy|hard|yaad|nahi|galat|sahi|badal|the|a|an|my|your|kya|na|pata|toh|to|bhi|kaun|kahan|change|manager|protected|policy|field|box';
const PASSWORD_TEXT = new RegExp(
  [
    String.raw`\b(password|passphrase|passcode|passwd|pwd|pass word|pw)\s?(is\b|=|:|hai\b)\s?(?!(${PW_EXCL})\b)[^\s.,!?]`,
    String.raw`\bpass\s?(=|:)\s?(?!(${PW_EXCL})\b)[^\s.,!?]`,
    String.raw`\b(wifi|wi-fi|wlan|router) pass\s(is\b|hai\b)\s?(?!(${PW_EXCL})\b)[^\s.,!?]`,
    String.raw`\b(password|passphrase|passcode|passwd|pwd|pw)\s[-–]\s(?!(${PW_EXCL})\b)[^\s.,!?]`,
    String.raw`\b(password|passphrase|passcode|passwd|pwd)\s(?!(${PW_EXCL})\b)\S+\s(hai\b|है)`,
    String.raw`\b(password|passphrase|passwd|pwd|pw)\s(?!(${PW_EXCL})\b)(?=\S*[0-9])(?=\S*[a-z])[^\s.,!?]+`,
    String.raw`\b(password|passphrase|passcode|passwd|pwd|pw)\b(\s\S+){1,3}\s(is\b|hai\b|=|:)\s?(?!(${PW_EXCL})\b)[^\s.,!?]`,
    String.raw`\bpass\s(is\s|=\s?|:\s?)?(?!(${PW_EXCL})\b)(?=\S*[0-9])(?=\S*[a-z])[^\s.,!?]+`,
    String.raw`पासवर्ड\s?(है|:|=)\s?(?!क्या|नहीं|पता)\S`,
    String.raw`पासवर्ड\s(?!क्या|नहीं|पता)\S+\s(है)`,
  ].join('|'),
);

const looksLikeAccount = (run: string, gap: string) => {
  const d = run.replace(/[^0-9]/g, '');
  // Pre-GO polish (review SHOULD-2): skipped only when the number is phone-shaped (10 digits, or 12 starting 91) AND a
  // phone word sits directly before it.
  const phoneShaped = d.length === 10 || (d.length === 12 && d.startsWith('91'));
  return d.length >= 9 && d.length <= 18 && !(phoneShaped && ACCOUNT_SKIP.test(gap));
};

/** QA1-02: a CVV, a bank account number or a password written out in [text]. */
/** QA2-04: an MPIN / TPIN / UPI PIN / ATM PIN value written out ("MPIN 482913", "my mpin is 4821"). */
const PIN_TEXT = /\b(m-?pin|t-?pin|upi pin|atm pin|login pin|app pin|transaction pin|txn pin)\b[^0-9]{0,12}[0-9]([ -]?[0-9]){3,5}(?![0-9])/;

export function containsBankOrPassword(text: string): 'cvv' | 'account' | 'password' | 'pin' | null {
  const f0 = foldLabel(foldDigits(text));
  if (CVV_TEXT.test(f0)) return 'cvv';
  if (PIN_TEXT.test(f0)) return 'pin';
  // Pre-GO polish: an IFSC code inside a sentence is a bank detail; it is replaced by the word "ifsc" before digit
  // runs are matched, so its own digits cannot merge with the account number.
  if (IFSC_IN_TEXT.test(f0)) return 'account';
  const f = f0.replace(IFSC_ANY, ' ifsc ');
  for (const r of [ACCOUNT_BEFORE, ACCOUNT_AFTER]) {
    for (const m of f.matchAll(r)) {
      if (looksLikeAccount(m.groups!.run!, m.groups!.gap!)) return 'account';
    }
  }
  if (PASSWORD_TEXT.test(f)) return 'password';
  return null;
}

/**
 * Why typing [text] into a field labelled [fieldLabel] (its id, description, hint) is refused,
 * or null when it is fine. M5 round 2: codes and card numbers INSIDE a sentence are refused too
 * ("My OTP is 482913", "Card 4111 1111 1111 1111"); a plain number in a search, PIN-code, amount or
 * phone field is fine ("2024", "110001").
 */
export function typingRefusal(fieldLabel: string, text: string): string | null {
  const field = foldLabel(fieldLabel.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.:/-]+/g, ' '));
  // Round 5: "UPI PIN code" / "ATM PIN" are secrets even though "pin code" alone is a postal code.
  if (STRICT_PIN.test(field) || SECRET_FIELD.test(field.replace(POSTAL_PIN, ' '))) {
    return 'This field is for a password, code, card, UPI or bank detail. Those are never typed by the assistant.';
  }
  const t = foldDigits(text.trim());
  // Round 4 (review M5-round3 SHOULD-3): a code typed as 4–5 single digits ("4 8 2 9"), in any field.
  if (/^[0-9](?:[ -][0-9]){3,4}$/.test(t)) return 'That looks like a one-time code. Codes are never typed by the assistant.';
  if (containsCardNumber(t)) return 'That contains a card number. Card details are never typed.';
  if (!plainNumberIsFine(field, t)) {
    if (ONLY_CODE.test(t) || /^[0-9]{4,5}$/.test(t) || redactCodes(t) !== t) {
      return 'That looks like (or contains) a one-time code. Codes are never typed by the assistant.';
    }
  }
  if (/^[a-z0-9._-]{2,}@[a-z]{2,}$/i.test(t) || /(^|\s)[a-z0-9._-]{2,}@[a-z]{2,}(?=\s|$|[,!?])/i.test(t)) {
    return 'That looks like a UPI ID. Payment details are never typed.';
  }
  if (/^[a-z]{4}0[a-z0-9]{6}$/i.test(t)) return 'That looks like a bank IFSC code. Bank details are never typed.';
  // QA round 1 (QA1-02): CVV, bank account numbers and passwords inside a sentence.
  const secret = containsBankOrPassword(t);
  if (secret === 'cvv') return 'That contains a card security code (CVV). Card details are never typed.';
  if (secret === 'account') return 'That contains a bank account number. Bank details are never typed.';
  if (secret === 'password') return 'That contains a password. Passwords are never typed by the assistant.';
  if (secret === 'pin') return 'That contains a PIN. PINs are never typed by the assistant.';
  return null;
}
