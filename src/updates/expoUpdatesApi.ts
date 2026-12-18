import { Platform } from 'react-native';

import type { UpdatesApi } from './controller';

/**
 * The real expo-updates module as an `UpdatesApi`, or null when over-the-air updates are off: the web build,
 * development builds (the dev client loads JS from the computer), tests, and any build where expo-updates says
 * it is disabled. Loaded lazily so tests and the web build never touch the native module.
 */
export function loadExpoUpdatesApi(buildProfile: string): UpdatesApi | null {
  if (Platform.OS !== 'android' || buildProfile === 'development') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const U = require('expo-updates') as typeof import('expo-updates');
    if (!U.isEnabled) return null;
    return {
      channel: U.channel,
      updateId: U.updateId,
      runtimeVersion: U.runtimeVersion,
      createdAt: U.createdAt,
      isEmbeddedLaunch: U.isEmbeddedLaunch,
      checkForUpdateAsync: async () => {
        const r = await U.checkForUpdateAsync();
        return { isAvailable: r.isAvailable, isRollBackToEmbedded: r.isRollBackToEmbedded, manifest: manifestOf(r.manifest) };
      },
      fetchUpdateAsync: async () => {
        const r = await U.fetchUpdateAsync();
        return { isNew: r.isNew, isRollBackToEmbedded: r.isRollBackToEmbedded, manifest: manifestOf(r.manifest) };
      },
      reloadAsync: () => U.reloadAsync(),
    };
  } catch {
    return null;
  }
}

function manifestOf(m: unknown): { id?: string; createdAt?: string } | undefined {
  if (typeof m !== 'object' || m === null) return undefined;
  const o = m as Record<string, unknown>;
  return {
    id: typeof o.id === 'string' ? o.id : undefined,
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : undefined,
  };
}
