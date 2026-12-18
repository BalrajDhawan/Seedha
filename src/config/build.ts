import Constants from 'expo-constants';
import { Platform } from 'react-native';

type Extra = { buildProfile?: string; debugTools?: boolean; sandboxPackage?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/**
 * UPD-2: the installed native build number = Android versionCode (NATIVE_BUILD in app.config.ts), read from the
 * installed APK itself (not from the JS bundle, which an over-the-air update replaces). Null on web / in tests.
 */
function readNativeBuild(): string | null {
  if (Platform.OS !== 'android') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('expo-application') as typeof import('expo-application')).nativeBuildVersion;
  } catch {
    return null;
  }
}

/** Values baked in at build time by app.config.ts. */
export const buildInfo = {
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
  buildProfile: extra.buildProfile ?? 'production',
  /** Debug screen + debug reports. Fails closed: only true when app.config.ts said so. */
  debugTools: extra.debugTools === true,
  sandboxPackage: extra.sandboxPackage ?? 'dev.balraj.phoneagent.sandbox',
  /** Raw native build number string (parse with parseNativeBuild in src/updates/nativeGate.ts). */
  nativeBuild: readNativeBuild(),
};
