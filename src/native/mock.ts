import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';

/**
 * Stand-in for the Kotlin module on web / in Jest. Reports the accessibility
 * service as off and refuses screen actions with PERMISSION_MISSING.
 */
export function createMockAgentModule(): PhoneAgentCoreNative {
  let stop = false;
  const refused = async () => ({ ok: false, error: 'PERMISSION_MISSING', message: 'Not on an Android phone' });
  return {
    isServiceEnabled: () => false,
    isServiceEnabledInSettings: () => false,
    openAccessibilitySettings: () => {},
    readScreen: async () => ({ ok: false, error: 'PERMISSION_MISSING' }),
    tap: refused,
    typeText: refused,
    scroll: refused,
    back: refused,
    home: refused,
    openApp: refused,
    waitForChange: async () => false,
    sleep: (ms) => new Promise((resolve) => setTimeout(() => resolve(true), ms)),
    startForeground: () => {},
    updateForeground: () => {},
    stopForeground: () => {},
    showPill: () => false,
    updatePill: () => {},
    hidePill: () => {},
    isStopRequested: () => stop,
    requestStop: () => {
      stop = true;
    },
    clearStop: () => {
      stop = false;
    },
    getRecordedScreens: () => [],
    startNativeLoopTest: () => {},
    getNativeLoopResult: () => null,
    addListener: () => ({ remove: () => {} }),
  };
}
