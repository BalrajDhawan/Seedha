/**
 * OSS-7 / ANL-1 / ANL-3: the account's two privacy switches as this phone knows them — "analytics on" and
 * "Help improve" (share command text). They decide whether analytics rows and crash reports leave the phone.
 *
 * The copy is saved on the phone WITH the account id (carried forward 47, review M7-round3 SHOULD-1), so the
 * next launch knows "off" before any network, and a saved "on" of one account never applies to another
 * account on the same phone: while the signed-in account has no known setting, everything counts as off.
 *
 * A user's "off" that could not reach the server yet is kept as `pending`: the phone's choice wins over the
 * server's older "on" until it has been saved there (src/analytics/client.ts retries on every flush).
 * Pure apart from the storage passed in, so it is unit-tested.
 */
export type Flags = { analyticsEnabled: boolean; shareCommandText: boolean };

type Saved = Flags & { userId: string; pending?: boolean };
type Storage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export const FLAGS_KEY = 'analytics.flags.v2';
/** The M7 copy had no account id; it is dropped (unknown = off until the server answers once). */
export const OLD_FLAGS_KEY = 'analytics.flags.v1';

const asFlags = (f: Partial<Flags> | null | undefined): Flags => ({
  analyticsEnabled: f?.analyticsEnabled !== false,
  shareCommandText: f?.shareCommandText === true,
});

export class FlagStore {
  private user: string | null = null;
  private flags: Flags | null = null;
  private pending = false;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: Storage) {}

  /** The switches of the bound account, or null when not known (= treat as off). */
  current(): Flags | null {
    return this.flags;
  }

  currentUser(): string | null {
    return this.user;
  }

  /** True only when the bound account's analytics setting is KNOWN to be on. */
  knownOn(): boolean {
    return this.flags?.analyticsEnabled === true;
  }

  /** The phone holds a choice the server has not confirmed yet. */
  isPending(): boolean {
    return this.pending;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * The signed-in account changed (or the app started). Another account's switches are forgotten at once
   * (unknown = off); then the copy saved on the phone is used if — and only if — it belongs to this account.
   */
  async bindUser(userId: string | null): Promise<void> {
    if (userId !== this.user) {
      this.user = userId;
      this.set(null, false, false);
    }
    if (!userId || this.flags) return;
    try {
      void this.storage.removeItem(OLD_FLAGS_KEY).catch(() => {});
      const raw = await this.storage.getItem(FLAGS_KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<Saved>) : null;
      // Still the same account, nothing newer arrived meanwhile, and the copy is this account's.
      if (saved && saved.userId === userId && this.user === userId && this.flags === null) {
        this.set(asFlags(saved), saved.pending === true, false);
      }
    } catch {
      // unknown = off until the server answers
    }
  }

  /**
   * The server's answer for `userId`. The phone's own unconfirmed choice wins (returned instead).
   * An answer for another account than the bound one is ignored (returns null).
   */
  fromServer(userId: string, server: Partial<Flags>): Flags | null {
    if (this.user === null) this.user = userId; // flush before the screen bound the account
    if (this.user !== userId) return null;
    if (this.pending && this.flags) return this.flags;
    this.set(asFlags(server), false);
    return this.flags;
  }

  /** The user changed a switch on this phone. `pending` = not saved on the server yet. */
  local(userId: string, change: Partial<Flags>, pending: boolean): void {
    if (this.user !== userId) {
      this.user = userId;
      this.flags = null;
    }
    this.set({ ...asFlags(this.flags), ...change }, pending);
  }

  /** The server now holds the phone's choice. */
  confirmSynced(userId: string): void {
    if (this.user !== userId || !this.pending) return;
    this.set(this.flags, false);
  }

  /** Sign-out / delete my account: forget everything (saved copy too). */
  clear(save = true): void {
    this.user = null;
    this.set(null, false, save);
  }

  private set(next: Flags | null, pending: boolean, save = true): void {
    const changed = JSON.stringify(next) !== JSON.stringify(this.flags);
    this.flags = next;
    this.pending = next ? pending : false;
    if (save) {
      const write =
        next && this.user
          ? this.storage.setItem(FLAGS_KEY, JSON.stringify({ userId: this.user, ...next, pending: this.pending } satisfies Saved))
          : this.storage.removeItem(FLAGS_KEY);
      void write.catch(() => {});
    }
    if (changed) this.listeners.forEach((l) => l());
  }
}
