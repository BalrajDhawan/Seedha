import type { IntentSpec } from '../../../src/agent/quickActions';

/** Shape of the Kotlin module (PhoneAgentModule.kt). Keep in sync. */
export type NativeActionResult = {
  ok: boolean;
  error?: string | null;
  message?: string | null;
};

export type NativeReadResult =
  | { ok: true; json: string; tokenEstimate: number }
  | { ok: false; error: string };

/** Raw permission state read from the phone (PermissionProbe.kt). The checklist logic is in src/permissions/. */
export type NativePermissionStates = {
  sdkInt: number;
  /** Build.MANUFACTURER, e.g. "Xiaomi", "samsung", "OPPO". */
  manufacturer: string;
  /** Build.BRAND, e.g. "Redmi", "realme", "POCO". */
  brand: string;
  /** Our service is switched on in Settings → Accessibility. */
  accessibilityInSettings: boolean;
  /** Android has started (bound) our service. */
  accessibilityConnected: boolean;
  restrictedSettings: 'not_needed' | 'allowed' | 'restricted' | 'unknown';
  microphone: boolean;
  notifications: boolean;
  /** The app is exempt from battery optimisation ("Unrestricted"). */
  batteryUnrestricted: boolean;
};

/** Result of a one-shot loopback callback listener (AI-5 browser sign-in). */
export type NativeLoopbackResult =
  | { ok: true; query: Record<string, string> }
  | { ok: false; error: 'TIMEOUT' | 'CANCELLED' | 'PORT_BUSY' | 'IO' | string };

/**
 * SAFE-1..5 policy for the native guard (M5). Built-in payment / blocked app lists are compiled
 * into the native module; these lists can only ADD to them. Anything missing = the safe default
 * (Ask first, Undo on, nothing switched off).
 */
export type NativeSafetyPolicy = {
  levels: { message: 'ask' | 'auto'; call: 'ask' | 'auto'; delete: 'ask' | 'auto' };
  undo: boolean;
  paymentApps: string[];
  blockedApps: string[];
  disabledApps: string[];
  agentDisabled: boolean;
};

/**
 * CMD-2 speech recognition events (SpeechInput.kt). `error` names: NETWORK, AUDIO, CLIENT, NO_SPEECH,
 * NO_MATCH, BUSY, PERMISSION, LANGUAGE, UNAVAILABLE, UNKNOWN. Every session ends with `end`.
 */
export type NativeSpeechEvent =
  | { type: 'ready' | 'processing' | 'end' }
  | { type: 'partial'; text: string }
  | { type: 'final'; text: string | null }
  | { type: 'error'; error: string };

/** CMD-4: one long-press-the-icon / home-screen shortcut. `uri` must be the app's own `<scheme>://ask` link. */
export type NativeShortcut = { id: string; label: string; uri: string };

export type PhoneAgentCoreEvents = {
  onStop: (e: { at: number }) => void;
  onSpeech: (e: NativeSpeechEvent) => void;
  onNativeLoopFinished: (e: { result: string }) => void;
  onServiceStateChanged: (e: { enabled: boolean }) => void;
};

