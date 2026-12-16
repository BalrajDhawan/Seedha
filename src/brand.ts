/**
 * The ONE place for the product's display name and store text.
 * The name is a working name and may change; never hard-code it elsewhere
 * (code identifiers, prompts, strings). `app.config.ts` reads this file.
 */
export const brand = {
  displayName: 'Seedha',
  sandboxDisplayName: 'Seedha Sandbox',
  tagline: 'Say what you want. It takes you straight there.',
  /** URL scheme for deep links (lowercase, no spaces). */
  scheme: 'phoneagent',
  /** Neutral Android application IDs that do not contain the name. */
  androidPackage: 'dev.balraj.phoneagent',
  sandboxAndroidPackage: 'dev.balraj.phoneagent.sandbox',
  /** Expo project slug (neutral, does not contain the name). */
  slug: 'phone-agent',
  primaryColor: '#208AEF',
} as const;

export type Brand = typeof brand;
