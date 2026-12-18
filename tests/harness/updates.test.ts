import { isBusy, onIdle, resetBusyForTests } from '../../src/agent/busy';
import { UpdateController, type UpdatesApi } from '../../src/updates/controller';
import { runScenario } from './runner';
import { scenarios } from './scenarios';

/**
 * UPD-1 on the pretend phone: every real agent run counts as "busy" from its first to its last step, and a
 * critical over-the-air update that becomes ready in the middle of a run restarts the app only after the run
 * has ended — never between two steps.
 */
beforeEach(() => resetBusyForTests());

describe('UPD-1: a task is busy for its whole run (every user story)', () => {
  it.each(scenarios.map((s) => [s.name, s] as const))('%s', async (_name, s) => {
    const seen: boolean[] = [];
    const run = await runScenario({
      ...s,
      options: {
        ...s.options,
        onStep: (rec, total) => {
          seen.push(isBusy());
          s.options?.onStep?.(rec, total);
        },
      },
    });
    expect(seen.length).toBe(run.result.steps.length);
    expect(seen.every(Boolean)).toBe(true);
    expect(isBusy()).toBe(false);
  });
});

describe('UPD-1: a critical update waits for the running task', () => {
  it('marked critical mid-task → restart only after the task ends', async () => {
    const s = scenarios.find((x) => x.name.startsWith('U1 '))!;
    let reloads = 0;
    let marker: string | null = null;
    const api: UpdatesApi = {
      channel: 'production',
      updateId: 'embedded',
      runtimeVersion: 'rt',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      isEmbeddedLaunch: true,
      checkForUpdateAsync: async () => ({ isAvailable: true, manifest: { id: 'new', createdAt: '2026-12-21T00:00:00Z' } }),
      fetchUpdateAsync: async () => ({ isNew: true }),
      reloadAsync: async () => {
        reloads += 1;
        reloadedWhileBusy ||= isBusy();
      },
    };
    let reloadedWhileBusy = false;
    const c = new UpdateController({
      api,
      isBusy,
      onIdle,
      isForeground: () => true,
      critical: () => ({ beta: null, production: marker }),
      sleep: async () => {},
    });
    await c.check(); // downloaded before the task, not critical (yet)
    expect(c.current.phase).toBe('ready');

    let reloadsDuringRun = -1;
    await runScenario({
      ...s,
      options: {
        ...s.options,
        onStep: (rec, total) => {
          if (rec.step === 1) {
            // The owner marks the update critical while the task runs (fresh remote config).
            marker = '2026-12-20T00:00:00Z';
            c.reevaluate();
          }
          reloadsDuringRun = reloads;
          s.options?.onStep?.(rec, total);
        },
      },
    });
    expect(reloadsDuringRun).toBe(0);
    await new Promise((r) => setImmediate(r));
    expect(reloads).toBe(1);
    expect(reloadedWhileBusy).toBe(false);
  });
});
