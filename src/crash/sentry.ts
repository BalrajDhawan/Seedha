import type * as SentryType from '@sentry/react-native';

import { buildInfo } from '../config/build';
import { scrubBreadcrumb, scrubEvent } from './scrub';

/**
 * ANL-3: crash reporting with Sentry, switched on only when the build has a DSN in
 * `EXPO_PUBLIC_SENTRY_DSN` (set as an EAS environment variable — never committed; see HUMAN-TODO).
 * Without it nothing is initialised and nothing is sent (self-hosters, tests, web).
 *
 * Privacy settings: no default PII, no screenshots, no view hierarchy (both would show screen text),
 * no performance tracing, no failed-request capture, and every event / breadcrumb goes through
 * src/crash/scrub.ts first. Native Android crashes are caught by the same SDK once it is initialised;
 * they do not pass through the JS scrubber, so the Sentry project's server-side data scrubbing must be
 * on too (HUMAN-TODO) — see docs/architecture/analytics.md.
 */
export function sentryDsn(env: Record<string, string | undefined> = { EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN }): string | null {
  const dsn = env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  return dsn && /^https:\/\/[A-Za-z0-9]+@[A-Za-z0-9.-]+\/[0-9]+$/.test(dsn) ? dsn : null;
}

/**
 * The options passed to Sentry.init (exported for tests). `allowed` is REQUIRED (carried forward 48, review
 * M7-round3 SHOULD-2): there is no "always allowed" default, so no caller can forget the analytics switch.
 */
export function sentryOptions(dsn: string, allowed: () => boolean): SentryType.ReactNativeOptions {
  return {
    dsn,
    environment: buildInfo.buildProfile,
    release: buildInfo.appVersion,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    attachStacktrace: true,
    enableAutoPerformanceTracing: false,
    enableUserInteractionTracing: false,
    enableCaptureFailedRequests: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 30,
    // QUESTIONS 22 (owner-agreed): nothing is sent while the account has analytics switched off.
    beforeSend: (event) => (allowed() ? scrubEvent(event) : null),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  };
}

let started = false;
/** The SDK, loaded only when crash reporting starts (tests pass a fake). */
type Sdk = Pick<typeof SentryType, 'init' | 'close' | 'captureException' | 'nativeCrash'>;
let sdk: Sdk | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadSdk = (): Sdk => require('@sentry/react-native') as Sdk;

/**
 * Starts crash reporting. `allowed` is REQUIRED (review M7-round2 MUST-1): it says whether the account allows
 * reports (QUESTIONS 22: analytics off = no crash reports). It is checked now — nothing starts when it is
 * false — and again in `beforeSend` for every event. Call it only once the signed-in user accepted the current
 * consent; use `syncCrashReporting`, which does both checks. Returns true when crash reporting is on.
 */
export function initCrashReporting(
  allowed: () => boolean,
  opts: { dsn?: string | null; load?: () => Sdk } = {},
): boolean {
  if (started) return true;
  const dsn = opts.dsn !== undefined ? opts.dsn : sentryDsn();
  if (!dsn || !allowed()) return false;
  try {
    // Loaded only when crash reporting is on (keeps the SDK out of tests and DSN-less builds' start-up).
    sdk = (opts.load ?? loadSdk)();
    sdk.init(sentryOptions(dsn, allowed));
    started = true;
  } catch {
    started = false;
  }
  return started;
}

/**
 * Stops crash reporting (analytics switched off). `Sentry.close()` flushes and shuts the JS SDK and, as the
 * React Native SDK documents it, the native Android SDK too; nothing is sent after that in this run, and the
 * next launch does not start it while the saved setting says off.
 */
export function stopCrashReporting(): void {
  if (!started) return;
  started = false;
  try {
    void sdk?.close();
  } catch {
    // ignore
  }
}

export const isCrashReportingOn = (): boolean => started;

/**
 * The one place that decides (root layout, on consent / setting changes): on only when the user accepted the
 * current consent AND the account's analytics setting is known to be on; off otherwise.
 */
export function syncCrashReporting(
  s: { consentGiven: boolean; analyticsOn: () => boolean },
  opts: { dsn?: string | null; load?: () => Sdk } = {},
): boolean {
  if (s.consentGiven && s.analyticsOn()) return initCrashReporting(s.analyticsOn, opts);
  if (!s.analyticsOn()) stopCrashReporting();
  return started;
}

/**
 * Debug screen (dev / preview builds): sends one handled test error so the owner can see what a report
 * contains (phone checklist M7, step 112). The message includes a fake name and code on purpose: the
 * report must arrive without them. Returns false when crash reporting is off.
 */
export function sendTestCrash(): boolean {
  if (!started || !sdk) return false;
  sdk.captureException(new Error('Test crash from the Debug screen for Rahul Sharma, code 482913'));
  return true;
}

/**
 * Debug screen: a real NATIVE crash (the app closes), to check on the phone that native crash reports —
 * which do not pass through the JS scrubber — hold nothing personal (review M7-round1 SHOULD-2; phone
 * checklist M7). Returns false when crash reporting is off.
 */
export function sendNativeTestCrash(): boolean {
  if (!started || !sdk) return false;
  sdk.nativeCrash();
  return true;
}
