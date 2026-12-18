import type { AiCallRecord, TaskResult } from '../agent/loop';
import { QUICK_ACTION_TOOLS } from '../agent/tools';
import { isPaymentCommand } from '../agent/safety/money';
import { redact } from '../debug/redact';

/**
 * ANL-1: the rows sent to the server for one task — counts and names only. Built here (pure, unit-tested)
 * so it is easy to check what leaves the phone:
 *  - never: screen text, the AI's messages or summary, recipient names, messages, codes, money amounts,
 *    keys, the arguments of any tool (they can hold names, text and numbers);
 *  - the command text only when the user switched on "Help improve" — and even then with every number
 *    (codes, amounts, phone numbers) and e-mail / UPI-style address blanked; a payment command (refused
 *    anyway) is never sent. The server drops command text without the opt-in too (trigger).
 */
export type TaskRow = {
  id: string;
  user_id: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | TaskResult['status'];
  failure_category: string | null;
  steps: number;
  duration_ms: number | null;
  input_tokens: number;
  output_tokens: number;
  provider: string | null;
  model: string | null;
  quick_action: string | null;
  app_packages: string[];
  app_version: string | null;
  prompt_version: string | null;
  command_text: string | null;
};

export type AiCallRow = {
  id: string;
  task_id: string;
  user_id: string;
  created_at: string;
  provider: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  latency_ms: number;
};

const QUICK_ACTIONS = new Set(QUICK_ACTION_TOOLS.map((t) => t.name));
/** An Android package name, nothing else (never free text). */
const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;
const SHORT_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;
const MAX_PACKAGES = 20;

const iso = (t: number) => new Date(t).toISOString();
const int = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 2_000_000_000) : 0);
const shortId = (s: string | null | undefined, max: number) => (s && SHORT_ID.test(s) ? s.slice(0, max) : null);

/** The quick action(s) the agent used, in order (first one goes in `quick_action`). */
export function quickActionsUsed(r: Pick<TaskResult, 'steps'>): string[] {
  const seen: string[] = [];
  for (const s of r.steps) if (QUICK_ACTIONS.has(s.tool) && !seen.includes(s.tool)) seen.push(s.tool);
  return seen;
}

/** The apps the agent actually saw during the task (package names only), without the assistant's own app. */
export function appPackagesTouched(r: Pick<TaskResult, 'steps' | 'finalPkg'>, ownPackage: string): string[] {
  const out: string[] = [];
  for (const p of [...r.steps.map((s) => s.screenPkg), r.finalPkg]) {
    if (p && p !== ownPackage && PACKAGE.test(p) && p.length <= 100 && !out.includes(p)) out.push(p);
    if (out.length >= MAX_PACKAGES) break;
  }
  return out;
}

// Digits of the scripts users type in (Latin, Devanagari, Gurmukhi, Gujarati, Bengali, Tamil, Telugu,
// Kannada, Malayalam, Arabic-Indic, Extended Arabic-Indic, full-width).
const DIGIT = /[0-9०-९੦-੯૦-૯০-৯௦-௯౦-౯೦-೯൦-൯٠-٩۰-۹０-９]/g;
const ADDRESS = /[^\s@]+@[^\s@]+/g;
/** "ravi.k at gmail dot com" — an address spelled out. */
const SPOKEN_ADDRESS = /[^\s]+\s+at\s+[^\s]+(?:\s+dot\s+[^\s]+)+/gi;
/**
 * A command that mentions a secret is never shared, whatever else it says (review M7-round1 SHOULD-3,
 * same spirit as SAFE-4): passwords, PINs, OTPs / codes, CVV, card / account numbers.
 */
const SECRET_WORDS =
  /\b(pass ?words?|passcodes?|pins?|m-?pin|otps?|one[- ]time|codes?|cvv|cvc|verification|secret|security (?:question|answer)|card number|account number|ifsc|aadhaa?r|pan number)\b|पासवर्ड|पिन|ओटीपी|कोड|सीवीवी/i;