export interface PhoneAgentCoreNative {
  isServiceEnabled(): boolean;
  isServiceEnabledInSettings(): boolean;
  openAccessibilitySettings(): void;
  getPermissionStates(): NativePermissionStates;
  /** App info page (Android 13+: ⋮ → Allow restricted settings). False if it could not be opened. */
  openAppDetails(): boolean;
  openNotificationSettings(): boolean;
  /** System dialog "Let app always run in background?", or the battery optimisation list. */
  requestBatteryExemption(): boolean;
  /** Opens a phone maker's own settings screen. False if this phone does not have it. */
  openComponent(pkg: string, cls: string): boolean;
  readScreen(): Promise<NativeReadResult>;
  /**
   * Taps element [index] of snapshot [sid]. The native guard (M5) classifies the element really
   * clicked: payment buttons are always refused; send/call/delete/settings taps need a grant from
   * askConfirmation for that element (message starts with "[confirm]" otherwise), or — in Fully
   * automatic mode — run after a 3-second Undo countdown showing [note] (USER_CANCELLED on Undo).
   */
  tap(sid: number, index: number, note: string | null): Promise<NativeActionResult>;
  typeText(sid: number, index: number, text: string): Promise<NativeActionResult>;
  scroll(sid: number, index: number, forward: boolean): Promise<NativeActionResult>;
  back(): Promise<NativeActionResult>;
  home(): Promise<NativeActionResult>;
  openApp(pkg: string): Promise<NativeActionResult>;
  /**
   * Opens a link / system intent (quick actions, AGT-6). [spec] is an IntentSpec
   * (src/agent/quickActions.ts); the native IntentGuard allows only VIEW, DIAL, SENDTO,
   * SET_ALARM and SET_TIMER with fixed schemes and extras (never CALL or SEND).
   */
  openIntent(spec: IntentSpec): Promise<NativeActionResult>;
  /**
   * Shows [question] on the floating pill with Confirm / Cancel (SAFE-1 groundwork, M4) and
   * waits for the answer. STOP counts as cancel. 'unavailable' when the pill cannot be shown.
   */
  askConfirmation(
    question: string,
    timeoutMs: number,
    sid: number | null,
    index: number | null,
  ): Promise<'confirm' | 'cancel' | 'timeout' | 'unavailable'>;
  /** Carried forward 40: keep the user's grant for the identical element one more read; never creates one. */
  renewConfirmation(sid: number, index: number): boolean;
  /** CMD-4: the per-install launch token for the app's own shortcut / notification / assist links. */
  getLaunchToken(): string;
  /** M5: the user's levels and the app lists for the native guard. Pushed before every step. */
  setSafetyPolicy(policy: NativeSafetyPolicy): void;
  /** M5 SAFE-2a: the user's command for the native recipient check (memory only); null clears it. */
  setTaskCommand(command: string | null, answers: string | null): void;
  /** Posts the task result as a normal (dismissable) notification (AGT-7). */
  notifyResult(title: string, text: string): void;
  waitForChange(timeoutMs: number): Promise<boolean>;
  /** Native timer that keeps running in the background. Resolves false if STOP woke it early. */
  sleep(ms: number): Promise<boolean>;
  startForeground(text: string): void;
  updateForeground(text: string): void;
  stopForeground(): void;
  showPill(text: string): boolean;
  updatePill(text: string): void;
  hidePill(): void;
  isStopRequested(): boolean;
  requestStop(): void;
  clearStop(): void;
  getRecordedScreens(): string[];
  /** Keep the last 20 screens in memory (debug reports). Off by default; JS enables it only in dev/preview builds. */
  setRecordingEnabled(enabled: boolean): void;
  /** Deletes everything the native part stores on the phone (screen buffer, AGT-9 results). PRIV-1. */
  clearLocalData(): void;
  startNativeLoopTest(durationMs: number, intervalMs: number): void;
  getNativeLoopResult(): string | null;
  /**
   * Listens once on 127.0.0.1:[port] for a browser redirect to [path] carrying [state];
   * serves a small "go back to the app" page linking to [returnUrl]. AI-5.
   */
  awaitLoopbackCallback(port: number, path: string, state: string, timeoutMs: number, returnUrl: string): Promise<NativeLoopbackResult>;
  cancelLoopbackCallback(): void;
  /** CMD-2: the phone has a speech recogniser. */
  isSpeechAvailable(): boolean;
  /** CMD-2: start listening in [language] ("en-IN", "hi-IN", "pa-IN"); results come as `onSpeech` events. */
  startListening(language: string): void;
  /** CMD-2: stop and deliver what was heard. */
  stopListening(): void;
  /** CMD-2: stop without a result. */
  cancelListening(): void;
  /** CMD-2: languages the recogniser supports (Android 13+), or null when the phone can't tell. */
  getSpeechLanguages(): Promise<string[] | null>;
  /** CMD-3: speak [text] with the phone's text-to-speech (JS decides what may be spoken). */
  speak(text: string, language: string): void;
  stopSpeaking(): void;
  /** CMD-4: the "Ask <app>" notification. False when notifications are off. */
  showAskNotification(title: string, voiceLabel: string, typeLabel: string, voiceUri: string, typeUri: string): boolean;
  hideAskNotification(): void;
  /** CMD-4: long-press-the-app-icon shortcuts. */
  setLaunchShortcuts(items: NativeShortcut[]): boolean;
  /** CMD-4: asks the launcher to add a shortcut to the home screen. */
  pinShortcut(id: string, label: string, uri: string): boolean;
  /** CMD-4: the user picked this app as the digital assistant (long-press home). */
  isDefaultAssistant(): boolean;
  /** CMD-4: opens the phone's "digital assistant app" setting. False if it has none. */
  openAssistantSettings(): boolean;
  /** CMD-5: brings the app to the front on its own ask link (a question waits in the chat). */
  showApp(uri: string): boolean;
  /**
   * OSS-4 About screen: SHA-256 fingerprint(s) ("AB:CD:…") of the certificate this installed app is signed with.
   * Missing in APKs built before M9 (the JS wrapper checks).
   */
  getSigningCertSha256?(): string[];
  addListener<K extends keyof PhoneAgentCoreEvents>(
    event: K,
    listener: PhoneAgentCoreEvents[K],
  ): { remove(): void };
}
