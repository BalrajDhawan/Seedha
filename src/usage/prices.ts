/**
 * USE-2: AI provider token prices, used ONLY for the rough "what your AI provider may charge you"
 * estimate on the My usage screen. This is not app pricing: the app is free and never charges anyone
 * (see DECISIONS.md, M7). Prices come from remote config `price_table` (validated here, so a typo can
 * only drop a price, never break the screen) on top of the built-in rough defaults below.
 *
 * Shape (prices per 1 million tokens):
 *   { "currency": "USD", "as_of": "2026-12",
 *     "providers": { "gemini": { "default": { "input": 0.1, "output": 0.4 },
 *                                "models": { "gemini-3.5-flash": { "input": 0.3, "output": 2.5 } } },
 *                    "chatgpt": { "included_in_plan": true } } }
 */
export type ModelPrice = { input: number; output: number };
export type ProviderPrices = { default?: ModelPrice; models: Record<string, ModelPrice>; includedInPlan: boolean };
export type PriceTable = {
  currency: string;
  asOf: string | null;
  /** Free-text label from the server, e.g. "Rough estimates, not verified" (QUESTIONS 21). */
  note: string | null;
  providers: Record<string, ProviderPrices>;
};

/**
 * Rough built-in defaults (USD per million tokens) — ESTIMATES, not verified (QUESTIONS 21, owner to check later) for the default model family of each provider.
 * They are deliberately round numbers and marked "rough" on screen; the owner keeps the real list
 * prices in remote config (QUESTIONS 21).
 */
export const DEFAULT_PRICE_TABLE: PriceTable = {
  currency: 'USD',
  asOf: null,
  note: 'Rough estimates, not verified against the providers\' price pages (QUESTIONS 21).',
  providers: {
    gemini: { default: { input: 0.1, output: 0.4 }, models: {}, includedInPlan: false },
    openai: { default: { input: 0.25, output: 2 }, models: {}, includedInPlan: false },
    anthropic: { default: { input: 1, output: 5 }, models: {}, includedInPlan: false },
    // "Continue with ChatGPT" uses the user's ChatGPT plan: no per-token charge.
    chatgpt: { models: {}, includedInPlan: true },
  },
};

const MAX_PRICE = 1000;
const PROVIDER_KEY = /^[a-z][a-z0-9_]{0,39}$/;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function price(v: unknown): ModelPrice | undefined {
  if (!isObj(v)) return undefined;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_PRICE;
  return ok(v.input) && ok(v.output) ? { input: v.input, output: v.output } : undefined;
}

/** Validates a remote `price_table` and lays it over the defaults. Anything malformed is ignored. */
export function sanitizePriceTable(raw: unknown, base: PriceTable = DEFAULT_PRICE_TABLE): PriceTable {
  const out: PriceTable = {
    currency: base.currency,
    asOf: base.asOf,
    note: base.note,
    providers: Object.fromEntries(Object.entries(base.providers).map(([k, p]) => [k, { ...p, models: { ...p.models } }])),
  };
  if (!isObj(raw)) return out;
  // A server table in another currency replaces the defaults entirely (no mixing of currencies).
  if (typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency) && raw.currency !== out.currency) {
    out.currency = raw.currency;
    out.providers = {};
  }
  if (typeof raw.note === 'string' && raw.note.length <= 200) out.note = raw.note;
  if (typeof raw.as_of === 'string' && /^[0-9A-Za-z -]{1,20}$/.test(raw.as_of)) out.asOf = raw.as_of;
  if (!isObj(raw.providers)) return out;
  for (const [key, v] of Object.entries(raw.providers).slice(0, 50)) {
    if (!PROVIDER_KEY.test(key) || !isObj(v)) continue;
    const p: ProviderPrices = out.providers[key] ?? { models: {}, includedInPlan: false };
    const d = price(v.default);
    if (d) p.default = d;
    if (isObj(v.models)) {
      for (const [m, mp] of Object.entries(v.models).slice(0, 50)) {
        const ok = price(mp);
        if (ok && MODEL_ID.test(m)) p.models[m] = ok;
      }
    }
    if (typeof v.included_in_plan === 'boolean') p.includedInPlan = v.included_in_plan;
    out.providers[key] = p;
  }
  return out;
}

export type CostEstimate =
  | { kind: 'amount'; amount: number; currency: string }
  /** Paid through the user's plan (ChatGPT): no per-token charge. */
  | { kind: 'plan' }
  /** No price known for this provider/model (e.g. the practice AI). */
  | { kind: 'unknown' };

/** Rough estimate for one provider + model: tokens ÷ 1 million × list price. */
export function estimateCost(table: PriceTable, provider: string, model: string, inputTokens: number, outputTokens: number): CostEstimate {
  const p = table.providers[provider];
  if (!p) return { kind: 'unknown' };
  if (p.includedInPlan) return { kind: 'plan' };
  const mp = p.models[model] ?? p.default;
  if (!mp) return { kind: 'unknown' };
  return { kind: 'amount', amount: (inputTokens * mp.input + outputTokens * mp.output) / 1_000_000, currency: table.currency };
}

const SYMBOLS: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥' };

/** "about $0.42", "less than $0.01", "about ₹12.50". Always says it is approximate. */
export function formatEstimate(e: CostEstimate): string {
  if (e.kind === 'plan') return 'included in your plan';
  if (e.kind === 'unknown') return 'no price known';
  const sym = SYMBOLS[e.currency] ?? `${e.currency} `;
  if (e.amount === 0) return `${sym}0`;
  if (e.amount < 0.01) return `less than ${sym}0.01`;
  return `about ${sym}${e.amount < 100 ? e.amount.toFixed(2) : Math.round(e.amount).toString()}`;
}
