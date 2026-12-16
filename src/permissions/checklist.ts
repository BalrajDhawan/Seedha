import type { NativePermissionStates } from '../../modules/seedha-agent/src/PhoneAgentCore.types';

/**
 * ONB-2 permission checklist, as pure logic (unit-tested). The phone's real state comes
 * from the native module (`getPermissionStates()`); this file turns it into the five
 * steps the user sees and decides whether an agent task may start.
 */
export type PermissionId = 'accessibility' | 'restrictedSettings' | 'microphone' | 'notifications' | 'battery';

/** done = ✓, todo = ✗, not_needed = ✓ "not needed on this phone", unknown = ? (phone did not say). */
export type StepState = 'done' | 'todo' | 'not_needed' | 'unknown';

export type ChecklistItem = {
  id: PermissionId;
  /** ONB-2 letter (a)–(e), in the order the PRD lists them. */
  letter: 'a' | 'b' | 'c' | 'd' | 'e';
  state: StepState;
  /** Tasks cannot start without it. Only Accessibility (ONB-2 AC). */
  required: boolean;
  /** Extra plain-language note for a special case, e.g. "switched on but not running yet". */
  note?: string;
};

/** Order shown on screen: restricted settings comes first because on Android 13+ it unlocks Accessibility. */
export const STEP_ORDER: PermissionId[] = ['restrictedSettings', 'accessibility', 'microphone', 'notifications', 'battery'];

export const isAccessibilityOn = (s: Pick<NativePermissionStates, 'accessibilityInSettings' | 'accessibilityConnected'>) =>
  s.accessibilityInSettings && s.accessibilityConnected;

const yes = (v: boolean): StepState => (v ? 'done' : 'todo');

export function buildChecklist(s: NativePermissionStates): ChecklistItem[] {
  const a11yOn = isAccessibilityOn(s);
  const items: Record<PermissionId, ChecklistItem> = {
    accessibility: {
      id: 'accessibility',
      letter: 'a',
      state: yes(a11yOn),
      required: true,
      note:
        s.accessibilityInSettings && !s.accessibilityConnected
          ? 'It is switched on but Android has not started it yet. Turn it off and on again, or restart the phone.'
          : undefined,
    },
    restrictedSettings: {
      id: 'restrictedSettings',
      letter: 'b',
      // Once Accessibility is on, this step no longer matters.
      state: a11yOn
        ? s.sdkInt >= 33
          ? 'done'
          : 'not_needed'
        : s.restrictedSettings === 'allowed'
          ? 'done'
          : s.restrictedSettings === 'not_needed'
            ? 'not_needed'
            : s.restrictedSettings === 'restricted'
              ? 'todo'
              : 'unknown',
      required: false,
    },
    microphone: { id: 'microphone', letter: 'c', state: yes(s.microphone), required: false },
    notifications: { id: 'notifications', letter: 'd', state: yes(s.notifications), required: false },
    battery: { id: 'battery', letter: 'e', state: yes(s.batteryUnrestricted), required: false },
  };
  return STEP_ORDER.map((id) => items[id]);
}

export const isComplete = (state: StepState) => state === 'done' || state === 'not_needed';

export function progress(items: ChecklistItem[]): { done: number; total: number } {
  return { done: items.filter((i) => isComplete(i.state)).length, total: items.length };
}

export type StartCheck = { ok: true } | { ok: false; category: 'PERMISSION_MISSING'; missing: PermissionId; message: string };

/** ONB-2 AC: the user can't start agent tasks until Accessibility (a) is on. */
export function canStartAgentTask(s: Pick<NativePermissionStates, 'accessibilityInSettings' | 'accessibilityConnected'>): StartCheck {
  if (isAccessibilityOn(s)) return { ok: true };
  return {
    ok: false,
    category: 'PERMISSION_MISSING',
    missing: 'accessibility',
    message: 'Turn on screen access (Accessibility) first. Open Settings → Phone setup.',
  };
}
