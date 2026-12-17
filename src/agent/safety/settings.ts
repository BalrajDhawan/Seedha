import { parsePackage } from './lists';

/**
 * SAFE-1 — the user's automation level, separately for messages/emails, calls and deleting:
 *   'ask'  (Ask first, the default): the floating pill asks "About to: … Confirm / Cancel".
 *   'auto' (Fully automatic): no question; with `undo` on, the pill counts down 3 seconds with an
 *          Undo button before the tap (enforced in the native tap).
 * Limits that stay on in both modes (SAFE-2): people not named in the command, several chats /
 * forwarding / broadcasts, and account / privacy / security settings always ask. Payments are never
 * automated and secrets never touched (SAFE-3/4).
 *
 * Kept on this phone only (AsyncStorage `safety.settings.v1`, wiped with the account). Anything
 * unreadable falls back to "Ask first" (fail closed). Also: the user's own extra payment / blocked
 * apps (SAFE-3 "user can add apps").
 */
export type AutomationLevel = 'ask' | 'auto';
export type LevelCategory = 'message' | 'call' | 'delete';
export type SafetySettings = {
  levels: Record<LevelCategory, AutomationLevel>;
  /** 3-second Undo countdown before an automatic send / call / delete. */
  undo: boolean;
  /** Extra apps the user marked as payment / banking apps (never opened; payments paused, QUESTIONS 16). */
  paymentApps: string[];
  /** Extra apps the user blocked completely. */
  blockedApps: string[];
};

export const SAFETY_SETTINGS_KEY = 'safety.settings.v1';
export const UNDO_SECONDS = 3;
export const LEVEL_CATEGORIES: readonly LevelCategory[] = ['message', 'call', 'delete'];

export const DEFAULT_SAFETY_SETTINGS: SafetySettings = {
  levels: { message: 'ask', call: 'ask', delete: 'ask' },
  undo: true,
  paymentApps: [],
  blockedApps: [],
};

const apps = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.map((x) => (typeof x === 'string' ? parsePackage(x) : null)).filter((x): x is string => !!x))].slice(0, 100) : [];

/** Validates stored settings; every unknown or malformed value becomes the safe default. */
export function sanitizeSafetySettings(raw: unknown): SafetySettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const lv = (typeof r.levels === 'object' && r.levels !== null ? r.levels : {}) as Record<string, unknown>;
  const level = (v: unknown): AutomationLevel => (v === 'auto' ? 'auto' : 'ask');
  return {
    levels: { message: level(lv.message), call: level(lv.call), delete: level(lv.delete) },
    undo: r.undo !== false,
    paymentApps: apps(r.paymentApps),
    blockedApps: apps(r.blockedApps),
  };
}

type Store = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };

export async function loadSafetySettings(store: Store): Promise<SafetySettings> {
  try {
    const raw = await store.getItem(SAFETY_SETTINGS_KEY);
    return sanitizeSafetySettings(raw ? JSON.parse(raw) : {});
  } catch {
    return sanitizeSafetySettings({});
  }
}

export async function saveSafetySettings(store: Store, s: SafetySettings): Promise<SafetySettings> {
  const clean = sanitizeSafetySettings(s);
  await store.setItem(SAFETY_SETTINGS_KEY, JSON.stringify(clean));
  return clean;
}
