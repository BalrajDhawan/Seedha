import type { CriticalUpdates } from '../config/remoteConfigDefaults';
import { isCriticalUpdate } from './critical';

/**
 * UPD-1 over-the-air updates (JavaScript, screens, prompts), driven from JS so the rules below hold:
 *
 *  - Check and download in the background: at launch, when the app comes back to the front (at most every
 *    30 minutes), and from Settings → "Check for updates". Never while a task is running.
 *  - A normal update is used the next time the app is opened (expo-updates launches the newest downloaded
 *    bundle that matches this build's runtime version, UPD-3). Settings also offers "Restart now".
 *  - A critical update (src/updates/critical.ts) is applied right away with a short notice — but only when no
 *    task is running (src/agent/busy.ts) and the app is on screen; otherwise it waits for both.
 *  - No-op when updates are off: development builds, the web build, tests (no `api`).
 *
 * The native side never checks by itself (`checkAutomatically: ON_ERROR_RECOVERY` in app.config.ts), except
 * to recover from an update that crashes at start-up.
 */
export type UpdatesApi = {
  channel: string | null;
  updateId: string | null;
  runtimeVersion: string | null;
  /** When the running bundle was published (the built-in bundle: its build time). */
  createdAt: Date | null;
  isEmbeddedLaunch: boolean;
  checkForUpdateAsync(): Promise<{ isAvailable: boolean; isRollBackToEmbedded?: boolean; manifest?: UpdateManifest }>;
  fetchUpdateAsync(): Promise<{ isNew: boolean; isRollBackToEmbedded?: boolean; manifest?: UpdateManifest }>;
  reloadAsync(): Promise<void>;
};
export type UpdateManifest = { id?: string; createdAt?: string };

export type UpdatePhase =
  | 'off'
  | 'idle'
  | 'checking'
  | 'downloading'
  /** A normal update is downloaded: used at the next launch. */
  | 'ready'
  /** A critical update is downloaded and waits for the task to end / the app to be on screen. */
  | 'waiting-to-apply'
  /** The short notice is showing; the app restarts after it. */
  | 'applying';

export type UpdateState = {
  phase: UpdatePhase;
  channel: string | null;
  runningId: string | null;
  /** True while the bundle built into the APK runs (no over-the-air update applied yet). */
  runningEmbedded: boolean;
  runtimeVersion: string | null;
  lastCheckedAt: number | null;
  lastError: string | null;
  /** The downloaded update waiting to be used. */
  ready: { id: string | null; createdAt: string | null; rollBack: boolean; critical: boolean } | null;
};

export const CHECK_INTERVAL_MS = 30 * 60 * 1000;
export const NOTICE_MS = 3000;

export type ControllerDeps = {
  /** Null = updates off (development / web / tests / no project). */
  api: UpdatesApi | null;
  isBusy: () => boolean;
  /** True while a restart must wait (a task, or the user is speaking / typing a command). Default: isBusy. */
  isRestartHeld?: () => boolean;
  onIdle: (listener: () => void) => () => void;
  isForeground: () => boolean;
  critical: () => CriticalUpdates;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  log?: (line: string) => void;
  noticeMs?: number;
  checkIntervalMs?: number;
};

export class UpdateController {
  private state: UpdateState;
  private readonly listeners = new Set<(s: UpdateState) => void>();
  private inFlight: Promise<void> | null = null;
  private stopIdle: (() => void) | null = null;
  /** A "Check for updates" press that had to wait for a task: it is still treated as a press when the task ends. */
  private manualPending = false;

  constructor(private readonly d: ControllerDeps) {
    this.state = {
      phase: d.api ? 'idle' : 'off',
      channel: d.api?.channel ?? null,
      runningId: d.api?.updateId ?? null,
      runningEmbedded: d.api?.isEmbeddedLaunch ?? true,
      runtimeVersion: d.api?.runtimeVersion ?? null,
      lastCheckedAt: null,
      lastError: null,
      ready: null,
    };
  }

  get current(): UpdateState {
    return this.state;
  }

  subscribe(l: (s: UpdateState) => void): () => void {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  private set(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l(this.state));
  }

  private log(line: string) {
    this.d.log?.(`updates: ${line}`);
  }

  private now() {
    return (this.d.now ?? Date.now)();
  }

