import Constants from 'expo-constants';

type Extra = { buildProfile?: string; debugTools?: boolean; sandboxPackage?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Values baked in at build time by app.config.ts. */
export const buildInfo = {
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
  buildProfile: extra.buildProfile ?? 'development',
  /** Debug screen + debug reports. False in production builds: the screen is unreachable. */
  debugTools: extra.debugTools === true,
  sandboxPackage: extra.sandboxPackage ?? 'dev.balraj.phoneagent.sandbox',
};
