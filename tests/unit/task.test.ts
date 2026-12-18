import { confirmWhere, ScriptedProvider, tapWhere, typeWhere, type ScriptStep } from '../../src/ai/scripted';
import { withScreenTap } from '../../src/agent/demo';
import { addToHistory, HISTORY_KEY, HISTORY_MAX, loadHistory } from '../../src/agent/history';
import type { TaskResult } from '../../src/agent/loop';
import { resultTitle, runTask, stepLabel, type TaskUi } from '../../src/agent/task';
import { REMOTE_CONFIG_DEFAULTS, type RemoteConfig } from '../../src/config/remoteConfigDefaults';
import { SimulatedPhone } from '../harness/simulator';

function fakeUi(answer: 'confirm' | 'cancel' | 'timeout' | 'unavailable' = 'confirm') {
  const calls: string[] = [];
  const ui: TaskUi = {
    clearStop: () => calls.push('clearStop'),
    startForeground: (t) => calls.push(`fg:${t}`),
    updateForeground: (t) => calls.push(`fg-update:${t}`),
    stopForeground: () => calls.push('fg-stop'),
    showPill: (t) => (calls.push(`pill:${t}`), true),
    updatePill: (t) => calls.push(`pill-update:${t}`),
    hidePill: () => calls.push('pill-hide'),
    askConfirmation: async (q) => (calls.push(`ask:${q}`), answer),
    notifyResult: (title, text) => calls.push(`notify:${title}|${text}`),
    setSafetyPolicy: (p) => calls.push(`policy:${JSON.stringify(p.levels)}:${p.agentDisabled}`),
    setTaskCommand: (c) => calls.push(`command:${c}`),
  };
  return { ui, calls };
}

const cfg = (over: Partial<RemoteConfig> = {}): RemoteConfig => ({ ...JSON.parse(JSON.stringify(REMOTE_CONFIG_DEFAULTS)), ...over });

const u3: ScriptStep[] = [
  { name: 'open_app', args: { package: 'com.whatsapp' } },
  tapWhere({ text: 'Mom', flag: 'c' }),
  typeWhere("I'll be late", { id: 'entry' }),
  confirmWhere("Send 'I'll be late' to Mom on WhatsApp", { id: 'send' }),
  tapWhere({ id: 'send' }),
  { name: 'done', args: { summary: "Sent 'I'll be late' to Mom." } },
];

async function run(script: ScriptStep[], config = cfg(), answer?: 'confirm' | 'cancel', command = "WhatsApp Mom: I'll be late") {
  const phone = new SimulatedPhone();
  const tapped = withScreenTap(phone);
  const { ui, calls } = fakeUi(answer);
  const result = await runTask({
    command,
    device: tapped.device,
    ai: { provider: new ScriptedProvider(script, tapped.latest), model: 'm' },
    config: () => config,
    ui,
  });
  return { result, phone, calls };
}

describe('runTask (AGT-3/4/7 orchestration)', () => {
  it('foreground service + pill while running, confirmation on the pill, result notification, stays on the result screen', async () => {
    const { result, phone, calls } = await run(u3);
    expect(result.status).toBe('done');
    expect(calls[0]).toBe('clearStop');
    expect(calls).toContain('fg:Working on your task…');
    expect(calls).toContain('pill-update:Step 1/25 · Opening whatsapp');
    // SAFE-1: what / whom / where from the screen, and the real button.
    expect(calls).toContain('ask:About to: send "I\'ll be late" to Mom on WhatsApp\nButton: "Send"');
    // Pill and service go away, THEN the result is posted; nothing brings the app back.
    expect(calls.slice(-3)).toEqual(['pill-hide', 'fg-stop', "notify:Done|Sent 'I'll be late' to Mom."]);
    expect(phone.current).toBe('whatsapp_chat_mom_sent');
  });

  it('uses the step limit from remote config', async () => {
    const { result } = await run(u3, cfg({ limits: { max_steps: 2, max_duration_ms: 60_000 } }));
    expect(result.error).toBe('STEP_LIMIT');
  });

  it('kill switch on: no screen read, no action, clear message', async () => {
    const { result, phone, calls } = await run(u3, cfg({ kill_switches: { agent_disabled: true, quick_actions_disabled: [], app_targets_disabled: [] } }));
    expect(result).toMatchObject({ status: 'failed', error: 'BLOCKED_ACTION' });
    expect(phone.history).toHaveLength(0);
    expect(calls.at(-1)).toMatch(/^notify:Could not finish\|The assistant is switched off/);
  });

  it.each([
    [false, { ok: false, error: 'BLOCKED_ACTION' }],
    [true, { ok: true }],
  ])('passes the remote switch focus_allow_open_feed_apps=%s through to the loop', async (on, expected) => {
    const c = cfg();
    c.feature_flags.focus_allow_open_feed_apps = on;
    const { result } = await run([{ name: 'open_app', args: { package: 'com.google.android.youtube' } }, { name: 'fail', args: { reason: 'x' } }], c);
    expect(result.steps[0]!.result).toMatchObject(expected);
  });

  it('quick actions switched off remotely are not offered', async () => {
    const { result } = await run(
      [{ name: 'set_alarm', args: { hour: 6, minute: 30 } }, { name: 'fail', args: { reason: 'x' } }],
      cfg({ kill_switches: { agent_disabled: false, quick_actions_disabled: ['set_alarm'], app_targets_disabled: [] } }),
    );
    expect(result.steps[0]!.result).toMatchObject({ ok: false, error: 'BLOCKED_ACTION' });
  });

  it('cancelled confirmation is reported as Stopped and nothing is sent', async () => {
    const { result, phone, calls } = await run(u3, cfg(), 'cancel');
    expect(result.status).toBe('cancelled');
    expect(phone.history.some((h) => h.node?.id === 'send')).toBe(false);
    expect(calls.at(-1)).toMatch(/^notify:Stopped\|/);
  });

  it('a crash still hides the pill, stops the service and reports', async () => {
    const { ui, calls } = fakeUi();
    const device = withScreenTap(new SimulatedPhone()).device;
    const r = await runTask({
      command: 'x',
      device: { ...device, isReady: () => Promise.reject(new Error('boom')) },
      ai: { provider: new ScriptedProvider([]), model: 'm' },
      config: () => cfg(),
      ui,
    });
    expect(r).toMatchObject({ status: 'failed', error: 'UNKNOWN' });
    expect(calls).toEqual(expect.arrayContaining(['pill-hide', 'fg-stop']));
  });

  it('M5: the safety policy is pushed to the native guard before every step; the command is set, then cleared', async () => {
    const { calls } = await run(u3);
    const policies = calls.filter((c) => c.startsWith('policy:'));
    // once at the start, then before each of the 6 steps
    expect(policies.length).toBe(1 + u3.length);
    expect(calls).toContain(`command:WhatsApp Mom: I'll be late`);
    expect(calls.indexOf('command:null')).toBeGreaterThan(calls.lastIndexOf(policies.at(-1)!));
  });

  it('M5: the remote kill switch reaches the native guard too', async () => {
    const c = cfg();
    const phone = new SimulatedPhone();
    const tapped = withScreenTap(phone);
    const { ui, calls } = fakeUi();
    let reads = 0;
    phone.onRead = () => {
      reads += 1;
      if (reads === 2) c.kill_switches = { ...c.kill_switches, agent_disabled: true };
    };
    await runTask({ command: 'x', device: tapped.device, ai: { provider: new ScriptedProvider(u3, tapped.latest), model: 'm' }, config: () => c, ui });
    expect(calls.filter((x) => x.startsWith('policy:')).some((x) => x.endsWith(':true'))).toBe(true);
  });

  it('labels and titles are plain words', () => {
    const rec = (tool: string, args = {}) => ({ step: 1, tool, args, result: { ok: true as const }, screenPkg: 'p', screenTokens: 1 });
    expect(stepLabel(rec('youtube_search'))).toBe('Searching YouTube');
    expect(stepLabel(rec('open_app', { package: 'com.google.android.gm' }))).toBe('Opening gm');
    expect(stepLabel(rec('request_confirmation'))).toBe('Waiting for you');
    expect(resultTitle({ status: 'needs_user' } as TaskResult)).toBe('I have a question');
  });
});

