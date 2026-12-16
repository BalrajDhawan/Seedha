import { runJsLoopTest, runNativeLoopTest, summarise } from '../../src/debug/agt9';
import { createMockAgentModule } from '../../src/native/mock';

describe('AGT-9 summarise', () => {
  const base = { startedAt: 0, durationMs: 10_000, intervalMs: 2_000, setTimeoutTicks: 5, completed: true };

  it('survived: all ticks on time', () => {
    const r = summarise({ ...base, finishedAt: 10_000, tickTimes: [2e3, 4e3, 6e3, 8e3, 10e3], screenPackages: ['a', null, 'b', 'a', null] });
    expect(r).toMatchObject({ ticks: 5, expectedTicks: 5, maxGapMs: 2000, screenReads: 3, packagesSeen: ['a', 'b'], survived: true });
  });

  it('not survived: a long freeze', () => {
    const r = summarise({ ...base, finishedAt: 40_000, tickTimes: [2e3, 38e3], screenPackages: [null, null] });
    expect(r.maxGapMs).toBe(36_000);
    expect(r.survived).toBe(false);
  });

  it('not survived: stopped early', () => {
    const r = summarise({ ...base, completed: false, finishedAt: 4000, tickTimes: [2e3, 4e3], screenPackages: [null, null] });
    expect(r.survived).toBe(false);
  });
});

describe('AGT-9 JS loop runner', () => {
  it('ticks using the native sleep and finishes after the duration', async () => {
    const mod = createMockAgentModule();
    let t = 0;
    const sleep = jest.fn(async (ms: number) => {
      t += ms;
      return true;
    });
    mod.sleep = sleep;
    const r = await runJsLoopTest(mod, { durationMs: 10_000, intervalMs: 2_000, now: () => t });
    expect(sleep).toHaveBeenCalledTimes(5);
    expect(r).toMatchObject({ mode: 'js', ticks: 5, completed: true, survived: true, screenReads: 0 });
  });

  it('stops when STOP is pressed', async () => {
    const mod = createMockAgentModule();
    let t = 0;
    mod.sleep = async (ms) => {
      t += ms;
      if (t >= 4000) mod.requestStop();
      return true;
    };
    const r = await runJsLoopTest(mod, { durationMs: 60_000, intervalMs: 2_000, now: () => t });
    expect(r.completed).toBe(false);
    expect(r.survived).toBe(false);
  });
});

describe('AGT-9 native loop runner', () => {
  it('resolves with the result the native side emits', async () => {
    const mod = createMockAgentModule();
    let emit: ((e: { result: string }) => void) | undefined;
    mod.addListener = ((_: string, l: (e: { result: string }) => void) => {
      emit = l;
      return { remove: () => {} };
    }) as typeof mod.addListener;
    mod.startNativeLoopTest = () => emit?.({ result: '{"mode":"native","completed":true,"survived":true,"startedAt":1}' });
    await expect(runNativeLoopTest(mod)).resolves.toMatchObject({ mode: 'native', survived: true });
  });
});

describe('mock native module', () => {
  it('STOP wakes a long sleep and fires onStop', async () => {
    const mod = createMockAgentModule();
    const onStop = jest.fn();
    mod.addListener('onStop', onStop);
    const sleeping = mod.sleep(60_000);
    mod.requestStop();
    await expect(sleeping).resolves.toBe(false);
    expect(onStop).toHaveBeenCalledTimes(1);
    await expect(mod.sleep(60_000)).resolves.toBe(false);
  });
});
