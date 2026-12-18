import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { TaskResult } from '../agent/loop';
import { randomUuid } from '../ai/siwc/pkce';
import { registerLocalWiper } from '../backend/account';
import { getSupabase } from '../backend/supabase';
import { brand } from '../brand';
import { buildInfo } from '../config/build';
import { log } from '../debug/log';
import { recordTaskUsage } from '../usage/store';
import { aiCallRows, taskEndRow, taskStartRow, type SetupStep, type TaskMeta } from './events';
import { AnalyticsQueue, resultForStatus, type Flags, type Sender } from './queue';

/**
 * ANL-1 wiring: the queue (src/analytics/queue.ts) talking to Supabase with the signed-in user's token.
 * RLS lets each user insert and read only their own rows. Everything here is best effort — a failure is
 * logged (without data) and never reaches the task or the screen.
 */
let flagsCache: Flags | null = null;
/** The account's switches are saved on the phone, so the next launch knows "analytics off" before any network. */
export const FLAGS_KEY = 'analytics.flags.v1';
const flagListeners = new Set<() => void>();

function setFlags(next: Flags | null, save = true): void {
  const changed = JSON.stringify(next) !== JSON.stringify(flagsCache);
  flagsCache = next;
  if (save) void (next ? AsyncStorage.setItem(FLAGS_KEY, JSON.stringify(next)) : AsyncStorage.removeItem(FLAGS_KEY)).catch(() => {});
  if (changed) flagListeners.forEach((l) => l());
}

/** Loads the saved switches (call once at launch, before deciding about crash reports). */
export async function loadSavedFlags(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(FLAGS_KEY);
    const f = raw ? (JSON.parse(raw) as Flags) : null;
    if (f && flagsCache === null) setFlags({ analyticsEnabled: f.analyticsEnabled !== false, shareCommandText: f.shareCommandText === true }, false);
  } catch {
    // ignore: unknown = crash reports wait for the server's answer
  }
}

/** Called whenever the account's switches change (crash reporting follows them). */
export function onAnalyticsFlagsChange(listener: () => void): () => void {
  flagListeners.add(listener);
  return () => {
    flagListeners.delete(listener);
  };
}

/** True only when the account's analytics setting is KNOWN to be on (saved or fetched). */
export function analyticsKnownOn(): boolean {
  return flagsCache?.analyticsEnabled === true;
}

export function supabaseSender(sb: SupabaseClient): Sender {
  const res = (r: { error: unknown; status: number }) => (r.error ? resultForStatus(r.status || 0) : 'ok');
  return {
    async currentUserId() {
      const { data } = await sb.auth.getSession();
      return data.session?.user.id ?? null;
    },
    async flags(userId) {
      const { data, error } = await sb.from('profiles').select('share_command_text, analytics_enabled').eq('id', userId).maybeSingle();
      if (error || !data) return null;
      const row = data as { share_command_text: boolean; analytics_enabled: boolean };
      setFlags({ analyticsEnabled: row.analytics_enabled !== false, shareCommandText: row.share_command_text === true });
      return flagsCache;
    },
    sendTasks: async (rows) => res(await sb.from('tasks').upsert(rows, { onConflict: 'id' })),
    sendAiCalls: async (rows) => res(await sb.from('ai_calls').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })),
    sendSetup: async (rows) => res(await sb.from('setup_events').upsert(rows, { onConflict: 'user_id,step', ignoreDuplicates: true })),
  };
}

let queue: AnalyticsQueue | null | undefined;
let timer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlush(delayMs: number, force = false) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void queue?.flush(force);
  }, delayMs);
}

/** The app's queue, or null when this build has no backend. */
export function getAnalyticsQueue(): AnalyticsQueue | null {
  if (queue !== undefined) return queue;
  const sb = getSupabase();
  queue = sb ? new AnalyticsQueue({ store: AsyncStorage, sender: supabaseSender(sb), log, schedule: scheduleFlush }) : null;
  return queue;
}

// "Delete my account" wipes AsyncStorage (the queue with it); also forget what is in memory.
registerLocalWiper(() => {
  setFlags(null, false);
  if (timer) clearTimeout(timer);
  timer = null;
});

