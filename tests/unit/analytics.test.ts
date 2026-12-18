import { appPackagesTouched, aiCallRows, quickActionsUsed, scrubCommandText, SETUP_STEPS, taskEndRow, taskStartRow, type TaskMeta, type TaskRow } from '../../src/analytics/events';
import { AnalyticsQueue, BASE_BACKOFF_MS, MAX_AGE_MS, MAX_ITEMS, QUEUE_KEY, resultForStatus, type Flags, type SendResult, type Sender } from '../../src/analytics/queue';
import { supabaseSender } from '../../src/analytics/client';
import { ERROR_CATEGORIES } from '../../src/agent/errors';
import type { StepRecord, TaskResult } from '../../src/agent/loop';
import fs from 'fs';
import path from 'path';

jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    __esModule: true,
    default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), clear: async () => m.clear() },
  };
});

/** ANL-1: what leaves the phone (events.ts) and how it leaves (queue.ts, client.ts). */
const UID = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const meta = (over: Partial<TaskMeta> = {}): TaskMeta => ({
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  userId: UID,
  startedAt: Date.UTC(2026, 11, 18, 10),
  provider: 'gemini',
  model: 'gemini-3.5-flash-lite',
  appVersion: '0.1.0',
  ownPackage: 'dev.balraj.phoneagent',
  command: 'WhatsApp Mom I will be late',
  shareCommandText: false,
  ...over,
});
const step = (tool: string, screenPkg: string, args: Record<string, unknown> = {}): StepRecord => ({ step: 1, tool, args, result: { ok: true }, screenPkg, screenTokens: 1 });
const result = (over: Partial<TaskResult> = {}): TaskResult => ({
  status: 'done',
  summary: "Sent 'I'll be late' to Mom (OTP 482913, ₹500).",
  steps: [step('open_app', 'dev.balraj.phoneagent', { package: 'com.whatsapp' }), step('tap', 'com.whatsapp', { index: 3 }), step('type_text', 'com.whatsapp', { text: 'I will be late, code 482913' }), step('done', 'com.whatsapp', { summary: 'Sent' })],
  usage: { inputTokens: 3000, outputTokens: 80 },
  aiCalls: [
    { provider: 'gemini', model: 'gemini-3.5-flash-lite', inputTokens: 1000, outputTokens: 30, latencyMs: 812, at: Date.UTC(2026, 11, 18, 10, 0, 5) },
    { provider: 'gemini', model: 'gemini-3.5-flash-lite', inputTokens: 2000, outputTokens: 50, latencyMs: 640, at: Date.UTC(2026, 11, 18, 10, 0, 9) },
  ],
  durationMs: 12_345,
  promptVersion: 'agent-v6',
  finalPkg: 'com.whatsapp',
  ...over,
});
let ids = 0;
const newId = () => `cccccccc-0000-4000-8000-${String((ids += 1)).padStart(12, '0')}`;

