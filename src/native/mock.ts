import type {
  NativePermissionStates,
  NativeShortcut,
  NativeSpeechEvent,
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
export type MockControl = {
  permissions?: Partial<NativePermissionStates>;
  /**
   * UPD-2 web tests: pretend the installed native build number is this. The update gate then applies even
   * in the development web build (read in src/updates/UpdatesProvider.tsx, web + debug builds only).
   */
  nativeBuild?: number;
  opened?: string[];
  /**
   * Browser sign-in callback (AI-5): 'approve' answers with a code, the expected state and
   * an issued client id; 'deny' with error=access_denied; 'timeout' fails. Missing = never answers.
   */
  loopback?: 'approve' | 'deny' | 'timeout' | 'busy';
  /** Last loopback request (port, path) the app made, for assertions. */
  loopbackRequests?: { port: number; path: string }[];
  /**
   * M4 pretend screen (compact JSON object). When set, readScreen returns it and screen
   * actions / intents succeed and are recorded in `actions`.
   */
  screen?: Record<string, unknown>;
  actions?: string[];
  /** How the pill confirmation answers (default 'unavailable'). */
  confirm?: 'confirm' | 'cancel' | 'timeout' | 'unavailable';
  /** Last confirmation question shown on the pill (M5). */
  asked?: string[];
  /** Safety policy pushed to the native guard (M5). */
  policy?: unknown;
  /** Command given to the native recipient check (M5). */
  command?: string | null;
  /** M6 round 3: the answers given to the native payment check only. */
  answers?: string | null;
  /** Result notifications posted (AGT-7). */
  notified?: { title: string; text: string }[];
  /**
   * M6 pretend speech recogniser (CMD-2). Each startListening takes the next entry of `results`
   * (partial = its first word, then final); `error` makes it fail with that name instead;
   * `waitForStop` holds the final result until stopListening (hold-to-talk); `available: false`
   * = no recogniser on this phone; `languages` = what getSpeechLanguages answers (default null).
   */
  speech?: { results?: string[]; error?: string; waitForStop?: boolean; available?: boolean; languages?: string[] | null };
  /** Languages startListening was called with, and 'stop' / 'cancel' calls. */
  listened?: string[];
  /** Text-to-speech calls (CMD-3). */
  spoken?: { text: string; language: string }[];
  /** CMD-4: the "Ask" notification (null when hidden), shortcuts, pin requests, assistant state, showApp calls. */
  askNotification?: { title: string; voiceLabel: string; typeLabel: string; voiceUri: string; typeUri: string } | null;
  shortcuts?: NativeShortcut[];
  pinned?: NativeShortcut[];
  defaultAssistant?: boolean;
  shown?: string[];
  /** CMD-4: the per-install launch token the mock reports (default MOCK_LAUNCH_TOKEN). */
  launchToken?: string;
  /** OSS-4: what getSigningCertSha256 reports (default: nothing, like web). */
  signingCerts?: string[];
};

/** The mock's launch token (tests build "the app's own" links with it). */
export const MOCK_LAUNCH_TOKEN = '0123456789abcdef0123456789abcdef'; // gitleaks:allow (fake test value)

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
  let loopbackCancelled = false;
  const speechListeners = new Set<(e: NativeSpeechEvent) => void>();
  const emitSpeech = (e: NativeSpeechEvent) => speechListeners.forEach((l) => l(e));
  /** The final text a hold-to-talk session delivers on stopListening. */
  let heldResult: string | null = null;
  let listening = false;
  const refused = async () => ({ ok: false, error: 'PERMISSION_MISSING', message: 'Not on an Android phone' });
  /** Screen action: refused unless a test set a pretend screen, then recorded. */
  const act =
    (name: string) =>
    async (...args: unknown[]) => {
      const c = control();
      if (!c.screen) return refused();
      (c.actions ??= []).push(`${name}:${JSON.stringify(args)}`);
      return { ok: true };
    };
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
    readScreen: async () => {
      const screen = control().screen;
      if (!screen) return { ok: false, error: 'PERMISSION_MISSING' };
      const json = JSON.stringify(screen);
      return { ok: true, json, tokenEstimate: Math.ceil(json.length / 4) };
    },
    tap: act('tap'),
    typeText: act('typeText'),
    scroll: act('scroll'),
    back: act('back'),
    home: act('home'),
    openApp: act('openApp'),
    openIntent: act('openIntent'),
    askConfirmation: async (question) => {
      (control().asked ??= []).push(question);
      return control().confirm ?? 'unavailable';
    },
    renewConfirmation: () => !!control().screen,
    getLaunchToken: () => (control().launchToken ??= MOCK_LAUNCH_TOKEN),
    setSafetyPolicy: (policy) => {
      control().policy = policy;
    },
    setTaskCommand: (command, answers) => {
      control().command = command;
      control().answers = answers;
    },
    notifyResult: (title, text) => {
      (control().notified ??= []).push({ title, text });
    },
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
    awaitLoopbackCallback: (port, path, state) =>
      new Promise((resolve) => {
        const c = control();
        (c.loopbackRequests ??= []).push({ port, path });
        const answer = () => {
          const mode = control().loopback;
          if (!mode) return false;
          if (mode === 'approve') resolve({ ok: true, query: { code: 'mock-code', state, client_id: 'app_mock_issued' } });
          else if (mode === 'deny') resolve({ ok: true, query: { error: 'access_denied', state } });
          else resolve({ ok: false, error: mode === 'busy' ? 'PORT_BUSY' : 'TIMEOUT' });
          return true;
        };
        if (answer()) return;
        // Poll so a UI test can decide after the browser opened.
        const timer = setInterval(() => {
          if (answer() || loopbackCancelled) {
            clearInterval(timer);
            if (loopbackCancelled) resolve({ ok: false, error: 'CANCELLED' });
          }
        }, 100);
        loopbackCancelled = false;
      }),
    cancelLoopbackCallback: () => {
      loopbackCancelled = true;
    },
    isSpeechAvailable: () => control().speech?.available !== false,
    startListening: (language) => {
      const c = control();
      (c.listened ??= []).push(language);
      listening = true;
      const sp = c.speech ?? {};
      setTimeout(() => {
        emitSpeech({ type: 'ready' });
        if (sp.available === false || sp.error) {
          listening = false;
          emitSpeech({ type: 'error', error: sp.available === false ? 'UNAVAILABLE' : sp.error! });
          emitSpeech({ type: 'end' });
          return;
        }
        const text = sp.results?.shift() ?? null;
        if (text) emitSpeech({ type: 'partial', text: text.split(' ')[0]! });
        if (sp.waitForStop) {
          heldResult = text;
          return;
        }
        setTimeout(() => {
          if (!listening) return;
          listening = false;
          if (text) emitSpeech({ type: 'final', text });
          else emitSpeech({ type: 'error', error: 'NO_SPEECH' });
          emitSpeech({ type: 'end' });
        }, 50);
      }, 30);
    },
    stopListening: () => {
      (control().listened ??= []).push('stop');
      if (!listening || control().speech?.waitForStop !== true) return;
      listening = false;
      const text = heldResult;
      heldResult = null;
      setTimeout(() => {
        if (text) emitSpeech({ type: 'final', text });
        else emitSpeech({ type: 'error', error: 'NO_MATCH' });
        emitSpeech({ type: 'end' });
      }, 20);
    },
    cancelListening: () => {
      (control().listened ??= []).push('cancel');
      if (!listening) return;
      listening = false;
      heldResult = null;
      emitSpeech({ type: 'end' });
    },
    getSpeechLanguages: async () => control().speech?.languages ?? null,
    speak: (text, language) => {
      (control().spoken ??= []).push({ text, language });
    },
    stopSpeaking: () => {},
    showAskNotification: (title, voiceLabel, typeLabel, voiceUri, typeUri) => {
      const c = control();
      if (!mockStates().notifications) return false;
      c.askNotification = { title, voiceLabel, typeLabel, voiceUri, typeUri };
      return true;
    },
    hideAskNotification: () => {
      control().askNotification = null;
    },
    setLaunchShortcuts: (items) => {
      control().shortcuts = items;
      return true;
    },
    pinShortcut: (id, label, uri) => {
      (control().pinned ??= []).push({ id, label, uri });
      return true;
    },
    isDefaultAssistant: () => control().defaultAssistant === true,
    openAssistantSettings: () => opened('assistant'),
    showApp: (uri) => {
      (control().shown ??= []).push(uri);
      return true;
    },
    getSigningCertSha256: () => control().signingCerts ?? [],
    addListener: ((event: string, listener: (e: never) => void) => {
      if (event === 'onSpeech') {
        const l = listener as (e: NativeSpeechEvent) => void;
        speechListeners.add(l);
        return { remove: () => speechListeners.delete(l) };
      }
      if (event !== 'onStop') return { remove: () => {} };
      const l = listener as (e: { at: number }) => void;
      stopListeners.add(l);
      return { remove: () => stopListeners.delete(l) };
    }) as PhoneAgentCoreNative['addListener'],
  };
}
