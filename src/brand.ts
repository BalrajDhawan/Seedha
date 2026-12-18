/**
 * The ONE place for the product's display name and store text.
 * The name is a working name and may change; never hard-code it elsewhere
 * (code identifiers, prompts, strings). `app.config.ts` reads this file.
 */
/** Where official builds are published (GitHub repository owner/name, Expo account). Used for download links. */
const GITHUB_REPO = 'BalrajDhawan/Seedha';
const EXPO_OWNER = 'balrajdhawan';
const SLUG = 'phone-agent';

export const brand = {
  displayName: 'Seedha',
  tagline: 'Say what you want. It takes you straight there.',
  /** URL scheme for deep links (lowercase, no spaces). */
  scheme: 'phoneagent',
  /** Neutral Android application IDs that do not contain the name. */
  androidPackage: 'dev.balraj.phoneagent',
  sandboxAndroidPackage: 'dev.balraj.phoneagent.sandbox',
  /** Expo project slug (neutral, does not contain the name). */
  slug: SLUG,
  /** Expo account that owns the EAS project (app.config.ts `owner`). */
  expoOwner: EXPO_OWNER,
  primaryColor: '#208AEF',
  /**
   * Official download page for new installable versions (UPD-2 "Update needed" screen), used when remote
   * config has no `update_download_url`. Only official links (OSS: install from official links only).
   */
  releasesUrl: `https://github.com/${GITHUB_REPO}/releases/latest`,
  /**
   * UPD-2 (review M8-round1 MUST-1): the ONLY places remote config `update_download_url` may point to — exact
   * host + path prefix. GitHub releases (once the repository is public) and this project's Expo build pages
   * (private beta, QUESTIONS 23). Anything else falls back to `releasesUrl`. Adding a place needs an app update.
   */
  officialDownloadPrefixes: [
    { host: 'github.com', path: `/${GITHUB_REPO}/releases` },
    { host: 'expo.dev', path: `/accounts/${EXPO_OWNER}/projects/${SLUG}/builds` },
  ],
  /**
   * OSS-4: SHA-256 fingerprint of the certificate OFFICIAL release builds are signed with ("AB:CD:…", as
   * `apksigner verify --print-certs` prints it). Shown on the About screen and compared with the certificate
   * of the installed app. null until the owner publishes the release key's fingerprint (HUMAN-TODO 22) — the
   * About screen then says "not published yet". Never put a made-up value here.
   */
  officialSigningCertSha256: null as string | null,
  /** OSS-1 / OSS-6: where the source code lives and its licence (About screen). */
  sourceUrl: `https://github.com/${GITHUB_REPO}`,
  license: 'Apache-2.0',
  /** Privacy / support contact shown in the privacy policy and terms (chosen by the owner for public use). */
  contactEmail: 'balrajdhawan600@gmail.com',
} as const;

export type Brand = typeof brand;
