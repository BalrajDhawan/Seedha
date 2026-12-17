import { Platform } from 'react-native';

import PhoneAgentCore from '../../modules/seedha-agent';
import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import type { ActionResult, AgentDevice } from '../agent/device';
import { AgentError, toCategory } from '../agent/errors';
import type { ScreenSnapshot } from '../agent/screen';
import { buildInfo } from '../config/build';
import { log } from '../debug/log';
import { createMockAgentModule } from './mock';

/**
 * Typed access to the Kotlin module. On web and in tests the native module does not
 * exist, so a mock stands in (Playwright UI tests run against it).
 */
export const nativeAgent: PhoneAgentCoreNative = PhoneAgentCore ?? createMockAgentModule();
export const isNativeAvailable = PhoneAgentCore != null && Platform.OS === 'android';

// The native screen recorder is off by default; only dev/preview builds turn it on,
// so release builds never keep other apps' screen text in memory.
nativeAgent.setRecordingEnabled(buildInfo.debugTools);

const toResult = (r: { ok: boolean; error?: string | null; message?: string | null }): ActionResult =>
  r.ok ? { ok: true } : { ok: false, error: toCategory(r.error), message: r.message ?? undefined };

/** The real phone as an AgentDevice, for the agent loop. */
export function createNativeDevice(mod: PhoneAgentCoreNative = nativeAgent): AgentDevice {
  return {
    async readScreen(): Promise<ScreenSnapshot> {
      const r = await mod.readScreen();
      if (!r.ok) throw new AgentError(toCategory(r.error), 'Accessibility service is not available');
      log(`readScreen ~${r.tokenEstimate} tokens`);
      return JSON.parse(r.json) as ScreenSnapshot;
    },
    tap: async (sid, i, note) => toResult(await mod.tap(sid, i, note ?? null)),
    typeText: async (sid, i, text) => toResult(await mod.typeText(sid, i, text)),
    scroll: async (sid, i, dir) => toResult(await mod.scroll(sid, i, dir === 'forward')),
    back: async () => toResult(await mod.back()),
    home: async () => toResult(await mod.home()),
    openApp: async (pkg) => toResult(await mod.openApp(pkg)),
    openIntent: async (spec) => toResult(await mod.openIntent(spec)),
    waitForChange: (ms) => mod.waitForChange(ms),
    sleep: async (ms) => {
      await mod.sleep(ms);
    },
    isStopRequested: () => mod.isStopRequested(),
    isReady: () => mod.isServiceEnabled(),
    renewConfirmation: async (sid, i) => mod.renewConfirmation(sid, i),
    onStopRequested: (listener) => {
      const sub = mod.addListener('onStop', () => listener());
      return () => sub.remove();
    },
  };
}
