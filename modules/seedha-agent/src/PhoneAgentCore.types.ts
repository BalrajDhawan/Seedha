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

export type PhoneAgentCoreEvents = {
  onStop: (e: { at: number }) => void;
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
  tap(sid: number, index: number): Promise<NativeActionResult>;
  typeText(sid: number, index: number, text: string): Promise<NativeActionResult>;
  scroll(sid: number, index: number, forward: boolean): Promise<NativeActionResult>;
  back(): Promise<NativeActionResult>;
  home(): Promise<NativeActionResult>;
  openApp(pkg: string): Promise<NativeActionResult>;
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
  addListener<K extends keyof PhoneAgentCoreEvents>(
    event: K,
    listener: PhoneAgentCoreEvents[K],
  ): { remove(): void };
}
