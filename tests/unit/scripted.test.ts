import { ScriptedProvider, tapWhere, typeWhere } from '../../src/ai/scripted';
import type { ScreenSnapshot } from '../../src/agent/screen';
import { AgentError, toCategory } from '../../src/agent/errors';
import { runAgent } from '../../src/agent/loop';
import type { AgentDevice } from '../../src/agent/device';

const screen: ScreenSnapshot = {
  v: 1, sid: 1, pkg: 'p', ts: 0, w: 1, h: 1, truncated: false,
  nodes: [{ i: 0, text: 'Mom', b: [0, 0, 1, 1], f: 'c' }, { i: 1, id: 'in', b: [0, 0, 1, 1], f: 'ce' }],
};

describe('ScriptedProvider', () => {
  it('replays steps, resolves screen-aware steps and reports deterministic usage', async () => {
    const p = new ScriptedProvider([tapWhere({ text: 'mom' }), typeWhere('hi'), tapWhere({ text: 'x' })], () => screen);
    const msgs = [{ role: 'user' as const, content: '12345678' }];
    const r1 = await p.complete({ messages: msgs, tools: [], model: 'm' });
    expect(r1.toolCall).toEqual({ name: 'tap', args: { index: 0 } });
    expect(r1.usage.inputTokens).toBe(2);
    expect((await p.complete({ messages: msgs, tools: [], model: 'm' })).toolCall).toEqual({ name: 'type_text', args: { index: 1, text: 'hi' } });
    expect((await p.complete({ messages: msgs, tools: [], model: 'm' })).toolCall).toEqual({ name: 'tap', args: { index: -1 } });
    expect((await p.complete({ messages: msgs, tools: [], model: 'm' })).toolCall?.name).toBe('fail');
    expect(p.calls).toHaveLength(4);
  });
});

describe('errors', () => {
  it('maps unknown strings to UNKNOWN', () => {
    expect(toCategory('PERMISSION_MISSING')).toBe('PERMISSION_MISSING');
    expect(toCategory('nope')).toBe('UNKNOWN');
    expect(toCategory(null)).toBe('UNKNOWN');
    expect(new AgentError('TIMEOUT', 'x').category).toBe('TIMEOUT');
  });
});

describe('runAgent limits and failures', () => {
  const device = (over: Partial<AgentDevice> = {}): AgentDevice => ({
    readScreen: async () => screen,
    tap: async () => ({ ok: true }),
    typeText: async () => ({ ok: true }),
    scroll: async () => ({ ok: true }),
    back: async () => ({ ok: true }),
    home: async () => ({ ok: true }),
    openApp: async () => ({ ok: true }),
    waitForChange: async () => true,
    sleep: async () => {},
    isStopRequested: () => false,
    ...over,
  });

  it('times out with TIMEOUT', async () => {
    let t = 0;
    const r = await runAgent({
      command: 'x',
      device: device({ tap: async () => ((t += 100_000), { ok: true }) }),
      provider: new ScriptedProvider(Array.from({ length: 5 }, () => ({ name: 'tap', args: { index: 0 } }))),
      maxDurationMs: 150_000,
      now: () => t,
    });
    expect(r.error).toBe('TIMEOUT');
  });

  it('fails with PERMISSION_MISSING when the screen cannot be read', async () => {
    const r = await runAgent({
      command: 'x',
      device: device({ readScreen: async () => { throw new AgentError('PERMISSION_MISSING', 'off'); } }),
      provider: new ScriptedProvider([]),
    });
    expect(r).toMatchObject({ status: 'failed', error: 'PERMISSION_MISSING' });
  });

  it('stops right away when an action reports PERMISSION_MISSING', async () => {
    const r = await runAgent({
      command: 'x',
      device: device({ tap: async () => ({ ok: false, error: 'PERMISSION_MISSING', message: 'service off' }) }),
      provider: new ScriptedProvider([{ name: 'tap', args: { index: 0 } }]),
    });
    expect(r).toMatchObject({ status: 'failed', error: 'PERMISSION_MISSING' });
  });

  it('returns needs_user for ask_user and handles unknown tools', async () => {
    const r = await runAgent({
      command: 'x',
      device: device(),
      provider: new ScriptedProvider([{ name: 'teleport', args: {} }, { name: 'ask_user', args: { question: 'Which Rahul?' } }]),
    });
    expect(r.steps[0]?.result).toMatchObject({ ok: false, error: 'UNKNOWN' });
    expect(r).toMatchObject({ status: 'needs_user', summary: 'Which Rahul?' });
  });

  it('checks STOP after the AI answers, before acting', async () => {
    let stop = false;
    const tap = jest.fn(async () => ({ ok: true as const }));
    const provider = new ScriptedProvider([() => ((stop = true), { name: 'tap', args: { index: 0 } })]);
    const r = await runAgent({ command: 'x', device: device({ tap, isStopRequested: () => stop }), provider });
    expect(r.error).toBe('USER_CANCELLED');
    expect(tap).not.toHaveBeenCalled();
  });
});
