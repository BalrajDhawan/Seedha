/**
 * The ONE place for the product's display name and store text.
 * The name is a working name and may change; never hard-code it elsewhere
 * (code identifiers, prompts, strings). `app.config.ts` reads this file.
 */
export const brand = {
  displayName: 'Seedha',
  tagline: 'Say what you want. It takes you straight there.',
  /** URL scheme for deep links (lowercase, no spaces). */
  scheme: 'phoneagent',
  /** Neutral Android application IDs that do not contain the name. */
  androidPackage: 'dev.balraj.phoneagent',
  sandboxAndroidPackage: 'dev.balraj.phoneagent.sandbox',
  /** Expo project slug (neutral, does not contain the name). */
  slug: 'phone-agent',
  primaryColor: '#208AEF',
  /**
   * Official download page for new installable versions (UPD-2 "Update needed" screen), used when remote
   * config has no `update_download_url`. Only official links (OSS: install from official links only).
   */
  releasesUrl: 'https://github.com/BalrajDhawan/Seedha/releases/latest',
  /** Privacy / support contact shown in the privacy policy and terms (chosen by the owner for public use). */
  contactEmail: 'balrajdhawan600@gmail.com',
} as const;

export type Brand = typeof brand;
