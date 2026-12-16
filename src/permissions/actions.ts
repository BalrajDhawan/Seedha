import { PermissionsAndroid, Platform } from 'react-native';

import { nativeAgent } from '../native/agent';
import type { PermissionId } from './checklist';
import type { OemTips } from './oem';

/**
 * What each checklist button does. Runtime permissions (microphone, notifications) use
 * Android's own dialog; if the user said "Don't ask again", we open the app's settings
 * page instead, because Android will not show the dialog any more.
 */
const isAndroid = Platform.OS === 'android';

type RuntimePermission = (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS];

/** Shows Android's dialog; after "Don't ask again" opens the settings page instead. Returns true if granted. */
async function requestRuntime(permission: RuntimePermission, fallback: () => boolean): Promise<boolean> {
  const result = await PermissionsAndroid.request(permission);
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) fallback();
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export async function fixPermission(id: PermissionId, sdkInt: number): Promise<void> {
  switch (id) {
    case 'accessibility':
      nativeAgent.openAccessibilitySettings();
      return;
    case 'restrictedSettings':
      nativeAgent.openAppDetails();
      return;
    case 'microphone':
      if (isAndroid) await requestRuntime(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, () => nativeAgent.openAppDetails());
      else nativeAgent.openAppDetails();
      return;
    case 'notifications':
      if (isAndroid && sdkInt >= 33) {
        const granted = await requestRuntime(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS, () => nativeAgent.openNotificationSettings());
        // Allowed, but the app's notification switch is off: only the settings page can turn it back on.
        if (granted && !nativeAgent.getPermissionStates().notifications) nativeAgent.openNotificationSettings();
      } else {
        nativeAgent.openNotificationSettings();
      }
      return;
    case 'battery':
      nativeAgent.requestBatteryExemption();
      return;
  }
}

/** Opens the phone maker's own battery/autostart screen; falls back to App info. Returns the screen opened. */
export function openMakerSettings(tips: OemTips): string {
  for (const c of tips.components) {
    if (nativeAgent.openComponent(c.pkg, c.cls)) return c.label;
  }
  nativeAgent.openAppDetails();
  return 'App info';
}
