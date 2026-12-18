import type { AiCallRow, SetupEventRow, TaskRow } from './events';

/**
 * ANL-1: an offline-safe outbox for analytics rows. Rows are saved on the phone first (AsyncStorage) and
 * sent in batches when the phone is online and signed in; failures are retried with back-off. Nothing
 * here can throw into a task: every public method catches everything.
 *
 * Rules:
 *  - a row is only ever sent for the user who created it (another user signing in drops it);
 *  - the user's server-side switches are read before every send: analytics off → everything queued is
 *    dropped; "Help improve" off → command text is removed before sending;
 *  - a task's AI-call rows are sent only after the task row is on the server (RLS needs it);
 *  - the same task is queued once (its finished row replaces the "running" row);
 *  - at most MAX_ITEMS rows wait (oldest dropped), none older than MAX_AGE_MS; a row the server refuses
 *    as invalid (4xx) is dropped, not retried forever.
 */
export const QUEUE_KEY = 'analytics.queue.v1';
export const MAX_ITEMS = 300;
export const MAX_AGE_MS = 7 * 24 * 3_600_000;
export const BASE_BACKOFF_MS = 30_000;
export const MAX_BACKOFF_MS = 30 * 60_000;

type Meta = { key: string; userId: string; createdAt: number; attempts: number; nextAt: number };
export type QueueItem =
  | (Meta & { kind: 'task'; row: TaskRow })
  | (Meta & { kind: 'ai_calls'; taskId: string; rows: AiCallRow[] })
  | (Meta & { kind: 'setup'; row: SetupEventRow });
export type NewItem =
  | { kind: 'task'; userId: string; row: TaskRow }
  | { kind: 'ai_calls'; userId: string; taskId: string; rows: AiCallRow[] }
  | { kind: 'setup'; userId: string; row: SetupEventRow };

/** ok = stored; retry = try again later (offline, 5xx, 401, 429); drop = the server refuses this data. */
export type SendResult = 'ok' | 'retry' | 'drop';
export type Flags = { analyticsEnabled: boolean; shareCommandText: boolean };

export type Sender = {
  currentUserId(): Promise<string | null>;
  /** The signed-in user's switches; null when they cannot be read now (offline). */
  flags(userId: string): Promise<Flags | null>;
  sendTasks(rows: TaskRow[]): Promise<SendResult>;
  sendAiCalls(rows: AiCallRow[]): Promise<SendResult>;
  sendSetup(rows: SetupEventRow[]): Promise<SendResult>;
};

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

/** Maps an HTTP status from the backend to what the queue does next. */
export function resultForStatus(status: number | undefined): SendResult {
  if (status === undefined || status === 0) return 'retry';
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401 || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'drop';
}

const keyOf = (i: NewItem): string => (i.kind === 'task' ? `task:${i.row.id}` : i.kind === 'ai_calls' ? `ai:${i.taskId}` : `setup:${i.row.step}`);

