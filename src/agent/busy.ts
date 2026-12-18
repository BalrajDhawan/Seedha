/**
 * Is the app in the middle of a task? (UPD-1: an update must never restart the app mid-task.)
 *
 * Every piece of work that drives other apps or must finish its bookkeeping marks itself busy:
 * the agent loop (`runAgent`), the whole home-screen run (task + saving the result to the chat),
 * and the AGT-9 background tests. Calls nest; the app is idle only when every one has ended.
 * The update controller (src/updates/controller.ts) waits for idle before it restarts the app.
 */
let count = 0;
const idleListeners = new Set<() => void>();

/** Marks the start of busy work. Call the returned function exactly once when it ends (extra calls are ignored). */
export function beginBusy(): () => void {
  count += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    count = Math.max(0, count - 1);
    if (count === 0) idleListeners.forEach((l) => l());
  };
}

/** Runs [work] marked as busy. */
export async function withBusy<T>(work: () => Promise<T>): Promise<T> {
  const end = beginBusy();
  try {
    return await work();
  } finally {
    end();
  }
}

export const isBusy = (): boolean => count > 0;

/** Called each time the app becomes idle. Returns an unsubscribe function. */
export function onIdle(listener: () => void): () => void {
  idleListeners.add(listener);
  return () => {
    idleListeners.delete(listener);
  };
}

/** Tests only. */
export function resetBusyForTests(): void {
  count = 0;
  idleListeners.clear();
}
