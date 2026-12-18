import { registerLocalWiper } from '../backend/account';
import { brand } from '../brand';
import { nativeAgent } from '../native/agent';

/**
 * CMD-4 quick launch. Every entry point the app builds opens it on ONE deep link: `<scheme>://ask`
 * (the keyboard) or `<scheme>://ask?voice=1&t=<token>` (listening at once). The token is the native
 * per-install secret (LaunchToken.kt); the native side only BUILDS such links (LaunchLogic.kt). Links
 * arriving from other apps or web pages are checked in JS (src/voice/entry.ts, src/app/ask.tsx):
 * without the token they only open the chat with the keyboard — never listen, never run.
 *  - long-press the app icon: "Speak a command" / "Type a command" (dynamic shortcuts, set at launch);
 *  - "Add to home screen" (Settings → Voice and quick launch): a pinned "Ask <app>" shortcut;
 *  - optional notification "Ask <app>" (off by default; Settings → Voice and quick launch);
 *  - digital assistant app (long-press home): AssistActivity opens the voice link. Android does not
 *    let apps ask for this role, so the settings screen links to the phone's own setting.
 * Labels use the brand name from src/brand.ts — never hard-coded.
 */
/** The app's own links. A listening link carries the per-install token. */
export const askUri = (voice: boolean, token: string = nativeAgent.getLaunchToken()): string =>
  `${brand.scheme}://ask${voice ? `?voice=1&t=${token}` : ''}`;

export const askLabel = (): string => `Ask ${brand.displayName}`;

export function launchShortcuts() {
  return [
    { id: 'ask_voice', label: 'Speak a command', uri: askUri(true) },
    { id: 'ask_type', label: 'Type a command', uri: askUri(false) },
  ];
}

/** Sets the long-press shortcuts and shows / hides the "Ask" notification to match the setting. Best effort. */
export function syncQuickLaunch(askNotification: boolean): { notification: boolean } {
  try {
    nativeAgent.setLaunchShortcuts(launchShortcuts());
  } catch {
    // older launchers: no shortcuts, nothing else breaks
  }
  if (!askNotification) {
    nativeAgent.hideAskNotification();
    return { notification: false };
  }
  return { notification: nativeAgent.showAskNotification(askLabel(), 'Speak', 'Type', askUri(true), askUri(false)) };
}

/** "Add to home screen": the launcher shows its own dialog. False if the launcher can't pin. */
export function pinAskShortcut(): boolean {
  return nativeAgent.pinShortcut('ask_home', askLabel(), askUri(true));
}

// Deleting the account removes the notification too (the settings are wiped with AsyncStorage).
registerLocalWiper(() => nativeAgent.hideAskNotification());
