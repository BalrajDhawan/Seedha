import { toActivity, type ActivityAction } from './activity';
import type { TaskResult, TaskStatus } from './loop';

/**
 * Task history shown on the home screen (AGT-7: "posts the summary to the chat") and the
 * activity log (SAFE-6: every action of the last 50 tasks, Settings → Activity log).
 * Kept ONLY on the phone (AsyncStorage, wiped by "Delete my account", never uploaded): command,
 * status, summary, time and the actions — never screen contents. The full chat (CMD-1) is M6.
 */
export const HISTORY_KEY = 'agent.history.v1';
export const HISTORY_MAX = 50;

export type HistoryItem = {
  id: string;
  command: string;
  status: TaskStatus;
  summary: string;
  error?: string;
  steps: number;
  at: number;
  /** SAFE-6: what the agent did, one line per step (missing in tasks saved before M5). */
  actions?: ActivityAction[];
};

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

export async function loadHistory(store: Store): Promise<HistoryItem[]> {
  try {
    const raw = await store.getItem(HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as HistoryItem[]).slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

export async function addToHistory(store: Store, command: string, r: TaskResult, at = Date.now()): Promise<HistoryItem[]> {
  const item: HistoryItem = {
    id: `${at}-${Math.random().toString(36).slice(2, 8)}`,
    command: command.slice(0, 500),
    status: r.status,
    summary: r.summary.slice(0, 1000),
    error: r.error,
    steps: r.steps.length,
    at,
    actions: toActivity(r.steps),
  };
  const next = [item, ...(await loadHistory(store))].slice(0, HISTORY_MAX);
  await store.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

/** SAFE-6: the user can clear the log (also cleared with the account). */
export async function clearHistory(store: Store): Promise<void> {
  await store.setItem(HISTORY_KEY, JSON.stringify([]));
}
