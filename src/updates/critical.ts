import type { CriticalUpdates } from '../config/remoteConfigDefaults';

/**
 * UPD-1: when is an over-the-air update "critical"? (Decision in DECISIONS.md, M8.)
 *
 * The owner marks it in remote config, not in the update itself: `critical_updates.<channel>` holds an ISO
 * time. An update published at or after that time is critical for a phone whose running bundle is older than
 * that time. Why remote config: putting a marker in the app config would change the native fingerprint (UPD-3)
 * and so stop the update from reaching any phone; remote config can also mark an update critical after it was
 * published, and a later normal update still carries the fix, so it is critical too.
 *
 * A "roll back to the built-in bundle" (published with `eas update:rollback`) is critical under the same
 * marker: the owner sets the time when rolling back a broken update.
 */
export type CriticalInput = {
  channel: string | null;
  critical: CriticalUpdates;
  /** When the new update was published (from its manifest); null for a roll back. */
  availableCreatedAt: string | Date | null;
  /** When the bundle running now was published (the built-in bundle: its build time). */
  runningCreatedAt: Date | null;
  isRollBack?: boolean;
};

const time = (v: string | Date | null): number | null => {
  if (v === null) return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

export function isCriticalUpdate(i: CriticalInput): boolean {
  if (i.channel !== 'beta' && i.channel !== 'production') return false;
  const since = time(i.critical[i.channel]);
  if (since === null) return false;
  const running = time(i.runningCreatedAt);
  // The phone already runs a bundle from after the marker: it has the fix.
  if (running !== null && running >= since) return false;
  if (i.isRollBack) return true;
  const available = time(i.availableCreatedAt);
  return available !== null && available >= since;
}