export class AnalyticsQueue {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly deps: {
      store: Store;
      sender: Sender;
      now?: () => number;
      log?: (line: string) => void;
      /** Asks for a flush at a later time (the app uses a timer). */
      schedule?: (delayMs: number) => void;
    },
  ) {}

  private now() {
    return (this.deps.now ?? Date.now)();
  }

  /** Runs one operation at a time, so reads and writes of the stored queue never interleave. */
  private serial<T>(op: () => Promise<T>, fallback: T): Promise<T> {
    const next = this.chain.then(op, op).catch((e: unknown) => {
      this.deps.log?.(`analytics: ${(e as Error)?.message ?? 'error'}`);
      return fallback;
    });
    this.chain = next;
    return next;
  }

  async load(): Promise<QueueItem[]> {
    try {
      const raw = await this.deps.store.getItem(QUEUE_KEY);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(list) ? (list as QueueItem[]) : [];
    } catch {
      return [];
    }
  }

  private save(items: QueueItem[]) {
    return this.deps.store.setItem(QUEUE_KEY, JSON.stringify(items));
  }

  /** Adds (or replaces, same task / same step) a row. Never throws. */
  enqueue(item: NewItem): Promise<void> {
    return this.serial(async () => {
      const now = this.now();
      const key = keyOf(item);
      const items = (await this.load()).filter((i) => i.key !== key);
      items.push({ ...item, key, createdAt: now, attempts: 0, nextAt: now } as QueueItem);
      await this.save(items.slice(-MAX_ITEMS));
    }, undefined);
  }

  /**
   * Sends what is due (with `force`, everything: used at launch, when the app comes back to the front and
   * after sign-in, when the phone is likely online again). Returns how many rows still wait. Never throws.
   */
  flush(force = false): Promise<number> {
    return this.serial(() => this.doFlush(force), -1);
  }

  private async doFlush(force: boolean): Promise<number> {
    const { sender, log } = this.deps;
    const now = this.now();
    let items = (await this.load()).filter((i) => now - i.createdAt < MAX_AGE_MS);
    const uid = await sender.currentUserId();
    if (!uid) {
      await this.save(items);
      return items.length;
    }
    // Rows of another account can never be sent (RLS) — drop them.
    items = items.filter((i) => i.userId === uid);
    const due = (i: QueueItem) => force || i.nextAt <= now;
    if (!items.some(due)) {
      await this.save(items);
      this.scheduleNext(items);
      return items.length;
    }
    const flags = await sender.flags(uid);
    if (!flags) {
      items = items.map((i) => (due(i) ? this.backoff(i, now) : i));
      await this.save(items);
      this.scheduleNext(items);
      return items.length;
    }
    if (!flags.analyticsEnabled) {
      await this.save([]);
      log?.(`analytics: off for this account — ${items.length} rows dropped`);
      return 0;
    }

    const results = new Map<string, SendResult>();
    const send = async <T,>(group: QueueItem[], rowsOf: (i: QueueItem) => T[], fn: (rows: T[]) => Promise<SendResult>) => {
      if (!group.length) return;
      const all = await fn(group.flatMap(rowsOf));
      if (all !== 'drop' || group.length === 1) {
        group.forEach((i) => results.set(i.key, all));
        return;
      }
      // One bad row must not sink the batch: try them one by one.
      for (const i of group) results.set(i.key, await fn(rowsOf(i)));
    };

    const tasks = items.filter((i): i is Extract<QueueItem, { kind: 'task' }> => i.kind === 'task' && due(i));
    await send(tasks, (i) => [withoutCommand((i as Extract<QueueItem, { kind: 'task' }>).row, flags)], (rows) => sender.sendTasks(rows));
    // AI calls only once their task row is on the server (sent now, or earlier).
    const taskWaiting = (id: string) => items.some((i) => i.kind === 'task' && i.row.id === id && results.get(i.key) !== 'ok');
    const calls = items.filter((i): i is Extract<QueueItem, { kind: 'ai_calls' }> => i.kind === 'ai_calls' && due(i) && !taskWaiting(i.taskId));
    await send(calls, (i) => (i as Extract<QueueItem, { kind: 'ai_calls' }>).rows, (rows) => sender.sendAiCalls(rows));
    // The AI calls of a task the server refused can never be stored either.
    for (const i of items) if (i.kind === 'ai_calls' && results.get(`task:${i.taskId}`) === 'drop') results.set(i.key, 'drop');
    const setup = items.filter((i): i is Extract<QueueItem, { kind: 'setup' }> => i.kind === 'setup' && due(i));
    await send(setup, (i) => [(i as Extract<QueueItem, { kind: 'setup' }>).row], (rows) => sender.sendSetup(rows));

    // Merge with rows queued while sending (enqueue waits for this flush, so there are none) and save.
    const left: QueueItem[] = [];
    for (const i of items) {
      const r = results.get(i.key);
      if (r === 'ok' || r === 'drop') {
        if (r === 'drop') log?.(`analytics: ${i.kind} row refused by the server — dropped`);
        continue;
      }
      left.push(r === 'retry' ? this.backoff(i, now) : i);
    }
    // AI calls still waiting for their task are due when the task is (no tight retry loop).
    const taskNext = new Map(left.filter((i) => i.kind === 'task').map((i) => [(i as Extract<QueueItem, { kind: 'task' }>).row.id, i.nextAt]));
    const out = left.map((i) => (i.kind === 'ai_calls' && taskNext.has(i.taskId) ? { ...i, nextAt: Math.max(i.nextAt, taskNext.get(i.taskId)!) } : i));
    await this.save(out);
    this.scheduleNext(out);
    return out.length;
  }

  private backoff<T extends QueueItem>(i: T, now: number): T {
    const attempts = i.attempts + 1;
    return { ...i, attempts, nextAt: now + Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** (attempts - 1)) };
  }

  private scheduleNext(items: QueueItem[]) {
    if (!items.length || !this.deps.schedule) return;
    const next = Math.min(...items.map((i) => i.nextAt));
    this.deps.schedule(Math.max(1_000, next - this.now()));
  }

  /** Forget everything queued (account deleted / signed out of a deleted account). */
  clear(): Promise<void> {
    return this.serial(() => this.save([]), undefined);
  }
}

function withoutCommand(row: TaskRow, flags: Flags): TaskRow {
  return flags.shareCommandText ? row : { ...row, command_text: null };
}
