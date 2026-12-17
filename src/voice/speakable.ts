import { textsShowMoney } from '../agent/safety/money';
import { CODE_HIDDEN, foldDigits, redactCodes } from '../agent/safety/secrets';

/**
 * CMD-3 + SAFE-4 + the payments pause (QUESTIONS 16): what may be read aloud. Replies can quote the
 * screen (an email summary, U4), so before text-to-speech:
 *  - money is never spoken. The WHOLE reply is checked first; then each sentence and each pair of
 *    neighbouring sentences (so money split by a sentence break is still found). Abbreviation dots
 *    ("Rs.", "No.", "Mr.") never end a sentence. A sentence (or pair) that shows money becomes
 *    "I left out an amount of money."; if the whole reply shows money but no part of it does on its
 *    own, nothing but that sentence is spoken. Amounts written as words ("five hundred rupees",
 *    "पांच सौ रुपये") count as money (same rule as the screen check, src/agent/guards.ts).
 *  - one-time codes, card numbers (13–19 digits, spaced or not), UPI IDs, IFSC codes and any lone
 *    6–8 digit number become "a code";
 *  - long replies are cut at 600 characters.
 * The chat still shows the full reply on screen (same text as before M6).
 */
export const MONEY_NOT_READ = 'I left out an amount of money.';
const MAX_SPOKEN = 600;

/** Dots that do not end a sentence. */
const ABBREV = /\b(rs|no|nos|mr|mrs|ms|dr|st|vs|approx|inr|e\.g|i\.e|etc|sr|jr|ltd|pvt|co|a\/c|acct)\.(?=\s)/gi;
const DOT = '\u2024'; // placeholder for a protected dot (one-dot leader), restored before speaking

function sentences(text: string): string[] {
  const guarded = text.replace(ABBREV, (m) => m.slice(0, -1) + DOT);
  // Split after sentence ends (no lookbehind: Hermes), keeping the punctuation with its sentence.
  const pieces = guarded.split(/([.!?।]+\s+)/);
  const out: string[] = [];
  for (let i = 0; i < pieces.length; i += 2) {
    const s = `${pieces[i] ?? ''}${(pieces[i + 1] ?? '').trim()}`.trim().split(DOT).join('.');
    if (s) out.push(s);
  }
  return out;
}

const money = (s: string) => textsShowMoney([s]);

/** Card numbers, UPI IDs, IFSC codes, codes and lone 6–8 digit numbers → "a code". */
export function hideCodes(sentence: string): string {
  return redactCodes(foldDigits(sentence))
    .split(CODE_HIDDEN)
    .join('a code')
    .replace(/[0-9](?:[ -]?[0-9]){12,18}/g, 'a code')
    .replace(/(^|[\s(:,])[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}(?=$|[\s),!?]|\.(?:\s|$))/gi, '$1a code')
    .replace(/\b[a-z]{4}0[a-z0-9]{6}\b/gi, 'a code')
    .replace(/(^|[^0-9])[0-9]{6,8}(?![0-9])/g, '$1a code');
}

export function speakableText(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const parts = sentences(flat);
  const drop = parts.map((s) => money(s));
  // Money split across a sentence break ("… Rs." + "1,299 …"): drop both neighbours.
  for (let i = 0; i + 1 < parts.length; i += 1) {
    if (!drop[i] && !drop[i + 1] && money(`${parts[i]} ${parts[i + 1]}`)) drop[i] = drop[i + 1] = true;
  }
  // Fail safe: the whole reply shows money but no part was caught — say only that money was left out.
  if (money(flat) && !drop.some(Boolean)) return MONEY_NOT_READ;
  const out: string[] = [];
  parts.forEach((s, i) => {
    if (drop[i]) {
      if (out[out.length - 1] !== MONEY_NOT_READ) out.push(MONEY_NOT_READ);
    } else {
      out.push(hideCodes(s));
    }
  });
  const spoken = out.join(' ');
  return spoken.length > MAX_SPOKEN ? `${spoken.slice(0, MAX_SPOKEN - 1)}…` : spoken;
}
