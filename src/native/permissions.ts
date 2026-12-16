import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Android 13+ hides the "task running" notification unless the user allows
 * notifications. Asked right before the first background task. (Full permission
 * onboarding with real state detection is ONB-2, M2.)
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const perm = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(perm)) return true;
  return (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED;
}