/** Number words (English, Hinglish, Hindi): turned into # like digits. "do" / "teen" / "char" are left (ordinary words too). */
const NUMBER_WORD =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|lakhs|crore|crores|million|billion|ek|paanch|panch|chhe|chhah|saat|aath|nau|das|sau|hazaar|hazar|shunya)\b|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|सौ|हज़ार|हजार|लाख|करोड़|शून्य/gi;

/**
 * "Help improve" command text. Names and the words of a message stay (that is what the user agreed to
 * share — the Settings switch and the privacy policy say so). Removed: numbers in digits or words → #,
 * e-mail / UPI-style / spelled-out addresses → [address], keys. Never sent at all: payment commands and
 * commands that mention a secret.
 */
export function scrubCommandText(command: string): string | null {
  const c = command.trim();
  if (!c || isPaymentCommand(c) || SECRET_WORDS.test(c)) return null;
  const out = redact(c)
    .replace(ADDRESS, '[address]')
    .replace(SPOKEN_ADDRESS, '[address]')
    .replace(DIGIT, '#')
    .replace(NUMBER_WORD, '#')
    .replace(/#(?:[\s.,:/-]*#)+/g, '#');
  return out.slice(0, 1000);
}

export type TaskMeta = {
  id: string;
  userId: string;
  startedAt: number;
  provider: string;
  model: string;
  appVersion: string;
  ownPackage: string;
  /** The user's command; only used when `shareCommandText` is true. */
  command: string;
  shareCommandText: boolean;
};

/** The row written when a task starts (status "running"); replaced by the finished row later. */
export function taskStartRow(m: TaskMeta): TaskRow {
  return {
    id: m.id,
    user_id: m.userId,
    started_at: iso(m.startedAt),
    finished_at: null,
    status: 'running',
    failure_category: null,
    steps: 0,
    duration_ms: null,
    input_tokens: 0,
    output_tokens: 0,
    provider: shortId(m.provider, 40),
    model: shortId(m.model, 100),
    quick_action: null,
    app_packages: [],
    app_version: m.appVersion.slice(0, 50) || null,
    prompt_version: null,
    command_text: m.shareCommandText ? scrubCommandText(m.command) : null,
  };
}

/** The finished task: outcome, failure category, steps, duration, real token totals (USE-1), apps, quick action. */
export function taskEndRow(m: TaskMeta, r: TaskResult, finishedAt: number): TaskRow {
  return {
    ...taskStartRow(m),
    finished_at: iso(finishedAt),
    status: r.status,
    failure_category: r.status === 'done' ? null : r.status === 'failed' ? (r.error ?? 'UNKNOWN') : (r.error ?? null),
    steps: int(r.steps.length),
    duration_ms: int(r.durationMs),
    input_tokens: int(r.usage.inputTokens),
    output_tokens: int(r.usage.outputTokens),
    quick_action: quickActionsUsed(r)[0] ?? null,
    app_packages: appPackagesTouched(r, m.ownPackage),
    prompt_version: shortId(r.promptVersion, 60),
  };
}

/** USE-1: one row per AI call of the task (provider, model, the provider's token counts, latency). */
export function aiCallRows(m: Pick<TaskMeta, 'id' | 'userId'>, calls: readonly AiCallRecord[], newId: () => string): AiCallRow[] {
  return calls.flatMap((c) => {
    const provider = shortId(c.provider, 40);
    const model = shortId(c.model, 100);
    if (!provider || !model) return [];
    return [
      {
        id: newId(),
        task_id: m.id,
        user_id: m.userId,
        created_at: iso(c.at),
        provider,
        model,
        input_tokens: int(c.inputTokens),
        output_tokens: int(c.outputTokens),
        latency_ms: int(c.latencyMs),
      },
    ];
  });
}

/** ANL-2 setup funnel: ONB-2 steps reached (once per user). Matches the check constraint in the migration. */
export const SETUP_STEPS = [
  'setup_shown',
  'restricted_settings',
  'accessibility',
  'microphone',
  'notifications',
  'battery',
  'setup_finished',
  'ai_connected',
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type SetupEventRow = { user_id: string; step: SetupStep; created_at: string };
