import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import { beginBusy } from '../agent/busy';
import { log } from './log';

/**
 * AGT-9 background test. Option B ("JS loop kept alive by the foreground service")
 * runs here; option A (native loop) runs in Kotlin (NativeLoopTest.kt). Both tick every
 * 2 s for 3 minutes, reading the screen each tick, while the owner uses other apps.
 *
 * The JS loop waits with the NATIVE sleep (mod.sleep), because React Native can pause
 * JS timers while the app is in the background. A setTimeout counter runs alongside
 * as a diagnostic so the report shows whether plain JS timers were throttled.
 */
export type LoopTestResult = {
  mode: 'js' | 'native';
  startedAt: number;
  finishedAt?: number;
  durationMs?: number;
  intervalMs?: number;
  ticks?: number;
  expectedTicks?: number;
  maxGapMs?: number;
  screenReads?: number;
  packagesSeen?: string[];
  /** JS only: how many 2-second setTimeout ticks fired in the same period. */
  setTimeoutTicks?: number;
  completed: boolean;
  survived: boolean;
  running?: boolean;
};

export const AGT9_DURATION_MS = 180_000;
export const AGT9_INTERVAL_MS = 2_000;

/** Same rule as LoopSurvivalTracker.kt: full duration, no stall longer than max(10 s, 5 intervals). */
export function summarise(r: {
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  intervalMs: number;
  tickTimes: number[];
  screenPackages: (string | null)[];
  setTimeoutTicks: number;
  completed: boolean;
}): LoopTestResult {
  let last = r.startedAt;
  let maxGap = 0;
  for (const t of r.tickTimes) {
    maxGap = Math.max(maxGap, t - last);
    last = t;
  }
  const seen = [...new Set(r.screenPackages.filter((p): p is string => !!p))].slice(0, 20);
  const stallLimit = Math.max(10_000, r.intervalMs * 5);
  return {
    mode: 'js',
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    durationMs: r.durationMs,
    intervalMs: r.intervalMs,
    ticks: r.tickTimes.length,
    expectedTicks: Math.floor(r.durationMs / r.intervalMs),
    maxGapMs: maxGap,
    screenReads: r.screenPackages.filter((p) => !!p).length,
    packagesSeen: seen,
    setTimeoutTicks: r.setTimeoutTicks,
    completed: r.completed,
    survived: r.completed && maxGap <= stallLimit,
  };
}

export async function runJsLoopTest(
  mod: PhoneAgentCoreNative,
  opts: { durationMs?: number; intervalMs?: number; now?: () => number; onProgress?: (secs: number) => void } = {},
): Promise<LoopTestResult> {
  const durationMs = opts.durationMs ?? AGT9_DURATION_MS;
  const intervalMs = opts.intervalMs ?? AGT9_INTERVAL_MS;
  const now = opts.now ?? Date.now;
  const startedAt = now();
  const tickTimes: number[] = [];
  const screenPackages: (string | null)[] = [];
  let setTimeoutTicks = 0;
  let completed = true;

  const timer = setInterval(() => {
    setTimeoutTicks += 1;
  }, intervalMs);

  // UPD-1: a background test counts as a task — no update restart until it ends.
  const endBusy = beginBusy();
  mod.clearStop();
  mod.startForeground('Background test (JS loop) running…');
  mod.showPill('JS loop test · starting');
  log(`AGT-9 JS loop test started (${durationMs / 1000}s)`);
  try {
    while (now() - startedAt < durationMs) {
      if (mod.isStopRequested()) {
        completed = false;
        break;
      }
      await mod.sleep(intervalMs);
      let pkg: string | null = null;
      try {
        const r = await mod.readScreen();
        if (r.ok) pkg = (JSON.parse(r.json) as { pkg: string }).pkg;
      } catch {
        pkg = null;
      }
      const t = now();
      tickTimes.push(t);
      screenPackages.push(pkg);
      const secs = Math.round((t - startedAt) / 1000);
      mod.updatePill(`JS loop test · ${secs}s / ${durationMs / 1000}s`);
      if (tickTimes.length % 5 === 0) mod.updateForeground(`JS loop test · ${secs}s`);
      opts.onProgress?.(secs);
    }
  } finally {
    endBusy();
    clearInterval(timer);
    mod.hidePill();
    mod.stopForeground();
  }
  const result = summarise({
    startedAt,
    finishedAt: now(),
    durationMs,
    intervalMs,
    tickTimes,
    screenPackages,
    setTimeoutTicks,
    completed,
  });
  log(`AGT-9 JS loop result: ${JSON.stringify(result)}`);
  return result;
}

/** Starts the native loop and resolves when it reports back (event), or with the saved result. */
export function runNativeLoopTest(
  mod: PhoneAgentCoreNative,
  opts: { durationMs?: number; intervalMs?: number } = {},
): Promise<LoopTestResult> {
  const durationMs = opts.durationMs ?? AGT9_DURATION_MS;
  const intervalMs = opts.intervalMs ?? AGT9_INTERVAL_MS;
  return new Promise((resolve) => {
    // UPD-1: busy until the native loop reports back (a restart would lose its result event).
    const endBusy = beginBusy();
    // If the event never comes (the app was killed and restarted), don't hold updates back for ever.
    const safety = setTimeout(endBusy, durationMs + 60_000);
    const sub = mod.addListener('onNativeLoopFinished', (e) => {
      clearTimeout(safety);
      endBusy();
      sub.remove();
      mod.hidePill();
      const result = JSON.parse(e.result) as LoopTestResult;
      log(`AGT-9 native loop result: ${e.result}`);
      resolve(result);
    });
    mod.showPill('Native loop test · starting');
    log(`AGT-9 native loop test started (${durationMs / 1000}s)`);
    mod.startNativeLoopTest(durationMs, intervalMs);
  });
}

export function readSavedNativeResult(mod: PhoneAgentCoreNative): LoopTestResult | null {
  const raw = mod.getNativeLoopResult();
  return raw ? (JSON.parse(raw) as LoopTestResult) : null;
}
