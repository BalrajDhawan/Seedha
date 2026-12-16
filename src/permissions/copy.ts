import { brand } from '../brand';
import type { PermissionId } from './checklist';

/**
 * Plain-language text for each ONB-2 step. The app name always comes from src/brand.ts.
 */
const name = brand.displayName;

export type StepCopy = {
  title: string;
  why: string;
  /** Step-by-step instructions shown under the button. */
  how: string[];
  button: string;
};

export const STEP_COPY: Record<PermissionId, StepCopy> = {
  restrictedSettings: {
    title: 'Allow restricted settings',
    why: `Android 13 and newer protect apps installed from a download link. You must allow ${name} once before you can turn on screen access.`,
    how: [
      `Tap the button below. It opens ${name}'s "App info" page.`,
      'Tap ⋮ (three dots, top right) → "Allow restricted settings". Confirm with your PIN or fingerprint.',
      `Don't see that option? First try step "Screen access" once (Android will say "Restricted setting"), then come back here and try again.`,
      `Then come back to ${name}.`,
    ],
    button: 'Open App info',
  },
  accessibility: {
    title: 'Screen access (Accessibility)',
    why: `This lets ${name} read the screen and tap for you, only while a task you started is running. Needed for every task.`,
    how: [
      'Tap the button below. It opens Accessibility settings.',
      `Find ${name} (it may be under "Installed apps" or "Downloaded apps").`,
      `Turn it on and tap Allow. Then come back to ${name}.`,
    ],
    button: 'Open Accessibility settings',
  },
  microphone: {
    title: 'Microphone',
    why: 'So you can speak your commands instead of typing. Only used while you hold or tap the mic button.',
    how: ['Tap the button below and choose "While using the app".'],
    button: 'Allow microphone',
  },
  notifications: {
    title: 'Notifications',
    why: `${name} shows a notice while a task runs, with a Stop button. Android hides it unless you allow notifications.`,
    how: ['Tap the button below and choose Allow.'],
    button: 'Allow notifications',
  },
  battery: {
    title: 'Battery: let tasks keep running',
    why: 'Some phones close apps in the background to save battery, which stops a task halfway. Allow unrestricted battery use.',
    how: [`Tap the button below and choose Allow (or set ${name} to Unrestricted / Don't optimise).`],
    button: 'Allow background use',
  },
};
