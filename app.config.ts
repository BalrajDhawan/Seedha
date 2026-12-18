import type { ConfigContext, ExpoConfig } from 'expo/config';

import { brand } from './src/brand.ts';

/**
 * Build profiles (set by EAS through EAS_BUILD_PROFILE, or APP_VARIANT locally):
 *  - development: dev client, debug tools on
 *  - preview: installable APK for phone checkpoints, debug tools on
 *  - production: release, debug tools OFF (the Debug screen is unreachable)
 *
 * Fails closed: with no profile set (local release builds, `expo export`,
 * `eas update`), or an unknown one, this is treated as production. Development
 * commands set APP_VARIANT=development explicitly (see package.json scripts).
 */
const DEBUG_PROFILES = ['development', 'preview'];
const profile = process.env.EAS_BUILD_PROFILE || process.env.APP_VARIANT || 'production';
const debugTools = DEBUG_PROFILES.includes(profile);

/**
 * EAS project id (not a secret). Set once after `eas init` (see docs/HUMAN-TODO.md);
 * EAS build servers evaluate this file too, so it must be a literal, not a local env var.
 */
const EAS_PROJECT_ID: string | undefined = 'f8827085-6e06-4898-9bca-ac4c2eee5026';

/**
 * Version policy (docs/RELEASE.md):
 *  - NATIVE_BUILD (Android versionCode) goes up by 1 for EVERY installable build given to anyone (APK or AAB),
 *    and never goes down. Remote config `min_native_version` / `recommended_native_version` (UPD-2) use this
 *    same number.
 *  - APP_VERSION (versionName, shown to people) follows the milestones: 0.<milestone>.<fix>. It may stay the
 *    same across builds; over-the-air updates do not change either number.
 *  - Neither number is part of the native fingerprint (Expo skips versions), so bumping them alone does not
 *    cut phones off from over-the-air updates; native code, native packages and the config plugins do (UPD-3).
 * Build 1 = every APK up to the M5 phone-checkpoint build (c5c31fd8). Build 2 = the next build (M6–M8).
 */
export const NATIVE_BUILD = 2;
export const APP_VERSION = '0.8.0';

/** UPD-1: Expo's update server for this project (EAS Update). */
const UPDATES_URL = EAS_PROJECT_ID ? `https://u.expo.dev/${EAS_PROJECT_ID}` : undefined;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: brand.displayName,
  owner: brand.expoOwner,
  slug: brand.slug,
  version: APP_VERSION,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: brand.scheme,
  userInterfaceStyle: 'automatic',
  android: {
    package: brand.androidPackage,
    versionCode: NATIVE_BUILD,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  // UPD-3: an over-the-air update only reaches builds with the SAME runtime version, and the runtime version is a
  // fingerprint of everything native (native code, native packages, config plugins, app config). So an update
  // made after a native change can never land on an older, incompatible APK.
  runtimeVersion: { policy: 'fingerprint' },
  // UPD-1: the app checks and downloads in JS (src/updates/controller.ts) so it can wait until no task runs;
  // the native side only checks by itself to recover from an update that crashes at start-up. Start-up never
  // waits for the network (fallbackToCacheTimeout 0): a downloaded update is used at the next launch.
  updates: UPDATES_URL
    ? { url: UPDATES_URL, enabled: true, checkAutomatically: 'ON_ERROR_RECOVERY', fallbackToCacheTimeout: 0 }
    : { enabled: false },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-updates',
    [
      'expo-splash-screen',
      {
        backgroundColor: brand.primaryColor,
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    [
      'expo-build-properties',
      {
        // CLAUDE.md: Android only, minSdk 28, target latest.
        android: { minSdkVersion: 28 },
      },
    ],
    ['./modules/seedha-agent/app.plugin.js', { serviceLabel: brand.displayName }],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    buildProfile: profile,
    debugTools,
    sandboxPackage: brand.sandboxAndroidPackage,
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : {},
  },
});
