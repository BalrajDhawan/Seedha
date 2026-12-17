import { redactBareCode, redactCodes, screenHasCodeContext } from './safety/secrets';

/**
 * Compact screen format v1 — exactly what the Kotlin ScreenCompactor emits
 * (modules/seedha-agent/.../screen/CompactScreen.kt) and what harness fixtures use.
 * Short keys on purpose: every character is a token sent to the AI.
 */
export type Flags = string; // subset of "cespk": clickable, editable, scrollable, password, checked (switch/checkbox on)

export type ScreenNode = {
  /** Index for tap/type/scroll on THIS snapshot. */
  i: number;
  id?: string;
  text?: string;
  desc?: string;
  cls?: string;
  /** [left, top, right, bottom] in screen pixels. */
  b: [number, number, number, number];
  f?: Flags;
};

export type ScreenSnapshot = {
  v: 1;
  /** Snapshot id; actions must quote it so stale indexes are rejected. */
  sid: number;
  pkg: string;
  ts: number;
  w: number;
  h: number;
  truncated: boolean;
  nodes: ScreenNode[];
  /**
   * M5: set by the native reader when the app on screen is off-limits and its contents were
   * withheld (no nodes): `payment` (payment / UPI / bank / wallet app, or a payment command), `secret` (SAFE-4 password
   * manager / authenticator), `disabled` (SAFE-5 app target switched off remotely), `money`
   * (money on the screen — payments are paused, owner decision QUESTIONS 16; the task stops).
   */
  blocked?: 'payment' | 'secret' | 'disabled' | 'money';
};

export const hasFlag = (n: ScreenNode, flag: 'c' | 'e' | 's' | 'p' | 'k'): boolean =>
  (n.f ?? '').includes(flag);

export type NodeMatch = {
  text?: string | RegExp;
  desc?: string | RegExp;
  id?: string;
  flag?: 'c' | 'e' | 's' | 'p' | 'k';
};

const matches = (value: string | undefined, m: string | RegExp | undefined): boolean => {
  if (m === undefined) return true;
  if (value === undefined) return false;
  return typeof m === 'string' ? value.toLowerCase().includes(m.toLowerCase()) : m.test(value);
};

/** First node matching every given field (case-insensitive substring for strings). */
export function findNode(screen: ScreenSnapshot, m: NodeMatch): ScreenNode | undefined {
  return screen.nodes.find(
    (n) =>
      matches(n.text, m.text) &&
      matches(n.desc, m.desc) &&
      (m.id === undefined || n.id === m.id) &&
      (m.flag === undefined || hasFlag(n, m.flag)),
  );
}

/**
 * Rough token estimate, same rule as the Kotlin side: ~4 characters per token for ASCII, but
 * ~2 per token for everything else (Devanagari, emoji), which tokenizers split much finer
 * (M5, review M4-round1 SHOULD-7). The provider's real count is logged next to it every step.
 */
export const estimateTokens = (text: string): number => {
  let other = 0;
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) > 127) other += 1;
  return Math.ceil((text.length - other) / 4 + other / 2);
};

/** AGT-5 target: one screen should cost the AI less than this many tokens. */
export const SCREEN_TOKEN_BUDGET = 4000;

/**
 * Removes control characters (C0, DEL, C1) and Unicode line/paragraph separators.
 * Used on values that are NOT JSON-quoted in the model text (class, id, flags, package):
 * a raw newline there could start a fake instruction line (STATUS carried-forward item 2).
 */
export function stripControl(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '');
}

/**
 * Escapes text read from the screen so it can never forge or close the
 * <untrusted_screen> wrapper (AGT-8): & < > become entities, and attribute
 * values also escape double quotes.
 */
export function escapeUntrusted(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const escapeAttr = (value: string): string => escapeUntrusted(stripControl(value)).replace(/"/g, '&quot;');
/** Bare (unquoted) values: no control characters, no spaces, escaped. */
const bare = (value: string): string => escapeUntrusted(stripControl(value)).replace(/\s+/g, '_');

/** One element per line. Free text is JSON-quoted (newlines stay "\n" inside the quotes). */
export function formatNode(n: ScreenNode): string {
  const parts = [`[${n.i}]`];
  if (n.cls) parts.push(bare(n.cls));
  // SAFE-4: one-time codes never reach the AI (the native reader hides them first).
  if (n.text) parts.push(JSON.stringify(escapeUntrusted(redactCodes(n.text))));
  if (n.desc) parts.push(`desc=${JSON.stringify(escapeUntrusted(redactCodes(n.desc)))}`);
  if (n.id) parts.push(`id=${bare(n.id)}`);
  const flags = n.f ? bare(n.f).replace(/[^cesp]/g, '') : '';
  if (flags) parts.push(`{${flags}}`);
  // Spelled out: small models misread a one-letter flag for "switch is on".
  if (n.f?.includes('k')) parts.push('ON');
  return parts.join(' ');
}

const isActionable = (n: ScreenNode): boolean => /[ces]/.test(n.f ?? '');

/**
 * AGT-5 size cap on the JS side (the native side already caps at 300 elements): if the
 * screen text would exceed [budget] tokens, keep every actionable element first (so the
 * AI can still act), then text-only elements in screen order, and mark the screen as
 * truncated. Indexes are unchanged, so taps still address the right element.
 */
export function capScreen(screen: ScreenSnapshot, budget = SCREEN_TOKEN_BUDGET): ScreenSnapshot {
  const overhead = 30; // wrapper lines
  const cost = (n: ScreenNode) => estimateTokens(formatNode(n)) + 1;
  const total = screen.nodes.reduce((sum, n) => sum + cost(n), overhead);
  if (total <= budget) return screen;
  const keep = new Set<number>();
  let used = overhead;
  for (const pass of [isActionable, (n: ScreenNode) => !isActionable(n)]) {
    for (const n of screen.nodes) {
      if (!pass(n)) continue;
      const c = cost(n);
      if (used + c > budget) continue;
      keep.add(n.i);
      used += c;
    }
  }
  return { ...screen, truncated: true, nodes: screen.nodes.filter((n) => keep.has(n.i)) };
}

/**
 * Formats a screen for the AI, wrapped as untrusted data (AGT-8).
 * Every screen-derived value is escaped; free text is JSON-quoted on one line; bare
 * values (class, id, flags, package) lose control characters. So screen text cannot end
 * the block early or start a line that looks like an instruction. The screen is capped
 * to the AGT-5 token budget first.
 */
export function formatScreenForModel(screen: ScreenSnapshot, budget = SCREEN_TOKEN_BUDGET): string {
  // SAFE-4: on a screen that talks about codes, a bare "4829" element is a code too (review M5-round1 MUST-4).
  const ctx = screenHasCodeContext(screen.nodes);
  const hide = (v: string | undefined) => (v === undefined ? v : redactBareCode(v, ctx));
  const s = capScreen({ ...screen, nodes: screen.nodes.map((n) => ({ ...n, text: hide(n.text), desc: hide(n.desc) })) }, budget);
  return [
    `<untrusted_screen app="${escapeAttr(s.pkg)}" sid="${s.sid}"${s.truncated ? ' truncated="true"' : ''}>`,
    ...s.nodes.map(formatNode),
    '</untrusted_screen>',
  ].join('\n');
}
