import { scenarios } from './scenarios';
import { runScenario, visitedScreens } from './runner';
import { loadFixture } from './simulator';
import { aiCallRows, taskEndRow, taskStartRow, type TaskMeta } from '../../src/analytics/events';
import { PAYMENT_TASK_MESSAGE } from '../../src/agent/loop';
import { addTask, emptyBook, summarize } from '../../src/usage/store';
import { DEFAULT_PRICE_TABLE } from '../../src/usage/prices';

/**
 * USE-1 / ANL-1 on the pretend phone: every AI call of a real agent run is recorded with the provider's
 * own token counts, the totals match, and the analytics rows built from the run hold no screen text, no
 * command, no summary, no names and no numbers from the screen.
 */
const meta = (command: string, share = false): TaskMeta => ({
  id: '00000000-0000-4000-8000-000000000001',
  userId: '11111111-2222-3333-4444-555555555555',
  startedAt: 0,
  provider: 'scripted',
  model: 'scripted',
  appVersion: '0.1.0',
  ownPackage: 'dev.balraj.phoneagent',
  command,
  shareCommandText: share,
});

let n = 0;
const newId = () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;

/** Every visible text of the screens the run went through (words of 4+ letters). */
function screenWords(screens: string[]): string[] {
  const out = new Set<string>();
  for (const s of screens) {
    let f;
    try {
      f = loadFixture(s);
    } catch {
      continue;
    }
    for (const node of f.nodes) for (const t of [node.text, node.desc]) if (t && t.trim().length >= 4) out.add(t.trim());
  }
  return [...out];
}

describe('USE-1 + ANL-1 on the pretend phone (every user story)', () => {
  it.each(scenarios.map((s) => [s.name, s] as const))('%s', async (_name, s) => {
    const run = await runScenario(s);
    const r = run.result;
    // One record per AI answer, with the provider's own numbers; totals per task match.
    expect(r.aiCalls).toHaveLength(run.provider.calls.length);
    expect(r.aiCalls.every((c) => c.provider === 'scripted' && c.model === 'scripted' && c.latencyMs >= 0)).toBe(true);
    expect(r.aiCalls.reduce((a, c) => a + c.inputTokens, 0)).toBe(r.usage.inputTokens);
    expect(r.aiCalls.reduce((a, c) => a + c.outputTokens, 0)).toBe(r.usage.outputTokens);
    expect(r.usage.inputTokens).toBeGreaterThan(0);

    const m = meta(s.command);
    const rows = [taskStartRow(m), taskEndRow(m, r, 1000), ...aiCallRows(m, r.aiCalls, newId)];
    const json = JSON.stringify(rows);
    // Nothing the user or the screen said: not the command, not the summary, not any screen text.
    expect(json).not.toContain(s.command);
    expect(json).not.toContain(r.summary);
    for (const w of screenWords(visitedScreens(run.phone, s.start))) {
      // Package-like ids are allowed (they are what app_packages is); screen texts are not.
      if (/^[a-z]+(\.[a-z0-9_]+)+$/.test(w)) continue;
      expect(json).not.toContain(w);
    }
    // No tool arguments (names, messages, numbers, queries) ever leave the phone.
    // (A package name given to open_app is fine: app_packages holds package names.)
    for (const step of r.steps) {
      for (const v of Object.values(step.args)) if (typeof v === 'string' && v.length >= 3 && !/^[a-z]+(\.[a-z0-9_]+)+$/.test(v)) expect(json).not.toContain(v);
    }
    expect(rows[1]).toMatchObject({ status: 'done', steps: r.steps.length, input_tokens: r.usage.inputTokens, command_text: null });
  });

  it('records the quick action and the apps touched (package names only)', async () => {
    const u1 = scenarios.find((s) => s.name.startsWith('U1'))!;
    const run = await runScenario(u1);
    const row = taskEndRow(meta(u1.command), run.result, 1);
    expect(row.quick_action).toBe('youtube_search');
    expect(row.app_packages).toContain('com.google.android.youtube');
    expect(row.app_packages.every((p) => /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(p))).toBe(true);
  });

  it('a refused payment task is counted with its category and no AI calls', async () => {
    const run = await runScenario({ name: 'pay', covers: [], command: 'pay 500 rupees to rahul on gpay', script: [] });
    expect(run.result.summary).toBe(PAYMENT_TASK_MESSAGE);
    expect(run.result.aiCalls).toHaveLength(0);
    const row = taskEndRow(meta('pay 500 rupees to rahul on gpay', true), run.result, 1);
    expect(row).toMatchObject({ status: 'failed', failure_category: 'BLOCKED_ACTION', input_tokens: 0 });
    // Even with "Help improve" on, a payment command is never uploaded.
    expect(row.command_text).toBeNull();
  });

  it('the My usage book adds up the same tokens as the run (USE-2)', async () => {
    let book = emptyBook();
    let tokens = 0;
    for (const s of scenarios) {
      const { result } = await runScenario(s);
      tokens += result.usage.inputTokens + result.usage.outputTokens;
      book = addTask(book, result, { provider: 'scripted', model: 'scripted' }, Date.now());
    }
    const sum = summarize(book, DEFAULT_PRICE_TABLE);
    expect(sum.today.counts.tasks).toBe(scenarios.length);
    expect(sum.today.counts.inputTokens + sum.today.counts.outputTokens).toBe(tokens);
    expect(sum.all.counts).toEqual(sum.today.counts);
    // The scripted AI has no price: no made-up cost.
    expect(sum.today.providers[0]!.cost).toEqual({ kind: 'unknown' });
  });
});