describe('ANL-1 task rows: counts only', () => {
  it('start row: running, no outcome yet, no command without opt-in', () => {
    expect(taskStartRow(meta())).toEqual({
      id: meta().id,
      user_id: UID,
      started_at: '2026-12-18T10:00:00.000Z',
      finished_at: null,
      status: 'running',
      failure_category: null,
      steps: 0,
      duration_ms: null,
      input_tokens: 0,
      output_tokens: 0,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      quick_action: null,
      app_packages: [],
      app_version: '0.1.0',
      prompt_version: null,
      command_text: null,
    });
  });

  it('end row: outcome, steps, duration, real tokens, provider/model, quick action, apps, version', () => {
    const row = taskEndRow(meta(), result(), Date.UTC(2026, 11, 18, 10, 0, 12));
    expect(row).toMatchObject({
      status: 'done',
      failure_category: null,
      steps: 4,
      duration_ms: 12_345,
      input_tokens: 3000,
      output_tokens: 80,
      quick_action: 'open_app',
      app_packages: ['com.whatsapp'],
      prompt_version: 'agent-v6',
      finished_at: '2026-12-18T10:00:12.000Z',
      command_text: null,
    });
  });

  it('never holds screen text, summaries, names, messages, codes or money', () => {
    const json = JSON.stringify([taskStartRow(meta()), taskEndRow(meta(), result(), 0), ...aiCallRows(meta(), result().aiCalls, newId)]);
    for (const bad of ['Mom', 'be late', '482913', '500', '₹', 'Sent', 'OTP', 'I will']) expect(json).not.toContain(bad);
  });

  it('failure categories: failed → the category (UNKNOWN if missing); cancelled / question keep theirs', () => {
    expect(taskEndRow(meta(), result({ status: 'failed', error: 'AI_RATE_LIMIT' }), 0).failure_category).toBe('AI_RATE_LIMIT');
    expect(taskEndRow(meta(), result({ status: 'failed', error: undefined }), 0).failure_category).toBe('UNKNOWN');
    expect(taskEndRow(meta(), result({ status: 'cancelled', error: 'USER_CANCELLED' }), 0).failure_category).toBe('USER_CANCELLED');
    expect(taskEndRow(meta(), result({ status: 'needs_user', error: undefined }), 0).failure_category).toBeNull();
  });

  it('every failure category the app knows is accepted by the database', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261218000000_m3_ai_defaults.sql'), 'utf8');
    for (const c of ERROR_CATEGORIES) expect(sql).toContain(`'${c}'`);
  });

  it('every setup step is allowed by the database check', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261219000000_m7_analytics.sql'), 'utf8');
    for (const s of SETUP_STEPS) expect(sql).toContain(`'${s}'`);
  });

  it('quick actions and apps: in order, deduplicated, own app and non-package text left out, capped', () => {
    const r = result({ steps: [step('youtube_search', 'com.google.android.youtube', { query: 'x' }), step('youtube_search', 'com.google.android.youtube'), step('set_alarm', 'com.google.android.deskclock')] });
    expect(quickActionsUsed(r)).toEqual(['youtube_search', 'set_alarm']);
    const many = result({ steps: Array.from({ length: 30 }, (_, i) => step('tap', `com.app${i}.x`)), finalPkg: 'Mom chat' });
    expect(appPackagesTouched(many, 'dev.x')).toHaveLength(20);
    expect(appPackagesTouched(result({ steps: [step('tap', 'not a package'), step('tap', 'dev.x')], finalPkg: undefined }), 'dev.x')).toEqual([]);
  });

  it('USE-1: one AI-call row per call with provider, model, tokens and latency', () => {
    const rows = aiCallRows(meta(), result().aiCalls, newId);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ task_id: meta().id, user_id: UID, provider: 'gemini', model: 'gemini-3.5-flash-lite', input_tokens: 1000, output_tokens: 30, latency_ms: 812 });
    expect(aiCallRows(meta(), [{ provider: 'a b', model: 'x', inputTokens: 1, outputTokens: 1, latencyMs: 1, at: 0 }], newId)).toEqual([]);
  });
});

describe('"Help improve" command text', () => {
  it('only with the opt-in', () => {
    expect(taskStartRow(meta({ shareCommandText: true })).command_text).toBe('WhatsApp Mom I will be late');
    expect(taskEndRow(meta({ shareCommandText: true }), result(), 0).command_text).toBe('WhatsApp Mom I will be late');
  });

  it.each([
    ['Text 9876543210 that I am late', 'Text # that I am late'],
    ['remind me at six thirty to call Ravi', 'remind me at # to call Ravi'],
    ['ek sau baar bolo', '# baar bolo'],
    ['mail ravi.k at gmail dot com the notes', 'mail [address] the notes'],
    ['email ravi@example.com the notes', 'email [address] the notes'],
    ['set alarm for ६:३०', 'set alarm for #'],
    ['use key sk-proj-abcdefghijklmnopqrstuv', 'use key [redacted-key]'],
  ])('numbers, addresses and keys removed: %s', (input, out) => {
    expect(scrubCommandText(input)).toBe(out);
  });

  it.each([
    'Text Ravi my PIN is four two nine one',
    'tell Ravi the code is one two three four',
    'Tell Ravi my password is hunter2abc',
    'Text 9876543210 that the OTP is 482913',
    'send my CVV to mom',
    'मेरा पासवर्ड भेजो',
  ])('commands that mention a secret are never sent: %s', (c) => {
    expect(scrubCommandText(c)).toBeNull();
  });

  it('names and message words stay (what "Help improve" shares, as the policy says)', () => {
    expect(scrubCommandText('text Ravi I will be late')).toBe('text Ravi I will be late');
  });

  it.each(['pay 500 rupees to Rahul', 'send ₹200 to mom on gpay', 'paanch sau rupaye bhejo', 'transfer money to papa'])('payment commands are never sent: %s', (c) => {
    expect(scrubCommandText(c)).toBeNull();
  });
});

