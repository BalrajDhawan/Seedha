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
 *    or an IFSC code, or when the field is for a password, PIN, OTP, card number, CVV, expiry,
 *    UPI ID / VPA, bank account number or IFSC. (Password fields are also refused by flag.)
 */
export const CODE_HIDDEN = '[code hidden]';

/** Devanagari digits (०–९) become ASCII before any code or card check (review M5-round1 MUST-4). */
export function foldDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x0966 + 48));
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
const CARD_RUN = /[0-9](?:[ -]?[0-9]){12,18}/g;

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

/** True when the text contains a Luhn-valid run of 13–19 digits (spaces / hyphens allowed). */
export function containsCardNumber(text: string): boolean {
  for (const m of foldDigits(text).matchAll(CARD_RUN)) {
    const d = m[0].replace(/[ -]/g, '');
    if (d.length >= 13 && d.length <= 19 && luhn(d)) return true;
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
  return null;
}
