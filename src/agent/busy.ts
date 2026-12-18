/**
 * Is the app in the middle of a task? (UPD-1: an update must never restart the app mid-task.)
 *
 * Every piece of work that drives other apps or must finish its bookkeeping marks itself busy:
 * the agent loop (`runAgent`), the whole home-screen run (task + saving the result to the chat),
 * and the AGT-9 background tests. Calls nest; the app is idle only when every one has ended.
 * The update controller (src/updates/controller.ts) waits for idle before it restarts the app.
 */
let count = 0;
/**
 * Holds (review M8-round1 SHOULD-1): the user is in the middle of giving a command — the mic is listening, the
 * "Heard: … [Start]" step is showing, or there is unsent text in the command box. A hold only stops a restart
 * (a critical update must not throw away what they are saying or typing); update checks still run.
 */
let holds = 0;
const idleListeners = new Set<() => void>();
const notifyIfIdle = () => {
  if (count === 0 && holds === 0) idleListeners.forEach((l) => l());
};

/** Marks the start of busy work. Call the returned function exactly once when it ends (extra calls are ignored). */
export function beginBusy(): () => void {
  count += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    count = Math.max(0, count - 1);
    notifyIfIdle();
  };
}

/** Marks the start of a hold (see `holds`). Call the returned function exactly once when it ends. */
export function beginHold(): () => void {
  holds += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    holds = Math.max(0, holds - 1);
    notifyIfIdle();
  };
}

/** True while a task runs or the user is giving a command: no update restart now. */
export const isRestartHeld = (): boolean => count > 0 || holds > 0;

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

/** Called each time the app becomes idle (no task and no hold). Returns an unsubscribe function. */
export function onIdle(listener: () => void): () => void {
  idleListeners.add(listener);
  return () => {
    idleListeners.delete(listener);
  };
}

/** Tests only. */
export function resetBusyForTests(): void {
  count = 0;
  holds = 0;
  idleListeners.clear();
}