/** A pretend backend for the queue. */
function fakeSender(over: Partial<Sender> & { uid?: string | null; flagsValue?: Flags | null } = {}) {
  const sent = { tasks: [] as TaskRow[][], ai: [] as unknown[][], setup: [] as unknown[][] };
  const s: Sender & { sent: typeof sent } = {
    sent,
    currentUserId: async () => (over.uid === undefined ? UID : over.uid),
    flags: async () => (over.flagsValue === undefined ? { analyticsEnabled: true, shareCommandText: false } : over.flagsValue),
    sendTasks: over.sendTasks ?? (async (rows) => (sent.tasks.push(rows), 'ok')),
    sendAiCalls: over.sendAiCalls ?? (async (rows) => (sent.ai.push(rows), 'ok')),
    sendSetup: over.sendSetup ?? (async (rows) => (sent.setup.push(rows), 'ok')),
  };
  return s;
}
const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};

describe('ANL-1 queue: batched, retried, offline-safe', () => {
  let clock = 1_000_000;
  const now = () => clock;
  beforeEach(() => {
    clock = 1_000_000;
  });

  it('the finished row replaces the running row; AI calls go after their task', async () => {
    const sender = fakeSender();
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: taskStartRow(meta()) });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta(), result(), 0) });
    await q.enqueue({ kind: 'ai_calls', userId: UID, taskId: meta().id, rows: aiCallRows(meta(), result().aiCalls, newId) });
    expect(await q.flush()).toBe(0);
    expect(sender.sent.tasks).toHaveLength(1);
    expect(sender.sent.tasks[0]![0]!.status).toBe('done');
    expect(sender.sent.ai[0]).toHaveLength(2);
  });

  it('offline: kept and retried later with back-off; nothing is lost', async () => {
    let online = false;
    const sender = fakeSender({ sendTasks: async () => (online ? 'ok' : 'retry'), sendAiCalls: async () => (online ? 'ok' : 'retry') });
    const delays: number[] = [];
    const store = memStore();
    const q = new AnalyticsQueue({ store, sender, now, schedule: (d) => delays.push(d) });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta(), result(), 0) });
    await q.enqueue({ kind: 'ai_calls', userId: UID, taskId: meta().id, rows: aiCallRows(meta(), result().aiCalls, newId) });
    expect(await q.flush()).toBe(2);
    expect(delays.at(-1)).toBe(BASE_BACKOFF_MS);
    // Not due yet: nothing is sent.
    clock += 1_000;
    expect(await q.flush()).toBe(2);
    clock += BASE_BACKOFF_MS;
    expect(await q.flush()).toBe(2);
    expect(delays.at(-1)).toBe(BASE_BACKOFF_MS * 2);
    online = true;
    clock += BASE_BACKOFF_MS * 2;
    expect(await q.flush()).toBe(0);
    expect(JSON.parse(store.m.get(QUEUE_KEY)!)).toEqual([]);
  });

  it('a forced flush (launch, app back in front, sign-in) tries everything at once', async () => {
    let online = false;
    const sender = fakeSender({ sendTasks: async (rows) => (online ? (sender.sent.tasks.push(rows), 'ok') : 'retry') });
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta(), result(), 0) });
    expect(await q.flush()).toBe(1);
    online = true;
    expect(await q.flush()).toBe(1); // waiting for its back-off
    expect(await q.flush(true)).toBe(0);
    expect(sender.sent.tasks).toHaveLength(1);
  });

  it('profile cannot be read (offline): nothing sent, retried later', async () => {
    const sender = fakeSender({ flagsValue: null });
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta(), result(), 0) });
    expect(await q.flush()).toBe(1);
    expect(sender.sent.tasks).toHaveLength(0);
  });

  it('a row the server refuses is dropped (one by one, the rest still go)', async () => {
    const bad = taskEndRow(meta({ id: 'bad' }), result(), 0);
    const good = taskEndRow(meta({ id: 'good' }), result(), 0);
    const stored: string[] = [];
    const sender = fakeSender({ sendTasks: async (rows) => (rows.some((r) => r.id === 'bad') ? 'drop' : (stored.push(...rows.map((r) => r.id)), 'ok')) });
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: bad });
    await q.enqueue({ kind: 'task', userId: UID, row: good });
    await q.enqueue({ kind: 'ai_calls', userId: UID, taskId: 'bad', rows: aiCallRows(meta({ id: 'bad' }), result().aiCalls, newId) });
    expect(await q.flush()).toBe(0);
    expect(stored).toEqual(['good']);
  });

  it('"Help improve" off on the server: command text removed before sending', async () => {
    const sender = fakeSender();
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta({ shareCommandText: true }), result(), 0) });
    await q.flush();
    expect(sender.sent.tasks[0]![0]!.command_text).toBeNull();
    const on = fakeSender({ flagsValue: { analyticsEnabled: true, shareCommandText: true } });
    const q2 = new AnalyticsQueue({ store: memStore(), sender: on, now });
    await q2.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta({ shareCommandText: true }), result(), 0) });
    await q2.flush();
    expect(on.sent.tasks[0]![0]!.command_text).toBe('WhatsApp Mom I will be late');
  });

  it('analytics switched off: everything queued is dropped, nothing sent', async () => {
    const sender = fakeSender({ flagsValue: { analyticsEnabled: false, shareCommandText: false } });
    const store = memStore();
    const q = new AnalyticsQueue({ store, sender, now });
    await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta(), result(), 0) });
    await q.enqueue({ kind: 'setup', userId: UID, row: { user_id: UID, step: 'accessibility', created_at: 'x' } });
    expect(await q.flush()).toBe(0);
    expect(sender.sent.tasks).toHaveLength(0);
    expect(sender.sent.setup).toHaveLength(0);
  });

  it('rows of another account are never sent; signed out keeps them', async () => {
    const store = memStore();
    const out = fakeSender({ uid: null });
    const q = new AnalyticsQueue({ store, sender: out, now });
    await q.enqueue({ kind: 'task', userId: OTHER, row: taskEndRow(meta({ userId: OTHER }), result(), 0) });
    expect(await q.flush()).toBe(1);
    const other = fakeSender();
    expect(await new AnalyticsQueue({ store, sender: other, now }).flush()).toBe(0);
    expect(other.sent.tasks).toHaveLength(0);
  });

  it('capped size and age', async () => {
    const store = memStore();
    const sender = fakeSender({ sendSetup: async () => 'retry' });
    const q = new AnalyticsQueue({ store, sender, now });
    for (let i = 0; i < MAX_ITEMS + 20; i += 1) await q.enqueue({ kind: 'task', userId: UID, row: taskEndRow(meta({ id: `t${i}` }), result(), 0) });
    expect((await q.load()).length).toBe(MAX_ITEMS);
    expect((await q.load())[0]!.key).toBe('task:t20');
    clock += MAX_AGE_MS + 1;
    expect(await q.flush()).toBe(0);
  });

  it('setup steps: once per step, retried while offline', async () => {
    let ok = false;
    const sender = fakeSender({ sendSetup: async () => (ok ? 'ok' : 'retry') });
    const q = new AnalyticsQueue({ store: memStore(), sender, now });
    await q.enqueue({ kind: 'setup', userId: UID, row: { user_id: UID, step: 'accessibility', created_at: 'x' } });
    await q.enqueue({ kind: 'setup', userId: UID, row: { user_id: UID, step: 'accessibility', created_at: 'y' } });
    expect((await q.load()).length).toBe(1);
    expect(await q.flush()).toBe(1);
    ok = true;
    clock += BASE_BACKOFF_MS;
    expect(await q.flush()).toBe(0);
  });

  it('never throws: a broken store or sender is swallowed', async () => {
    const broken = { getItem: async () => Promise.reject(new Error('disk')), setItem: async () => Promise.reject(new Error('disk')) };
    const sender = fakeSender({ sendTasks: async () => Promise.reject(new Error('boom')) as Promise<SendResult> });
    const q = new AnalyticsQueue({ store: broken, sender, now });
    await expect(q.enqueue({ kind: 'task', userId: UID, row: taskStartRow(meta()) })).resolves.toBeUndefined();
    await expect(q.flush()).resolves.toBe(-1);
    const q2 = new AnalyticsQueue({ store: memStore(), sender, now });
    await q2.enqueue({ kind: 'task', userId: UID, row: taskStartRow(meta()) });
    await expect(q2.flush()).resolves.toBe(-1);
    // The row survived the failed send.
    expect((await q2.load()).length).toBe(1);
  });

  it('HTTP status → next step', () => {
    expect(resultForStatus(201)).toBe('ok');
    expect(resultForStatus(0)).toBe('retry');
    expect(resultForStatus(undefined)).toBe('retry');
    expect(resultForStatus(401)).toBe('retry');
    expect(resultForStatus(429)).toBe('retry');
    expect(resultForStatus(503)).toBe('retry');
    expect(resultForStatus(400)).toBe('drop');
    expect(resultForStatus(403)).toBe('drop');
    expect(resultForStatus(409)).toBe('drop');
  });
});