/** Sends queued rows now, when the app comes to the front, and after sign-in. Returns a stop function. */
export function startAnalytics(): () => void {
  const q = getAnalyticsQueue();
  const sb = getSupabase();
  if (!q || !sb) return () => {};
  const sender = supabaseSender(sb);
  // Read the user's switches early, so the first task already knows about "Help improve".
  const refreshFlags = () =>
    void sender
      .currentUserId()
      .then((uid) => (uid ? sender.flags(uid) : null))
      .catch(() => null);
  refreshFlags();
  void q.flush(true);
  const app = AppState.addEventListener('change', (s) => {
    if (s === 'active') void q.flush(true);
  });
  const auth = sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') {
      // Deferred: supabase-js must not be called from inside its own auth callback.
      setTimeout(refreshFlags, 0);
      scheduleFlush(2_000, true);
    }
    if (event === 'SIGNED_OUT') setFlags(null);
  });
  return () => {
    app.remove();
    auth.data.subscription.unsubscribe();
  };
}

/** Called after the user changes "Help improve" (or analytics) so the next task uses the new choice. */
export function setAnalyticsFlags(flags: Partial<Flags>): void {
  setFlags({ analyticsEnabled: true, shareCommandText: false, ...(flagsCache ?? {}), ...flags });
}

async function signedInUser(): Promise<string | null> {
  try {
    const sb = getSupabase();
    return sb ? ((await sb.auth.getSession()).data.session?.user.id ?? null) : null;
  } catch {
    return null;
  }
}

export type TaskTracker = { finish(r: TaskResult): void };

/**
 * USE-1 + ANL-1 for one task: a "running" row now, then the finished row and one row per AI call, and the
 * phone's own usage book (My usage). Never throws and never waits on the network.
 */
export function startTaskTracking(input: { command: string; provider: string; model: string }, now: () => number = Date.now): TaskTracker {
  const startedAt = now();
  const id = randomUuid();
  const metaP: Promise<TaskMeta | null> = (async () => {
    const userId = await signedInUser();
    if (!userId) return null;
    return {
      id,
      userId,
      startedAt,
      provider: input.provider,
      model: input.model,
      appVersion: buildInfo.appVersion,
      ownPackage: brand.androidPackage,
      command: input.command,
      // Fail closed: command text only when we know the user switched "Help improve" on.
      shareCommandText: flagsCache?.shareCommandText === true && flagsCache.analyticsEnabled,
    };
  })().catch(() => null);
  void metaP.then(async (m) => {
    const q = getAnalyticsQueue();
    if (!m || !q || flagsCache?.analyticsEnabled === false) return;
    await q.enqueue({ kind: 'task', userId: m.userId, row: taskStartRow(m) });
    scheduleFlush(1_000);
  });
  return {
    finish(r) {
      void recordTaskUsage(AsyncStorage, r, { provider: input.provider, model: input.model });
      void metaP.then(async (m) => {
        const q = getAnalyticsQueue();
        if (!m || !q || flagsCache?.analyticsEnabled === false) return;
        await q.enqueue({ kind: 'task', userId: m.userId, row: taskEndRow(m, r, now()) });
        const rows = aiCallRows(m, r.aiCalls, randomUuid);
        if (rows.length) await q.enqueue({ kind: 'ai_calls', userId: m.userId, taskId: m.id, rows });
        scheduleFlush(2_000);
      }).catch(() => {});
    },
  };
}

const SETUP_SENT_KEY = 'analytics.setup_sent.v1';
const setupSent = new Set<string>();

/** ANL-2 setup funnel: the first time this user reaches an ONB-2 step. Never throws. */
export function trackSetupStep(step: SetupStep, now: () => number = Date.now): void {
  void (async () => {
    const userId = await signedInUser();
    const q = getAnalyticsQueue();
    if (!userId || !q || flagsCache?.analyticsEnabled === false) return;
    const key = `${userId}:${step}`;
    if (setupSent.has(key)) return;
    const stored = JSON.parse((await AsyncStorage.getItem(SETUP_SENT_KEY)) ?? '[]') as string[];
    stored.forEach((k) => setupSent.add(k));
    if (setupSent.has(key)) return;
    setupSent.add(key);
    await AsyncStorage.setItem(SETUP_SENT_KEY, JSON.stringify([...setupSent].slice(-200)));
    await q.enqueue({ kind: 'setup', userId, row: { user_id: userId, step, created_at: new Date(now()).toISOString() } });
    scheduleFlush(3_000);
  })().catch(() => {});
}
registerLocalWiper(() => setupSent.clear());