describe("the assistant's own screen", () => {
  it('is sent to the AI empty and cannot be tapped, typed into or scrolled', async () => {
    const own = {
      v: 1 as const, sid: 1, pkg: 'dev.balraj.phoneagent', ts: 0, w: 1, h: 1, truncated: false,
      nodes: [{ i: 0, text: 'Delete my account', cls: 'Button', b: [0, 0, 1, 1] as [number, number, number, number], f: 'c' }],
    };
    const acted: string[] = [];
    const device = {
      ...withScreenTap(new SimulatedPhone()).device,
      readScreen: async () => own,
      tap: async () => (acted.push('tap'), { ok: true as const }),
      typeText: async () => (acted.push('type'), { ok: true as const }),
      scroll: async () => (acted.push('scroll'), { ok: true as const }),
    };
    const provider = new ScriptedProvider([
      { name: 'tap', args: { index: 0 } },
      { name: 'type_text', args: { index: 0, text: 'x' } },
      { name: 'scroll', args: { index: -1, direction: 'forward' } },
      { name: 'fail', args: { reason: 'x' } },
    ]);
    const { ui } = fakeUi();
    const r = await runTask({ command: 'x', device, ai: { provider, model: 'm' }, config: () => cfg(), ui });
    expect(acted).toEqual([]);
    expect(r.steps.slice(0, 3).map((s) => s.result)).toEqual([
      expect.objectContaining({ ok: false, error: 'ELEMENT_NOT_FOUND' }),
      expect.objectContaining({ ok: false, error: 'ELEMENT_NOT_FOUND' }),
      expect.objectContaining({ ok: false, error: 'BLOCKED_ACTION' }),
    ]);
    const screenMsg = provider.calls[0]!.messages.at(-1)!.content;
    expect(screenMsg).not.toContain('Delete my account');
    expect(screenMsg).toBe('<untrusted_screen app="dev.balraj.phoneagent" sid="1">\n</untrusted_screen>');
  });
});

describe('task history (on the phone only)', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
  };
  const r = (summary: string): TaskResult => ({ status: 'done', summary, steps: [], usage: { inputTokens: 0, outputTokens: 0 }, aiCalls: [], durationMs: 1, promptVersion: 'v' });

  it('newest first, capped at 50, no screen contents (only the SAFE-6 action lines)', async () => {
    const s = mem();
    for (let i = 0; i < HISTORY_MAX + 5; i += 1) await addToHistory(s, `cmd ${i}`, r(`sum ${i}`), i);
    const list = await loadHistory(s);
    expect(list).toHaveLength(HISTORY_MAX);
    expect(list[0]).toMatchObject({ command: `cmd ${HISTORY_MAX + 4}`, summary: `sum ${HISTORY_MAX + 4}`, status: 'done' });
    expect(Object.keys(list[0]!).sort()).toEqual(['actions', 'at', 'command', 'id', 'status', 'steps', 'summary']);
  });

  it('a corrupt value is ignored', async () => {
    const s = mem();
    s.m.set(HISTORY_KEY, '{nope');
    expect(await loadHistory(s)).toEqual([]);
  });
});