describe('Supabase sender (RLS: own rows only, idempotent upserts)', () => {
  it('upserts tasks by id, AI calls and setup steps ignoring duplicates; reads the two switches', async () => {
    const calls: { table: string; op: string; args: unknown[] }[] = [];
    const table = (name: string) => ({
      upsert: async (...args: unknown[]) => (calls.push({ table: name, op: 'upsert', args }), { error: null, status: 201 }),
      select: (cols: string) => ({
        eq: () => ({
          maybeSingle: async () => (calls.push({ table: name, op: 'select', args: [cols] }), { data: { share_command_text: true, analytics_enabled: true }, error: null }),
        }),
      }),
    });
    const sb = { from: table, auth: { getSession: async () => ({ data: { session: { user: { id: UID } } } }) } };
    const s = supabaseSender(sb as never);
    expect(await s.currentUserId()).toBe(UID);
    expect(await s.flags(UID)).toEqual({ analyticsEnabled: true, shareCommandText: true });
    expect(await s.sendTasks([taskStartRow(meta())])).toBe('ok');
    expect(await s.sendAiCalls([])).toBe('ok');
    expect(await s.sendSetup([])).toBe('ok');
    expect(calls.map((c) => [c.table, c.op, c.args[1] ?? c.args[0]])).toEqual([
      ['profiles', 'select', 'share_command_text, analytics_enabled'],
      ['tasks', 'upsert', { onConflict: 'id' }],
      ['ai_calls', 'upsert', { onConflict: 'id', ignoreDuplicates: true }],
      ['setup_events', 'upsert', { onConflict: 'user_id,step', ignoreDuplicates: true }],
    ]);
  });

  it('errors map to retry / drop by HTTP status', async () => {
    const sb = { from: () => ({ upsert: async () => ({ error: { message: 'x' }, status: 0 }) }), auth: { getSession: async () => ({ data: { session: null } }) } };
    const s = supabaseSender(sb as never);
    expect(await s.currentUserId()).toBeNull();
    expect(await s.sendTasks([])).toBe('retry');
    const sb2 = { from: () => ({ upsert: async () => ({ error: { message: 'check' }, status: 400 }) }), auth: sb.auth };
    expect(await supabaseSender(sb2 as never).sendTasks([])).toBe('drop');
  });
});
