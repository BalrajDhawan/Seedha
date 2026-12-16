/** Shape of the Kotlin module (PhoneAgentModule.kt). Keep in sync. */
export type NativeActionResult = {
  ok: boolean;
  error?: string | null;
  message?: string | null;
};

export type NativeReadResult =
  | { ok: true; json: string; tokenEstimate: number }
  | { ok: false; error: string };

export type PhoneAgentCoreEvents = {
  onStop: (e: { at: number }) => void;
  onNativeLoopFinished: (e: { result: string }) => void;
  onServiceStateChanged: (e: { enabled: boolean }) => void;
};

export interface PhoneAgentCoreNative {
  isServiceEnabled(): boolean;
  isServiceEnabledInSettings(): boolean;
  openAccessibilitySettings(): void;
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