  /**
   * Checks the update server and downloads a new update. `manual` (Settings button) ignores the 30-minute
   * spacing. Skipped while a task runs (it is retried when the task ends).
   */
  check(opts: { manual?: boolean } = {}): Promise<void> {
    const api = this.d.api;
    if (!api) return Promise.resolve();
    if (this.state.phase === 'waiting-to-apply' || this.state.phase === 'applying') return Promise.resolve();
    if (this.d.isBusy()) {
      this.log('check postponed: a task is running');
      this.manualPending ||= opts.manual === true;
      this.whenIdle();
      return Promise.resolve();
    }
    const manual = opts.manual === true || this.manualPending;
    this.manualPending = false;
    const last = this.state.lastCheckedAt;
    // A clock that went backwards (elapsed < 0) counts as "due", so automatic checks never stop (review SHOULD-3).
    const elapsed = last === null ? Infinity : this.now() - last;
    if (!manual && elapsed >= 0 && elapsed < (this.d.checkIntervalMs ?? CHECK_INTERVAL_MS)) {
      return Promise.resolve();
    }
    if (!this.inFlight) {
      this.inFlight = this.doCheck(api).finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  private async doCheck(api: UpdatesApi): Promise<void> {
    const before = this.state.phase;
    this.set({ phase: 'checking', lastError: null });
    try {
      const res = await api.checkForUpdateAsync();
      this.set({ lastCheckedAt: this.now() });
      if (!res.isAvailable && !res.isRollBackToEmbedded) {
        // Keep an already-downloaded update ready.
        this.set({ phase: before === 'ready' ? 'ready' : 'idle' });
        return;
      }
      this.set({ phase: 'downloading' });
      const got = await api.fetchUpdateAsync();
      const rollBack = res.isRollBackToEmbedded === true || got.isRollBackToEmbedded === true;
      const manifest = got.manifest ?? res.manifest ?? {};
      const ready = {
        id: manifest.id ?? null,
        createdAt: manifest.createdAt ?? null,
        rollBack,
        critical: false,
      };
      ready.critical = this.isCritical(ready);
      this.log(`downloaded ${rollBack ? 'roll back' : (ready.id ?? '?')}${ready.critical ? ' (critical)' : ''}`);
      this.set({ ready, phase: 'ready' });
      if (ready.critical) this.applyWhenSafe();
    } catch (e) {
      this.log(`check failed: ${(e as Error).message}`);
      this.set({ phase: this.state.ready ? 'ready' : 'idle', lastError: (e as Error).message, lastCheckedAt: this.now() });
    }
  }

  private isCritical(r: NonNullable<UpdateState['ready']>): boolean {
    return isCriticalUpdate({
      channel: this.state.channel,
      critical: this.d.critical(),
      availableCreatedAt: r.createdAt,
      runningCreatedAt: this.d.api?.createdAt ?? null,
      isRollBack: r.rollBack,
    });
  }

  /** Remote config changed: a downloaded update may have just been marked critical. */
  reevaluate(): void {
    const r = this.state.ready;
    if (!r || r.critical) return;
    if (this.isCritical(r)) {
      this.set({ ready: { ...r, critical: true } });
      this.applyWhenSafe();
    }
  }

  /** The app came back to the front: apply a waiting critical update, then check if due. */
  onForeground(): void {
    if (this.state.phase === 'waiting-to-apply') void this.tryApply();
    else void this.check();
  }

  private whenIdle() {
    if (this.stopIdle) return;
    this.stopIdle = this.d.onIdle(() => {
      this.stopIdle?.();
      this.stopIdle = null;
      if (this.state.phase === 'waiting-to-apply') void this.tryApply();
      else void this.check();
    });
  }

  private applyWhenSafe() {
    this.set({ phase: 'waiting-to-apply' });
    void this.tryApply();
  }

  /** Applies the waiting critical update if no task is running and the app is on screen; otherwise waits. */
  private held(): boolean {
    return (this.d.isRestartHeld ?? this.d.isBusy)();
  }

  private async tryApply(): Promise<void> {
    if (this.state.phase !== 'waiting-to-apply') return;
    if (this.held()) {
      this.log('critical update waits: a task is running or a command is being given');
      this.whenIdle();
      return;
    }
    if (!this.d.isForeground()) {
      this.log('critical update waits: app not on screen');
      return; // onForeground() tries again
    }
    this.set({ phase: 'applying' });
    await (this.d.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(this.d.noticeMs ?? NOTICE_MS);
    // A task may have started (or the user started speaking / typing) while the notice showed: never restart
    // under it. The user may also have left the app during the notice (review SHOULD-2): wait for their return.
    if (this.held()) {
      this.set({ phase: 'waiting-to-apply' });
      this.whenIdle();
      return;
    }
    if (!this.d.isForeground()) {
      this.set({ phase: 'waiting-to-apply' });
      return; // onForeground() tries again
    }
    await this.reload();
  }

  /**
   * Settings → "Restart now" for a downloaded update. 'busy' while a task runs; 'failed' when the restart
   * itself failed (lastError says why); 'none' with nothing downloaded; 'ok' otherwise.
   */
  async restartNow(): Promise<'ok' | 'busy' | 'failed' | 'none'> {
    if (!this.d.api || !this.state.ready) return 'none';
    if (this.d.isBusy()) return 'busy';
    await this.reload();
    return this.state.phase === 'applying' ? 'ok' : 'failed';
  }

  private async reload() {
    this.set({ phase: 'applying' });
    try {
      this.log('restarting to apply the update');
      await this.d.api!.reloadAsync();
    } catch (e) {
      this.log(`restart failed: ${(e as Error).message}`);
      this.set({ phase: 'ready', lastError: (e as Error).message });
    }
  }
}
