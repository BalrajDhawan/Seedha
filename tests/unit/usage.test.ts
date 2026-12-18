import { sanitizeConfig } from '../../src/config/remoteConfig';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { DEFAULT_PRICE_TABLE, estimateCost, formatEstimate, sanitizePriceTable } from '../../src/usage/prices';
import { addTask, clearUsage, dayKey, emptyBook, KEEP_DAYS, loadUsage, recordTaskUsage, sumCosts, summarize, USAGE_KEY } from '../../src/usage/store';
import type { AiCallRecord, TaskResult } from '../../src/agent/loop';

/** USE-1 / USE-2: the phone's usage book, the validated price table and the cost estimate. */
const call = (provider: string, model: string, i: number, o: number): AiCallRecord => ({ provider, model, inputTokens: i, outputTokens: o, latencyMs: 10, at: 0 });
const result = (status: TaskResult['status'], aiCalls: AiCallRecord[]): Pick<TaskResult, 'status' | 'aiCalls'> => ({ status, aiCalls });
const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};
const NOON = new Date(2026, 11, 18, 12, 0, 0).getTime();
const daysAgo = (d: number) => {
  const t = new Date(NOON);
  t.setDate(t.getDate() - d);
  return t.getTime();
};

describe('price table (remote config, validated, with defaults)', () => {
  it('ships rough defaults per provider; ChatGPT plan has no per-token price', () => {
    expect(REMOTE_CONFIG_DEFAULTS.price_table).toEqual(DEFAULT_PRICE_TABLE);
    expect(DEFAULT_PRICE_TABLE.providers.gemini!.default).toEqual({ input: 0.1, output: 0.4 });
    expect(DEFAULT_PRICE_TABLE.providers.chatgpt!.includedInPlan).toBe(true);
  });

  it('takes valid server prices per provider and per model, keeps defaults for the rest', () => {
    const t = sanitizePriceTable({
      currency: 'USD',
      as_of: '2026-12',
      providers: { openai: { default: { input: 0.5, output: 4 }, models: { 'gpt-5.6-terra': { input: 2, output: 8 } } }, mistral: { default: { input: 0.2, output: 0.6 } } },
    });
    expect(t.asOf).toBe('2026-12');
    expect(DEFAULT_PRICE_TABLE.note).toMatch(/not verified/);
    expect(sanitizePriceTable({ note: 'Rough estimates, not verified' }).note).toBe('Rough estimates, not verified');
    expect(sanitizePriceTable({ note: 'x'.repeat(500) }).note).toBe(DEFAULT_PRICE_TABLE.note);
    expect(t.providers.openai!.default).toEqual({ input: 0.5, output: 4 });
    expect(t.providers.openai!.models['gpt-5.6-terra']).toEqual({ input: 2, output: 8 });
    expect(t.providers.gemini!.default).toEqual({ input: 0.1, output: 0.4 });
    expect(t.providers.mistral!.default).toEqual({ input: 0.2, output: 0.6 });
  });

  it.each([
    ['not an object', 'cheap'],
    ['negative price', { providers: { gemini: { default: { input: -1, output: 1 } } } }],
    ['price as text', { providers: { gemini: { default: { input: '0.1', output: 1 } } } }],
    ['absurd price', { providers: { gemini: { default: { input: 1e9, output: 1 } } } }],
    ['NaN', { providers: { gemini: { default: { input: Number.NaN, output: 1 } } } }],
    ['bad provider key', { providers: { 'Bad Key!': { default: { input: 1, output: 1 } } } }],
    ['bad model id', { providers: { gemini: { models: { 'a b<script>': { input: 1, output: 1 } } } } }],
    ['bad currency', { currency: 'dollars' }],
  ])('ignores malformed values: %s', (_label, raw) => {
    const t = sanitizePriceTable(raw);
    expect(t.currency).toBe('USD');
    expect(t.providers.gemini!.default).toEqual({ input: 0.1, output: 0.4 });
    expect(Object.keys(t.providers)).toEqual(['gemini', 'openai', 'anthropic', 'chatgpt']);
    expect(t.providers.gemini!.models).toEqual({});
  });

  it('a table in another currency replaces the defaults (no mixed currencies)', () => {
    const t = sanitizePriceTable({ currency: 'INR', providers: { gemini: { default: { input: 8, output: 33 } } } });
    expect(t.currency).toBe('INR');
    expect(Object.keys(t.providers)).toEqual(['gemini']);
  });

  it('remote config runs the price table through the validator', () => {
    const cfg = sanitizeConfig({ price_table: { providers: { gemini: { default: { input: 'x', output: 1 } }, openai: { default: { input: 0.3, output: 3 } } } } });
    expect(cfg.price_table.providers.gemini!.default).toEqual({ input: 0.1, output: 0.4 });
    expect(cfg.price_table.providers.openai!.default).toEqual({ input: 0.3, output: 3 });
    expect(sanitizeConfig({}).price_table).toEqual(DEFAULT_PRICE_TABLE);
    expect(sanitizeConfig({ price_table: [1, 2] }).price_table).toEqual(DEFAULT_PRICE_TABLE);
  });
});

