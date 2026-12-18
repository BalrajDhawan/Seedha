/**
 * CMD-4 entry points (review M6-round1 MUST-1). Any app or web page can open a `<scheme>://` link, so a
 * link alone never makes the app listen, run a task, answer a waiting question or fill the box:
 *  - `voice`: the app's OWN shortcut / "Ask" notification (`?voice=1&t=<token>`, the per-install token
 *    from the native module, which other apps cannot read) → the chat starts listening;
 *  - `assist`: long-press home (`?voice=1&a=<token>`, only handed over while the app is the chosen
 *    assistant) → listens, but what it hears always waits for the user's Start tap;
 *  - `type`: anything else (no or wrong token, other parameters) → the chat opens with the keyboard.
 * The decision is kept in memory for the home screen (`takePendingLaunch`), never in a route parameter,
 * so `<scheme>:///?listen=…` from outside does nothing either. Same for the tutorial's sample command
 * (`setPrefill` / `takePrefill`): only the app itself can fill the command box.
 */
export type LaunchKind = 'voice' | 'assist' | 'type';

const TOKEN = /^[0-9a-f]{32}$/;
const str = (v: unknown) => (typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? (v[0] as string) : undefined);

/** Constant-time compare (tokens are short; this avoids leaking how much matched). */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function classifyLaunch(params: Record<string, unknown>, token: string): LaunchKind {
  if (!TOKEN.test(token) || str(params.voice) !== '1') return 'type';
  const t = str(params.t);
  const a = str(params.a);
  if (t && !a && same(t, token)) return 'voice';
  if (a && !t && same(a, token)) return 'assist';
  return 'type';
}

/** How long a verified launch waits for the home screen to pick it up. */
export const LAUNCH_TTL_MS = 10_000;

let pending: { kind: LaunchKind; at: number } | null = null;
export function setPendingLaunch(kind: LaunchKind, now = Date.now()): void {
  pending = { kind, at: now };
}
/** The launch the `/ask` route verified, once; null if none (e.g. a `?listen=` link from outside). */
export function takePendingLaunch(now = Date.now()): LaunchKind | null {
  const p = pending;
  pending = null;
  return p && now - p.at <= LAUNCH_TTL_MS ? p.kind : null;
}

let prefill: string | null = null;
export function setPrefill(text: string): void {
  prefill = text;
}
export function takePrefill(): string | null {
  const p = prefill;
  prefill = null;
  return p;
}

let nonce = 0;
/** A fresh value for a route parameter that only says "look at the in-memory state now". */
export function nextNonce(): string {
  nonce += 1;
  return `n${nonce}`;
}
