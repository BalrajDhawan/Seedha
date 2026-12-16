/**
 * Compact screen format v1 — exactly what the Kotlin ScreenCompactor emits
 * (modules/seedha-agent/.../screen/CompactScreen.kt) and what harness fixtures use.
 * Short keys on purpose: every character is a token sent to the AI.
 */
export type Flags = string; // subset of "cesp": clickable, editable, scrollable, password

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
};

export const hasFlag = (n: ScreenNode, flag: 'c' | 'e' | 's' | 'p'): boolean =>
  (n.f ?? '').includes(flag);

export type NodeMatch = {
  text?: string | RegExp;
  desc?: string | RegExp;
  id?: string;
  flag?: 'c' | 'e' | 's' | 'p';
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

/** Rough token estimate (~4 chars per token), same rule as the Kotlin side. */
export const estimateTokens = (json: string): number => Math.ceil(json.length / 4);

/**
 * Formats a screen for the AI, wrapped as untrusted data (AGT-8 groundwork; M4 completes it).
 * One element per line keeps it compact and readable.
 */
export function formatScreenForModel(screen: ScreenSnapshot): string {
  const lines = screen.nodes.map((n) => {
    const parts = [`[${n.i}]`];
    if (n.cls) parts.push(n.cls);
    if (n.text) parts.push(JSON.stringify(n.text));
    if (n.desc) parts.push(`desc=${JSON.stringify(n.desc)}`);
    if (n.id) parts.push(`id=${n.id}`);
    if (n.f) parts.push(`{${n.f}}`);
    return parts.join(' ');
  });
  return [
    `<untrusted_screen app="${screen.pkg}" sid="${screen.sid}"${screen.truncated ? ' truncated="true"' : ''}>`,
    ...lines,
    '</untrusted_screen>',
  ].join('\n');
}
