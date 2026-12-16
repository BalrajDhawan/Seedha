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

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: brand.displayName,
  owner: 'balrajdhawan',
  slug: brand.slug,
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: brand.scheme,
  userInterfaceStyle: 'automatic',
  android: {
    package: brand.androidPackage,
    versionCode: 1,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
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
