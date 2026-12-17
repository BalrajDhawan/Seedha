import { textsShowMoney } from '../agent/safety/money';
import { CODE_HIDDEN, redactCodes } from '../agent/safety/secrets';

/**
 * CMD-3 + SAFE-4 + the payments pause (QUESTIONS 16): what may be read aloud. Replies can quote the
 * screen (an email summary, U4), so before text-to-speech:
 *  - a sentence that shows money (₹ / Rs / $ / rupees … next to an amount) is replaced by
 *    "I left out an amount of money." — amounts are never spoken;
 *  - one-time codes are never spoken: "[code hidden]" and any code the screen rules would hide
 *    become "a code", and so does any lone 6–8 digit number;
 *  - long replies are cut at 600 characters.
 * The chat still shows the full reply on screen (same text as before M6).
 */
export const MONEY_NOT_READ = 'I left out an amount of money.';
const MAX_SPOKEN = 600;

export function speakableText(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  // Split after sentence ends (no lookbehind: Hermes), keeping the punctuation with its sentence.
  const pieces = flat.split(/([.!?।]+\s+)/);
  const sentences: string[] = [];
  for (let i = 0; i < pieces.length; i += 2) sentences.push(`${pieces[i] ?? ''}${(pieces[i + 1] ?? '').trim()}`.trim());
  const out: string[] = [];
  for (const s of sentences) {
    if (!s) continue;
    if (textsShowMoney([s])) {
      if (out[out.length - 1] !== MONEY_NOT_READ) out.push(MONEY_NOT_READ);
      continue;
    }
    out.push(
      redactCodes(s)
        .split(CODE_HIDDEN)
        .join('a code')
        .replace(/(^|[^0-9])[0-9]{6,8}(?![0-9])/g, '$1a code'),
    );
  }
  const spoken = out.join(' ');
  return spoken.length > MAX_SPOKEN ? `${spoken.slice(0, MAX_SPOKEN - 1)}…` : spoken;
}
