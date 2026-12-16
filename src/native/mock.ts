import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';

/**
 * Stand-in for the Kotlin module on web / in Jest. Reports the accessibility
 * service as off and refuses screen actions with PERMISSION_MISSING. STOP wakes
 * sleeps and fires onStop, like the native module.
 */
export function createMockAgentModule(): PhoneAgentCoreNative {
  let stop = false;
  const stopListeners = new Set<(e: { at: number }) => void>();
  const sleepers = new Set<() => void>();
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
    sleep: (ms) =>
      new Promise((resolve) => {
        if (stop) return resolve(false);
        const wake = () => {
          clearTimeout(timer);
          sleepers.delete(wake);
          resolve(false);
        };
        const timer = setTimeout(() => {
          sleepers.delete(wake);
          resolve(true);
        }, ms);
        sleepers.add(wake);
      }),
    startForeground: () => {},
    updateForeground: () => {},
    stopForeground: () => {},
    showPill: () => false,
    updatePill: () => {},
    hidePill: () => {},
    isStopRequested: () => stop,
    requestStop: () => {
      stop = true;
      [...sleepers].forEach((wake) => wake());
      stopListeners.forEach((l) => l({ at: Date.now() }));
    },
    clearStop: () => {
      stop = false;
    },
    getRecordedScreens: () => [],
    setRecordingEnabled: () => {},
    clearLocalData: () => {},
    startNativeLoopTest: () => {},
    getNativeLoopResult: () => null,
    addListener: ((event: string, listener: (e: { at: number }) => void) => {
      if (event !== 'onStop') return { remove: () => {} };
      stopListeners.add(listener);
      return { remove: () => stopListeners.delete(listener) };
    }) as PhoneAgentCoreNative['addListener'],
  };
}
