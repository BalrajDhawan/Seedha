import type { TaskResult, TaskStatus } from './loop';

/**
 * Task history shown on the home screen (AGT-7: "posts the summary to the chat").
 * Kept ONLY on the phone (AsyncStorage, wiped by "Delete my account"): command, status,
 * summary and time — never screen contents. The full chat (CMD-1) comes in M6.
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
  };
  const next = [item, ...(await loadHistory(store))].slice(0, HISTORY_MAX);
  await store.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}
