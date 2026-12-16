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

const CODE_WORDS =
  /\b(otp|one[- ]time|verification|verify|passcode|security code|login code|auth(entication)? code|2fa|code)\b|ओटीपी|कोड|सत्यापन/;
// A 4–8 digit group (or 3-4 + space/hyphen + 3-4), not touching other digits. No lookbehind (Hermes).
const CODE_GROUP = /(^|[^0-9])([0-9]{3,4}[ -][0-9]{3,4}|[0-9]{4,8})(?![0-9])/g;
const ONLY_CODE = /^\s*([0-9]{6,8}|[0-9]{3,4}[ -][0-9]{3,4})\s*$/;

/** Hides one-time codes in a piece of screen text (see above). */
export function redactCodes(text: string): string {
  if (ONLY_CODE.test(text)) return CODE_HIDDEN;
  if (!CODE_WORDS.test(foldLabel(text))) return text;
  return text.replace(CODE_GROUP, (_m, pre: string) => `${pre}${CODE_HIDDEN}`);
}

const SECRET_FIELD =
  /\b(password|passcode|passwd|pin|mpin|upi pin|otp|one[- ]time|verification code|security code|cvv|cvc|card number|card no|debit card|credit card|expiry|expiration|valid thru|mm ?\/ ?yy|upi id|vpa|account number|account no|acc no|ifsc|routing number|iban|swift)\b|पासवर्ड|पिन|ओटीपी|कार्ड/;
const POSTAL_PIN = /\bpin ?code\b|\bpincode\b/;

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
 * Why typing [text] into a field labelled [fieldLabel] (its id, description, hint) is refused,
 * or null when it is fine.
 */
export function typingRefusal(fieldLabel: string, text: string): string | null {
  const field = foldLabel(fieldLabel.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_.:/-]+/g, ' '));
  if (SECRET_FIELD.test(field.replace(POSTAL_PIN, ' '))) {
    return 'This field is for a password, code, card, UPI or bank detail. Those are never typed by the assistant.';
  }
  const t = text.trim();
  if (ONLY_CODE.test(t) || /^[0-9]{4,5}$/.test(t)) return 'That looks like a one-time code. Codes are never typed by the assistant.';
  const digits = t.replace(/[ -]/g, '');
  if (/^[0-9 -]+$/.test(t) && /^[0-9]{13,19}$/.test(digits) && luhn(digits)) return 'That looks like a card number. Card details are never typed.';
  if (/^[a-z0-9._-]{2,}@[a-z]{2,}$/i.test(t)) return 'That looks like a UPI ID. Payment details are never typed.';
  if (/^[a-z]{4}0[a-z0-9]{6}$/i.test(t)) return 'That looks like a bank IFSC code. Bank details are never typed.';
  return null;
}
