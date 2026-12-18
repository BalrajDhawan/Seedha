import type { FlagStore } from './flags';

/**
 * OSS-7: turning the one analytics switch on or off (QUESTIONS 22, owner-agreed: it also controls crash
 * reports).
 *
 * OFF takes effect on the phone FIRST, before any network: the switch is remembered for this account, crash
 * reporting is closed (`Sentry.close()`), and rows waiting in the analytics queue are deleted. Then the server
 * is told. If the server cannot be reached, the phone stays off and keeps retrying (the choice is "pending").
 *
 * ON is saved on the server first; only then does the phone start sending again (crash reporting restarts
 * through the root layout, which also checks consent).
 */
export type SwitchDeps = {
  store: FlagStore;
  userId: string;
  saveOnServer(on: boolean): Promise<void>;
  stopCrashReporting(): void;
  clearQueue(): Promise<void>;
};

export type SwitchResult = 'saved' | 'saved-on-phone-only';

export async function switchAnalytics(on: boolean, d: SwitchDeps): Promise<SwitchResult> {
  if (!on) {
    d.store.local(d.userId, { analyticsEnabled: false }, true);
    try {
      d.stopCrashReporting();
    } catch {
      // never blocks the switch
    }
    await d.clearQueue().catch(() => {});
    try {
      await d.saveOnServer(false);
      d.store.confirmSynced(d.userId);
      return 'saved';
    } catch {
      return 'saved-on-phone-only';
    }
  }
  await d.saveOnServer(true); // throws: stays off, the screen shows the error
  d.store.local(d.userId, { analyticsEnabled: true }, false);
  return 'saved';
}
