import type { TaskResult } from '../agent/loop';
import { estimateCost, type CostEstimate, type PriceTable } from './prices';

/**
 * USE-1 / USE-2: the phone's own usage book — tasks and AI tokens per day, per AI provider and model.
 * Kept ONLY on the phone (AsyncStorage; cleared on sign-out and by "Delete my account"), so the My usage screen works
 * offline and without the server. Only counts: no commands, no screen contents, no app names.
 * Day buckets are kept for 400 days; the all-time totals are kept forever.
 */
export const USAGE_KEY = 'usage.book.v1';
export const KEEP_DAYS = 400;

export type Counts = { tasks: number; done: number; aiCalls: number; inputTokens: number; outputTokens: number };
/** provider → model → counts */
type ByModel = Record<string, Record<string, Counts>>;
export type UsageBook = { v: 1; since: number | null; days: Record<string, ByModel>; total: ByModel };

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

export const emptyCounts = (): Counts => ({ tasks: 0, done: 0, aiCalls: 0, inputTokens: 0, outputTokens: 0 });
export const emptyBook = (): UsageBook => ({ v: 1, since: null, days: {}, total: {} });

/** Local calendar day "YYYY-MM-DD" (the user's own "today"). */
export function dayKey(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const nonNeg = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
const add = (a: Counts, b: Counts): Counts => ({
  tasks: a.tasks + b.tasks,
  done: a.done + b.done,
  aiCalls: a.aiCalls + b.aiCalls,
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
});

function bump(map: ByModel, provider: string, model: string, c: Counts) {
  const p = (map[provider] ??= {});
  p[model] = add(p[model] ?? emptyCounts(), c);
}

export async function loadUsage(store: Store): Promise<UsageBook> {
  try {
    const raw = await store.getItem(USAGE_KEY);
    const b = raw ? (JSON.parse(raw) as UsageBook) : null;
    return b && b.v === 1 && typeof b.days === 'object' && typeof b.total === 'object' ? b : emptyBook();
  } catch {
    return emptyBook();
  }
}

/**
 * Adds one finished task. The task counts for the provider/model it ran with; its tokens are split by the
 * provider/model of each AI call (the real numbers the provider reported, USE-1).
 */
export function addTask(book: UsageBook, r: Pick<TaskResult, 'status' | 'aiCalls'>, ai: { provider: string; model: string }, at: number): UsageBook {
  const next: UsageBook = JSON.parse(JSON.stringify(book)) as UsageBook;
  const day = dayKey(at);
  const today = (next.days[day] ??= {});
  const task: Counts = { ...emptyCounts(), tasks: 1, done: r.status === 'done' ? 1 : 0 };
  bump(today, ai.provider, ai.model, task);
  bump(next.total, ai.provider, ai.model, task);
  for (const c of r.aiCalls) {
    const call: Counts = { ...emptyCounts(), aiCalls: 1, inputTokens: nonNeg(c.inputTokens), outputTokens: nonNeg(c.outputTokens) };
    bump(today, c.provider, c.model, call);
    bump(next.total, c.provider, c.model, call);
  }
  next.since ??= at;
  // Forget day buckets older than KEEP_DAYS (all-time totals stay).
  const oldest = dayKey(at - KEEP_DAYS * 86_400_000);
  for (const d of Object.keys(next.days)) if (d < oldest) delete next.days[d];
  return next;
}

/** Forgets the usage book (sign-out; "Delete my account" clears all of AsyncStorage anyway). */
export async function clearUsage(store: Pick<Store, 'setItem'> & { removeItem?(k: string): Promise<void> }): Promise<void> {
  if (store.removeItem) await store.removeItem(USAGE_KEY);
  else await store.setItem(USAGE_KEY, JSON.stringify(emptyBook()));
}

/** Records a finished task. Never throws: usage counting must never affect a task. */
export async function recordTaskUsage(store: Store, r: Pick<TaskResult, 'status' | 'aiCalls'>, ai: { provider: string; model: string }, at = Date.now()): Promise<void> {
  try {
    await store.setItem(USAGE_KEY, JSON.stringify(addTask(await loadUsage(store), r, ai, at)));
  } catch {
    // ignore
  }
}

export type ProviderUsage = { provider: string; counts: Counts; cost: CostEstimate; models: { model: string; counts: Counts; cost: CostEstimate }[] };
export type PeriodUsage = { counts: Counts; providers: ProviderUsage[] };
export type UsageSummary = { today: PeriodUsage; week: PeriodUsage; all: PeriodUsage; since: number | null };

function period(maps: ByModel[], prices: PriceTable): PeriodUsage {
  const merged: ByModel = {};
  for (const m of maps) for (const [p, models] of Object.entries(m)) for (const [model, c] of Object.entries(models)) bump(merged, p, model, c);
  let counts = emptyCounts();
  const providers: ProviderUsage[] = Object.entries(merged).map(([provider, models]) => {
    let pc = emptyCounts();
    const rows = Object.entries(models).map(([model, c]) => {
      pc = add(pc, c);
      return { model, counts: c, cost: estimateCost(prices, provider, model, c.inputTokens, c.outputTokens) };
    });
    counts = add(counts, pc);
    return { provider, counts: pc, cost: sumCosts(rows.map((r) => r.cost)), models: rows.sort((a, b) => b.counts.inputTokens - a.counts.inputTokens) };
  });
  providers.sort((a, b) => b.counts.tasks - a.counts.tasks || b.counts.inputTokens - a.counts.inputTokens);
  return { counts, providers };
}

/** A provider's estimate = sum of its models; "unknown" if no model has a price, "plan" if all are plan. */
export function sumCosts(costs: CostEstimate[]): CostEstimate {
  const amounts = costs.filter((c): c is Extract<CostEstimate, { kind: 'amount' }> => c.kind === 'amount');
  if (amounts.length) return { kind: 'amount', amount: amounts.reduce((s, c) => s + c.amount, 0), currency: amounts[0]!.currency };
  if (costs.length && costs.every((c) => c.kind === 'plan')) return { kind: 'plan' };
  return { kind: 'unknown' };
}

/** Today, the last 7 days (today included) and all time. */
export function summarize(book: UsageBook, prices: PriceTable, now = Date.now()): UsageSummary {
  const week: ByModel[] = [];
  for (let i = 0; i < 7; i += 1) {
    // Calendar arithmetic (not i × 24 h), so a daylight-saving change never skips or repeats a day.
    const t = new Date(now);
    t.setDate(t.getDate() - i);
    const d = book.days[dayKey(t.getTime())];
    if (d) week.push(d);
  }
  const today = book.days[dayKey(now)];
  return { today: period(today ? [today] : [], prices), week: period(week, prices), all: period([book.total], prices), since: book.since };
}