describe('cost estimate', () => {
  it('tokens ÷ 1 million × price; model price before provider default', () => {
    expect(estimateCost(DEFAULT_PRICE_TABLE, 'gemini', 'any', 1_000_000, 1_000_000)).toEqual({ kind: 'amount', amount: 0.5, currency: 'USD' });
    const t = sanitizePriceTable({ providers: { openai: { models: { m1: { input: 10, output: 20 } } } } });
    expect(estimateCost(t, 'openai', 'm1', 100_000, 10_000)).toEqual({ kind: 'amount', amount: 1.2, currency: 'USD' });
    expect(estimateCost(t, 'chatgpt', 'gpt-6.1-sol', 5, 5)).toEqual({ kind: 'plan' });
    expect(estimateCost(t, 'scripted', 'scripted', 5, 5)).toEqual({ kind: 'unknown' });
  });

  it('formats as an approximate amount, never as a charge', () => {
    expect(formatEstimate({ kind: 'amount', amount: 0.4249, currency: 'USD' })).toBe('about $0.42');
    expect(formatEstimate({ kind: 'amount', amount: 0.004, currency: 'USD' })).toBe('less than $0.01');
    expect(formatEstimate({ kind: 'amount', amount: 0, currency: 'USD' })).toBe('$0');
    expect(formatEstimate({ kind: 'amount', amount: 250.4, currency: 'INR' })).toBe('about ₹250');
    expect(formatEstimate({ kind: 'amount', amount: 1, currency: 'CHF' })).toBe('about CHF 1.00');
    expect(formatEstimate({ kind: 'plan' })).toBe('included in your plan');
    expect(formatEstimate({ kind: 'unknown' })).toBe('no price known');
  });

  it('a provider estimate sums its models', () => {
    expect(sumCosts([{ kind: 'amount', amount: 1, currency: 'USD' }, { kind: 'unknown' }, { kind: 'amount', amount: 2, currency: 'USD' }])).toEqual({ kind: 'amount', amount: 3, currency: 'USD' });
    expect(sumCosts([{ kind: 'plan' }, { kind: 'plan' }])).toEqual({ kind: 'plan' });
    expect(sumCosts([])).toEqual({ kind: 'unknown' });
  });
});

describe('usage book (USE-1 totals per task, USE-2 periods)', () => {
  it('counts tasks for the AI they ran with and tokens per AI call', () => {
    let b = emptyBook();
    b = addTask(b, result('done', [call('gemini', 'g1', 1000, 50), call('gemini', 'g1', 1200, 40)]), { provider: 'gemini', model: 'g1' }, NOON);
    b = addTask(b, result('failed', []), { provider: 'gemini', model: 'g1' }, NOON);
    b = addTask(b, result('done', [call('openai', 'o1', 2000, 100)]), { provider: 'openai', model: 'o1' }, NOON);
    const s = summarize(b, DEFAULT_PRICE_TABLE, NOON);
    expect(s.today.counts).toEqual({ tasks: 3, done: 2, aiCalls: 3, inputTokens: 4200, outputTokens: 190 });
    const g = s.today.providers.find((p) => p.provider === 'gemini')!;
    expect(g.counts).toEqual({ tasks: 2, done: 1, aiCalls: 2, inputTokens: 2200, outputTokens: 90 });
    expect(g.cost).toEqual({ kind: 'amount', amount: (2200 * 0.1 + 90 * 0.4) / 1e6, currency: 'USD' });
    expect(s.today.providers[0]!.provider).toBe('gemini'); // most tasks first
    expect(s.since).toBe(NOON);
  });

  it('today / last 7 days / all time', () => {
    let b = emptyBook();
    for (const d of [0, 1, 6, 7, 30]) b = addTask(b, result('done', [call('gemini', 'g', 100, 10)]), { provider: 'gemini', model: 'g' }, daysAgo(d));
    const s = summarize(b, DEFAULT_PRICE_TABLE, NOON);
    expect(s.today.counts.tasks).toBe(1);
    expect(s.week.counts.tasks).toBe(3);
    expect(s.all.counts.tasks).toBe(5);
    expect(s.all.counts.inputTokens).toBe(500);
  });

  it('local calendar days; old day buckets are pruned but all-time stays', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    let b = addTask(emptyBook(), result('done', []), { provider: 'gemini', model: 'g' }, daysAgo(KEEP_DAYS + 5));
    b = addTask(b, result('done', []), { provider: 'gemini', model: 'g' }, NOON);
    expect(Object.keys(b.days)).toEqual([dayKey(NOON)]);
    expect(summarize(b, DEFAULT_PRICE_TABLE, NOON).all.counts.tasks).toBe(2);
  });

  it('ignores impossible token numbers', () => {
    const b = addTask(emptyBook(), result('done', [call('gemini', 'g', -5, Number.NaN)]), { provider: 'gemini', model: 'g' }, NOON);
    expect(summarize(b, DEFAULT_PRICE_TABLE, NOON).today.counts).toMatchObject({ inputTokens: 0, outputTokens: 0, aiCalls: 1 });
  });

  it('stored on the phone, only numbers and AI names; a corrupt book starts fresh; never throws', async () => {
    const store = memStore();
    await recordTaskUsage(store, result('done', [call('gemini', 'g', 10, 1)]), { provider: 'gemini', model: 'g' }, NOON);
    const raw = store.m.get(USAGE_KEY)!;
    expect(raw).not.toMatch(/command|summary|screen|text/i);
    expect((await loadUsage(store)).total.gemini!.g!.tasks).toBe(1);
    store.m.set(USAGE_KEY, '{oops');
    expect(await loadUsage(store)).toEqual(emptyBook());
    const broken = { getItem: async () => null, setItem: async () => Promise.reject(new Error('disk full')) };
    await expect(recordTaskUsage(broken, result('done', []), { provider: 'g', model: 'g' })).resolves.toBeUndefined();
  });

  it('cleared on sign-out (the next account starts from zero)', async () => {
    const store = memStore();
    await recordTaskUsage(store, result('done', []), { provider: 'gemini', model: 'g' }, NOON);
    await clearUsage(store);
    expect(await loadUsage(store)).toEqual(emptyBook());
  });
});
