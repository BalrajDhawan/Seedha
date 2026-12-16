import type {
  NativePermissionStates,
  PhoneAgentCoreNative,
} from '../../modules/seedha-agent/src/PhoneAgentCore.types';

/** Permission state the mock reports unless a test overrides it: a sideloaded Android 14 phone, nothing allowed yet. */
export const MOCK_DEFAULT_PERMISSIONS: NativePermissionStates = {
  sdkInt: 34,
  manufacturer: 'Google',
  brand: 'google',
  accessibilityInSettings: false,
  accessibilityConnected: false,
  restrictedSettings: 'restricted',
  microphone: false,
  notifications: false,
  batteryUnrestricted: false,
};

/**
 * Test hook (web UI tests / Jest only — the mock is never used on a phone): set
 * `globalThis.__PHONE_AGENT_MOCK__ = { permissions: {...} }` to pretend permissions are on,
 * and read `opened` to see which system screens the app tried to open.
 */
export type MockControl = { permissions?: Partial<NativePermissionStates>; opened?: string[] };

function control(): MockControl & { opened: string[] } {
  const g = globalThis as { __PHONE_AGENT_MOCK__?: MockControl };
  g.__PHONE_AGENT_MOCK__ ??= {};
  g.__PHONE_AGENT_MOCK__.opened ??= [];
  return g.__PHONE_AGENT_MOCK__ as MockControl & { opened: string[] };
}

const mockStates = (): NativePermissionStates => ({ ...MOCK_DEFAULT_PERMISSIONS, ...control().permissions });
const opened = (what: string) => {
  control().opened.push(what);
  return true;
};

/**
 * Stand-in for the Kotlin module on web / in Jest. Reports the accessibility
 * service as off (unless a test overrides it) and refuses screen actions with
 * PERMISSION_MISSING. STOP wakes sleeps and fires onStop, like the native module.
 */
export function createMockAgentModule(): PhoneAgentCoreNative {
  let stop = false;
  const stopListeners = new Set<(e: { at: number }) => void>();
  const sleepers = new Set<() => void>();
  const refused = async () => ({ ok: false, error: 'PERMISSION_MISSING', message: 'Not on an Android phone' });
  return {
    isServiceEnabled: () => {
      const p = mockStates();
      return p.accessibilityInSettings && p.accessibilityConnected;
    },
    isServiceEnabledInSettings: () => mockStates().accessibilityInSettings,
    openAccessibilitySettings: () => {
      opened('accessibility');
    },
    getPermissionStates: mockStates,
    openAppDetails: () => opened('appDetails'),
    openNotificationSettings: () => opened('notifications'),
    requestBatteryExemption: () => opened('battery'),
    openComponent: (pkg, cls) => opened(`component:${pkg}/${cls}`),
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
